const express = require('express');
const { authMiddleware } = require('../middleware/auth');
const { aiLimiter } = require('../middleware/rateLimiter');
const { handleValidation, generateRules } = require('../middleware/validate');
const { generate } = require('../controllers/architectController');

const router = express.Router();

router.post('/generate', aiLimiter, authMiddleware, generateRules, handleValidation, generate);

module.exports = router;
