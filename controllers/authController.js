const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const httpError = require('../utils/httpError');

// Sign a JWT carrying the user id and role (7-day expiry).
function signToken(user) {
  return jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
}

function publicUser(user) {
  return { id: user._id, name: user.name, email: user.email, role: user.role };
}

// POST /api/auth/register
// New accounts always get the "user" role; only an admin can promote.
async function register(req, res, next) {
  try {
    const { name, email, password } = req.body;

    const existing = await User.findOne({ email });
    if (existing) {
      return next(
        httpError(409, 'Email already registered', [{ field: 'email', message: 'email already in use' }])
      );
    }

    const hashed = await bcrypt.hash(password, 10);
    const user = await User.create({ name, email, password: hashed, role: 'user' });

    res.status(201).json({
      success: true,
      message: 'User registered',
      token: signToken(user),
      user: publicUser(user),
    });
  } catch (err) {
    next(err);
  }
}

// POST /api/auth/login
async function login(req, res, next) {
  try {
    const { email, password } = req.body;

    // password has select:false on the schema, so ask for it explicitly.
    const user = await User.findOne({ email }).select('+password');
    const match = user ? await bcrypt.compare(password, user.password) : false;
    if (!match) {
      return next(httpError(401, 'Invalid credentials'));
    }

    res.json({
      success: true,
      message: 'Login successful',
      token: signToken(user),
      user: publicUser(user),
    });
  } catch (err) {
    next(err);
  }
}

// GET /api/auth/me
function me(req, res) {
  res.json({ success: true, user: publicUser(req.user) });
}

module.exports = { register, login, me, signToken };
