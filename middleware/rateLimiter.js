const rateLimit = require('express-rate-limit');

// Builds a limiter that answers with the API's uniform error payload.
function limiter(windowMinutes, max, message) {
  return rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message, errors: [] },
  });
}

// Brute-force protection for login: 10 attempts / IP / 15 min.
const loginLimiter = limiter(15, 10, 'Too many login attempts. Please try again in 15 minutes.');

// Stops mass account creation: 20 sign-ups / IP / hour.
const registerLimiter = limiter(60, 20, 'Too many accounts created from this IP. Try again later.');

// Guards the Gemini quota: 20 generations / IP / 15 min.
const aiLimiter = limiter(15, 20, 'Too many AI requests. Please slow down.');

// GitHub API has its own limits; keep exports modest: 10 / IP / 15 min.
const exportLimiter = limiter(15, 10, 'Too many exports. Please wait a few minutes.');

module.exports = { loginLimiter, registerLimiter, aiLimiter, exportLimiter };
