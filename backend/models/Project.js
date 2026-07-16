// models/Project.js
const mongoose = require('mongoose');
const Task = require('./Task');

const projectSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    description: { type: String },
    status: { type: String, enum: ['active', 'completed', 'paused'], default: 'active' },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    members: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],

    // NEW: Pending invites
    invites: [
      {
        email: { type: String, required: true }, // invitee email
        invitedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        status: { type: String, enum: ['pending', 'accepted', 'declined'], default: 'pending' },
        createdAt: { type: Date, default: Date.now }
      }
    ]
  },
  { timestamps: true }
);

projectSchema.post('findOneAndDelete', async function (doc) {
  if (doc) {
    try {
      await Task.deleteMany({ projectId: doc._id });
    } catch (err) {
      // optional: log error
      console.error('Error deleting tasks for project', doc._id, err);
    }
  }
});

module.exports = mongoose.model('Project', projectSchema);
