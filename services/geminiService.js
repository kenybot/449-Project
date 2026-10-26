// geminiService.js
// Placeholder for the AI logic. Later this will call the Google Gemini API
// to turn a plain-English game idea into a structured list of design nodes
// (classes, components, state machines, etc.).

/**
 * Turn a game description into architecture nodes.
 * For now this just returns a hard-coded sample so the rest of the app
 * has something to work with. Real Gemini calls go here later.
 *
 * @param {string} description - the user's game idea
 * @param {string} genre - optional genre hint
 * @returns {Promise<object>}
 */
async function generateArchitecture(description, genre = 'General') {
  // TODO: call the Gemini API with a JSON-schema prompt and parse the result.
  return {
    title: 'Sample Architecture',
    genre,
    summary: `Placeholder design for: ${description}`,
    nodes: [
      { id: 'player', type: 'Class', label: 'Player' },
      { id: 'inventory', type: 'Class', label: 'InventoryManager' },
    ],
  };
}

module.exports = { generateArchitecture };
