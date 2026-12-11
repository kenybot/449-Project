const express = require('express');
const { generateArchitecture } = require('../services/geminiService');
const { authMiddleware } = require('../middleware/auth');
const { aiLimiter } = require('../middleware/rateLimiter');
const { handleValidation, generateRules } = require('../middleware/validate');

const router = express.Router();

// POST /api/architect/generate  (protected + rate-limited)
// Body: { description: string, genre?: string }
// Uses the Google Gemini API to turn a game idea into a design node tree.
router.post(
  '/generate',
  aiLimiter,
  authMiddleware,
  generateRules,
  handleValidation,
  async (req, res, next) => {
    try {
      const { description, genre } = req.body;
      const architecture = await generateArchitecture(description, genre);
      res.json({ success: true, architecture });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
