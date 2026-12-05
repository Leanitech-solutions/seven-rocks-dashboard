import nodemailer from 'nodemailer';
import { LEGAL_ENTITY } from './legalEntity';

function buildEmailFooterHtml(extraLine?: string): string {
  const year = new Date().getFullYear();
  return `
          <div class="footer">
            &copy; ${year} ${LEGAL_ENTITY.legalName}. All rights reserved.<br>
            ${LEGAL_ENTITY.fullAddress} &bull; UID: ${LEGAL_ENTITY.uidNr}<br>
            Privacy Contact: ${LEGAL_ENTITY.privacyEmail}${extraLine ? `<br>${extraLine}` : ''}
          </div>`;
}

export interface SendEmailOptions {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
  from?: string;
  replyTo?: string;
  attachments?: any[];
}

export interface SendOnboardingEmailParams {
  toEmail: string;
  tenantName: string;
  onboardingUrl: string;
  token: string;
  roomNumber?: string;
  propertyLocation?: string;
}

export interface SendInvoiceEmailParams {
  toEmail: string;
  tenantName: string;
  invoiceId: string;
  amount: number | string;
  dueDate: string;
  description?: string;
  portalUrl?: string;
}

export interface SendTicketEmailParams {
  toEmail: string;
  tenantName: string;
  ticketId: string;
  subject: string;
  status: string;
  updateNotes?: string;
  portalUrl?: string;
}

export interface SendPasswordResetEmailParams {
  toEmail: string;
  userName?: string;
  resetUrl: string;
  token: string;
}

export interface EmailTransportInfo {
  transporter: nodemailer.Transporter;
  type: 'gmail' | 'smtp';
  fromEmail: string;
  user: string;
}

/**
 * Creates the Nodemailer transporter based on available environment variables.
 * Prioritizes GOOGLE_APP_PASSWORD for direct Gmail SMTP authentication.
 * Throws if no valid email credentials are configured.
 */
export function getEmailTransporterInfo(): EmailTransportInfo {
  const googleAppPassword = process.env.GOOGLE_APP_PASSWORD
    ? process.env.GOOGLE_APP_PASSWORD.replace(/\s+/g, '')
    : undefined;

  const emailUser =
    process.env.GOOGLE_EMAIL ||
    process.env.GOOGLE_USER ||
    process.env.SMTP_USER ||
    process.env.EMAIL_USER ||
    process.env.GMAIL_USER ||
    '';

  const smtpHost = process.env.SMTP_HOST;
  const smtpPort = Number(process.env.SMTP_PORT) || 587;
  const smtpPass = process.env.SMTP_PASS;
  const smtpSecure = process.env.SMTP_SECURE === 'true' || smtpPort === 465;

  const fromEmail = process.env.SMTP_FROM || `"Seven Rocks GmbH" <${emailUser}>`;

  // 1. Gmail Transport via Google App Password
  if (googleAppPassword && emailUser) {
    const transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: emailUser,
        pass: googleAppPassword,
      },
    });

    return { transporter, type: 'gmail', fromEmail, user: emailUser };
  }

  // 2. Standard SMTP Transport
  if (smtpHost && emailUser && (smtpPass || googleAppPassword)) {
    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpSecure,
      auth: {
        user: emailUser,
        pass: smtpPass || googleAppPassword,
      },
    });

    return { transporter, type: 'smtp', fromEmail, user: emailUser };
  }

  // No valid credentials — fail explicitly
  throw new Error(
    'Email transport not configured. Set GOOGLE_EMAIL + GOOGLE_APP_PASSWORD (or SMTP_HOST + SMTP_USER + SMTP_PASS) in .env.local.'
  );
}

/**
 * Generic email sender with comprehensive logging and error handling.
 */
