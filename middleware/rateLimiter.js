const rateLimit = require('express-rate-limit');

// Protects login against brute-force credential guessing.
// Max 10 attempts per IP per 15 minutes.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many login attempts. Please try again in 15 minutes.',
    errors: [],
  },
});

// Protects the AI endpoint to guard the Gemini API quota.
// Max 20 requests per IP per 15 minutes.
const aiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many AI requests. Please slow down.',
    errors: [],
  },
});

module.exports = { loginLimiter, aiLimiter };
