const { validationResult, body } = require('express-validator');

// Runs after a set of express-validator rules. If any failed, returns a
// uniform 400 payload; otherwise passes to the controller.
function handleValidation(req, res, next) {
  const result = validationResult(req);
  if (result.isEmpty()) return next();

  return res.status(400).json({
    success: false,
    message: 'Validation failed',
    errors: result.array().map((e) => ({ field: e.path, message: e.msg })),
  });
}

// ---- Reusable rule sets ----

const registerRules = [
  body('name').trim().notEmpty().withMessage('Name is required'),
  body('email').trim().isEmail().withMessage('A valid email is required').normalizeEmail(),
  body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters'),
];

const loginRules = [
  body('email').trim().isEmail().withMessage('A valid email is required').normalizeEmail(),
  body('password').notEmpty().withMessage('Password is required'),
];

const createProjectRules = [
  body('title').trim().notEmpty().withMessage('Title is required'),
  body('genre').optional().trim(),
  body('description').optional().trim(),
  body('nodes').optional().isArray().withMessage('nodes must be an array'),
];

const generateRules = [
  body('description')
    .trim()
    .notEmpty()
    .withMessage('A game description is required')
    .isLength({ min: 5 })
    .withMessage('Description must be at least 5 characters'),
  body('genre').optional().trim(),
];

module.exports = {
  handleValidation,
  registerRules,
  loginRules,
  createProjectRules,
  generateRules,
};
