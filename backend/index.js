const express = require('express');
const mongoose = require('mongoose');
const dotenv = require('dotenv');
const cors = require('cors');
const http = require('http');

const authRoutes = require('./routes/Auth');
const projectRoutes = require('./routes/Projects');
const taskRoutes = require('./routes/Tasks');
const notificationRoutes = require('./routes/Notifications');
const socket = require('./socket'); // Import the socket module
const { startTaskScheduler } = require('./services/taskScheduler');

dotenv.config();

const app = express();
const server = http.createServer(app);

// Initialize Socket.IO using the socket module
const io = socket.init(server);

// Middleware
app.use(cors());
app.use(express.json());
app.use('/uploads', express.static('uploads')); // serve uploaded files

// Connect to MongoDB
mongoose.connect(process.env.MONGO_URI, {
  useNewUrlParser: true,
  useUnifiedTopology: true
}).then(() => console.log('MongoDB connected'))
  .catch(err => console.error(err));

// Socket.IO connection logic
io.on('connection', (socket) => {
  console.log('A user connected');

  socket.on('joinProject', (projectId) => {
    socket.join(projectId);
    console.log(`User joined project ${projectId}`);
  });

  socket.on('taskUpdated', (data) => {
    io.to(data.projectId).emit('taskUpdated', data);
  });
  socket.on('register', (userIdOrEmail) => {
    console.log("Okay I am registering this guy...",userIdOrEmail);
        const room = String(userIdOrEmail).includes('@') ? `user_email_${userIdOrEmail}` : `user_${userIdOrEmail}`;
        socket.join(room);
  });

  socket.on('disconnect', () => {
    console.log('A user disconnected');
  });
});

// Routes
app.get('/', (req, res) => {
  console.log("Hello Chutiye");
  res.send('Task Manager API is running');
});
app.use('/api/auth', authRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/notifications',notificationRoutes);


// Start server
const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

// startTaskScheduler();
