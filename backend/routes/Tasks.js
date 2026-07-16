const express = require('express');
const auth = require('../middlewares/auth');
const Task = require('../models/Task');
const multer = require('multer');
const socket = require('../socket'); // <-- added
const router = express.Router();
const Notification = require('../models/Notification');
const ProjectActivity = require('../models/ProjectActivity');
const Project = require('../models/Project');
const User = require('../models/User');
const mongoose = require('mongoose')

// Multer setup for file uploads
const upload = multer({
  dest: 'uploads/',
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB
});
const emitDashboardUpdate = async (projectId, userId, io) => {
  try {
    const totalTasks = await Task.countDocuments({ projectId });
    const userTasks = await Task.countDocuments({ projectId, assignedTo: userId });
    const userCompleted = await Task.countDocuments({ projectId, assignedTo: userId, status: 'completed' });
    const statusStats = await Task.aggregate([
      { $match: { projectId: new mongoose.Types.ObjectId(projectId) } },
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ]);

    if (io) {
      // emit to project room so all project members see updated stats
      io.to(projectId.toString()).emit('dashboardUpdated', {
        projectId,
        stats: {
          totalTasks,
          userTasks,
          userCompleted,
          statusStats: statusStats.reduce((acc, s) => ({ ...acc, [s._id]: s.count }), {}),
        },
      });
    }
  } catch (err) {
    console.error('Failed to emit dashboard update', err);
  }
};
// -------------------------
// Create Task
// -------------------------
router.post('/', auth, async (req, res) => {
  const { title, description, priority, status, dueDate, projectId,assignedTo } = req.body;
  console.log("Assigned to",assignedTo)
  try {
    const task = new Task({
      title,
      description,
      priority,
      status,
      dueDate,
      projectId,
      assignedTo: assignedTo || req.user.id,
    });

    await task.save();
    // populate assignedTo before emitting/responding so frontend receives user info
    const populatedTask = await Task.findById(task._id).populate('assignedTo', 'name email');
    if (populatedTask.assignedTo) {
      const assigneeId = String(populatedTask.assignedTo._id || populatedTask.assignedTo);
      if (assigneeId && assigneeId !== String(req.user._id)) {
        const notif = await Notification.create({
          user: assigneeId,
          type: 'task_assigned',
          projectId: task.projectId,
          taskId: task._id,
          payload: { title: task.title, actorName: req.user.name || req.user.email }
        });
        const io = socket.getIO ? socket.getIO() : req.app.get('io');
        if (io) io.to(`user_${assigneeId}`).emit('notification', notif);
      }
    }
    await ProjectActivity.create({
      projectId: task.projectId,
      type: 'task_created',
      actor: req.user._id,
      taskId: task._id,
      details: { title: task.title }
    });
    // emit socket event
    const io = socket.getIO();
    io.to(projectId.toString()).emit('taskCreated', { task: populatedTask || task, action: 'created', createdBy: req.user._id });
    await emitDashboardUpdate(projectId, task.assignedTo, io);
    res.status(201).json(populatedTask || task);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Failed to create task' });
  }
});


router.get('/:id/comments', auth, async (req, res) => {
  try {
    const task = await Task.findById(req.params.id).populate('comments.commenter', 'name email');
    if (!task) return res.status(404).json({ message: 'Task not found' });
    res.json(task.comments);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Failed to load comments' });
  }
});
router.put('/:id/comments/:commentId', auth, async (req, res) => {
  try {
    const { text } = req.body;
    if (!text || !text.trim()) return res.status(400).json({ message: 'Comment text is required' });

    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ message: 'Task not found' });

    const comment = task.comments.id(req.params.commentId);
    if (!comment) return res.status(404).json({ message: 'Comment not found' });

    // only commenter can edit
    if (String(comment.commenter) !== String(req.user._id)) {
      return res.status(403).json({ message: 'Not authorized to edit this comment' });
    }

    comment.text = text.trim();
    comment.edited = true;
    await task.save();

    await ProjectActivity.create({
      projectId: task.projectId,
      type: 'comment_updated',
      actor: req.user._id,
      taskId: task._id,
      commentId: comment._id,
      details: { text: comment.text }
    });
    const populatedTask = await Task.findById(task._id).populate('comments.commenter', 'name email');
    const updatedComment = populatedTask.comments.id(req.params.commentId);

    const io = socket.getIO();
    io.to(task.projectId.toString()).emit('taskComment', { action: 'updated', taskId: task._id, comment: updatedComment });

    res.json(updatedComment);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Failed to update comment' });
  }
});

