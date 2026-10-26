const express = require('express');
const Project = require('../models/Project');

const router = express.Router();

// GET /api/projects - list all projects (used to verify the seed in Postman)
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

// POST /api/projects - create a new project
router.post('/', async (req, res) => {
  try {
    const { title, genre, description, nodes } = req.body;

    if (!title) {
      return res.status(400).json({ message: 'title is required' });
    }

    const project = await Project.create({ title, genre, description, nodes });
    res.status(201).json({ message: 'Project created', project });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

module.exports = router;
