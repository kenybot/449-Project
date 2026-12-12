const Project = require('../models/Project');
const httpError = require('../utils/httpError');

const OWNER_FIELDS = 'name role';

function canModify(user, project) {
  if (user.role === 'admin') return true;
  if (!project.owner) return false; // unowned/legacy projects: admin only
  const ownerId = project.owner._id || project.owner;
  return ownerId.toString() === user._id.toString();
}

async function findProjectOr404(id) {
  const project = await Project.findById(id).populate('owner', OWNER_FIELDS);
  if (!project) throw httpError(404, 'Project not found');
  return project;
}

async function listProjects(req, res, next) {
  try {
    const filter = {};
    if (req.query.mine === 'true') {
      if (!req.user) return next(httpError(401, 'Log in to filter by your projects'));
      filter.owner = req.user._id;
    }
    const projects = await Project.find(filter)
      .sort({ createdAt: -1 })
      .populate('owner', OWNER_FIELDS);
    res.json({ success: true, count: projects.length, projects });
  } catch (err) {
    next(err);
  }
}

async function getProject(req, res, next) {
  try {
    const project = await findProjectOr404(req.params.id);
    res.json({ success: true, project });
  } catch (err) {
    next(err);
  }
}

async function createProject(req, res, next) {
  try {
    const { title, genre, description, nodes } = req.body;

    const created = await Project.create({
      title,
      genre: genre || 'General',
      description,
      nodes,
      owner: req.user._id,
    });
    const project = await created.populate('owner', OWNER_FIELDS);

    const io = req.app.get('io');
    if (io) io.emit('project_created', project);

    res.status(201).json({ success: true, message: 'Project created', project });
  } catch (err) {
    next(err);
  }
}

async function updateProject(req, res, next) {
  try {
    const project = await findProjectOr404(req.params.id);
    if (!canModify(req.user, project)) {
      return next(httpError(403, 'You can only edit your own projects'));
    }

    const { title, genre, description, nodes } = req.body;
    if (title !== undefined) project.title = title;
    if (genre !== undefined) project.genre = genre;
    if (description !== undefined) project.description = description;
    if (nodes !== undefined) project.nodes = nodes;

    await project.save();

    const io = req.app.get('io');
    if (io) io.emit('project_updated', project);

    res.json({ success: true, message: 'Project updated', project });
  } catch (err) {
    next(err);
  }
}

async function deleteProject(req, res, next) {
  try {
    const project = await findProjectOr404(req.params.id);
    if (!canModify(req.user, project)) {
      return next(httpError(403, 'You can only delete your own projects'));
    }

    await project.deleteOne();

    const io = req.app.get('io');
    if (io) io.emit('project_deleted', { id: req.params.id });

    res.json({ success: true, message: 'Project deleted', id: req.params.id });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  canModify,
  findProjectOr404,
  listProjects,
  getProject,
  createProject,
  updateProject,
  deleteProject,
};
