const { GoogleGenAI } = require('@google/genai');

function fallbackArchitecture(description, genre) {
  return {
    title: 'Sample Architecture (offline fallback)',
    genre,
    summary: `Placeholder design for: ${description}`,
    nodes: [
      { id: 'game_manager', type: 'Class', label: 'GameManager', connections: ['player', 'inventory'] },
      { id: 'player', type: 'Class', label: 'PlayerController', connections: ['player_state'] },
      { id: 'player_state', type: 'StateMachine', label: 'PlayerStateMachine', connections: [] },
      { id: 'inventory', type: 'Component', label: 'InventoryComponent', connections: [] },
    ],
    fallback: true,
  };
}

async function generateArchitecture(description, genre = 'General', referenceGames = []) {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    console.log('[gemini] GEMINI_API_KEY not set, using fallback data.');
    return fallbackArchitecture(description, genre);
  }

  try {
    const ai = new GoogleGenAI({ apiKey });

    const references = referenceGames.length
      ? `\nSimilar existing games (borrow proven systems where they fit): ${referenceGames
          .map((g) => `${g.name} (${(g.genres || []).join(', ')})`)
          .join('; ')}`
      : '';

    const prompt = `You are a senior game systems architect.
Turn the following game idea into a structured system design that can be drawn
as a node graph. Respond ONLY with JSON in this exact shape:
{
  "title": string,
  "genre": string,
  "summary": string,
  "nodes": [
    {
      "id": string,                       // short unique id, e.g. "player_controller"
      "type": "Class|Component|StateMachine",
      "label": string,                    // PascalCase name
      "connections": [string]             // ids of other nodes this one depends on or talks to
    }
  ]
}

Rules:
- Create 6-10 nodes.
- Every id in "connections" MUST match an "id" of another node.
- Use connections to show real relationships (a Class owns its Components,
  a Controller drives its StateMachine, managers coordinate subsystems).

Game idea: ${description}
Genre: ${genre}${references}`;

    const result = await ai.models.generateContent({
      model: process.env.GEMINI_MODEL || 'gemini-3.6-flash',
      contents: prompt,
      config: { responseMimeType: 'application/json' },
    });

    const text = result.text;
    const parsed = JSON.parse(text);
    if (!parsed.genre) parsed.genre = genre;

    if (!Array.isArray(parsed.nodes) || parsed.nodes.length === 0) {
      throw new Error('Model returned no nodes');
    }
    // model output isn't trusted: clamp types and sizes so it passes save validation
    const TYPES = ['Class', 'Component', 'StateMachine'];
    parsed.nodes = parsed.nodes.slice(0, 50).map((n, i) => ({
      id: String(n.id || `node_${i + 1}`).slice(0, 80),
      type: TYPES.includes(n.type) ? n.type : 'Class',
      label: String(n.label || n.id || `Node${i + 1}`).slice(0, 80),
      connections: n.connections,
    }));
    if (Array.isArray(parsed.nodes)) {
      // drop edges that point at nodes that don't exist
      const ids = new Set(parsed.nodes.map((n) => n.id));
      parsed.nodes.forEach((n) => {
        n.connections = Array.isArray(n.connections)
          ? n.connections.filter((c) => ids.has(c) && c !== n.id)
          : [];
      });
    }
    return parsed;
  } catch (err) {
    console.log('[gemini] generation failed, using fallback:', err.message);
    return fallbackArchitecture(description, genre);
  }
}

module.exports = { generateArchitecture };
