const { exportToGitHub } = require('../services/githubService');
const { findProjectOr404 } = require('./projectController');

// POST /api/export/github  (admin only)
// Body: { repo: string, projectId?: string, nodes?: Array }
// Pushes generated starter files to GitHub via the GitHub REST API.
// Admin-only because it uses the server's own GitHub token: regular users
// must not be able to create repos in that account.
async function exportGithub(req, res, next) {
  try {
    const { repo } = req.body;
    let { nodes } = req.body;
    let project = null;

    // Prefer exporting a saved project (the source of truth).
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
