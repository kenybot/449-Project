const { generateArchitecture } = require('../services/geminiService');
const { searchGames } = require('../services/rawgService');

function referenceQuery(description, genre) {
  if (genre && genre !== 'General') return genre;
  return description.split(/\s+/).slice(0, 3).join(' ');
}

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
