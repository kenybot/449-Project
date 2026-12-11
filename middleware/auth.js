const jwt = require('jsonwebtoken');
const User = require('../models/User');
const httpError = require('../utils/httpError');

// Checks for an "Authorization: Bearer <token>" header, verifies the
// token, and attaches the matching user (fresh from the DB, so role
// changes take effect immediately) to req.user.
async function authMiddleware(req, res, next) {
  try {
    const header = req.headers.authorization;

    if (!header || !header.startsWith('Bearer ')) {
      return next(httpError(401, 'No token provided'));
    }

    const token = header.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Look up the user and drop the password field from the result.
    const user = await User.findById(decoded.id).select('-password');
    if (!user) {
      return next(httpError(401, 'User not found'));
    }

    req.user = user;
    next();
  } catch (err) {
    next(httpError(401, 'Invalid or expired token'));
  }
}

// Like authMiddleware, but never blocks: attaches req.user when a valid
// token is present, otherwise continues as an anonymous request.
async function optionalAuth(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return next();
  try {
    const decoded = jwt.verify(header.split(' ')[1], process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select('-password');
    if (user) req.user = user;
  } catch (_) {
    // ignore bad tokens on public routes
  }
  next();
}

// Generic role guard: requireRole('admin'), requireRole('admin', 'user')...
// Use after authMiddleware.
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(httpError(403, `Requires role: ${roles.join(' or ')}`));
    }
    next();
  };
}

// Only lets admins through. Use after authMiddleware.
const requireAdmin = requireRole('admin');

module.exports = {
  authMiddleware,
  verifyToken: authMiddleware,
  optionalAuth,
  requireRole,
  requireAdmin,
};
