const mongoose = require('mongoose');

const projectActivitySchema = new mongoose.Schema({
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
  type: {
    type: String,
    enum: ['task_created', 'task_updated', 'task_deleted', 'comment_added', 'comment_updated', 'comment_deleted','status_changed','invite_accepted'],
    required: true
  },
  actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  taskId: { type: mongoose.Schema.Types.ObjectId, ref: 'Task' },
  commentId: { type: mongoose.Schema.Types.ObjectId },
  details: { type: mongoose.Schema.Types.Mixed }, // store any extra info (title, summary, etc.)
}, { timestamps: true });

module.exports = mongoose.model('ProjectActivity', projectActivitySchema);