router.delete('/:id/comments/:commentId', auth, async (req, res) => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ message: 'Task not found' });

    const comment = task.comments.id(req.params.commentId);
    if (!comment) return res.status(404).json({ message: 'Comment not found' });

    // allow deletion if commenter or project owner
    const isCommenter = String(comment.commenter) === String(req.user._id);
    let isProjectOwner = false;
    try {
      const project = await Project.findById(task.projectId);
      if (project && String(project.owner) === String(req.user._id)) isProjectOwner = true;
    } catch (err) {
      // ignore project lookup error; authorization will fallback to commenter check
    }

    if (!isCommenter && !isProjectOwner) {
      return res.status(403).json({ message: 'Not authorized to delete this comment' });
    }

    comment.remove();
    await task.save();
    await ProjectActivity.create({
      projectId: task.projectId,
      type: 'comment_deleted',
      actor: req.user._id,
      taskId: task._id,
      commentId: req.params.commentId,
      details: {}
    });
    const io = socket.getIO();
    io.to(task.projectId.toString()).emit('taskComment', { action: 'deleted', taskId: task._id, commentId: req.params.commentId });

    res.json({ message: 'Comment deleted' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Failed to delete comment' });
  }
});
router.post('/:id/comments', auth, async (req, res) => {
  try {
    const { text } = req.body;
    if (!text || !text.trim()) return res.status(400).json({ message: 'Comment text is required' });

    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ message: 'Task not found' });

    const comment = {
      commenter: req.user._id,
      text: text.trim(),
    };

    task.comments.push(comment);
    await task.save();
    // populate the last comment's commenter
    const populatedTask = await Task.findById(task._id).populate('comments.commenter', 'name email');
    const newComment = populatedTask.comments[populatedTask.comments.length - 1];
    if (populatedTask.assignedTo && String(populatedTask.assignedTo._id || populatedTask.assignedTo) !== String(req.user._id)) {
      const assigneeId = String(populatedTask.assignedTo._id || populatedTask.assignedTo);
      const notif = await Notification.create({
        user: assigneeId,
        type: 'comment_on_assigned_task',
        projectId: task.projectId,
        taskId: task._id,
        payload: { text: newComment.text, actorName: req.user.name || req.user.email }
      });
      const io = socket.getIO ? socket.getIO() : req.app.get('io');
      if (io) io.to(`user_${assigneeId}`).emit('notification', notif);
    }
    await ProjectActivity.create({
      projectId: task.projectId,
      type: 'comment_added',
      actor: req.user._id,
      taskId: task._id,
      commentId: newComment._id,
      details: { text: newComment.text }
    });
    const io = socket.getIO();
    io.to(task.projectId.toString()).emit('taskComment', { action: 'added', taskId: task._id, comment: newComment });

    res.status(201).json(newComment);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Failed to add comment' });
  }
});
// -------------------------
// Get tasks by project
// -------------------------
router.get('/', auth, async (req, res) => {
  const { projectId } = req.query;
  const userId = req.user._id;

  if (!projectId) {
    return res.status(400).json({ message: 'Project ID is required' });
  }

  try {

    const tasks = await Task.find({ projectId })
      .populate('assignedTo', 'name email')
      .sort({ createdAt: -1 })
      .lean();

    console.log(tasks);

    const statusStats = await Task.aggregate([
      { $match: { projectId: new mongoose.Types.ObjectId(projectId) } },
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ]);

    const totalTasks = await Task.countDocuments({ projectId });

    const userTasks = await Task.countDocuments({
      projectId,
      assignedTo: userId
    });

    const userCompleted = await Task.countDocuments({
      projectId,
      assignedTo: userId,
      status: 'completed'
    });

    console.log(userCompleted);

    res.json({
      tasks,
      totalTasks,
      userTasks,
      userCompleted
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Failed to load tasks' });
  }
});

// -------------------------
// Upload attachment
// -------------------------
router.post('/:id/attachments', auth, upload.array('files'), async (req, res) => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ message: 'Task not found' });

    const files = req.files; // now an array

    const fileEntries = files.map(file => ({
      filename: file.filename,
      originalName: file.originalname,
      mimetype: file.mimetype,
      size: file.size,
      url: `/uploads/${file.filename}`,
    }));
    console.log("Succesfully saving files...")
    task.files.push(...fileEntries);
    await task.save();
    // populate assignedTo before emitting/responding
    const populatedTask = await Task.findById(task._id).populate('assignedTo', 'name email');

    const io = socket.getIO();
    io.to(task.projectId.toString()).emit('taskUpdated', { task: populatedTask || task, action: 'fileUploaded' });

    res.json(populatedTask || task);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Failed to upload files' });
  }
});

