const express = require('express');
const { authMiddleware, requireAdmin } = require('../middleware/auth');
const { handleValidation, idParamRules, roleRules } = require('../middleware/validate');
const c = require('../controllers/adminController');

const router = express.Router();

// Every admin route requires a valid token AND the admin role.
router.use(authMiddleware, requireAdmin);

router.get('/stats', c.getStats);
router.get('/users', c.listUsers);
router.patch('/users/:id/role', roleRules, handleValidation, c.updateRole);
router.delete('/users/:id', idParamRules, handleValidation, c.deleteUser);

module.exports = router;
