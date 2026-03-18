const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
  host:   process.env.SMTP_HOST,
  port:   process.env.SMTP_PORT,
  secure: false,
  auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
});

function formatStatus(s) {
  const map = {
    pending:      '⏳ Pending Review',
    under_review: '🔍 Under Review',
    assigned:     '👷 Assigned to Team',
    in_progress:  '🚧 Work In Progress',
    resolved:     '✅ Resolved',
    rejected:     '❌ Rejected',
  };
  return map[s] || s;
}

const emailTemplates = {
  submissionConfirmation: (r) => ({
    subject: `✅ Report Received — ${r.referenceId}`,
    html: `<div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;background:#0d0d0f;color:#f0ede8;border-radius:8px;overflow:hidden;">
      <div style="background:#F5C518;padding:20px 32px;"><h1 style="margin:0;color:#0d0d0f;letter-spacing:2px;">PATCHIT 🚧</h1></div>
      <div style="padding:32px;">
        <h2 style="color:#F5C518;margin-top:0;">Report Submitted Successfully</h2>
        <p>Hi <strong>${r.reporterName || 'Citizen'}</strong>, your pothole report has been received.</p>
        <div style="background:#1e1e24;border-left:3px solid #F5C518;padding:16px;border-radius:4px;margin:20px 0;">
          <p style="margin:4px 0;"><strong>Reference ID:</strong> ${r.referenceId}</p>
          <p style="margin:4px 0;"><strong>Severity:</strong> ${r.severity.toUpperCase()}</p>
          <p style="margin:4px 0;"><strong>Status:</strong> Pending Review</p>
        </div>
        <p style="color:#7a7880;font-size:13px;">Save your reference ID for tracking updates.</p>
      </div>
    </div>`,
  }),

  adminAlert: (r) => ({
    subject: `🚨 New ${r.severity.toUpperCase()} Report — ${r.referenceId}`,
    html: `<div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;">
      <h2 style="color:#FF4545;">New Pothole Report Filed</h2>
      <table style="width:100%;border-collapse:collapse;">
        <tr><td style="padding:8px;background:#f5f5f5;font-weight:bold;">Reference</td><td style="padding:8px;">${r.referenceId}</td></tr>
        <tr><td style="padding:8px;background:#f5f5f5;font-weight:bold;">Severity</td><td style="padding:8px;">${r.severity}</td></tr>
        <tr><td style="padding:8px;background:#f5f5f5;font-weight:bold;">Reporter</td><td style="padding:8px;">${r.reporterName || 'Anonymous'} — ${r.reporterContact || 'N/A'}</td></tr>
        <tr><td style="padding:8px;background:#f5f5f5;font-weight:bold;">Image</td><td style="padding:8px;"><a href="${r.image?.url}">View Image</a></td></tr>
      </table>
    </div>`,
  }),

  statusUpdate: (r) => ({
    subject: `📍 Update on ${r.referenceId} — ${formatStatus(r.status)}`,
    html: `<div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;background:#0d0d0f;color:#f0ede8;border-radius:8px;overflow:hidden;">
      <div style="background:#F5C518;padding:20px 32px;"><h1 style="margin:0;color:#0d0d0f;letter-spacing:2px;">PATCHIT 🚧</h1></div>
      <div style="padding:32px;">
        <h2 style="color:#F5C518;margin-top:0;">Status Updated</h2>
        <div style="background:#1e1e24;border-left:3px solid #3DDB7C;padding:16px;border-radius:4px;margin:20px 0;">
          <p style="margin:0;font-size:20px;font-weight:bold;color:#3DDB7C;">${formatStatus(r.status)}</p>
          ${r.resolvedNotes ? `<p style="margin:8px 0 0;color:#aaa;">${r.resolvedNotes}</p>` : ''}
        </div>
      </div>
    </div>`,
  }),
};

const sendEmail = async ({ to, subject, html }) => {
  try {
    await transporter.sendMail({
      from: `"${process.env.FROM_NAME}" <${process.env.FROM_EMAIL}>`,
      to, subject, html,
    });
    console.log(`📧 Email sent → ${to}`);
    return true;
  } catch (err) {
    console.error('📧 Email error:', err.message);
    return false;
  }
};

const sendSMS = async (to, body) => {
  try {
    const twilio = require('twilio')(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
    await twilio.messages.create({ body, from: process.env.TWILIO_PHONE, to });
    console.log(`📱 SMS sent → ${to}`);
    return true;
  } catch (err) {
    console.error('📱 SMS error:', err.message);
    return false;
  }
};

const notifySubmission = async (report) => {
  const results = { email: false, sms: false, adminAlert: false };
  if (report.reporterContact?.includes('@')) {
    results.email = await sendEmail({ to: report.reporterContact, ...emailTemplates.submissionConfirmation(report) });
  } else if (report.reporterContact) {
    results.sms = await sendSMS(report.reporterContact, `PatchIt: Report ${report.referenceId} received! Severity: ${report.severity.toUpperCase()}. Thank you.`);
  }
  results.adminAlert = await sendEmail({ to: process.env.ADMIN_EMAIL, ...emailTemplates.adminAlert(report) });
  return results;
};

const notifyStatusUpdate = async (report) => {
  if (!report.reporterContact) return;
  const tmpl = emailTemplates.statusUpdate(report);
  if (report.reporterContact.includes('@')) {
    await sendEmail({ to: report.reporterContact, ...tmpl });
  } else {
    await sendSMS(report.reporterContact, `PatchIt: Report ${report.referenceId} is now: ${formatStatus(report.status)}.`);
  }
};

module.exports = { sendEmail, sendSMS, notifySubmission, notifyStatusUpdate };
