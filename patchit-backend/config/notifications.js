const nodemailer = require('nodemailer');

// ── Email transporter ─────────────────────────────────────
const transporter = nodemailer.createTransport({
  host:   process.env.EMAIL_HOST,
  port:   parseInt(process.env.EMAIL_PORT || '587'),
  secure: false,
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

// ── Twilio SMS ────────────────────────────────────────────
let twilioClient = null;
if (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN) {
  const twilio = require('twilio');
  twilioClient = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
}

// ─────────────────────────────────────────────────────────
// SEND EMAIL
// ─────────────────────────────────────────────────────────
const sendEmail = async ({ to, subject, html }) => {
  try {
    await transporter.sendMail({
      from: process.env.EMAIL_FROM,
      to,
      subject,
      html,
    });
    console.log(`📧 Email sent to ${to}`);
    return true;
  } catch (err) {
    console.error('❌ Email send failed:', err.message);
    return false;
  }
};

// ─────────────────────────────────────────────────────────
// SEND SMS
// ─────────────────────────────────────────────────────────
const sendSMS = async ({ to, body }) => {
  if (!twilioClient) {
    console.warn('⚠️  Twilio not configured — SMS skipped');
    return false;
  }
  try {
    await twilioClient.messages.create({
      from: process.env.TWILIO_PHONE,
      to,
      body,
    });
    console.log(`📱 SMS sent to ${to}`);
    return true;
  } catch (err) {
    console.error('❌ SMS send failed:', err.message);
    return false;
  }
};

// ─────────────────────────────────────────────────────────
// EMAIL TEMPLATES
// ─────────────────────────────────────────────────────────

/** Notify admin when a new report is filed */
const notifyAdminNewReport = async (report) => {
  const severityColor = { low: '#3DDB7C', medium: '#F5C518', high: '#FF4545' }[report.severity];
  const location = report.locationType === 'gps'
    ? `GPS: ${report.coordinates?.lat}, ${report.coordinates?.lng}`
    : `${report.address?.street}, ${report.address?.city} - ${report.address?.pinCode}`;

  await sendEmail({
    to: process.env.ADMIN_NOTIFY_EMAIL,
    subject: `🚧 New Pothole Report [${report.refId}] — ${report.severity.toUpperCase()} severity`,
    html: `
      <div style="font-family:sans-serif;max-width:560px;margin:auto;background:#0d0d0f;color:#f0ede8;padding:32px;border-radius:8px;">
        <div style="background:#F5C518;padding:12px 20px;border-radius:4px;margin-bottom:24px;">
          <h2 style="margin:0;color:#0d0d0f;font-size:20px;letter-spacing:2px;">🚧 PATCHIT — NEW REPORT</h2>
        </div>
        <table style="width:100%;border-collapse:collapse;">
          <tr><td style="padding:8px 0;color:#7a7880;font-size:12px;text-transform:uppercase;letter-spacing:1px;">Reference</td>
              <td style="padding:8px 0;font-weight:600;">${report.refId}</td></tr>
          <tr><td style="padding:8px 0;color:#7a7880;font-size:12px;text-transform:uppercase;letter-spacing:1px;">Severity</td>
              <td style="padding:8px 0;"><span style="background:${severityColor};color:#0d0d0f;padding:3px 10px;border-radius:3px;font-size:12px;font-weight:700;">${report.severity.toUpperCase()}</span></td></tr>
          <tr><td style="padding:8px 0;color:#7a7880;font-size:12px;text-transform:uppercase;letter-spacing:1px;">Location</td>
              <td style="padding:8px 0;">${location}</td></tr>
          <tr><td style="padding:8px 0;color:#7a7880;font-size:12px;text-transform:uppercase;letter-spacing:1px;">Reporter</td>
              <td style="padding:8px 0;">${report.reporter?.name || 'Anonymous'}</td></tr>
          <tr><td style="padding:8px 0;color:#7a7880;font-size:12px;text-transform:uppercase;letter-spacing:1px;">Description</td>
              <td style="padding:8px 0;">${report.description || '—'}</td></tr>
          <tr><td style="padding:8px 0;color:#7a7880;font-size:12px;text-transform:uppercase;letter-spacing:1px;">Filed at</td>
              <td style="padding:8px 0;">${new Date(report.createdAt).toLocaleString()}</td></tr>
        </table>
        <div style="margin-top:24px;padding-top:16px;border-top:1px solid #1e1e24;font-size:11px;color:#7a7880;">
          PatchIt · Road Damage Reporting Portal
        </div>
      </div>`,
  });

  // Also SMS admin if high severity
  if (report.severity === 'high' && process.env.ADMIN_NOTIFY_PHONE) {
    await sendSMS({
      to: process.env.ADMIN_NOTIFY_PHONE,
      body: `🚨 PatchIt CRITICAL Report [${report.refId}]\nLocation: ${location}\nReporter: ${report.reporter?.name || 'Anonymous'}\nReview now!`,
    });
  }
};

/** Confirm report to the reporter */
const notifyReporterConfirmation = async (report) => {
  const contact = report.reporter?.contact;
  if (!contact) return;

  const isEmail = contact.includes('@');

  if (isEmail) {
    await sendEmail({
      to: contact,
      subject: `✅ Your pothole report [${report.refId}] has been received`,
      html: `
        <div style="font-family:sans-serif;max-width:560px;margin:auto;background:#0d0d0f;color:#f0ede8;padding:32px;border-radius:8px;">
          <div style="background:#F5C518;padding:12px 20px;border-radius:4px;margin-bottom:24px;">
            <h2 style="margin:0;color:#0d0d0f;font-size:20px;letter-spacing:2px;">🚧 REPORT RECEIVED</h2>
          </div>
          <p>Hi ${report.reporter?.name || 'there'},</p>
          <p>Your pothole report has been successfully filed with reference ID <strong>${report.refId}</strong>.</p>
          <p>Our team will review it and assign it to the appropriate department. You'll be notified on status updates.</p>
          <p style="margin-top:24px;color:#7a7880;font-size:12px;">Thank you for helping make our roads safer. 🛣️<br/>— Team PatchIt</p>
        </div>`,
    });
  } else {
    // Treat as phone number
    await sendSMS({
      to: contact,
      body: `✅ PatchIt: Your report [${report.refId}] has been received. We'll review it shortly. Thank you!`,
    });
  }
};

/** Notify reporter when status changes */
const notifyStatusUpdate = async (report) => {
  const contact = report.reporter?.contact;
  if (!contact) return;

  const statusLabel = {
    under_review: 'Under Review',
    assigned:     'Assigned to Field Team',
    in_progress:  'Repair In Progress',
    resolved:     '✅ Resolved — Pothole Patched!',
    rejected:     'Closed (not actioned)',
  }[report.status] || report.status;

  const isEmail = contact.includes('@');

  if (isEmail) {
    await sendEmail({
      to: contact,
      subject: `🔄 Update on your report [${report.refId}] — ${statusLabel}`,
      html: `
        <div style="font-family:sans-serif;max-width:560px;margin:auto;background:#0d0d0f;color:#f0ede8;padding:32px;border-radius:8px;">
          <div style="background:#F5C518;padding:12px 20px;border-radius:4px;margin-bottom:24px;">
            <h2 style="margin:0;color:#0d0d0f;font-size:20px;letter-spacing:2px;">🔄 STATUS UPDATE</h2>
          </div>
          <p>Hi ${report.reporter?.name || 'there'},</p>
          <p>Your report <strong>${report.refId}</strong> has a new status:</p>
          <p style="font-size:20px;font-weight:700;color:#F5C518;">${statusLabel}</p>
          ${report.adminNotes ? `<p style="color:#7a7880;">Note from team: ${report.adminNotes}</p>` : ''}
          <p style="margin-top:24px;color:#7a7880;font-size:12px;">— Team PatchIt</p>
        </div>`,
    });
  } else {
    await sendSMS({
      to: contact,
      body: `🚧 PatchIt [${report.refId}] update: ${statusLabel}. ${report.adminNotes || ''}`,
    });
  }
};

module.exports = {
  sendEmail,
  sendSMS,
  notifyAdminNewReport,
  notifyReporterConfirmation,
  notifyStatusUpdate,
};
