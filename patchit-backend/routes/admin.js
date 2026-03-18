const express = require('express');
const router  = express.Router();
const { authLimiter } = require('../middleware/rateLimiter');
const { protect, superAdmin } = require('../middleware/auth');
const { login, getMe, createAdmin, listAdmins } = require('../controllers/adminController');
const {
  getReports,
  updateStatus,
  deleteReport,
  getStats,
} = require('../controllers/reportController');

// Auth
router.post('/login', authLimiter, login);   // POST /api/admin/login
router.get('/me',     protect, getMe);        // GET  /api/admin/me

// Admin management (superadmin only)
router.post('/create', protect, superAdmin, createAdmin);  // POST /api/admin/create
router.get('/list',    protect, superAdmin, listAdmins);   // GET  /api/admin/list

// Report management (any admin)
router.get('/reports',                protect, getReports);           // GET  /api/admin/reports
router.get('/reports/stats',          protect, getStats);             // GET  /api/admin/reports/stats
router.patch('/reports/:id/status',   protect, updateStatus);         // PATCH /api/admin/reports/:id/status
router.delete('/reports/:id',         protect, superAdmin, deleteReport); // DELETE /api/admin/reports/:id

module.exports = router;
