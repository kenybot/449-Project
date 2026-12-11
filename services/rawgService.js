// rawgService.js
// Wraps the public RAWG Video Games Database API. Used both by the
// /api/games/reference endpoint and by the AI architect, which feeds
// similar real games to Gemini as design references.
// Falls back to built-in sample data if no key is set or the call fails.

const axios = require('axios');

const MOCK_GAMES = [
  { id: 4161, slug: 'dont-starve', name: "Don't Starve", genres: ['Indie', 'Adventure'], rating: 4.14, released: '2013-04-23', image: null },
  { id: 10243, slug: 'project-zomboid', name: 'Project Zomboid', genres: ['Indie', 'Simulation', 'RPG'], rating: 4.07, released: '2013-11-08', image: null },
  { id: 9767, slug: 'hollow-knight', name: 'Hollow Knight', genres: ['Indie', 'Platformer'], rating: 4.41, released: '2017-02-23', image: null },
  { id: 3328, slug: 'the-witcher-3-wild-hunt', name: 'The Witcher 3: Wild Hunt', genres: ['Action', 'RPG'], rating: 4.65, released: '2015-05-18', image: null },
  { id: 22511, slug: 'stardew-valley', name: 'Stardew Valley', genres: ['Indie', 'Simulation', 'RPG'], rating: 4.4, released: '2016-02-26', image: null },
  { id: 3070, slug: 'slay-the-spire', name: 'Slay the Spire', genres: ['Strategy', 'Card', 'Indie'], rating: 4.3, released: '2019-01-23', image: null },
];

// Clamp a requested result count to 1..10.
function clampLimit(value, fallback = 3) {
  let limit = parseInt(value, 10) || fallback;
  if (limit < 1) limit = 1;
  if (limit > 10) limit = 10;
  return limit;
}

/**
 * Search RAWG for games matching a query.
 * @returns {Promise<{games: Array, fallback: boolean}>}
 */
async function searchGames(search = 'survival', limit = 3) {
  const size = clampLimit(limit);
  const apiKey = process.env.RAWG_API_KEY;

  try {
    if (!apiKey) throw new Error('RAWG_API_KEY not set');

    const response = await axios.get('https://api.rawg.io/api/games', {
      params: { key: apiKey, search, page_size: size },
      timeout: 8000,
    });

    const games = (response.data.results || []).map((g) => ({
      id: g.id,
      slug: g.slug,
      name: g.name,
      genres: (g.genres || []).map((genre) => genre.name),
      rating: g.rating,
      released: g.released,
      image: g.background_image || null,
    }));

    return { games, fallback: false };
  } catch (err) {
    console.log('[rawg] request failed, using mock data:', err.message);
    return { games: MOCK_GAMES.slice(0, size), fallback: true };
  }
}

module.exports = { searchGames, clampLimit };
