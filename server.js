require('dotenv').config();

const path = require('path');
const http = require('http');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const mongoose = require('mongoose');
const { Server } = require('socket.io');

const Project = require('./models/Project');
const projectRoutes = require('./routes/projectRoutes');
const gameRoutes = require('./routes/gameRoutes');
const authRoutes = require('./routes/authRoutes');
const architectRoutes = require('./routes/architectRoutes');
const exportRoutes = require('./routes/exportRoutes');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const app = express();
const PORT = process.env.PORT || 5000;
const MONGODB_URI =
  process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/game_architect';

// Security + parsing middleware.
// helmet sets safe HTTP headers; we relax its CSP so the simple inline
// frontend we serve from /public can load its own scripts/styles.
app.use(
  helmet({
    contentSecurityPolicy: false,
  })
);
app.use(cors());
app.use(express.json());

// Serve the static frontend from /public.
app.use(express.static(path.join(__dirname, 'public')));

// Wrap Express in an HTTP server so Socket.IO can share the same port.
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

// Make io available to routes via req.app.get('io') for broadcasting.
app.set('io', io);

// Real-time: clients join a room per project and get live updates.
io.on('connection', (socket) => {
  console.log('[socket] client connected:', socket.id);

  socket.on('join_project', (projectId) => {
    socket.join(`project_${projectId}`);
    console.log(`[socket] ${socket.id} joined project_${projectId}`);
  });

  // A client pushed a node change; relay it to others in the same room.
  socket.on('node_updated', ({ projectId, node }) => {
    socket.to(`project_${projectId}`).emit('node_updated', node);
  });

  socket.on('disconnect', () => {
    console.log('[socket] client disconnected:', socket.id);
  });
});

// Health/info route (JSON).
app.get('/api', (req, res) => {
  res.json({ success: true, message: 'Game Architect API is running' });
});

// API routes
app.use('/api/projects', projectRoutes);
app.use('/api/games', gameRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/architect', architectRoutes);
app.use('/api/export', exportRoutes);

// 404 + centralized error handler (must be last).
app.use('/api', notFound);
app.use(errorHandler);

// Insert a sample project if the collection is empty, so there's data to
// show right away.
async function seedProjects() {
  const count = await Project.countDocuments();
  if (count === 0) {
    await Project.create({
      title: 'Project Apothecary',
      genre: 'Survival RPG',
      description: 'A survival game about brewing potions and managing supplies.',
      nodes: [
        { id: 'node1', type: 'Class', label: 'InventoryManager' },
        { id: 'node2', type: 'Class', label: 'ItemContainer' },
      ],
    });
    console.log('Seeded sample project: Project Apothecary');
  } else {
    console.log(`Found ${count} existing project(s), skipping seed.`);
  }
}

// Connect to MongoDB, seed, then start the server.
async function start() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('Connected to MongoDB');

    await seedProjects();

    server.listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('Failed to start server:', err.message);
    process.exit(1);
  }
}

start();
