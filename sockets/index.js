const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/User');
const Project = require('../models/Project');
const { canView } = require('../utils/projectAccess');

function roomFor(projectId) {
  return `project_${projectId}`;
}

async function viewersOf(io, projectId) {
  const sockets = await io.in(roomFor(projectId)).fetchSockets();
  const seen = new Map();
  sockets.forEach((s) => seen.set(String(s.data.user.id), s.data.user));
  return [...seen.values()];
}

async function broadcastViewers(io, projectId) {
  if (!projectId) return;
  io.to(roomFor(projectId)).emit('project_viewers', {
    projectId,
    viewers: await viewersOf(io, projectId),
  });
}

function initSockets(io) {
  // Reject connections without a valid JWT (sent as socket auth.token).
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth && socket.handshake.auth.token;
      if (!token) return next(new Error('Authentication required'));
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id);
      if (!user) return next(new Error('User not found'));
      socket.data.user = { id: String(user._id), name: user.name, role: user.role };
      next();
    } catch (err) {
      next(new Error('Invalid or expired token'));
    }
  });

  io.on('connection', (socket) => {
    const { user } = socket.data;
    console.log(`[socket] ${user.name} connected (${socket.id})`);

    socket.join(`user_${user.id}`);
    if (user.role === 'admin') socket.join('admins');

    socket.on('join_project', async (projectId) => {
      if (!mongoose.isValidObjectId(projectId)) return;
      const previous = socket.data.projectId;
      if (previous === projectId) return;

      // only join rooms for projects this user is allowed to see
      const project = await Project.findById(projectId).select('owner visibility');
      if (!project || !canView({ _id: user.id, role: user.role }, project)) return;

      if (previous) socket.leave(roomFor(previous));
      socket.data.projectId = projectId;
      socket.join(roomFor(projectId));

      await broadcastViewers(io, previous);
      await broadcastViewers(io, projectId);
    });

    socket.on('leave_project', async () => {
      const previous = socket.data.projectId;
      if (!previous) return;
      socket.leave(roomFor(previous));
      socket.data.projectId = null;
      await broadcastViewers(io, previous);
    });

    socket.on('disconnect', async () => {
      console.log(`[socket] ${user.name} disconnected (${socket.id})`);
      await broadcastViewers(io, socket.data.projectId);
    });
  });
}

module.exports = { initSockets };
