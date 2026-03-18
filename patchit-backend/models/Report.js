const mongoose = require('mongoose');

const ReportSchema = new mongoose.Schema(
  {
    referenceId: {
      type: String,
      unique: true,
    },

    // Reporter Info
    reporterName:    { type: String, trim: true },
    reporterContact: { type: String, trim: true }, // email or phone

    // Pothole Details
    severity: {
      type: String,
      enum: ['low', 'medium', 'high'],
      required: [true, 'Severity is required'],
    },
    description: { type: String, trim: true, maxlength: 500 },

    // Image
    image: {
      url:       { type: String, required: [true, 'Image is required'] },
      publicId:  { type: String }, // Cloudinary public_id for deletion
      thumbnail: { type: String },
    },

    // Location
    location: {
      type: {
        type: String,
        enum: ['Point'],
        default: 'Point',
      },
      coordinates: {
        type: [Number], // [lng, lat]
        index: '2dsphere',
      },
      address: {
        street:  { type: String },
        city:    { type: String },
        pinCode: { type: String },
        full:    { type: String }, // full formatted address
      },
      source: {
        type: String,
        enum: ['gps', 'manual'],
        default: 'manual',
      },
    },

    // Status Tracking
    status: {
      type: String,
      enum: ['pending', 'under_review', 'assigned', 'in_progress', 'resolved', 'rejected'],
      default: 'pending',
    },

    assignedTo:   { type: String }, // e.g. "PWD Team 4"
    resolvedAt:   { type: Date },
    resolvedNotes: { type: String },

    // Notifications sent
    notificationsSent: {
      submissionEmail: { type: Boolean, default: false },
      submissionSMS:   { type: Boolean, default: false },
      adminAlert:      { type: Boolean, default: false },
    },

    // Upvotes (community can upvote to prioritize)
    upvotes: { type: Number, default: 0 },
    upvotedIPs: [{ type: String }],
  },
  { timestamps: true }
);

// Auto-generate referenceId before save
ReportSchema.pre('save', async function (next) {
  if (!this.referenceId) {
    const count = await mongoose.model('Report').countDocuments();
    this.referenceId = `PTH-${String(count + 1).padStart(4, '0')}`;
  }
  next();
});

// Index for geo queries and status filters
ReportSchema.index({ status: 1, createdAt: -1 });
ReportSchema.index({ severity: 1 });

module.exports = mongoose.model('Report', ReportSchema);
