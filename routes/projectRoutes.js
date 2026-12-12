const express = require('express');
const { authMiddleware, optionalAuth } = require('../middleware/auth');
const {
  handleValidation,
  idParamRules,
  createProjectRules,
  updateProjectRules,
} = require('../middleware/validate');
const c = require('../controllers/projectController');

const router = express.Router();

router.get('/', optionalAuth, c.listProjects);
router.get('/:id', optionalAuth, idParamRules, handleValidation, c.getProject);

router.post('/', authMiddleware, createProjectRules, handleValidation, c.createProject);
router.put('/:id', authMiddleware, updateProjectRules, handleValidation, c.updateProject);
router.delete('/:id', authMiddleware, idParamRules, handleValidation, c.deleteProject);

module.exports = router;
