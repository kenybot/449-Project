const express = require('express');
const { handleValidation, gameSearchRules } = require('../middleware/validate');
const { getReferenceGames } = require('../controllers/gameController');

const router = express.Router();

// GET /api/games/reference?search=survival&limit=3  (public, RAWG)
router.get('/reference', gameSearchRules, handleValidation, getReferenceGames);

module.exports = router;
