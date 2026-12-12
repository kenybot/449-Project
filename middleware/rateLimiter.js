const rateLimit = require('express-rate-limit');

function limiter(windowMinutes, max, message) {
  return rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message, errors: [] },
  });
}

const loginLimiter = limiter(15, 10, 'Too many login attempts. Please try again in 15 minutes.');

const registerLimiter = limiter(60, 20, 'Too many accounts created from this IP. Try again later.');

const aiLimiter = limiter(15, 20, 'Too many AI requests. Please slow down.');

const exportLimiter = limiter(15, 10, 'Too many exports. Please wait a few minutes.');

module.exports = { loginLimiter, registerLimiter, aiLimiter, exportLimiter };
