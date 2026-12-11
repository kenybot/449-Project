const { searchGames } = require('../services/rawgService');

// GET /api/games/reference?search=survival&limit=3
// Public RAWG lookup used by the "Similar games" panel.
async function getReferenceGames(req, res, next) {
  try {
    const search = req.query.search || 'survival';
    const { games, fallback } = await searchGames(search, req.query.limit || 3);
    res.json({ success: true, query: search, count: games.length, games, fallback });
  } catch (err) {
    next(err);
  }
}

module.exports = { getReferenceGames };