// -------------------------
// Update Task
// -------------------------
router.put('/:id', auth, async (req, res) => {
  const { title, description, priority, status, dueDate,assignedTo } = req.body;
  const { projectId } = req.query;
  const userId = req.user._id;
  try {
    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ message: 'Task not found' });

    // Authorization: only allow update if the requester is the assignee or the project owner
    const isAssignee = String(task.assignedTo) === String(req.user._id);
    let isProjectOwner = false;
    try {
      const project = await Project.findById(task.projectId);
      if (project && String(project.owner) === String(req.user._id)) isProjectOwner = true;
    } catch (err) {
      // ignore lookup errors and fallback to assignee check
    }
    if (!isAssignee && !isProjectOwner) {
      return res.status(403).json({ message: 'Not authorized to update this task' });
    }

    if (title !== undefined) task.title = title;
    if (description !== undefined) task.description = description;
    if (priority !== undefined) task.priority = priority;
    if (status !== undefined) task.status = status;
    if (dueDate !== undefined) task.dueDate = dueDate;
    if (assignedTo !==undefined) task.assignedTo = assignedTo;

    await task.save();
    // populate assignedTo so we can emit/return user info
    const populatedTask = await Task.findById(task._id).populate('assignedTo', 'name email');
    if (populatedTask && populatedTask.assignedTo) {
      const assigneeId = String(populatedTask.assignedTo._id || populatedTask.assignedTo);
      if (assigneeId && assigneeId !== String(req.user._id)) {
        const notif = await Notification.create({
          user: assigneeId,
          type: 'task_assigned',
          projectId: task.projectId,
          taskId: task._id,
          payload: { title: task.title, actorName: req.user.name || req.user.email }
        });
        const io = socket.getIO ? socket.getIO() : req.app.get('io');
        if (io) io.to(`user_${assigneeId}`).emit('notification', notif);
      }
    }
    await ProjectActivity.create({
      projectId: task.projectId,
      type: 'task_updated',
      actor: req.user._id,
      taskId: task._id,
      details: { updates: req.body }
    });
    const totalTasks = await Task.countDocuments({ projectId });
    const userTasks = await Task.countDocuments({ projectId, userId });
    const userCompleted = await Task.countDocuments({ projectId, userId, status: 'completed' });
    const io = socket.getIO();
    io.to(task.projectId.toString()).emit('taskUpdated', { task: populatedTask || task, action: 'updated' });
    // io.to(task.projectId.toString()).emit('dashboardUpdated',{
    //   projectId:task.projectId,
    //   stats: {
    //     totalTasks,
    //     userTasks,
    //     userCompleted,
    //   },
    // })
    res.json(populatedTask || task);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Failed to update task' });
  }
});

// -------------------------
// Delete Task
// -------------------------
router.delete('/:id', auth, async (req, res) => {
  try {
    const task = await Task.findByIdAndDelete(req.params.id);
    if (!task) return res.status(404).json({ message: 'Task not found' });
    await ProjectActivity.create({
      projectId: task.projectId,
      type: 'task_deleted',
      actor: req.user._id,
      taskId: task._id,
      details: { title: task.title }
    });
    const io = socket.getIO();
    console.log("Sending socket delete..");
    io.to(task.projectId.toString()).emit('taskDeleted', { taskId: task._id, action: 'deleted' });
    await emitDashboardUpdate(task.projectId,task.assignedTo,io);
    res.json({ message: 'Task deleted successfully', taskId: task._id });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Failed to delete task' });
  }
});

module.exports = router;
