const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
  service: 'gmail', // or your email service
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASSWORD, // use app-specific password for Gmail
  },
});

const sendDeadlineReminder = async (userEmail, taskTitle, daysRemaining, projectName) => {
  try {
    const subject = `Reminder: "${taskTitle}" deadline in ${daysRemaining} day${daysRemaining > 1 ? 's' : ''}`;
    const html = `
      <h2>Task Deadline Reminder</h2>
      <p>Hi,</p>
      <p>Your task <strong>"${taskTitle}"</strong> in project <strong>"${projectName}"</strong> is due in <strong>${daysRemaining} day${daysRemaining > 1 ? 's' : ''}</strong>.</p>
      <p>Please complete it as soon as possible.</p>
      <br/>
      <p>Best regards,<br/>Productivity Manager Team</p>
    `;

    await transporter.sendMail({
      from: process.env.EMAIL_USER,
      to: userEmail,
      subject,
      html,
    });

    console.log(`Deadline reminder sent to ${userEmail} for task "${taskTitle}"`);
  } catch (err) {
    console.error('Failed to send deadline reminder email:', err);
  }
};

module.exports = { sendDeadlineReminder };