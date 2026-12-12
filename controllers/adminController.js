const mongoose = require('mongoose');
const User = require('../models/User');
const Project = require('../models/Project');
const httpError = require('../utils/httpError');

async function listUsers(req, res, next) {
  try {
    const [users, counts] = await Promise.all([
      User.find().sort({ createdAt: -1 }),
      Project.aggregate([{ $group: { _id: '$owner', count: { $sum: 1 } } }]),
    ]);
    const byOwner = Object.fromEntries(counts.map((c) => [String(c._id), c.count]));

    res.json({
      success: true,
      count: users.length,
      users: users.map((u) => ({
        id: u._id,
        name: u.name,
        email: u.email,
        role: u.role,
        createdAt: u.createdAt,
        projectCount: byOwner[String(u._id)] || 0,
      })),
    });
  } catch (err) {
    next(err);
  }
}

async function updateRole(req, res, next) {
  try {
    if (req.params.id === String(req.user._id)) {
      return next(httpError(400, 'You cannot change your own role'));
    }
    const user = await User.findById(req.params.id);
    if (!user) return next(httpError(404, 'User not found'));

    user.role = req.body.role;
    await user.save();

    const io = req.app.get('io');
    if (io) {
      const room = io.in(`user_${user._id}`);
      if (user.role === 'admin') room.socketsJoin('admins');
      else room.socketsLeave('admins');
      room.fetchSockets().then((sockets) => sockets.forEach((s) => { s.data.user.role = user.role; }));
      io.to(`user_${user._id}`).emit('role_changed', { role: user.role });
    }

    res.json({
      success: true,
      message: `${user.name} is now ${user.role}`,
      user: { id: user._id, name: user.name, email: user.email, role: user.role },
    });
  } catch (err) {
    next(err);
  }
}

async function deleteUser(req, res, next) {
  try {
    if (req.params.id === String(req.user._id)) {
      return next(httpError(400, 'You cannot delete your own account'));
    }
    const user = await User.findById(req.params.id);
    if (!user) return next(httpError(404, 'User not found'));

    const { deletedCount } = await Project.deleteMany({ owner: user._id });
    await user.deleteOne();

    const io = req.app.get('io');
    if (io) {
      io.to(`user_${user._id}`).emit('account_deleted');
      if (deletedCount) io.emit('project_deleted', { owner: String(user._id) });
    }

    res.json({
      success: true,
      message: `Deleted ${user.name} and ${deletedCount} project(s)`,
      id: req.params.id,
      projectsDeleted: deletedCount,
    });
  } catch (err) {
    next(err);
  }
}

async function getStats(req, res, next) {
  try {
    const [users, admins, projects, byGenre] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ role: 'admin' }),
      Project.countDocuments(),
      Project.aggregate([
        { $group: { _id: '$genre', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 5 },
      ]),
    ]);

    const io = req.app.get('io');
    res.json({
      success: true,
      stats: {
        users,
        admins,
        projects,
        topGenres: byGenre.map((g) => ({ genre: g._id || 'General', count: g.count })),
        onlineSockets: io ? io.engine.clientsCount : 0,
        dbState: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
      },
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { listUsers, updateRole, deleteUser, getStats };
