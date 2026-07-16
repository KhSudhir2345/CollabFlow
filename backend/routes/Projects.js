const express = require('express');
const auth = require('../middlewares/auth');
const Project = require('../models/Project');
const socket = require('../socket');
const router = express.Router();
const ProjectActivity = require('../models/ProjectActivity');
const User = require('../models/User');
const Task = require('../models/Task');
const Notification = require('../models/Notification');
const mongoose = require('mongoose');

router.post('/', auth, async (req, res) => {
  try {
    const { name, description, status, owner, members, invites } = req.body;

    // Basic validation
    if (!name || !description || !owner) {
      return res.status(400).json({ msg: 'Project name, description, and owner are required' });
    }

    const project = new Project({
      name,
      description,
      status: status || 'active', // default to 'active' if not provided
      owner,
      members: members || [owner], // default to owner if members not provided
      invites: invites || [],
    });
    console.log("Saving Project....");
    await project.save();
    res.json(project);
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server Error');
  }
});

router.get('/', auth, async (req, res) => {
  const userId = req.user._id;
  const user=req.user;
  console.log(user)
  const projects = await Project.find({
      $or: [
        { owner: userId },
        { members: userId }
      ]
    }).populate('owner','name email')
    .populate('members','name email');
  // console.log("Returning :",projects)
    const totalProjects = projects.length;
    const completedProjects = projects.filter(p => p.status === 'completed').length;
    const activeProjects = projects.filter(p => p.status === 'active').length;

    const totalTasks = await Task.countDocuments({ assignedTo: userId });
    console.log("Total Tasks sending", totalTasks);
   const completedTasks = await Task.countDocuments({ assignedTo: userId, status: 'completed' });
  res.json({projects,totalProjects,completedProjects,activeProjects,totalTasks,completedTasks});
});

router.put('/:id', auth, async (req, res) => {
  try {
    const updates = {};
    // allow only specific fields to be updated
    const allowed = ['name', 'description', 'status', 'members'];
    for (const key of allowed) {
      if (req.body[key] !== undefined) updates[key] = req.body[key];
    }

    const project = await Project.findById(req.params.id);
    if (!project) return res.status(404).json({ message: 'Project not found' });

    const userId = req.user.id || req.user._id;
    const isOwner = String(project.owner) === String(userId);
    const isMember = (project.members || []).some(m => String(m._id || m) === String(userId));

    // allow updates if owner or member (adjust as needed)
    if (!isOwner && !isMember) {
      return res.status(403).json({ message: 'Not authorized to update this project' });
    }

    // apply updates
    Object.assign(project, updates);
    await project.save();

    // record activity for status changes
    if (updates.status) {
      await ProjectActivity.create({
        projectId: project._id,
        type: `status_changed`,
        actor: req.user._id,
        details: { status: updates.status }
      });
    } else if (updates.description) {
      await ProjectActivity.create({
        projectId: project._id,
        type: `project_updated`,
        actor: req.user._id,
        details: { descriptionChanged: true }
      });
    }

    // emit update to project room so clients refresh
    const io = (typeof socket.getIO === 'function') ? socket.getIO() : req.app.get('io');
    if (io) {
      io.to(String(project._id)).emit('projectUpdated', { projectId: project._id, project });
    }

    return res.json(project);
  } catch (err) {
    console.error('Failed to update project', err);
    return res.status(500).json({ message: 'Failed to update project' });
  }
});
router.get('/project/:projectId/activities', auth, async (req, res) => {
  try {
    const activities = await ProjectActivity.find({ projectId: req.params.projectId })
      .populate('actor', 'name email')
      .sort({ createdAt: -1 })
      .limit(100);
    res.json(activities);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Failed to load activities' });
  }
});
// POST /projects/:id/invite
router.post('/:id/invite', auth, async (req, res) => {
  try {
    const { email } = req.body;
    const project = await Project.findById(req.params.id);
    if (!project) return res.status(404).json({ message: 'Project not found' });

    // only owner can invite
    console.log(project.owner.toString(),req.user.id);
    if (project.owner.toString() !== req.user.id) {
      return res.status(403).json({ message: 'Not authorized to invite members' });
    }

    // prevent duplicates
    const alreadyInvited = project.invites.find(
      (invite) => invite.email === email && invite.status === 'pending'
    );
    if (alreadyInvited) {
      return res.status(400).json({ message: 'User already invited' });
    }

    const alreadyMember = project.members.find(
      (member) => member.email === email
    );
    if (alreadyMember) {
      return res.status(400).json({ message: 'User is already a member' });
    }

    // create new invite
    const newInvite = {
      email,
      invitedBy: req.user.id,
      status: 'pending',
      invitedAt: new Date()
    };

    project.invites.push(newInvite);
    await project.save();
    const io = socket.getIO ? socket.getIO() : req.app.get('io');
    try {
      const invitedUser = await User.findOne({ email });
      const room = invitedUser ? `user_${invitedUser._id}` : `user_email_${email}`;
      io && io.to(room).emit('newInvite', {
        projectId: project._id,
        projectName: project.name,
        inviterName: req.user.name || req.user.email,
        invitedEmail: email,
        inviteId: project.invites[project.invites.length - 1]._id,
      });
    } catch (emitErr) {
      console.error('Invite emit error:', emitErr);
    }
    res.json({ message: 'Invite sent', invite: newInvite });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Failed to invite member' });
  }
});