export async function sendEmail({
  to,
  subject,
  html,
  text,
  from,
  replyTo,
  attachments,
}: SendEmailOptions): Promise<{
  success: boolean;
  messageId?: string;
  error?: string;
}> {
  const { transporter, type, fromEmail, user } = getEmailTransporterInfo();
  const activeFrom = from || fromEmail;
  const toRecipient = Array.isArray(to) ? to.join(', ') : to;

  console.log(`📧 [EMAIL] ${type.toUpperCase()} | To: ${toRecipient} | Subject: ${subject} | From: ${user}`);

  try {
    const info = await transporter.sendMail({
      from: activeFrom,
      to,
      subject,
      text: text || html.replace(/<[^>]*>?/gm, ''),
      html,
      replyTo: replyTo || fromEmail,
      attachments,
    });

    console.log(`✅ [EMAIL] Delivered. Message ID: ${info.messageId}`);

    return {
      success: true,
      messageId: info.messageId,
    };
  } catch (error: any) {
    console.error('❌ [EMAIL] Delivery failed:', error.message);

    return {
      success: false,
      error: error.message || 'Email delivery failed',
    };
  }
}

/**
 * Sends a branded resident onboarding invitation email.
 */
export async function sendTenantOnboardingEmail({
  toEmail,
  tenantName,
  onboardingUrl,
  token,
  roomNumber,
  propertyLocation,
}: SendOnboardingEmailParams): Promise<{ success: boolean; messageId?: string; error?: string }> {
  const subject = `Welcome to Seven Rocks! Set up your resident account`;

  const htmlContent = `
    <!DOCTYPE html>
    <html lang="en">
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>${subject}</title>
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f1f5f9; margin: 0; padding: 24px 12px; color: #1e293b; }
          .container { max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 16px; padding: 36px 32px; border: 1px solid #e2e8f0; box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.04); }
          .brand { font-size: 20px; font-weight: 800; color: #059669; letter-spacing: -0.5px; margin-bottom: 24px; text-transform: uppercase; }
          h2 { color: #0f172a; font-size: 22px; font-weight: 700; margin-top: 0; margin-bottom: 12px; }
          p { font-size: 15px; line-height: 1.6; color: #475569; margin: 12px 0; }
          .highlight-box { background: #f8fafc; border-left: 4px solid #059669; border-radius: 6px; padding: 14px 18px; margin: 20px 0; }
          .highlight-box div { font-size: 13px; color: #334155; margin: 4px 0; }
          .highlight-box strong { color: #0f172a; }
          .btn-container { margin: 28px 0; text-align: center; }
          .btn { background-color: #059669; color: #ffffff !important; padding: 14px 28px; text-decoration: none; border-radius: 10px; font-weight: 700; font-size: 15px; display: inline-block; box-shadow: 0 4px 12px rgba(5, 150, 105, 0.25); }
          .link-box { background: #f8fafc; padding: 12px; border-radius: 8px; font-family: monospace; font-size: 12px; color: #334155; word-break: break-all; margin-top: 16px; border: 1px solid #cbd5e1; }
          .footer { margin-top: 32px; font-size: 12px; color: #94a3b8; border-top: 1px solid #f1f5f9; padding-top: 20px; text-align: center; line-height: 1.5; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="brand">Seven Rocks GmbH</div>
          <h2>Welcome, ${tenantName}!</h2>
          <p>Your resident profile has been created. To activate your account and access your personal Resident Portal, please set your password by clicking the button below:</p>
          
          ${roomNumber || propertyLocation ? `
          <div class="highlight-box">
            ${roomNumber ? `<div><strong>Assigned Room:</strong> ${roomNumber}</div>` : ''}
            ${propertyLocation ? `<div><strong>Property:</strong> ${propertyLocation}</div>` : ''}
            <div><strong>Access Token:</strong> <span style="font-family: monospace;">${token}</span></div>
          </div>
          ` : ''}

          <div class="btn-container">
            <a href="${onboardingUrl}" class="btn" target="_blank">Complete Account Setup & Set Password</a>
          </div>

          <p style="font-size: 13px;">Or copy and paste this link into your web browser:</p>
          <div class="link-box">${onboardingUrl}</div>

          <p style="margin-top: 24px; font-size: 13px; color: #64748b;">
            <em>Note: This invitation link is valid for 7 days. If you experience any issues, please contact your building administration team.</em>
          </p>

          ${buildEmailFooterHtml()}
        </div>
      </body>
    </html>
  `;

  const textContent = `Welcome ${tenantName},\n\nYour resident profile has been created at ${LEGAL_ENTITY.legalName} (${LEGAL_ENTITY.fullAddress}).\n\nPlease complete your account setup and choose your password by visiting the following link:\n\n${onboardingUrl}\n\nThis onboarding link is valid for 7 days.\n\n— ${LEGAL_ENTITY.legalName} Team`;

  return sendEmail({
    to: toEmail,
    subject,
    html: htmlContent,
    text: textContent,
  });
}

