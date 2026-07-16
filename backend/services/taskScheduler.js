const schedule = require('node-schedule');
const Task = require('../models/Task');
const Project = require('../models/Project');
const User = require('../models/User');
const { sendDeadlineReminder } = require('./emailService');

// Map to track which tasks we've already sent reminders for (to avoid duplicates)
const remindersSent = new Map(); // key: `${taskId}_${daysRemaining}`

const getDaysRemaining = (dueDate) => {
  const now = new Date();
  const due = new Date(dueDate);
  const utc1 = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const utc2 = Date.UTC(due.getFullYear(), due.getMonth(), due.getDate());
  const msPerDay = 1000 * 60 * 60 * 24;
  return Math.ceil((utc2 - utc1) / msPerDay);
};

const checkAndSendReminders = async () => {
  try {
    const tasks = await Task.find({ status: { $ne: 'completed' }, dueDate: { $exists: true, $ne: null } })
      .populate('assignedTo', 'name email')
      .populate('projectId', 'name');

    for (const task of tasks) {
      if (!task.assignedTo?.email || !task.projectId?.name) continue;

      const daysRemaining = getDaysRemaining(task.dueDate);

      // Check if reminder should be sent (1, 3, or 7 days before)
      const shouldRemind = [1, 3, 7].includes(daysRemaining);

      if (shouldRemind) {
        const reminderKey = `${task._id}_${daysRemaining}`;
        
        // Only send if we haven't sent this reminder before
        if (!remindersSent.has(reminderKey)) {
          await sendDeadlineReminder(
            task.assignedTo.email,
            task.title,
            daysRemaining,
            task.projectId.name
          );
          remindersSent.set(reminderKey, true);
          
          // Clean up old reminders from completed tasks (optional)
          if (daysRemaining < -7) {
            const oldKey = `${task._id}`;
            for (const [key] of remindersSent.entries()) {
              if (key.startsWith(oldKey)) {
                remindersSent.delete(key);
              }
            }
          }
        }
      }
    }
  } catch (err) {
    console.error('Error in checkAndSendReminders:', err);
  }
};

// Run every day at 9 AM
const startTaskScheduler = () => {
  schedule.scheduleJob('0 9 * * *', () => {
    console.log('Running task deadline reminder scheduler...');
    checkAndSendReminders();
  });
  console.log('Task deadline reminder scheduler started (runs daily at 9 AM)');
};

module.exports = { startTaskScheduler };