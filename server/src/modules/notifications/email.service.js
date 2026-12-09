import nodemailer from 'nodemailer';
import { env } from '../../config/env.js';
import logger from '../../utils/logger.js';

let cachedTransporter = null;
let queueDispatcher = null;

function getTransporter() {
  if (cachedTransporter) return cachedTransporter;

  const host = process.env.SMTP_HOST || env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || env.SMTP_PORT);
  const user = process.env.SMTP_USER || env.SMTP_USER;
  const pass = process.env.SMTP_PASS || env.SMTP_PASS;

  if (host) {
    cachedTransporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: user && pass ? { user, pass } : undefined,
    });
  } else {
    // shortcut: jsonTransport avoids SMTP failures in dev/test when SMTP_HOST is unset
    cachedTransporter = nodemailer.createTransport({ jsonTransport: true });
  }

  return cachedTransporter;
}

export function setEmailQueueDispatcher(fn) {
  queueDispatcher = typeof fn === 'function' ? fn : null;
}

export async function sendMail({ to, subject, text, html }) {
  const from = process.env.MAIL_FROM || env.MAIL_FROM;
  try {
    return await getTransporter().sendMail({ from, to, subject, text, html });
  } catch (err) {
    logger.warn('Email delivery failed', { to, subject, error: err.message });
    return null;
  }
}

export function renderEmailTemplate(template, data = {}) {
  const baseUrl = process.env.CLIENT_URL || env.CLIENT_URL;
  const name = data.name || 'User';

  switch (template) {
    case 'welcome':
      return {
        subject: 'Welcome to Capacity Connect — Registration received',
        text: `Hello ${name},\n\nThank you for registering on Capacity Connect. Your account is pending administrator approval.\n`,
      };
    case 'approved':
      return {
        subject: 'Your Capacity Connect account has been approved',
        text: `Hello ${name},\n\nYour Capacity Connect account is now approved with the role "${data.role || 'trainee'}". Sign in at ${baseUrl}/login.\n`,
      };
    case 'rejected': {
      const reasonLine = data.reason ? `\nReason: ${data.reason}\n` : '\n';
      return {
        subject: 'Update on your Capacity Connect registration',
        text: `Hello ${name},\n\nYour Capacity Connect registration was not approved.${reasonLine}Please contact your administrator if you have questions.\n`,
      };
    }
    case 'reset': {
      const resetUrl = `${baseUrl}/reset-password?token=${encodeURIComponent(data.resetToken || '')}`;
      return {
        subject: 'Reset your Capacity Connect password',
        text: `Hello ${name},\n\nUse this link within 30 minutes to reset your password:\n${resetUrl}\n\nIf you did not request this, ignore this email.\n`,
      };
    }
    case 'assessment':
      return {
        subject: `New assessment available: ${data.questionnaireTitle || 'Assessment'}`,
        text: `Hello ${name},\n\nA new assessment "${data.questionnaireTitle || 'Assessment'}" is now open${data.courseTitle ? ` for ${data.courseTitle}` : ''}${data.deadline ? ` (deadline: ${new Date(data.deadline).toUTCString()})` : ''}. Visit ${baseUrl}/trainee/assessments.\n`,
      };
    case 'deadline':
      return {
        subject: `Deadline reminder: ${data.questionnaireTitle || 'Assessment'}`,
        text: `Hello ${name},\n\nReminder: "${data.questionnaireTitle || 'Assessment'}" closes${data.hoursRemaining ? ` in ${data.hoursRemaining}h` : ''}${data.deadline ? ` (${new Date(data.deadline).toUTCString()})` : ''}. Visit ${baseUrl}/trainee/assessments.\n`,
      };
    case 'verify': {
      const verifyUrl = `${baseUrl}/verify-email?token=${encodeURIComponent(data.verificationToken || '')}`;
      return {
        subject: 'Verify your Capacity Connect email address',
        text: `Hello ${name},\n\nConfirm your email address by visiting:\n${verifyUrl}\n\nThis verification link expires in 24 hours.\n`,
      };
    }
    default:
      return {
        subject: data.subject || 'Capacity Connect Notification',
        text: data.text || 'You have a new notification on Capacity Connect.',
      };
  }
}

export async function dispatchTemplateEmail(template, { to, ...data }) {
  if (!to) return null;
  if (queueDispatcher) {
    try {
      return await queueDispatcher('sendEmail', { template, to, data });
    } catch (err) {
      logger.warn('Email queue dispatch failed, falling back to direct send', {
        template,
        error: err.message,
      });
    }
  }
  const rendered = renderEmailTemplate(template, data);
  return sendMail({ to, ...rendered });
}

export function sendWelcomeEmail({ to, name }) {
  return dispatchTemplateEmail('welcome', { to, name });
}

export function sendAccountApprovedEmail({ to, name, role }) {
  return dispatchTemplateEmail('approved', { to, name, role });
}

export function sendAccountRejectedEmail({ to, name, reason }) {
  return dispatchTemplateEmail('rejected', { to, name, reason });
}

export function sendPasswordResetEmail({ to, name, resetToken }) {
  return dispatchTemplateEmail('reset', { to, name, resetToken });
}

export function sendEmailVerificationEmail({ to, name, verificationToken }) {
  return dispatchTemplateEmail('verify', { to, name, verificationToken });
}

export function sendAssessmentPublishedEmail({
  to,
  name,
  courseTitle,
  questionnaireTitle,
  deadline,
}) {
  return dispatchTemplateEmail('assessment', {
    to,
    name,
    courseTitle,
    questionnaireTitle,
    deadline,
  });
}

export function sendDeadlineReminderEmail({
  to,
  name,
  questionnaireTitle,
  deadline,
  hoursRemaining,
}) {
  return dispatchTemplateEmail('deadline', {
    to,
    name,
    questionnaireTitle,
    deadline,
    hoursRemaining,
  });
}

export const emailService = {
  sendMail,
  renderEmailTemplate,
  dispatchTemplateEmail,
  setEmailQueueDispatcher,
  sendWelcomeEmail,
  sendAccountApprovedEmail,
  sendAccountRejectedEmail,
  sendPasswordResetEmail,
  sendEmailVerificationEmail,
  sendAssessmentPublishedEmail,
  sendDeadlineReminderEmail,
};

export default emailService;
