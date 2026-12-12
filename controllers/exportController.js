const { exportToGitHub } = require('../services/githubService');
const { findProjectOr404 } = require('./projectController');

async function exportGithub(req, res, next) {
  try {
    const { repo } = req.body;
    let { nodes } = req.body;
    let project = null;

    if (req.body.projectId) {
      project = await findProjectOr404(req.body.projectId);
      nodes = project.nodes;
    }

    const result = await exportToGitHub({ repo, nodes, project });
    res.json(result);
  } catch (err) {
    next(err);
  }
}

module.exports = { exportGithub };
