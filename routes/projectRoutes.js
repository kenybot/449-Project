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

// Read: public (optionalAuth enables ?mine=true for logged-in users)
router.get('/', optionalAuth, c.listProjects);
router.get('/:id', idParamRules, handleValidation, c.getProject);

// Write: logged in; update/delete also require ownership or admin role
router.post('/', authMiddleware, createProjectRules, handleValidation, c.createProject);
router.put('/:id', authMiddleware, updateProjectRules, handleValidation, c.updateProject);
router.delete('/:id', authMiddleware, idParamRules, handleValidation, c.deleteProject);

module.exports = router;
