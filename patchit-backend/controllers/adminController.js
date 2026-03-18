const jwt   = require('jsonwebtoken');
const Admin = require('../models/Admin');

const signToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRE });

// POST /api/admin/login
exports.login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password)
      return res.status(400).json({ success: false, message: 'Email and password required' });

    const admin = await Admin.findOne({ email }).select('+password');
    if (!admin || !(await admin.matchPassword(password)))
      return res.status(401).json({ success: false, message: 'Invalid credentials' });

    if (!admin.isActive)
      return res.status(403).json({ success: false, message: 'Account deactivated' });

    admin.lastLogin = new Date();
    await admin.save({ validateBeforeSave: false });

    res.json({
      success: true,
      token: signToken(admin._id),
      admin: { id: admin._id, name: admin.name, email: admin.email, role: admin.role },
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/admin/me
exports.getMe = async (req, res) => {
  res.json({ success: true, admin: req.admin });
};

// POST /api/admin/create (superadmin only)
exports.createAdmin = async (req, res, next) => {
  try {
    const { name, email, password, role } = req.body;
    const admin = await Admin.create({ name, email, password, role });
    res.status(201).json({
      success: true,
      message: 'Admin created',
      data: { id: admin._id, name: admin.name, email: admin.email, role: admin.role },
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/admin/list (superadmin only)
exports.listAdmins = async (req, res, next) => {
  try {
    const admins = await Admin.find().select('-password');
    res.json({ success: true, data: admins });
  } catch (err) {
    next(err);
  }
};
