import nodemailer from 'nodemailer';
import logger from '../../utils/logger.js';

let cachedTransporter = null;

function getTransporter() {
  if (cachedTransporter) return cachedTransporter;

  if (process.env.SMTP_HOST) {
    cachedTransporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: Number(process.env.SMTP_PORT) === 465,
      auth:
        process.env.SMTP_USER && process.env.SMTP_PASS
          ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
          : undefined,
    });
  } else {
    // shortcut: jsonTransport avoids SMTP failures in dev/test when SMTP_HOST is unset
    cachedTransporter = nodemailer.createTransport({ jsonTransport: true });
  }

  return cachedTransporter;
}

export async function sendMail({ to, subject, text, html }) {
  const from = process.env.MAIL_FROM || 'noreply@capacity-connect.local';
  try {
    return await getTransporter().sendMail({ from, to, subject, text, html });
  } catch (err) {
    logger.warn('Email delivery failed', { to, subject, error: err.message });
    return null;
  }
}

export function sendAccountApprovedEmail({ to, name, role }) {
  const loginUrl = `${process.env.CLIENT_URL || 'http://localhost:5173'}/login`;
  return sendMail({
    to,
    subject: 'Your Capacity Connect account has been approved',
    text: `Hello ${name},\n\nYour Capacity Connect account is now approved with the role "${role}". Sign in at ${loginUrl}.\n`,
  });
}

export function sendAccountRejectedEmail({ to, name, reason }) {
  const reasonLine = reason ? `\nReason: ${reason}\n` : '\n';
  return sendMail({
    to,
    subject: 'Update on your Capacity Connect registration',
    text: `Hello ${name},\n\nYour Capacity Connect registration was not approved.${reasonLine}Please contact your administrator if you have questions.\n`,
  });
}

export function sendPasswordResetEmail({ to, name, resetToken }) {
  const baseUrl = process.env.CLIENT_URL || 'http://localhost:5173';
  const resetUrl = `${baseUrl}/reset-password?token=${encodeURIComponent(resetToken)}`;
  return sendMail({
    to,
    subject: 'Reset your Capacity Connect password',
    text: `Hello ${name},\n\nUse this link within 30 minutes to reset your password:\n${resetUrl}\n\nIf you did not request this, ignore this email.\n`,
  });
}

export const emailService = {
  sendMail,
  sendAccountApprovedEmail,
  sendAccountRejectedEmail,
  sendPasswordResetEmail,
};

export default emailService;
