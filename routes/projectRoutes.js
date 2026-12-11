const express = require('express');
const Project = require('../models/Project');
const { authMiddleware } = require('../middleware/auth');
const { handleValidation, createProjectRules } = require('../middleware/validate');

const router = express.Router();

// Helper: can this user modify this project?
// Admins can modify anything; regular users only their own projects.
function canModify(user, project) {
  if (user.role === 'admin') return true;
  // Unowned (seed) projects are editable by any logged-in user for demo purposes.
  if (!project.owner) return true;
  return project.owner.toString() === user._id.toString();
}

// ---------- READ ----------

// GET /api/projects - list all projects (public, used to verify the seed)
router.get('/', async (req, res) => {
  try {
    const projects = await Project.find().sort({ createdAt: -1 });
    res.json({ count: projects.length, projects });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// GET /api/projects/:id - fetch a single project
router.get('/:id', async (req, res) => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) {
      return res.status(404).json({ message: 'Project not found' });
    }
    res.json({ project });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// ---------- CREATE (protected) ----------

// POST /api/projects - create a new project (must be logged in)
router.post('/', authMiddleware, createProjectRules, handleValidation, async (req, res) => {
  try {
    const { title, genre, description, nodes } = req.body;

    const project = await Project.create({
      title,
      genre,
      description,
      nodes,
      owner: req.user._id, // tie the project to the logged-in user
    });

    // Broadcast the new project to anyone watching in real time.
    const io = req.app.get('io');
    if (io) io.emit('project_created', project);

    res.status(201).json({ message: 'Project created', project });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// ---------- UPDATE (protected + ownership) ----------

// PUT /api/projects/:id - update a project you own (or any, if admin)
router.put('/:id', authMiddleware, async (req, res) => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) {
      return res.status(404).json({ message: 'Project not found' });
    }

    if (!canModify(req.user, project)) {
      return res.status(403).json({ message: 'You can only edit your own projects' });
    }

    const { title, genre, description, nodes } = req.body;
    if (title !== undefined) project.title = title;
    if (genre !== undefined) project.genre = genre;
    if (description !== undefined) project.description = description;
    if (nodes !== undefined) project.nodes = nodes;

    await project.save();

    // Real-time: tell the project's room its nodes/content changed.
    const io = req.app.get('io');
    if (io) io.to(`project_${project._id}`).emit('project_updated', project);

    res.json({ message: 'Project updated', project });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// ---------- DELETE (protected + ownership) ----------

// DELETE /api/projects/:id - delete a project you own (or any, if admin)
router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) {
      return res.status(404).json({ message: 'Project not found' });
    }

    if (!canModify(req.user, project)) {
      return res.status(403).json({ message: 'You can only delete your own projects' });
    }

    await project.deleteOne();

    const io = req.app.get('io');
    if (io) io.emit('project_deleted', { id: req.params.id });

    res.json({ message: 'Project deleted', id: req.params.id });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

module.exports = router;
