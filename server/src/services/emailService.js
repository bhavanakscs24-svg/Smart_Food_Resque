const nodemailer = require('nodemailer');

const EMAIL_ENABLED = process.env.EMAIL_ENABLED === 'true';

let transporter = null;

const getTransporter = () => {
  if (transporter) return transporter;
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: parseInt(process.env.SMTP_PORT || '587'),
    secure: process.env.SMTP_SECURE === 'true',
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
  return transporter;
};

const FROM_NAME = 'Smart Food Rescue';
const getSenderEmail = () => process.env.EMAIL_FROM || process.env.SMTP_USER;
const getBaseUrl = () => (process.env.CLIENT_ORIGIN || 'http://localhost:5173').split(',')[0].trim().replace(/\/+$/, '');
const BASE_URL = getBaseUrl();

const sendViaBrevo = async (to, subject, html, senderEmail) => {
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': process.env.BREVO_API_KEY,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      sender: { name: FROM_NAME, email: senderEmail },
      to: [{ email: to }],
      subject,
      htmlContent: html,
    }),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Brevo ${res.status}: ${errText}`);
  }
};

// Fire-and-forget — never throws, never blocks a request
const send = async (to, subject, html) => {
  if (!EMAIL_ENABLED) return;
  const senderEmail = getSenderEmail();

  if (process.env.BREVO_API_KEY) {
    if (!senderEmail) {
      console.warn('[email] EMAIL_FROM (or SMTP_USER) not set — skipping Brevo email');
      return;
    }
    try {
      await sendViaBrevo(to, subject, html, senderEmail);
      console.log(`[email] Sent "${subject}" to ${to} via Brevo`);
    } catch (err) {
      console.error(`[email] Failed to send "${subject}" to ${to} via Brevo:`, err.message);
    }
    return;
  }

  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
    console.warn('[email] SMTP_USER or SMTP_PASS not set — skipping email');
    return;
  }
  try {
    await getTransporter().sendMail({ from: `"${FROM_NAME}" <${senderEmail}>`, to, subject, html });
  } catch (err) {
    console.error(`[email] Failed to send "${subject}" to ${to}:`, err.message);
  }
};

// ── Templates ────────────────────────────────────────────────────────────────

const wrap = (body) => `
<!DOCTYPE html><html><body style="font-family:sans-serif;background:#f9fafb;padding:24px">
<div style="max-width:520px;margin:auto;background:#fff;border-radius:12px;padding:32px;border:1px solid #e5e7eb">
  <div style="margin-bottom:24px">
    <span style="background:#2d6a4f;color:#fff;padding:6px 14px;border-radius:8px;font-size:14px;font-weight:600">🌿 Smart Food Rescue</span>
  </div>
  ${body}
  <hr style="margin:24px 0;border:none;border-top:1px solid #e5e7eb"/>
  <p style="font-size:12px;color:#9ca3af">This is an automated message from Smart Food Rescue. Do not reply to this email.</p>