/**
 * Sends an invoice payment notification email to a resident.
 */
export async function sendInvoiceNotificationEmail({
  toEmail,
  tenantName,
  invoiceId,
  amount,
  dueDate,
  description,
  portalUrl,
}: SendInvoiceEmailParams): Promise<{ success: boolean; messageId?: string; error?: string }> {
  const formattedAmount = typeof amount === 'number' ? `€${amount.toFixed(2)}` : amount;
  const subject = `Seven Rocks Invoice ${invoiceId}: ${formattedAmount} due on ${dueDate}`;

  const htmlContent = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px; color: #1e293b; }
          .card { max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 16px; padding: 32px; border: 1px solid #e2e8f0; }
          .brand { font-size: 18px; font-weight: 800; color: #059669; margin-bottom: 20px; text-transform: uppercase; }
          .invoice-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 18px; margin: 20px 0; }
          .btn { background-color: #059669; color: #ffffff !important; padding: 12px 24px; text-decoration: none; border-radius: 8px; font-weight: 700; display: inline-block; }
          .footer { margin-top: 28px; font-size: 12px; color: #94a3b8; border-top: 1px solid #f1f5f9; padding-top: 16px; text-align: center; }
        </style>
      </head>
      <body>
        <div class="card">
          <div class="brand">Seven Rocks GmbH</div>
          <h2>Invoice Notification</h2>
          <p>Dear ${tenantName},</p>
          <p>A new invoice has been generated for your stay at Seven Rocks:</p>
          <div class="invoice-box">
            <p style="margin: 4px 0;"><strong>Invoice ID:</strong> ${invoiceId}</p>
            <p style="margin: 4px 0;"><strong>Total Amount:</strong> ${formattedAmount}</p>
            <p style="margin: 4px 0;"><strong>Due Date:</strong> ${dueDate}</p>
            ${description ? `<p style="margin: 4px 0;"><strong>Description:</strong> ${description}</p>` : ''}
          </div>
          ${portalUrl ? `
          <div style="text-align: center; margin: 24px 0;">
            <a href="${portalUrl}" class="btn" target="_blank">View Invoice in Resident Portal</a>
          </div>
          ` : ''}
          ${buildEmailFooterHtml()}
        </div>
      </body>
    </html>
  `;

  return sendEmail({
    to: toEmail,
    subject,
    html: htmlContent,
  });
}

/**
 * Tests transport connection and returns configuration diagnostics.
 */
export async function verifyEmailTransport(): Promise<{
  type: 'gmail' | 'smtp';
  verified: boolean;
  user: string;
  error?: string;
}> {
  const { transporter, type, user } = getEmailTransporterInfo();

  try {
    await transporter.verify();
    return { type, verified: true, user };
  } catch (err: any) {
    return {
      type,
      verified: false,
      user,
      error: err.message || 'SMTP Connection Verification Failed',
    };
  }
}

/**
 * Sends a maintenance ticket update email to a resident.
 */
export async function sendTicketUpdateEmail({
  toEmail,
  tenantName,
  ticketId,
  subject,
  status,
  updateNotes,
  portalUrl,
}: SendTicketEmailParams): Promise<{ success: boolean; messageId?: string; error?: string }> {
  const emailSubject = `Update on your maintenance ticket ${ticketId}: ${subject}`;

  const htmlContent = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px; color: #1e293b; }
          .card { max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 16px; padding: 32px; border: 1px solid #e2e8f0; }
          .brand { font-size: 18px; font-weight: 800; color: #059669; margin-bottom: 20px; text-transform: uppercase; }
          .ticket-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 18px; margin: 20px 0; }
          .btn { background-color: #059669; color: #ffffff !important; padding: 12px 24px; text-decoration: none; border-radius: 8px; font-weight: 700; display: inline-block; }
          .footer { margin-top: 28px; font-size: 12px; color: #94a3b8; border-top: 1px solid #f1f5f9; padding-top: 16px; text-align: center; }
        </style>
      </head>
      <body>
        <div class="card">
          <div class="brand">Seven Rocks GmbH</div>
          <h2>Ticket Update</h2>
          <p>Dear ${tenantName},</p>
          <p>There is an update on your maintenance request:</p>
          <div class="ticket-box">
            <p style="margin: 4px 0;"><strong>Ticket ID:</strong> ${ticketId}</p>
            <p style="margin: 4px 0;"><strong>Subject:</strong> ${subject}</p>
            <p style="margin: 4px 0;"><strong>Status:</strong> ${status}</p>
            ${updateNotes ? `<p style="margin: 4px 0;"><strong>Update Notes:</strong> ${updateNotes}</p>` : ''}
          </div>
          ${portalUrl ? `
          <div style="text-align: center; margin: 24px 0;">
            <a href="${portalUrl}" class="btn" target="_blank">View Ticket in Resident Portal</a>
          </div>
          ` : ''}
          ${buildEmailFooterHtml()}
        </div>
      </body>
    </html>
  `;

  return sendEmail({
    to: toEmail,
    subject: emailSubject,
    html: htmlContent,
  });
}

/**
 * Sends a secure password reset link email to a resident or administrator.
 */
export async function sendPasswordResetEmail({
  toEmail,
  userName,
  resetUrl,
  token,
}: SendPasswordResetEmailParams): Promise<{ success: boolean; messageId?: string; error?: string }> {
  const subject = `Reset your Seven Rocks account password`;

  const htmlContent = `
    <!DOCTYPE html>
    <html lang="en">
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>${subject}</title>
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f1f5f9; margin: 0; padding: 24px 12px; color: #1e293b; }
          .container { max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 16px; padding: 36px 32px; border: 1px solid #e2e8f0; box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.04); }
          .brand { font-size: 20px; font-weight: 800; color: #059669; letter-spacing: -0.5px; margin-bottom: 24px; text-transform: uppercase; }
          h2 { color: #0f172a; font-size: 22px; font-weight: 700; margin-top: 0; margin-bottom: 12px; }
          p { font-size: 15px; line-height: 1.6; color: #475569; margin: 12px 0; }
          .btn-container { margin: 28px 0; text-align: center; }
          .btn { background-color: #059669; color: #ffffff !important; padding: 14px 28px; text-decoration: none; border-radius: 10px; font-weight: 700; font-size: 15px; display: inline-block; box-shadow: 0 4px 12px rgba(5, 150, 105, 0.25); }
          .link-box { background: #f8fafc; padding: 12px; border-radius: 8px; font-family: monospace; font-size: 12px; color: #334155; word-break: break-all; margin-top: 16px; border: 1px solid #cbd5e1; }
          .warning-text { font-size: 13px; color: #64748b; line-height: 1.5; margin-top: 24px; background: #fffbeb; border-left: 4px solid #f59e0b; padding: 12px 16px; border-radius: 6px; }
          .warning-text strong { color: #92400e; }
          .warning-text ul { margin: 6px 0 0 16px; padding: 0; }
          .footer { margin-top: 32px; font-size: 12px; color: #94a3b8; border-top: 1px solid #f1f5f9; padding-top: 20px; text-align: center; line-height: 1.5; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="brand">Seven Rocks GmbH</div>
          <h2>Password Reset Request</h2>
          <p>Hello ${userName || 'Resident'},</p>
          <p>We received a request to reset the password for your Seven Rocks account (<strong>${toEmail}</strong>). Click the button below to choose a new secure password:</p>
          
          <div class="btn-container">
            <a href="${resetUrl}" class="btn" target="_blank">Reset Password</a>
          </div>

          <p style="font-size: 13px;">Or copy and paste this link into your web browser:</p>
          <div class="link-box">${resetUrl}</div>

          <div class="warning-text">
            <strong>Security Notice:</strong>
            <ul>
              <li>This password reset link is valid for <strong>1 hour</strong> and can only be used once.</li>
              <li>If you did not request this password reset, please ignore this email or contact support if you suspect unauthorized activity. Your current password remains secure.</li>
            </ul>
          </div>

          ${buildEmailFooterHtml()}
        </div>
      </body>
    </html>
  `;

  const textContent = `Hello ${userName || 'Resident'},\n\nWe received a request to reset your Seven Rocks account password (${toEmail}).\n\nPlease visit the link below to set a new password:\n\n${resetUrl}\n\nThis link is valid for 1 hour. If you did not request this, you can safely ignore this email.\n\n— ${LEGAL_ENTITY.legalName} (${LEGAL_ENTITY.fullAddress})`;

  return sendEmail({
    to: toEmail,
    subject,
    html: htmlContent,
    text: textContent,
  });
}

export interface SendPostCheckoutRetentionEmailParams {
  toEmail: string;
  tenantName: string;
  checkoutDate: string;
  roomNumber?: string;
  purgeDate30: string;
  purgeDate90: string;
  retentionUrl: string;
}

/**
 * Sends a GDPR-compliant check-out confirmation email detailing data retention:
 * - 30-day default deletion of personal ID & financial data
 * - Option to extend up to 90 days
 * - 90-day automatic TTL purge off the tenant list
 */
export async function sendPostCheckoutRetentionEmail({
  toEmail,
  tenantName,
  checkoutDate,
  roomNumber,
  purgeDate30,
  purgeDate90,
  retentionUrl,
}: SendPostCheckoutRetentionEmailParams): Promise<{ success: boolean; messageId?: string; error?: string }> {
  const subject = `Seven Rocks GmbH — Check-Out Clearance & Data Retention Options`;

  const extendUrl = `${retentionUrl}&action=extend90`;
  const deleteUrl = `${retentionUrl}&action=delete_now`;

  const htmlContent = `
    <!DOCTYPE html>
    <html lang="en">
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>${subject}</title>
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f1f5f9; margin: 0; padding: 24px 12px; color: #1e293b; }
          .container { max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 16px; padding: 36px 32px; border: 1px solid #e2e8f0; box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.04); }
          .brand { font-size: 20px; font-weight: 800; color: #3c3c2a; letter-spacing: -0.5px; margin-bottom: 24px; text-transform: uppercase; border-bottom: 2px solid #e2e8f0; padding-bottom: 12px; }
          h2 { color: #0f172a; font-size: 22px; font-weight: 700; margin-top: 0; margin-bottom: 12px; }
          p { font-size: 14px; line-height: 1.6; color: #475569; margin: 12px 0; }
          .summary-card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px; margin: 20px 0; }
          .summary-row { display: flex; justify-content: space-between; font-size: 13px; margin: 6px 0; }
          .policy-box { background: #ecfdf5; border-left: 4px solid #059669; padding: 14px 16px; border-radius: 8px; margin: 20px 0; font-size: 13px; color: #065f46; line-height: 1.5; }
          .btn-container { margin: 24px 0; text-align: center; }
          .btn-primary { background-color: #059669; color: #ffffff !important; padding: 12px 24px; text-decoration: none; border-radius: 8px; font-weight: 700; font-size: 14px; display: inline-block; margin: 4px; box-shadow: 0 2px 6px rgba(5, 150, 105, 0.2); }
          .btn-secondary { background-color: #f1f5f9; color: #334155 !important; border: 1px solid #cbd5e1; padding: 12px 24px; text-decoration: none; border-radius: 8px; font-weight: 700; font-size: 14px; display: inline-block; margin: 4px; }
          .btn-danger { background-color: #fee2e2; color: #991b1b !important; border: 1px solid #fecaca; padding: 10px 20px; text-decoration: none; border-radius: 8px; font-weight: 700; font-size: 13px; display: inline-block; margin: 4px; }
          .footer { margin-top: 32px; font-size: 12px; color: #94a3b8; border-top: 1px solid #f1f5f9; padding-top: 20px; text-align: center; line-height: 1.5; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="brand">Seven Rocks GmbH</div>
          <h2>Check-Out Confirmation & Data Retention Notice</h2>
          <p>Dear ${tenantName},</p>
          <p>Thank you for staying with us at Seven Rocks. Your check-out on <strong>${checkoutDate}</strong> has been officially confirmed and room clearance has been recorded.</p>
          
          <div class="summary-card">
            <div style="font-weight: bold; color: #0f172a; margin-bottom: 8px; font-size: 14px;">Stay Summary</div>
            <div class="summary-row"><span>Resident:</span> <strong>${tenantName}</strong></div>
            ${roomNumber ? `<div class="summary-row"><span>Unit:</span> <strong>${roomNumber}</strong></div>` : ''}
            <div class="summary-row"><span>Check-Out Date:</span> <strong>${checkoutDate}</strong></div>
            <div class="summary-row"><span>Default Data Removal Date (30 Days):</span> <strong style="color: #b45309;">${purgeDate30}</strong></div>
            <div class="summary-row"><span>Maximum TTL Retention (90 Days):</span> <strong style="color: #059669;">${purgeDate90}</strong></div>
          </div>

          <div class="policy-box">
            <strong>Privacy & Data Minimization Governance:</strong>
            <p style="margin: 6px 0;">Under our data retention policy, all personal identification documents (ID/Passport), uploaded contracts, handover photos, credentials, and operational residency logs are scheduled for permanent erasure and anonymization on the <strong>30th day</strong> after check-out (<strong>${purgeDate30}</strong>).</p>
            <p style="margin: 6px 0;"><strong>Statutory Accounting Note (BAO § 132):</strong> Financial ledger invoices must be retained for 7 years under Austrian commercial and tax retention law and are excluded from early operational deletion.</p>
            <p style="margin: 6px 0;"><strong>Need operational stay records longer?</strong> You can extend your operational retention window up to <strong>90 days</strong> (until <strong>${purgeDate90}</strong>), or request immediate operational erasure.</p>
            <p style="margin: 6px 0;">On the 90th day, all remaining operational personal data and uploaded files are automatically and permanently erased via our Time-To-Live (TTL) policy.</p>
          </div>

          <div class="btn-container">
            <a href="${extendUrl}" class="btn-primary" target="_blank">Extend Retention to 90 Days</a>
            <a href="${retentionUrl}" class="btn-secondary" target="_blank">Manage Retention Preferences</a>
            <br>
            <a href="${deleteUrl}" class="btn-danger" target="_blank" style="margin-top: 12px;">Delete My Data Immediately</a>
          </div>

          <p style="font-size: 13px; color: #64748b; text-align: center;">
            You can also copy and paste your direct retention management link:<br>
            <a href="${retentionUrl}" style="color: #059669; word-break: break-all;">${retentionUrl}</a>
          </p>

          ${buildEmailFooterHtml('Data Governance &amp; GDPR / BAO § 132 Compliance')}
        </div>
      </body>
    </html>
  `;

  const textContent = `Dear ${tenantName},\n\nThank you for staying at ${LEGAL_ENTITY.legalName}. Your check-out on ${checkoutDate} has been confirmed.\n\nData Retention Notice:\nUnder our privacy policy, your operational stay data, ID/passport scans, uploaded contracts, handover photos, and credentials are scheduled for permanent erasure and anonymization on the 30th day after check-out (${purgeDate30}).\n\nStatutory Accounting Note (BAO § 132):\nAccounting invoices must be preserved for 7 years under Austrian fiscal law (BAO § 132) and are excluded from early operational deletion.\n\nYou can extend operational stay-record retention up to 90 days (until ${purgeDate90}), or request immediate operational erasure:\n\n- Extend Operational Retention to 90 Days: ${extendUrl}\n- Manage Preferences: ${retentionUrl}\n- Delete Operational Records Immediately: ${deleteUrl}\n\nRemaining operational personal data is automatically erased via TTL on the 90th day.\n\n— ${LEGAL_ENTITY.legalName} (${LEGAL_ENTITY.fullAddress})`;

  return sendEmail({
    to: toEmail,
    subject,
    html: htmlContent,
    text: textContent,
  });
}

