const Report = require('../models/Report');
const { cloudinary } = require('../config/cloudinary');
const { notifySubmission, notifyStatusUpdate } = require('../utils/notifications');

// ─── POST /api/reports ────────────────────────────────────────────────────────
// Create a new pothole report
exports.createReport = async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, message: 'Pothole image is required' });

    const {
      severity, description,
      reporterName, reporterContact,
      locationSource, lat, lng,
      street, city, pinCode,
    } = req.body;

    // Build location object
    const location = { source: locationSource || 'manual' };

    if (locationSource === 'gps' && lat && lng) {
      location.type = 'Point';
      location.coordinates = [parseFloat(lng), parseFloat(lat)]; // GeoJSON: [lng, lat]
      location.address = { full: `${lat}, ${lng}` };
    } else {
      location.address = {
        street, city, pinCode,
        full: [street, city, pinCode].filter(Boolean).join(', '),
      };
    }

    const report = await Report.create({
      severity,
      description,
      reporterName,
      reporterContact,
      location,
      image: {
        url:      req.file.path,        // Cloudinary URL
        publicId: req.file.filename,    // Cloudinary public_id
      },
    });

    // Send notifications (non-blocking)
    notifySubmission(report).then((results) => {
      report.notificationsSent = results;
      report.save();
    }).catch(() => {});

    res.status(201).json({
      success: true,
      message: 'Report submitted successfully',
      data: {
        referenceId: report.referenceId,
        status:      report.status,
        _id:         report._id,
      },
    });
  } catch (err) {
    next(err);
  }
};

// ─── GET /api/reports ─────────────────────────────────────────────────────────
// Public listing with filters, pagination
exports.getReports = async (req, res, next) => {
  try {
    const {
      page = 1, limit = 20,
      severity, status,
      lat, lng, radius = 5000, // radius in meters
      sortBy = 'createdAt', order = 'desc',
    } = req.query;

    const filter = {};
    if (severity) filter.severity = severity;
    if (status)   filter.status   = status;

    // Geo query
    if (lat && lng) {
      filter['location.coordinates'] = {
        $near: {
          $geometry: { type: 'Point', coordinates: [parseFloat(lng), parseFloat(lat)] },
          $maxDistance: parseInt(radius),
        },
      };
    }

    const skip  = (parseInt(page) - 1) * parseInt(limit);
    const sort  = { [sortBy]: order === 'asc' ? 1 : -1 };

    const [reports, total] = await Promise.all([
      Report.find(filter)
        .sort(sort)
        .skip(skip)
        .limit(parseInt(limit))
        .select('-upvotedIPs -notificationsSent'),
      Report.countDocuments(filter),
    ]);

    res.json({
      success: true,
      data:    reports,
      pagination: {
        total,
        page:       parseInt(page),
        pages:      Math.ceil(total / parseInt(limit)),
        limit:      parseInt(limit),
      },
    });
  } catch (err) {
    next(err);
  }
};

// ─── GET /api/reports/:id ─────────────────────────────────────────────────────
exports.getReport = async (req, res, next) => {
  try {
    const report = await Report.findOne({
      $or: [{ _id: req.params.id.match(/^[a-f\d]{24}$/i) ? req.params.id : null }, { referenceId: req.params.id }],
    }).select('-upvotedIPs -notificationsSent');

    if (!report) return res.status(404).json({ success: false, message: 'Report not found' });

    res.json({ success: true, data: report });
  } catch (err) {
    next(err);
  }
};

// ─── POST /api/reports/:id/upvote ─────────────────────────────────────────────
exports.upvoteReport = async (req, res, next) => {
  try {
    const ip     = req.ip;
    const report = await Report.findById(req.params.id);
    if (!report) return res.status(404).json({ success: false, message: 'Report not found' });

    if (report.upvotedIPs.includes(ip))
      return res.status(400).json({ success: false, message: 'Already upvoted from this IP' });

    report.upvotes += 1;
    report.upvotedIPs.push(ip);
    await report.save();

    res.json({ success: true, upvotes: report.upvotes });
  } catch (err) {
    next(err);
  }
};

// ─── Admin: PATCH /api/admin/reports/:id/status ───────────────────────────────
exports.updateStatus = async (req, res, next) => {
  try {
    const { status, assignedTo, resolvedNotes } = req.body;
    const report = await Report.findById(req.params.id);
    if (!report) return res.status(404).json({ success: false, message: 'Report not found' });

    report.status = status;
    if (assignedTo)    report.assignedTo    = assignedTo;
    if (resolvedNotes) report.resolvedNotes = resolvedNotes;
    if (status === 'resolved') report.resolvedAt = new Date();

    await report.save();

    // Notify reporter of status change
    notifyStatusUpdate(report).catch(() => {});

    res.json({ success: true, message: 'Status updated', data: report });
  } catch (err) {
    next(err);
  }
};

// ─── Admin: DELETE /api/admin/reports/:id ─────────────────────────────────────
exports.deleteReport = async (req, res, next) => {
  try {
    const report = await Report.findById(req.params.id);
    if (!report) return res.status(404).json({ success: false, message: 'Report not found' });

    // Delete image from Cloudinary
    if (report.image?.publicId) {
      await cloudinary.uploader.destroy(report.image.publicId).catch(() => {});
    }

    await report.deleteOne();
    res.json({ success: true, message: 'Report deleted' });
  } catch (err) {
    next(err);
  }
};

// ─── Admin: GET /api/admin/reports/stats ─────────────────────────────────────
exports.getStats = async (req, res, next) => {
  try {
    const [bySeverity, byStatus, recentTrend, total] = await Promise.all([
      Report.aggregate([{ $group: { _id: '$severity', count: { $sum: 1 } } }]),
      Report.aggregate([{ $group: { _id: '$status',   count: { $sum: 1 } } }]),
      Report.aggregate([
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: -1 } },
        { $limit: 30 },
      ]),
      Report.countDocuments(),
    ]);

    const resolved = await Report.countDocuments({ status: 'resolved' });

    res.json({
      success: true,
      data: {
        total,
        resolved,
        resolutionRate: total ? ((resolved / total) * 100).toFixed(1) : 0,
        bySeverity,
        byStatus,
        recentTrend: recentTrend.reverse(),
      },
    });
  } catch (err) {
    next(err);
  }
};
