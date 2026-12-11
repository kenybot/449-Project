const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { authMiddleware, requireAdmin } = require('../middleware/auth');
const { loginLimiter } = require('../middleware/rateLimiter');
const {
  handleValidation,
  registerRules,
  loginRules,
} = require('../middleware/validate');

const router = express.Router();

// Helper to sign a token for a user.
function signToken(user) {
  return jwt.sign(
    { id: user._id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  );
}

// POST /api/auth/register
router.post('/register', registerRules, handleValidation, async (req, res, next) => {
  try {
    const { name, email, password } = req.body;

    // Make sure the email isn't already taken.
    const existing = await User.findOne({ email });
    if (existing) {
      return res.status(409).json({
        success: false,
        message: 'Email already registered',
        errors: [{ field: 'email', message: 'email already in use' }],
      });
    }

    // Hash the password before saving.
    const hashed = await bcrypt.hash(password, 10);

    const user = await User.create({ name, email, password: hashed });
    const token = signToken(user);

    res.status(201).json({
      success: true,
      message: 'User registered',
      token,
      user: { id: user._id, name: user.name, email: user.email, role: user.role },
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/login  (rate-limited to prevent brute force)
router.post('/login', loginLimiter, loginRules, handleValidation, async (req, res, next) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(401).json({ success: false, message: 'Invalid credentials', errors: [] });
    }

    const match = await bcrypt.compare(password, user.password);
    if (!match) {
      return res.status(401).json({ success: false, message: 'Invalid credentials', errors: [] });
    }

    const token = signToken(user);

    res.json({
      success: true,
      message: 'Login successful',
      token,
      user: { id: user._id, name: user.name, email: user.email, role: user.role },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/auth/me  (protected) - returns the logged-in user
router.get('/me', authMiddleware, (req, res) => {
  res.json({ success: true, user: req.user });
});

// GET /api/auth/admin  (admin only) - example of a role-restricted route
router.get('/admin', authMiddleware, requireAdmin, (req, res) => {
  res.json({ success: true, message: `Welcome admin ${req.user.name}` });
});

module.exports = router;
