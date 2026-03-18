const express = require('express');
const router  = express.Router();
const { upload } = require('../config/cloudinary');
const { reportLimiter } = require('../middleware/rateLimiter');
const {
  createReport,
  getReports,
  getReport,
  upvoteReport,
} = require('../controllers/reportController');

// Public routes
router.get('/',    getReports);           // GET  /api/reports
router.get('/:id', getReport);            // GET  /api/reports/:id or PTH-0001
router.post(
  '/',
  reportLimiter,
  upload.single('image'),                 // multipart/form-data field: "image"
  createReport                            // POST /api/reports
);
router.post('/:id/upvote', upvoteReport); // POST /api/reports/:id/upvote

module.exports = router;
