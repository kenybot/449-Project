const express = require('express');
const { generateArchitecture } = require('../services/geminiService');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();

// POST /api/architect/generate  (protected)
// Body: { description: string, genre?: string }
// Uses the Google Gemini API to turn a game idea into a design node tree.
router.post('/generate', authMiddleware, async (req, res) => {
  try {
    const { description, genre } = req.body;

    if (!description || description.trim().length < 5) {
      return res
        .status(400)
        .json({ message: 'A game description (5+ chars) is required' });
    }

    const architecture = await generateArchitecture(description, genre);
    res.json({ success: true, architecture });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

module.exports = router;
