const express = require('express');
const { authMiddleware } = require('../middleware/auth');
const { loginLimiter, registerLimiter } = require('../middleware/rateLimiter');
const { handleValidation, registerRules, loginRules } = require('../middleware/validate');
const { register, login, me } = require('../controllers/authController');

const router = express.Router();

router.post('/register', registerLimiter, registerRules, handleValidation, register);
router.post('/login', loginLimiter, loginRules, handleValidation, login); // brute-force protected
router.get('/me', authMiddleware, me);

module.exports = router;
