const { validationResult, body, param, query } = require('express-validator');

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

// ---- Shared pieces ----

const MAX_NODES = 50;
const NODE_TYPES = ['Class', 'Component', 'StateMachine'];

// :id must be a valid MongoDB ObjectId.
const idParamRules = [param('id').isMongoId().withMessage('Invalid id')];

// Shape check for an architecture "nodes" array.
function nodesRule(field, { required = false } = {}) {
  let chain = body(field);
  if (!required) chain = chain.optional();
  return [
    chain
      .isArray({ min: required ? 1 : 0, max: MAX_NODES })
      .withMessage(`${field} must be an array of ${required ? '1' : '0'}-${MAX_NODES} nodes`),
    body(`${field}.*.id`).optional().isString().trim().isLength({ min: 1, max: 80 })
      .withMessage('Each node needs a string id (max 80 chars)'),
    body(`${field}.*.label`).optional().isString().trim().isLength({ max: 80 })
      .withMessage('Node label must be at most 80 characters'),
    body(`${field}.*.type`).optional().isIn(NODE_TYPES)
      .withMessage(`Node type must be one of: ${NODE_TYPES.join(', ')}`),
    body(`${field}.*.connections`).optional().isArray({ max: MAX_NODES })
      .withMessage('Node connections must be an array'),
  ];
}

// ---- Reusable rule sets ----

const registerRules = [
  body('name').trim().notEmpty().withMessage('Name is required')
    .isLength({ max: 60 }).withMessage('Name must be at most 60 characters'),
  body('email').trim().isEmail().withMessage('A valid email is required').normalizeEmail(),
  body('password').isLength({ min: 8, max: 128 }).withMessage('Password must be 8-128 characters'),
];

const loginRules = [
  body('email').trim().isEmail().withMessage('A valid email is required').normalizeEmail(),
  body('password').notEmpty().withMessage('Password is required'),
];

const createProjectRules = [
  body('title').trim().notEmpty().withMessage('Title is required')
    .isLength({ max: 100 }).withMessage('Title must be at most 100 characters'),
  body('genre').optional().trim().isLength({ max: 50 }).withMessage('Genre must be at most 50 characters'),
  body('description').optional().trim().isLength({ max: 2000 })
    .withMessage('Description must be at most 2000 characters'),
  ...nodesRule('nodes'),
];

// Same as create, but every field is optional (partial update).
const updateProjectRules = [
  ...idParamRules,
  body('title').optional().trim().notEmpty().withMessage('Title cannot be empty')
    .isLength({ max: 100 }).withMessage('Title must be at most 100 characters'),
  body('genre').optional().trim().isLength({ max: 50 }).withMessage('Genre must be at most 50 characters'),
  body('description').optional().trim().isLength({ max: 2000 })
    .withMessage('Description must be at most 2000 characters'),
  ...nodesRule('nodes'),
];

const generateRules = [
  body('description')
    .trim()
    .notEmpty()
    .withMessage('A game description is required')
    .isLength({ min: 5, max: 2000 })
    .withMessage('Description must be 5-2000 characters'),
  body('genre').optional().trim().isLength({ max: 50 }).withMessage('Genre must be at most 50 characters'),
];

const gameSearchRules = [
  query('search').optional().trim().isLength({ max: 100 }).withMessage('search must be at most 100 characters'),
  query('limit').optional().isInt({ min: 1, max: 10 }).withMessage('limit must be an integer 1-10').toInt(),
];

// GitHub repo names: letters, digits, ".", "-", "_" (max 100).
const exportRules = [
  body('repo')
    .trim()
    .matches(/^[A-Za-z0-9._-]{1,100}$/)
    .withMessage('repo must be 1-100 characters: letters, numbers, ".", "-" or "_"'),
  body('projectId').optional().isMongoId().withMessage('projectId must be a valid id'),
  ...nodesRule('nodes'),
  body().custom((value) => {
    if (!value.projectId && !(Array.isArray(value.nodes) && value.nodes.length)) {
      throw new Error('Provide either projectId or a non-empty nodes array');
    }
    return true;
  }),
];

const roleRules = [
  ...idParamRules,
  body('role').isIn(['user', 'admin']).withMessage('role must be "user" or "admin"'),
];

module.exports = {
  handleValidation,
  idParamRules,
  registerRules,
  loginRules,
  createProjectRules,
  updateProjectRules,
  generateRules,
  gameSearchRules,
  exportRules,
  roleRules,
};
