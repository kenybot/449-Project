// Small helper for creating errors that carry an HTTP status code.
// Controllers call next(httpError(404, 'Project not found')) and the
// centralized error handler turns it into the uniform JSON payload.
function httpError(statusCode, message, errors = []) {
  const err = new Error(message);
  err.statusCode = statusCode;
  err.errors = errors;
  return err;
}

module.exports = httpError;
