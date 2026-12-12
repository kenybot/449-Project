const express = require('express');
const { authMiddleware, requireAdmin } = require('../middleware/auth');
const { exportLimiter } = require('../middleware/rateLimiter');
const { handleValidation, exportRules } = require('../middleware/validate');
const { exportGithub } = require('../controllers/exportController');

const router = express.Router();

router.post('/github', exportLimiter, authMiddleware, requireAdmin, exportRules, handleValidation, exportGithub);

module.exports = router;