</div></body></html>`;

exports.sendVerificationEmail = (to, name, token) => {
  const link = `${getBaseUrl()}/verify-email?token=${encodeURIComponent(token)}`;
  const shortCode = String(token || '').slice(0, 6).toUpperCase();
  return send(to, 'Verify your Smart Food Rescue account', wrap(`
    <h2 style="color:#111827;margin:0 0 8px">Welcome, ${name}! 👋</h2>
    <p style="color:#374151">Thanks for registering. Please verify your email address to activate your account.</p>
    <a href="${link}" style="display:inline-block;margin:16px 0;background:#2d6a4f;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600">Verify Email Address</a>
    <p style="color:#374151;font-size:13px;margin:12px 0 4px">Or enter this 6-character verification code on the verification page:</p>
    <div style="display:inline-block;background:#f3f4f6;border:1px solid #d1d5db;border-radius:8px;padding:8px 16px;font-family:monospace;font-size:20px;font-weight:700;letter-spacing:4px;color:#111827">${shortCode}</div>
    <p style="color:#6b7280;font-size:13px;margin-top:16px">This link expires in 24 hours. If you did not register, ignore this email.</p>
    <p style="color:#6b7280;font-size:12px;word-break:break-all">Or copy link: ${link}</p>
  `));
};

exports.sendWelcomeEmail = (to, name, role) => {
  const roleMsg = { donor: 'You can now list food donations and help reduce waste.', ngo: 'Your account is pending admin verification. You will be notified once approved.', volunteer: 'You can now browse and accept food delivery tasks.' };
  return send(to, 'Your Smart Food Rescue account is ready', wrap(`
    <h2 style="color:#111827;margin:0 0 8px">Account Verified ✅</h2>
    <p style="color:#374151">Hi ${name}, your email has been verified successfully.</p>
    <p style="color:#374151">${roleMsg[role] || ''}</p>
    <a href="${BASE_URL}/login" style="display:inline-block;margin:16px 0;background:#2d6a4f;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600">Go to Dashboard</a>
  `));
};

exports.sendClaimNotification = (to, donorName, donationTitle, ngoName) =>
  send(to, `New claim request for "${donationTitle}"`, wrap(`
    <h2 style="color:#111827;margin:0 0 8px">New Claim Request 📋</h2>
    <p style="color:#374151">Hi ${donorName},</p>
    <p style="color:#374151"><strong>${ngoName}</strong> has requested your donation <strong>"${donationTitle}"</strong>.</p>
    <a href="${BASE_URL}/donor/donations" style="display:inline-block;margin:16px 0;background:#2d6a4f;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600">Review Claim</a>
  `));

exports.sendClaimApproved = (to, ngoName, donationTitle) =>
  send(to, `Your claim for "${donationTitle}" was approved`, wrap(`
    <h2 style="color:#111827;margin:0 0 8px">Claim Approved ✅</h2>
    <p style="color:#374151">Hi ${ngoName},</p>
    <p style="color:#374151">Your claim for <strong>"${donationTitle}"</strong> has been approved by the donor.</p>
    <a href="${BASE_URL}/ngo/claims" style="display:inline-block;margin:16px 0;background:#2d6a4f;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600">View My Claims</a>
  `));

exports.sendVolunteerAssigned = (to, recipientName, donationTitle, volunteerName) =>
  send(to, `Volunteer assigned for "${donationTitle}"`, wrap(`
    <h2 style="color:#111827;margin:0 0 8px">Volunteer Assigned 🚴</h2>
    <p style="color:#374151">Hi ${recipientName},</p>
    <p style="color:#374151"><strong>${volunteerName}</strong> has been assigned to pick up and deliver <strong>"${donationTitle}"</strong>.</p>
    <a href="${BASE_URL}" style="display:inline-block;margin:16px 0;background:#2d6a4f;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600">Track Delivery</a>
  `));

exports.sendPickupConfirmed = (to, recipientName, donationTitle) =>
  send(to, `Food picked up — "${donationTitle}"`, wrap(`
    <h2 style="color:#111827;margin:0 0 8px">Food Picked Up 📦</h2>
    <p style="color:#374151">Hi ${recipientName},</p>
    <p style="color:#374151">The food donation <strong>"${donationTitle}"</strong> has been picked up and is on its way.</p>
  `));

exports.sendDeliveryConfirmed = (to, recipientName, donationTitle) =>
  send(to, `Delivery complete — "${donationTitle}"`, wrap(`
    <h2 style="color:#111827;margin:0 0 8px">Delivery Successful 🎉</h2>
    <p style="color:#374151">Hi ${recipientName},</p>
    <p style="color:#374151">The food donation <strong>"${donationTitle}"</strong> has been successfully delivered. Thank you for making a difference!</p>
  `));

exports.sendDeliveryDelayed = (to, recipientName, donationTitle) =>
  send(to, `Delivery delayed — "${donationTitle}"`, wrap(`
    <h2 style="color:#f59e0b;margin:0 0 8px">Delivery Delayed ⚠️</h2>
    <p style="color:#374151">Hi ${recipientName},</p>
    <p style="color:#374151">The delivery of <strong>"${donationTitle}"</strong> is delayed. Our team has been alerted and will follow up.</p>
  `));

exports.sendDeliveryFailed = (to, recipientName, donationTitle) =>
  send(to, `Delivery could not be completed — "${donationTitle}"`, wrap(`
    <h2 style="color:#dc2626;margin:0 0 8px">Delivery Failed ❌</h2>
    <p style="color:#374151">Hi ${recipientName},</p>
    <p style="color:#374151">Unfortunately the delivery of <strong>"${donationTitle}"</strong> could not be completed. An admin will review and take action.</p>
  `));

exports.sendClaimRejected = (to, ngoName, donationTitle) =>
  send(to, `Claim update for "${donationTitle}"`, wrap(`
    <h2 style="color:#b45309;margin:0 0 8px">Claim Not Approved</h2>
    <p style="color:#374151">Hi ${ngoName},</p>
    <p style="color:#374151">Your claim request for <strong>"${donationTitle}"</strong> was not approved. You can browse other available food donations anytime.</p>
    <a href="${BASE_URL}/ngo/browse" style="display:inline-block;margin:16px 0;background:#2d6a4f;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600">Browse Available Food</a>
  `));

exports.sendVerificationDecision = (to, name, title, message) =>
  send(to, title, wrap(`
    <h2 style="color:#111827;margin:0 0 8px">${title}</h2>
    <p style="color:#374151">Hi ${name},</p>
    <p style="color:#374151">${message}</p>
    <a href="${BASE_URL}/login" style="display:inline-block;margin:16px 0;background:#2d6a4f;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600">Open Smart Food Rescue</a>
  `));

exports.sendPayoutUpdate = (to, name, title, message) =>
  send(to, title, wrap(`
    <h2 style="color:#111827;margin:0 0 8px">${title}</h2>
    <p style="color:#374151">Hi ${name},</p>
    <p style="color:#374151">${message}</p>
    <a href="${BASE_URL}/volunteer/earnings" style="display:inline-block;margin:16px 0;background:#2d6a4f;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600">View Earnings &amp; Payouts</a>
  `));
