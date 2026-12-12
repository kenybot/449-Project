const Project = require('../models/Project');
const httpError = require('../utils/httpError');
const { canView, canModify, visibleFilter, emitProject, emitDeleted, isPublic } = require('../utils/projectAccess');

const OWNER_FIELDS = 'name role';

async function findProjectOr404(id) {
  const project = await Project.findById(id).populate('owner', OWNER_FIELDS);
  if (!project) throw httpError(404, 'Project not found');
  return project;
}

async function listProjects(req, res, next) {
  try {
    const filter = visibleFilter(req.user);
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
    // 404 instead of 403 so private projects don't reveal that they exist
    if (!canView(req.user, project)) throw httpError(404, 'Project not found');
    res.json({ success: true, project });
  } catch (err) {
    next(err);
  }
}

async function createProject(req, res, next) {
  try {
    const { title, genre, description, nodes, visibility } = req.body;

    const created = await Project.create({
      title,
      genre: genre || 'General',
      description,
      nodes,
      visibility: visibility || 'private',
      owner: req.user._id,
    });
    const project = await created.populate('owner', OWNER_FIELDS);

    emitProject(req.app.get('io'), 'project_created', project);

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

    const { title, genre, description, nodes, visibility } = req.body;
    const wasPublic = isPublic(project);
    if (title !== undefined) project.title = title;
    if (genre !== undefined) project.genre = genre;
    if (description !== undefined) project.description = description;
    if (nodes !== undefined) project.nodes = nodes;
    if (visibility !== undefined) project.visibility = visibility;

    await project.save();

    emitProject(req.app.get('io'), 'project_updated', project, { wasPublic });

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

    emitDeleted(req.app.get('io'), project);

    res.json({ success: true, message: 'Project deleted', id: req.params.id });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  findProjectOr404,
  listProjects,
  getProject,
  createProject,
  updateProject,
  deleteProject,
};
