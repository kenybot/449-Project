const express = require('express');
const { authMiddleware, requireAdmin } = require('../middleware/auth');
const { exportLimiter } = require('../middleware/rateLimiter');
const { handleValidation, exportRules } = require('../middleware/validate');
const { exportGithub } = require('../controllers/exportController');

const router = express.Router();

// POST /api/export/github  (admin only: uses the server's GitHub token)
router.post('/github', exportLimiter, authMiddleware, requireAdmin, exportRules, handleValidation, exportGithub);

module.exports = router;