// POST /projects/:id/accept
router.post('/:id/accept', auth, async (req, res) => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) return res.status(404).json({ message: 'Project not found' });

    // find invite for this user's email
    const invite = project.invites.find(
      i => i.email === req.user.email && i.status === 'pending'
    );
    if (!invite) {
      return res.status(400).json({ message: 'No pending invite found' });
    }

    // update invite + add to members
    console.log("Before pushing...",req.user);
    invite.status = 'accepted';
    project.members.push(req.user._id);
    await project.save();

    // log activity
    await ProjectActivity.create({
      projectId: project._id,
      type: 'invite_accepted',
      actor: req.user._id,
      details: { inviteeEmail: req.user.email }
    });

    // NOTIFY THE INVITER PERSONALLY
    try {
      const inviterId = invite.invitedBy;

      if (inviterId) {
        const notif = await Notification.create({
          user: inviterId,
          type: 'invite_accepted',
          projectId: project._id,
          payload: {
            inviteeId: req.user._id,
            inviteeName: req.user.name || req.user.email
          }
        });

        const io = socket.getIO();
        io.to(`user_${inviterId}`).emit('notification', notif);
      }
    } catch (notifyErr) {
      console.error('Failed creating/emit invite_accepted notification', notifyErr);
    }

    const io = socket.getIO();

    // 1️⃣ PERSONAL EVENT: tell THIS USER to join the project room
    io.to(`user_${req.user._id}`).emit('inviteAccepted', {
      projectId: project._id.toString(),
    });

    // 2️⃣ BROADCAST EVENT: tell OTHER MEMBERS that a new member joined
    io.to(project._id.toString()).emit('memberJoined', {
      userId: req.user._id,
      userName: req.user.name || req.user.email,
      projectId: project._id.toString(),
    });

    res.json({ message: 'Invite accepted', project });

  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Failed to accept invite' });
  }
});


// POST /projects/:id/decline
router.post('/:id/decline', auth, async (req, res) => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) return res.status(404).json({ message: 'Project not found' });

    const invite = project.invites.find(i => i.email === req.user.email && i.status === 'pending');
    if (!invite) return res.status(400).json({ message: 'No pending invite found' });

    invite.status = 'declined';
    await project.save();
    await ProjectActivity.create({
      projectId: project._id,
      type: 'invite_declined',
      actor: req.user._id,
      details: { inviteeEmail: req.user.email }
    });
    try {
      const inviterId = invite.invitedBy;
      if (inviterId) {
        const notif = await Notification.create({
          user: inviterId,
          type: 'invite_declined',
          projectId: project._id,
          payload: { inviteeId: req.user._id, inviteeName: req.user.name || req.user.email }
        });
        const io = (typeof socket.getIO === 'function') ? socket.getIO() : req.app.get('io');
        if (io) io.to(`user_${inviterId}`).emit('notification', notif);
      }
    } catch (notifyErr) {
      console.error('Failed creating/emit invite_declined notification', notifyErr);
    }
    res.json({ message: 'Invite declined' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Failed to decline invite' });
  }
});

// DELETE /projects/:id
router.delete('/:id', auth, async (req, res) => {
  try {
    // findOneAndDelete with owner filter makes the check and delete atomic
    const project = await Project.findOneAndDelete({ _id: req.params.id, owner: req.user.id });

    // if no project returned, either it doesn't exist or current user isn't the owner
    if (!project) {
      const exists = await Project.findById(req.params.id);
      if (exists) {
        return res.status(403).json({ message: 'Not authorized to delete this project' });
      }
      return res.status(404).json({ message: 'Project not found' });
    }

    // post('findOneAndDelete') middleware on Project model will handle cascading task delete
    return res.json({ message: 'Project deleted successfully' });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Failed to delete project' });
  }
});

router.get('/invites', auth, async (req, res) => {
  try {
    const userEmail = req.user.email;
    // Find projects where the user has a pending invite
    console.log("email",userEmail);
      const projects = await Project.find({ 'invites.email': userEmail, 'invites.status': 'pending' })
      .populate('invites.invitedBy', 'name');
      console.log("Projects Invitation...",projects);
    // Collect invites for this user
    const invites = [];
    projects.forEach(project => {
      project.invites.forEach(invite => {
        if (invite.email === userEmail && invite.status === 'pending') {
          invites.push({
            _id: invite._id,
            projectId: project._id,
            projectName: project.name,
            inviterName: invite.invitedBy ? invite.invitedBy.name : ' ', 
            status: invite.status,
            invitedAt: invite.invitedAt
          });
        }
      });
    });
    console.log("Invites Sending",invites);
    res.json(invites);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Failed to fetch invites' });
  }
});
router.get('/:id', auth, async (req, res) => {
  try {
    const project = await Project.findById(req.params.id)
      .populate('owner', 'name email')
      .populate('members', 'name email')
      .populate('invites.invitedBy', 'name email');

    if (!project) return res.status(404).json({ message: 'Project not found' });

    const userId = req.user.id || req.user._id;
    const isMember = project.members.some(m => String(m._id || m) === String(userId));

    // allow access only if owner or member
    if (String(project.owner._id || project.owner) !== String(userId) && !isMember) {
      return res.status(403).json({ message: 'Not authorized to view this project' });
    }

    res.json(project);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Failed to fetch project' });
  }
});

module.exports = router;