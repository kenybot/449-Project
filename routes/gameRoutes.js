const express = require('express');
const { handleValidation, gameSearchRules } = require('../middleware/validate');
const { getReferenceGames } = require('../controllers/gameController');

const router = express.Router();

router.get('/reference', gameSearchRules, handleValidation, getReferenceGames);

module.exports = router;
