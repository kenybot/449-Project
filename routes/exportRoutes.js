const express = require('express');
const { exportToGitHub } = require('../services/githubService');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();

// POST /api/export/github  (protected)
// Body: { repo: string, nodes: Array }
// Pushes generated starter files to the user's GitHub via the GitHub REST API.
router.post('/github', authMiddleware, async (req, res) => {
  try {
    const { repo, nodes } = req.body;

    const result = await exportToGitHub({ repo, nodes });
    res.json(result);
  } catch (err) {
    // Service throws with a statusCode for known client errors.
    const status = err.statusCode || 500;
    res.status(status).json({ success: false, message: err.message });
  }
});

module.exports = router;
