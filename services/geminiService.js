// geminiService.js
// Calls the Google Gemini API (via the unified @google/genai SDK) to turn a
// plain-English game idea into a structured list of design nodes (classes,
// components, state machines, etc.). Falls back to sample data if no API key
// is set or the call fails, so the endpoint still responds for demos.

const { GoogleGenAI } = require('@google/genai');

// A simple, safe fallback so the route never hard-fails during a demo.
function fallbackArchitecture(description, genre) {
  return {
    title: 'Sample Architecture (offline fallback)',
    genre,
    summary: `Placeholder design for: ${description}`,
    nodes: [
      { id: 'game_manager', type: 'Class', label: 'GameManager' },
      { id: 'player', type: 'Class', label: 'PlayerController' },
      { id: 'inventory', type: 'Class', label: 'InventoryManager' },
    ],
    fallback: true,
  };
}

/**
 * Turn a game description into a structured architecture using Gemini.
 *
 * @param {string} description - the user's game idea
 * @param {string} genre - optional genre hint
 * @returns {Promise<object>}
 */
async function generateArchitecture(description, genre = 'General') {
  const apiKey = process.env.GEMINI_API_KEY;

  // No key configured -> return the fallback instead of crashing.
  if (!apiKey) {
    console.log('[gemini] GEMINI_API_KEY not set, using fallback data.');
    return fallbackArchitecture(description, genre);
  }

  try {
    const ai = new GoogleGenAI({ apiKey });

    const prompt = `You are a senior game systems architect.
Turn the following game idea into a structured system design.
Respond ONLY with JSON in this exact shape:
{
  "title": string,
  "genre": string,
  "summary": string,
  "nodes": [
    { "id": string, "type": "Class|Component|StateMachine", "label": string }
  ]
}

Game idea: ${description}
Genre: ${genre}`;

    const result = await ai.models.generateContent({
      model: process.env.GEMINI_MODEL || 'gemini-3.6-flash',
      contents: prompt,
      // Ask the model to reply with JSON only, so we can parse it directly.
      config: { responseMimeType: 'application/json' },
    });

    const text = result.text;
    const parsed = JSON.parse(text);
    if (!parsed.genre) parsed.genre = genre;
    return parsed;
  } catch (err) {
    console.log('[gemini] generation failed, using fallback:', err.message);
    return fallbackArchitecture(description, genre);
  }
}

module.exports = { generateArchitecture };
