const { generateArchitecture } = require('../services/geminiService');
const { searchGames } = require('../services/rawgService');

// Pick a RAWG search term: the genre if it's specific, otherwise the
// first few words of the idea.
function referenceQuery(description, genre) {
  if (genre && genre !== 'General') return genre;
  return description.split(/\s+/).slice(0, 3).join(' ');
}

// POST /api/architect/generate  (logged in + rate limited)
// Body: { description: string, genre?: string }
// 1. RAWG (public API) finds real games similar to the idea.
// 2. Gemini (protected API) designs the architecture, using those games
//    as references.
async function generate(req, res, next) {
  try {
    const { description } = req.body;
    const genre = req.body.genre || 'General';

    const { games: referenceGames } = await searchGames(referenceQuery(description, genre), 3);
    const architecture = await generateArchitecture(description, genre, referenceGames);
    architecture.referenceGames = referenceGames;

    res.json({ success: true, architecture });
  } catch (err) {
    next(err);
  }
}

module.exports = { generate };
