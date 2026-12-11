// Centralized error handling for the whole API.
// Produces a uniform payload: { success: false, message, errors: [] }

// 404 handler - runs when no route matched.
function notFound(req, res, next) {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
    errors: [],
  });
}

// Main error handler. Must be registered LAST (after all routes).
// Normalizes common Mongoose / JWT errors into clear responses.
function errorHandler(err, req, res, next) {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal Server Error';
  let errors = Array.isArray(err.errors) ? err.errors : [];

  // Malformed JSON body.
  if (err.type === 'entity.parse.failed') {
    statusCode = 400;
    message = 'Malformed JSON in request body';
  }
  if (err.type === 'entity.too.large') {
    statusCode = 413;
    message = 'Request body too large';
  }

  // Bad ObjectId (e.g. /api/projects/notanid)
  if (err.name === 'CastError') {
    statusCode = 400;
    message = `Invalid value for "${err.path}": ${err.value}`;
  }

  // Mongoose schema validation failed - collect each field error.
  if (err.name === 'ValidationError') {
    statusCode = 400;
    message = 'Validation failed';
    errors = Object.values(err.errors).map((e) => ({
      field: e.path,
      message: e.message,
    }));
  }

  // Duplicate unique key (e.g. email already registered).
  if (err.code === 11000) {
    statusCode = 409;
    const field = Object.keys(err.keyValue || {})[0] || 'field';
    message = `Duplicate value for "${field}"`;
    errors = [{ field, message: `${field} already exists` }];
  }

  // JWT problems.
  if (err.name === 'JsonWebTokenError') {
    statusCode = 401;
    message = 'Invalid token';
  }
  if (err.name === 'TokenExpiredError') {
    statusCode = 401;
    message = 'Token expired';
  }

  // Errors from external APIs (e.g. Octokit) carry a numeric .status.
  if (!err.statusCode && typeof err.status === 'number' && err.status >= 400 && err.status < 600) {
    statusCode = err.status === 401 ? 502 : err.status; // a bad server-side token is our fault, not the client's
  }

  // Log server errors for debugging, and don't leak internals in production.
  if (statusCode >= 500) {
    console.error(`[error] ${req.method} ${req.originalUrl}:`, err.message);
    if (process.env.NODE_ENV === 'production' && !err.statusCode) {
      message = 'Internal Server Error';
    }
  }

  res.status(statusCode).json({ success: false, message, errors });
}

module.exports = { notFound, errorHandler };
