import { Lead, SiteBranding, EmailLog, EmailSettings } from '../types';
import { saveEmailLogToFirestore, subscribeToFirestoreEmailLogs } from './firebase';
import {
  generateProposalPdfBase64,
  getProposalPdfFilename,
  getProposalLineItems,
  fetchCompanyProfileAttachment,
  SIMPLY_BIZ_BUSINESS_CARD,
  COMPANY_PROFILE_PDF_FILENAME,
} from './pdfProposal';

const EMAIL_STORAGE_KEY = 'simplybiz_sent_emails_v1';

export interface RealEmailDispatchResult {
  ok: boolean;
  status: EmailLog['status'];
  note: string;
}

export interface EmailAttachmentPayload {
  filename: string;
  contentBase64: string;
  contentType: string;
}

export interface ServerSmtpStatus {
  configured: boolean;
  provider?: string;
  smtpConfigured?: boolean;
  resendConfigured?: boolean;
  smtpHost?: string;
  smtpUser?: string;
  adminLeadEmail?: string;
}

export const GOOGLE_APPS_SCRIPT_TEMPLATE = `function doPost(e) {
  try {
    var data = JSON.parse(e.postData.contents);
    var recipients = Array.isArray(data.recipients) && data.recipients.length
      ? data.recipients.join(',')
      : Session.getActiveUser().getEmail();
    var attachments = [];
    if (Array.isArray(data.attachments)) {
      for (var i = 0; i < data.attachments.length; i++) {
        var att = data.attachments[i];
        if (att && att.contentBase64 && att.filename) {
          attachments.push(
            Utilities.newBlob(
              Utilities.base64Decode(att.contentBase64),
              att.contentType || 'application/pdf',
              att.filename
            )
          );
        }
      }
    }
    var mailOptions = {
      to: recipients,
      replyTo: data.replyTo || (data.lead && data.lead.email ? data.lead.email : undefined),
      subject: data.subject || 'New Simply Biz Quote Request',
      htmlBody: data.htmlBody || 'New quote received.'
    };
    if (attachments.length > 0) {
      mailOptions.attachments = attachments;
    }
    MailApp.sendEmail(mailOptions);
    return ContentService
      .createTextOutput(JSON.stringify({ success: true }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ success: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}`;

async function fetchWithTimeout(
  input: string,
  init: RequestInit = {},
  timeoutMs = 7000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function checkServerSmtpStatus(): Promise<ServerSmtpStatus> {
  try {
    const res = await fetchWithTimeout('/api/email/status', {}, 2500);
    const ct = res.headers.get('content-type') || '';
    if (!res.ok || !ct.includes('application/json')) {
      return { configured: false };
    }
    return (await res.json()) as ServerSmtpStatus;
  } catch {
    return { configured: false };
  }
}

/**
 * Parses comma, semicolon, or whitespace-separated email lists into clean unique addresses.
 */
export function parseNotificationEmails(raw?: string, fallback = 'info@simply-biz.com'): string[] {
  const source = (raw || '').trim() || fallback;
  const parts = source
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter((s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s));

  if (parts.length > 0) {
    return Array.from(new Set(parts));
  }
  return fallback ? [fallback] : [];
}

/**
 * Generates an official, beautifully styled Customer Confirmation HTML email.
 */
export function generateCustomerEmail(
  lead: Lead,
  branding: SiteBranding,
  pdfFilename?: string
): { subject: string; html: string } {
  const subject = `Welcome to Simply Biz — Your Inquiry Confirmation & Company Profile [Ref: ${lead.id}]`;
  const proposalFilename = pdfFilename || getProposalPdfFilename(lead);
  const { totalAed } = getProposalLineItems(lead);
  const formattedDate = new Date(lead.createdAt || Date.now()).toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short',
  });

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${subject}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f0f4f8; margin: 0; padding: 24px; color: #1e293b; }
    .container { max-width: 620px; margin: 0 auto; background: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 25px rgba(0, 16, 107, 0.08); border: 1px solid #e2e8f0; }
    .header { background: linear-gradient(135deg, #00106b 0%, #001f99 100%); padding: 36px 32px; text-align: center; color: #ffffff; border-bottom: 5px solid #f85508; }
    .logo-badge { display: inline-block; background: #ffffff; padding: 10px 24px; border-radius: 12px; margin-bottom: 16px; box-shadow: 0 4px 12px rgba(0,0,0,0.15); }
    .header h1 { margin: 12px 0 6px 0; font-size: 22px; font-weight: 800; letter-spacing: -0.5px; }
    .header p { margin: 0; font-size: 13px; color: #cbd5e1; }
    .content { padding: 32px; }
    .salutation { font-size: 18px; font-weight: 800; color: #00106b; margin-bottom: 12px; }
    .intro { font-size: 14px; line-height: 1.65; color: #475569; margin-bottom: 22px; }
    .ref-card { background: #f8fafc; border: 1px solid #e2e8f0; border-left: 4px solid #f85508; border-radius: 8px; padding: 14px 18px; margin-bottom: 18px; }
    .ref-title { font-size: 11px; text-transform: uppercase; letter-spacing: 1px; color: #64748b; font-weight: 700; margin-bottom: 4px; }
    .ref-code { font-family: 'Courier New', monospace; font-size: 16px; font-weight: 800; color: #00106b; }
    .pdf-box { background: #fff7f3; border: 1px solid #fed7aa; border-radius: 10px; padding: 14px 18px; margin-bottom: 22px; }
    .pdf-title { font-size: 13px; font-weight: 800; color: #00106b; margin-bottom: 6px; }
    .pdf-meta { font-size: 12px; color: #475569; margin: 0; line-height: 1.5; }
    .card-box { background: #00106b; color: #ffffff; border-radius: 12px; padding: 20px 22px; margin-bottom: 24px; border-left: 5px solid #f85508; }
    .card-label { font-size: 10px; text-transform: uppercase; letter-spacing: 1.2px; color: #fdba74; font-weight: 800; margin-bottom: 6px; }
    .card-name { font-size: 17px; font-weight: 800; color: #ffffff; margin: 0; }
    .card-role { font-size: 12px; color: #cbd5e1; margin: 2px 0 12px 0; }
    .card-links { font-size: 12px; color: #e2e8f0; line-height: 1.75; }
    .card-links a { color: #ffffff; text-decoration: none; font-weight: 600; }
    .details-table { width: 100%; border-collapse: collapse; margin-bottom: 24px; border-radius: 8px; overflow: hidden; border: 1px solid #e2e8f0; }
    .details-table th, .details-table td { padding: 12px 16px; text-align: left; font-size: 13px; }
    .details-table th { background: #00106b; color: #ffffff; font-weight: 700; font-size: 12px; text-transform: uppercase; letter-spacing: 0.5px; }
    .details-table tr:nth-child(even) { background: #f8fafc; }
    .details-table td:first-child { font-weight: 600; color: #475569; width: 38%; }
    .details-table td:last-child { color: #00106b; font-weight: 700; }
    .timeline-box { background: #fef3c7; border: 1px solid #fde68a; border-radius: 10px; padding: 16px; margin-bottom: 24px; }
    .timeline-title { font-size: 13px; font-weight: 700; color: #92400e; margin-bottom: 6px; }
    .timeline-desc { font-size: 12px; color: #78350f; line-height: 1.5; margin: 0; }
    .advisor-cta { background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 12px; padding: 20px; text-align: center; margin-bottom: 24px; }
    .advisor-cta h3 { margin: 0 0 6px 0; font-size: 15px; color: #166534; font-weight: 700; }
    .advisor-cta p { margin: 0 0 16px 0; font-size: 12px; color: #15803d; }
    .whatsapp-btn { display: inline-block; background-color: #25D366; color: #ffffff; text-decoration: none; padding: 11px 24px; border-radius: 10px; font-weight: 700; font-size: 13px; }
    .footer { background: #00106b; padding: 24px 32px; text-align: center; color: #cbd5e1; font-size: 12px; line-height: 1.6; }
    .footer a { color: #f85508; text-decoration: none; font-weight: 600; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="logo-badge">
        <strong style="color: #00106b; font-size: 18px; font-weight: 900; letter-spacing: -0.5px;">Simply<span style="color: #f85508;">Biz</span></strong>
      </div>
      <h1>Welcome to Simply Biz</h1>
      <p>UAE Business Setup &amp; Corporate Services • Company Profile &amp; Quote Confirmation</p>
    </div>

    <div class="content">
      <div class="salutation">Welcome, ${escapeHtml(lead.name)}!</div>
      <p class="intro">
        Thank you for sharing your details with us. Your dedicated Senior Account Manager, <strong>Mr. ${escapeHtml(SIMPLY_BIZ_BUSINESS_CARD.fullName)}</strong>, is reviewing your information and will reach out to you soon to discuss the next steps.
      </p>
      <p class="intro" style="margin-top: -12px;">
        At <strong>Simply Biz</strong>, we guide entrepreneurs and investors seamlessly across Dubai Mainland and 40+ UAE Free Zones — from activity selection and trade licence issuance to investor residence visas and corporate bank account advisory.
      </p>

      <div class="ref-card">
        <div class="ref-title">Inquiry Reference Number</div>
        <div class="ref-code">${lead.id}</div>
        <div style="font-size: 11px; color: #64748b; margin-top: 4px;">Submitted: ${formattedDate}</div>
      </div>

      <div class="pdf-box">
        <div class="pdf-title">Attached Documents Included With This Email:</div>
        <p class="pdf-meta">
          1. <strong>${escapeHtml(COMPANY_PROFILE_PDF_FILENAME)}</strong> — Official Simply Biz overview of our Company Formation, Free Zone &amp; Mainland Licensing, Residence Visas, and Corporate Banking Advisory.${
            lead.budget === 'Tailored Consultation'
              ? ''
              : `<br>2. <strong>${escapeHtml(proposalFilename)}</strong> — Preliminary Itemized Proposal Document (Est. AED ${totalAed.toLocaleString()}, Zero Hidden Fees).`
          }
        </p>
      </div>

      <div class="card-box">
        <div class="card-label">Your Dedicated Point of Contact</div>
        <div class="card-name">${escapeHtml(SIMPLY_BIZ_BUSINESS_CARD.fullName)}</div>
        <div class="card-role">${escapeHtml(SIMPLY_BIZ_BUSINESS_CARD.role)}</div>
        <div class="card-links">
          Phone / WhatsApp: <a href="${SIMPLY_BIZ_BUSINESS_CARD.phoneHref}">${escapeHtml(SIMPLY_BIZ_BUSINESS_CARD.phone)}</a><br>
          Email: <a href="mailto:${SIMPLY_BIZ_BUSINESS_CARD.email}">${escapeHtml(SIMPLY_BIZ_BUSINESS_CARD.email)}</a><br>
          Website: <a href="${SIMPLY_BIZ_BUSINESS_CARD.websiteUrl}">${escapeHtml(SIMPLY_BIZ_BUSINESS_CARD.website)}</a><br>
          Office: ${escapeHtml(SIMPLY_BIZ_BUSINESS_CARD.address)}
        </div>
      </div>

      <table class="details-table">
        <thead>
          <tr>
            <th colspan="2">Your Submitted Setup Specifications</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Target Jurisdiction:</td>
            <td>${escapeHtml(lead.jurisdiction)}</td>
          </tr>
          <tr>
            <td>Business Sector / Activity:</td>
            <td>${escapeHtml(lead.activityType || 'Corporate Formation')}</td>
          </tr>
          <tr>
            <td>Visas Required:</td>
            <td>${lead.visasNeeded} Investor / Partner / Employee Visa(s)</td>
          </tr>
          <tr>
            <td>Company / Venture Name:</td>
            <td>${escapeHtml(lead.company || 'New UAE Enterprise')}</td>
          </tr>
          <tr>
            <td>Budget Estimation:</td>
            <td>${escapeHtml(lead.budget || 'Tailored Proposal')}</td>
          </tr>
          <tr>
            <td>Contact Phone / WhatsApp:</td>
            <td>${escapeHtml(lead.phone)}</td>
          </tr>
          ${lead.message ? `
          <tr>
            <td>Additional Notes:</td>
            <td style="font-weight: 400; color: #334155;">${escapeHtml(lead.message)}</td>
          </tr>` : ''}
        </tbody>
      </table>

      <div class="timeline-box">
        <div class="timeline-title">Guaranteed 2-Hour Personal Response</div>
        <p class="timeline-desc">
          Your Senior Account Manager will review your business activity and reply within 2 business hours with clear steps, required documents, and fixed authority fees before you apply.
        </p>
      </div>

      <div class="advisor-cta">
        <h3>Need to speak with your account manager right away?</h3>
        <p>Connect directly with ${escapeHtml(SIMPLY_BIZ_BUSINESS_CARD.fullName)} on WhatsApp for immediate assistance.</p>
        <a class="whatsapp-btn" href="https://wa.me/${SIMPLY_BIZ_BUSINESS_CARD.whatsappDigits}?text=${encodeURIComponent(`Hello ${SIMPLY_BIZ_BUSINESS_CARD.fullName}, my inquiry reference is ${lead.id}. I would like to discuss my UAE business setup.`)}">
          Chat Live on WhatsApp (${SIMPLY_BIZ_BUSINESS_CARD.phone})
        </a>
      </div>

      <p style="font-size: 13px; color: #64748b; margin: 0; text-align: center;">
        Warm regards,<br>
        <strong style="color: #00106b;">${escapeHtml(SIMPLY_BIZ_BUSINESS_CARD.fullName)} &amp; Simply Biz Advisory Team</strong><br>
        <span style="font-size: 11px;">${escapeHtml(SIMPLY_BIZ_BUSINESS_CARD.address)}</span>
      </p>
    </div>

    <div class="footer">
      <div>Simply Biz Business Setup Services LLC</div>
      <div>Direct Line: <a href="${SIMPLY_BIZ_BUSINESS_CARD.phoneHref}">${SIMPLY_BIZ_BUSINESS_CARD.phone}</a> | Email: <a href="mailto:${branding.siteEmail || 'info@simply-biz.com'}">${branding.siteEmail || 'info@simply-biz.com'}</a></div>
      <div style="margin-top: 8px; font-size: 11px; color: #94a3b8;">
        &copy; ${new Date().getFullYear()} Simply Biz. All rights reserved. ${SIMPLY_BIZ_BUSINESS_CARD.website}
      </div>
    </div>
  </div>
</body>
</html>`;

  return { subject, html };
}

/**
 * Generates an executive Admin Notification HTML email for the configured recipient address(es).
 */
export function generateAdminEmail(
  lead: Lead,
  _branding: SiteBranding,
  recipientSummary = 'info@simply-biz.com',
  subjectPrefix = '[Simply Biz Quote]'
): { subject: string; html: string } {
  const prefix = subjectPrefix.trim() ? `${subjectPrefix.trim()} ` : '';
  const subject = `${prefix}New Quote Lead: ${lead.name} (${lead.jurisdiction} - ${lead.visasNeeded} Visas) [${lead.id}]`;
  const cleanPhone = lead.phone.replace(/[^0-9]/g, '');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(subject)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f0f4f8; margin: 0; padding: 24px; color: #1e293b; }
    .container { max-width: 640px; margin: 0 auto; background: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 25px rgba(0, 16, 107, 0.12); border: 2px solid #00106b; }
    .header { background: #00106b; padding: 28px 32px; color: #ffffff; }
    .badge { display: inline-block; background: #f85508; color: #ffffff; padding: 4px 10px; border-radius: 6px; font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 8px; }
    .header h1 { margin: 4px 0 0 0; font-size: 20px; font-weight: 800; }
    .content { padding: 32px; }
    .lead-meta { display: flex; justify-content: space-between; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px 18px; margin-bottom: 24px; font-size: 12px; }
    .lead-table { width: 100%; border-collapse: collapse; margin-bottom: 24px; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden; }
    .lead-table th { background: #f1f5f9; padding: 10px 14px; text-align: left; font-size: 12px; color: #475569; text-transform: uppercase; font-weight: 700; }
    .lead-table td { padding: 12px 14px; font-size: 13px; border-bottom: 1px solid #f1f5f9; }
    .lead-table td:first-child { width: 35%; font-weight: 600; color: #64748b; }
    .lead-table td:last-child { font-weight: 700; color: #00106b; }
    .message-box { background: #f8fafc; border-left: 4px solid #00106b; padding: 14px 18px; border-radius: 6px; margin-bottom: 24px; }
    .message-box strong { font-size: 12px; text-transform: uppercase; color: #475569; display: block; margin-bottom: 6px; }
    .message-box p { margin: 0; font-size: 13px; color: #1e293b; line-height: 1.5; }
    .action-row { display: flex; gap: 10px; margin-bottom: 24px; flex-wrap: wrap; }
    .btn { display: inline-block; padding: 10px 18px; border-radius: 8px; text-decoration: none; font-size: 12px; font-weight: 700; text-align: center; }
    .btn-primary { background: #00106b; color: #ffffff; }
    .btn-whatsapp { background: #25D366; color: #ffffff; }
    .btn-outline { background: #ffffff; border: 1px solid #cbd5e1; color: #334155; }
    .footer { background: #f8fafc; border-top: 1px solid #e2e8f0; padding: 16px 32px; font-size: 11px; color: #94a3b8; text-align: center; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <span class="badge">Inbound Website Quote</span>
      <h1>New Quote Request: ${escapeHtml(lead.name)}</h1>
      <div style="font-size: 12px; color: #93c5fd; margin-top: 4px;">Destination: ${escapeHtml(lead.jurisdiction)} · ${lead.visasNeeded} Visa(s)</div>
    </div>

    <div class="content">
      <div class="lead-meta">
        <div><strong>Lead ID:</strong> <span style="font-family: monospace; color: #00106b; font-weight: 800;">${lead.id}</span></div>
        <div><strong>Time:</strong> ${new Date(lead.createdAt || Date.now()).toLocaleString()}</div>
      </div>

      <table class="lead-table">
        <thead>
          <tr>
            <th colspan="2">Prospect Information</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Client Full Name:</td>
            <td>${escapeHtml(lead.name)}</td>
          </tr>
          <tr>
            <td>Email Address:</td>
            <td><a href="mailto:${lead.email}" style="color: #00106b; text-decoration: underline;">${escapeHtml(lead.email)}</a></td>
          </tr>
          <tr>
            <td>Phone / WhatsApp:</td>
            <td><a href="tel:${lead.phone}" style="color: #00106b; text-decoration: none;">${escapeHtml(lead.phone)}</a></td>
          </tr>
          <tr>
            <td>Company Name:</td>
            <td>${escapeHtml(lead.company || 'Not Specified')}</td>
          </tr>
          <tr>
            <td>Target Jurisdiction:</td>
            <td><span style="background: #e0e7ff; color: #3730a3; padding: 2px 8px; border-radius: 4px;">${escapeHtml(lead.jurisdiction)}</span></td>
          </tr>
          <tr>
            <td>Business Activity:</td>
            <td>${escapeHtml(lead.activityType || 'Not Specified')}</td>
          </tr>
          <tr>
            <td>Visas Required:</td>
            <td>${lead.visasNeeded} Visa(s)</td>
          </tr>
          <tr>
            <td>Budget Estimation:</td>
            <td>${escapeHtml(lead.budget || 'Custom')}</td>
          </tr>
        </tbody>
      </table>

      ${lead.message ? `
      <div class="message-box">
        <strong>Client Message / Scope:</strong>
        <p>${escapeHtml(lead.message)}</p>
      </div>` : ''}

      <div style="font-size: 12px; font-weight: 700; color: #475569; margin-bottom: 8px; text-transform: uppercase;">
        ⚡ Immediate Sales Actions:
      </div>
      <div class="action-row">
        <a class="btn btn-whatsapp" href="https://wa.me/${cleanPhone}?text=${encodeURIComponent(`Hello ${lead.name}, thank you for requesting a quote from Simply Biz UAE. I am following up on your request #${lead.id}.`)}" target="_blank">
          Chat on WhatsApp
        </a>
        <a class="btn btn-primary" href="mailto:${lead.email}?subject=${encodeURIComponent(`Simply Biz: Itemized Quote Proposal for ${lead.name} [Ref: ${lead.id}]`)}">
          Reply via Email
        </a>
        <a class="btn btn-outline" href="tel:${lead.phone}">
          Call Prospect
        </a>
      </div>
    </div>

    <div class="footer">
      Automated dispatch from Simply Biz Quote Gateway • Recipient(s): ${escapeHtml(recipientSummary)}
    </div>
  </div>
</body>
</html>`;

  return { subject, html };
}

function escapeHtml(text: string): string {
  if (!text) return '';
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

async function dispatchViaFormSubmit(
  recipients: string[],
  lead: Lead,
  subject: string,
  settings?: EmailSettings
): Promise<RealEmailDispatchResult> {
  const primary = recipients[0];
  if (!primary) {
    return { ok: false, status: 'Failed', note: 'No notification email address configured.' };
  }

  const customerEmail =
    lead.email && lead.email.toLowerCase() !== primary.toLowerCase()
      ? lead.email
      : 'prospect@simply-biz.com';

  const payload: Record<string, string> = {
    _subject: subject,
    _replyto: customerEmail,
    _template: 'table',
    _captcha: 'false',
    name: lead.name,
    email: customerEmail,
    'Lead Reference': lead.id,
    'Client Name': lead.name,
    'Client Email': lead.email,
    'Phone / WhatsApp': lead.phone,
    'Company Name': lead.company || 'Not Specified',
    Jurisdiction: lead.jurisdiction,
    'Business Activity': lead.activityType || 'Not Specified',
    'Visas Needed': String(lead.visasNeeded),
    Budget: lead.budget || 'Tailored Proposal',
    Message: lead.message || 'No additional notes',
    'Submitted At': new Date(lead.createdAt || Date.now()).toLocaleString(),
    'Sent By': settings?.fromName || 'Simply Biz Quote Desk',
  };

  if (recipients.length > 1) {
    payload._cc = recipients.slice(1).join(',');
  }

  try {
    const response = await fetchWithTimeout(
      `https://formsubmit.co/ajax/${encodeURIComponent(primary)}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(payload),
      },
      7000
    );

    const data = await response.json().catch(() => ({}));
    const isSuccess = data?.success === true || data?.success === 'true';
    const message = String(data?.message || '');

    if (isSuccess) {
      return {
        ok: true,
        status: 'Delivered',
        note: `Dispatched to ${recipients.join(', ')} via FormSubmit.`,
      };
    }

    if (/activat|confirm|verify/i.test(message)) {
      return {
        ok: false,
        status: 'Pending Activation',
        note: `FormSubmit requires 1-time activation ("${message}"). Check ${primary} (Inbox, Spam & All Mail for "FormSubmit"). If Gmail did not receive the activation email, switch Delivery Method to Google Apps Script (Direct Gmail), Web3Forms, or Server Gmail SMTP.`,
      };
    }

    return {
      ok: false,
      status: 'Failed',
      note: message || `FormSubmit returned status ${response.status}`,
    };
  } catch (err) {
    return {
      ok: false,
      status: 'Failed',
      note: err instanceof Error ? err.message : 'Network error reaching FormSubmit.',
    };
  }
}

async function dispatchViaWeb3Forms(
  recipients: string[],
  lead: Lead,
  subject: string,
  settings: EmailSettings
): Promise<RealEmailDispatchResult> {
  if (!settings.web3formsAccessKey.trim()) {
    return {
      ok: false,
      status: 'Failed',
      note: 'Web3Forms Access Key is missing in Admin -> Email Settings.',
    };
  }

  try {
    const response = await fetchWithTimeout(
      'https://api.web3forms.com/submit',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
      body: JSON.stringify({
        access_key: settings.web3formsAccessKey.trim(),
        subject,
        from_name: settings.fromName || 'Simply Biz Quote Desk',
        replyto: lead.email,
        'Configured Recipient(s)': recipients.join(', '),
        'Lead ID': lead.id,
        'Client Name': lead.name,
        'Client Email': lead.email,
        'Phone / WhatsApp': lead.phone,
        'Company Name': lead.company || 'Not Specified',
        Jurisdiction: lead.jurisdiction,
        'Business Activity': lead.activityType,
        'Visas Required': String(lead.visasNeeded),
        Budget: lead.budget || 'Custom',
        Message: lead.message || 'No additional notes',
      }),
      },
      7000
    );

    const data = await response.json().catch(() => ({}));
    if (data?.success === true) {
      return {
        ok: true,
        status: 'Delivered',
        note: `Delivered via Web3Forms to ${recipients.join(', ')}.`,
      };
    }

    return {
      ok: false,
      status: 'Failed',
      note: String(data?.message || `Web3Forms error (${response.status}).`),
    };
  } catch (err) {
    return {
      ok: false,
      status: 'Failed',
      note: err instanceof Error ? err.message : 'Network error reaching Web3Forms.',
    };
  }
}

async function dispatchViaEmailJS(
  toEmail: string,
  templateId: string,
  lead: Lead,
  subject: string,
  htmlBody: string,
  settings: EmailSettings
): Promise<RealEmailDispatchResult> {
  if (!settings.emailjsServiceId.trim() || !templateId.trim() || !settings.emailjsPublicKey.trim()) {
    return {
      ok: false,
      status: 'Failed',
      note: 'EmailJS Service ID, Template ID, or Public Key is missing in Admin -> Email Settings.',
    };
  }

  try {
    const response = await fetchWithTimeout(
      'https://api.emailjs.com/api/v1.0/email/send',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      body: JSON.stringify({
        service_id: settings.emailjsServiceId.trim(),
        template_id: templateId.trim(),
        user_id: settings.emailjsPublicKey.trim(),
        template_params: {
          to_email: toEmail,
          from_name: settings.fromName || 'Simply Biz Quote Desk',
          reply_to: lead.email,
          subject,
          lead_id: lead.id,
          client_name: lead.name,
          client_email: lead.email,
          client_phone: lead.phone,
          company: lead.company || 'Not Specified',
          jurisdiction: lead.jurisdiction,
          activity: lead.activityType || 'Not Specified',
          visas_needed: String(lead.visasNeeded),
          budget: lead.budget || 'Custom',
          message: lead.message || 'No additional notes',
          submitted_at: new Date(lead.createdAt || Date.now()).toLocaleString(),
          html_message: htmlBody,
        },
      }),
      },
      7000
    );

    if (response.ok) {
      return {
        ok: true,
        status: 'Delivered',
        note: `Delivered to ${toEmail} via EmailJS.`,
      };
    }

    const errText = await response.text().catch(() => '');
    return {
      ok: false,
      status: 'Failed',
      note: errText || `EmailJS returned status ${response.status}.`,
    };
  } catch (err) {
    return {
      ok: false,
      status: 'Failed',
      note: err instanceof Error ? err.message : 'Network error reaching EmailJS.',
    };
  }
}

async function dispatchViaWebhook(
  recipients: string[],
  lead: Lead,
  subject: string,
  htmlBody: string,
  settings: EmailSettings,
  attachments: EmailAttachmentPayload[] = [],
  replyToOverride?: string
): Promise<RealEmailDispatchResult> {
  const url = settings.webhookUrl.trim();
  if (!url) {
    return {
      ok: false,
      status: 'Failed',
      note:
        settings.deliveryProvider === 'google_apps_script'
          ? 'Google Apps Script Web App URL is missing in Admin -> Email Settings.'
          : 'Webhook URL is missing in Admin -> Email Settings.',
    };
  }

  const isGoogleAppsScript =
    settings.deliveryProvider === 'google_apps_script' ||
    /script\.google\.com/i.test(url);

  try {
    // Google Apps Script Web Apps do not respond to CORS OPTIONS preflight; text/plain avoids preflight cleanly
    const response = await fetchWithTimeout(
      url,
      {
        method: 'POST',
        headers: {
          'Content-Type': isGoogleAppsScript ? 'text/plain;charset=utf-8' : 'application/json',
        },
        body: JSON.stringify({
          event: 'simplybiz_new_quote',
          recipients,
          fromName: settings.fromName || 'Simply Biz Quote Desk',
          replyTo: replyToOverride || lead.email,
          subject,
          lead,
          htmlBody,
          attachments,
          sentAt: new Date().toISOString(),
        }),
      },
      7000
    );

    if (response.ok) {
      if (isGoogleAppsScript) {
        const data = await response.json().catch(() => null);
        if (data && data.success === false) {
          return {
            ok: false,
            status: 'Failed',
            note: data.error || 'Google Apps Script returned an error.',
          };
        }
      }
      const attNote = attachments.length > 0 ? ` with PDF attachment (${attachments[0].filename})` : '';
      return {
        ok: true,
        status: 'Delivered',
        note: isGoogleAppsScript
          ? `Sent directly via Gmail / Google Apps Script to ${recipients.join(', ')}${attNote}.`
          : `Forwarded quote JSON to webhook for ${recipients.join(', ')}${attNote}.`,
      };
    }

    return {
      ok: false,
      status: 'Failed',
      note: `Endpoint returned HTTP ${response.status}.`,
    };
  } catch (err) {
    return {
      ok: false,
      status: 'Failed',
      note: err instanceof Error ? err.message : 'Network error calling endpoint.',
    };
  }
}

function buildCustomerWelcomeText(lead: Lead): string {
  return [
    `Welcome, ${lead.name}!`,
    ``,
    `Thank you for sharing your details with us. Your dedicated Senior Account Manager, Mr. ${SIMPLY_BIZ_BUSINESS_CARD.fullName}, is reviewing your information and will reach out to you soon to discuss the next steps.`,
    ``,
    `Inquiry Reference: ${lead.id}`,
    `Jurisdiction: ${lead.jurisdiction}`,
    `Business Activity: ${lead.activityType || 'Business Setup'}`,
    ``,
    `Attached: Simply Biz Company Profile PDF (${COMPANY_PROFILE_PDF_FILENAME}).`,
    ``,
    `Contact Simply Biz:`,
    `${SIMPLY_BIZ_BUSINESS_CARD.fullName} — ${SIMPLY_BIZ_BUSINESS_CARD.role}`,
    `Phone / WhatsApp: ${SIMPLY_BIZ_BUSINESS_CARD.phone}`,
    `Email: ${SIMPLY_BIZ_BUSINESS_CARD.email} | info@simply-biz.com`,
    `Website: ${SIMPLY_BIZ_BUSINESS_CARD.website}`,
    `Office: ${SIMPLY_BIZ_BUSINESS_CARD.address}`,
  ].join('\n');
}

function buildAdminLeadText(lead: Lead): string {
  return [
    `New Lead Notification — Simply Biz (${lead.id})`,
    ``,
    `Name: ${lead.name}`,
    `Email: ${lead.email}`,
    `Phone / WhatsApp: ${lead.phone}`,
    `Company: ${lead.company || 'Not Specified'}`,
    `Jurisdiction: ${lead.jurisdiction}`,
    `Business Activity: ${lead.activityType || 'Not Specified'}`,
    `Visas Needed: ${lead.visasNeeded}`,
    `Budget: ${lead.budget || 'Tailored Proposal'}`,
    lead.formLabel ? `Form Source: ${lead.formLabel}` : '',
    lead.message ? `Message: ${lead.message}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

async function dispatchViaServerSmtp(
  recipients: string[],
  lead: Lead,
  subject: string,
  htmlBody: string,
  settings?: EmailSettings,
  attachments: EmailAttachmentPayload[] = [],
  replyToOverride?: string,
  attachCompanyProfile = false,
  attachGuidePdf = false,
  plainTextOverride?: string
): Promise<RealEmailDispatchResult> {
  try {
    const response = await fetchWithTimeout(
      '/api/email/send',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          to: recipients,
          fromName: settings?.fromName || 'Simply Biz Quote Desk',
          replyTo: replyToOverride || lead.email,
          subject,
          html: htmlBody,
          text: plainTextOverride || buildCustomerWelcomeText(lead),
          attachments,
          attachCompanyProfile,
          attachGuidePdf,
        }),
      },
      12000
    );

    const ct = response.headers.get('content-type') || '';
    if (!ct.includes('application/json')) {
      return {
        ok: false,
        status: 'Failed',
        note: 'Server Email API route (/api/email/send) is not available on this host.',
      };
    }

    const data = await response.json().catch(() => ({}));
    if (response.ok && data?.success) {
      const attNames = attachments.map((a) => a.filename);
      if (attachCompanyProfile && !attNames.includes(COMPANY_PROFILE_PDF_FILENAME)) {
        attNames.unshift(COMPANY_PROFILE_PDF_FILENAME);
      }
      const attNote = attNames.length > 0 ? ` with attachments (${attNames.join(', ')})` : '';
      const engineLabel = data?.provider === 'resend' ? 'Resend API' : 'Server SMTP';
      const fallbackInfo = data?.fallbackFromSmtpError
        ? ' (auto-switched after SMTP fallback)'
        : '';
      return {
        ok: true,
        status: 'Delivered',
        note: `Sent via ${engineLabel}${fallbackInfo} to ${recipients.join(', ')}${attNote}.`,
      };
    }

    return {
      ok: false,
      status: 'Failed',
      note: data?.error || `Server Email API returned HTTP ${response.status}.`,
    };
  } catch (err) {
    return {
      ok: false,
      status: 'Failed',
      note: err instanceof Error ? err.message : 'Failed contacting /api/email/send.',
    };
  }
}

async function executeExternalEmailDelivery(
  recipients: string[],
  lead: Lead,
  subject: string,
  htmlBody: string,
  settings?: EmailSettings,
  attachments: EmailAttachmentPayload[] = [],
  smtpConfigured = false,
  plainTextOverride?: string
): Promise<RealEmailDispatchResult> {
  const provider = settings?.deliveryProvider || 'formsubmit';

  if (provider === 'server_smtp') {
    return dispatchViaServerSmtp(
      recipients,
      lead,
      subject,
      htmlBody,
      settings,
      attachments,
      lead.email,
      false,
      false,
      plainTextOverride || buildAdminLeadText(lead)
    );
  }
  if (provider === 'web3forms' && settings) {
    return dispatchViaWeb3Forms(recipients, lead, subject, settings);
  }
  if (provider === 'emailjs' && settings) {
    return dispatchViaEmailJS(
      recipients.join(','),
      settings.emailjsTemplateId,
      lead,
      subject,
      htmlBody,
      settings
    );
  }
  if ((provider === 'webhook' || provider === 'google_apps_script') && settings) {
    return dispatchViaWebhook(recipients, lead, subject, htmlBody, settings, attachments);
  }
  if (smtpConfigured) {
    return dispatchViaServerSmtp(
      recipients,
      lead,
      subject,
      htmlBody,
      settings,
      attachments,
      lead.email,
      false,
      false,
      plainTextOverride || buildAdminLeadText(lead)
    );
  }
  return dispatchViaFormSubmit(recipients, lead, subject, settings);
}

function persistEmailLogs(leadId: string, logs: EmailLog[]): void {
  try {
    const existingRaw = localStorage.getItem(EMAIL_STORAGE_KEY);
    const existing: EmailLog[] = existingRaw ? JSON.parse(existingRaw) : [];
    const updated = [...logs, ...existing];
    localStorage.setItem(EMAIL_STORAGE_KEY, JSON.stringify(updated));

    window.dispatchEvent(
      new CustomEvent('simplybiz_emails_sent', { detail: { leadId, logs } })
    );

    logs.forEach((log) => {
      saveEmailLogToFirestore(log);
    });
  } catch (err) {
    console.error('Failed saving dispatched email logs:', err);
  }
}

/**
 * Dispatches Quote Notification & Welcome Customer Confirmation (with Simply Biz Company Profile.pdf + itemized PDF proposal) whenever a quote form is submitted.
 */
export async function sendQuoteEmails(
  lead: Lead,
  branding: SiteBranding,
  emailSettings?: EmailSettings
): Promise<EmailLog[]> {
  const smtpStatus = await checkServerSmtpStatus().catch(
    (): ServerSmtpStatus => ({ configured: false })
  );
  const configuredAdminEmail = smtpStatus.adminLeadEmail?.trim();
  const rawNotificationEmails =
    (!emailSettings?.notificationEmails ||
      emailSettings.notificationEmails.trim() === 'info@simply-biz.com') &&
    configuredAdminEmail
      ? configuredAdminEmail
      : emailSettings?.notificationEmails || configuredAdminEmail;
  const recipientList = parseNotificationEmails(
    rawNotificationEmails,
    configuredAdminEmail || branding.siteEmail || 'info@simply-biz.com'
  );
  const recipientSummary = recipientList.join(', ');
  const subjectPrefix = emailSettings?.subjectPrefix || '[Simply Biz Quote]';
  const fromName = emailSettings?.fromName || 'Simply Biz Quote Desk';

  const pdfFilename = getProposalPdfFilename(lead);
  let proposalAttachment: EmailAttachmentPayload | null = null;
  try {
    const contentBase64 = generateProposalPdfBase64(lead, branding);
    proposalAttachment = {
      filename: pdfFilename,
      contentBase64,
      contentType: 'application/pdf',
    };
  } catch (pdfErr) {
    console.error('Failed generating PDF proposal attachment:', pdfErr);
  }

  const provider = emailSettings?.deliveryProvider || 'formsubmit';
  const willUseServerEmail =
    provider === 'server_smtp' || (provider === 'formsubmit' && smtpStatus.configured);

  let companyProfileAttachment: EmailAttachmentPayload | null = null;
  if (!willUseServerEmail) {
    try {
      companyProfileAttachment = await fetchCompanyProfileAttachment(branding);
    } catch (profileErr) {
      console.error('Failed loading Company Profile PDF attachment:', profileErr);
    }
  }

  const adminAttachments = proposalAttachment ? [proposalAttachment] : [];
  const externalCustomerAttachments: EmailAttachmentPayload[] = [];
  if (companyProfileAttachment) externalCustomerAttachments.push(companyProfileAttachment);
  if (proposalAttachment) externalCustomerAttachments.push(proposalAttachment);
  const serverCustomerAttachments: EmailAttachmentPayload[] = proposalAttachment
    ? [proposalAttachment]
    : [];

  const customerEmail = generateCustomerEmail(lead, branding, pdfFilename);
  const adminEmail = generateAdminEmail(lead, branding, recipientSummary, subjectPrefix);

  const sendAdminPromise: Promise<RealEmailDispatchResult> =
    emailSettings?.enabled !== false && recipientList.length > 0
      ? executeExternalEmailDelivery(
          recipientList,
          lead,
          adminEmail.subject,
          adminEmail.html,
          emailSettings,
          adminAttachments,
          smtpStatus.configured,
          buildAdminLeadText(lead)
        )
      : Promise.resolve({
          ok: false,
          status: 'Sent',
          note: 'Email forwarding is paused in Admin -> Email Settings.',
        });

  const sendCustomerPromise: Promise<RealEmailDispatchResult> = (async () => {
    if (emailSettings?.enabled === false || !lead.email) {
      return {
        ok: false,
        status: 'Sent',
        note: `Welcome email with ${COMPANY_PROFILE_PDF_FILENAME} ready on Thank You page.`,
      };
    }

    const replyToSupport = branding.siteEmail || recipientList[0] || 'info@simply-biz.com';

    if (
      (provider === 'google_apps_script' || provider === 'webhook') &&
      emailSettings?.webhookUrl?.trim()
    ) {
      return dispatchViaWebhook(
        [lead.email],
        lead,
        customerEmail.subject,
        customerEmail.html,
        emailSettings,
        externalCustomerAttachments,
        replyToSupport
      );
    }

    if (provider === 'server_smtp' || smtpStatus.configured) {
      return dispatchViaServerSmtp(
        [lead.email],
        lead,
        customerEmail.subject,
        customerEmail.html,
        emailSettings,
        serverCustomerAttachments,
        replyToSupport,
        true,
        false,
        buildCustomerWelcomeText(lead)
      );
    }

    if (provider === 'emailjs' && emailSettings?.emailjsCustomerTemplateId?.trim()) {
      return dispatchViaEmailJS(
        lead.email,
        emailSettings.emailjsCustomerTemplateId.trim(),
        lead,
        customerEmail.subject,
        customerEmail.html,
        emailSettings
      );
    }

    return {
      ok: false,
      status: 'Sent',
      note: `Welcome message with ${COMPANY_PROFILE_PDF_FILENAME} ready. Configure SMTP_USER/SMTP_PASS (or RESEND_API_KEY) on GoDaddy .env or Google Apps Script in Admin -> Email Settings for direct client inbox delivery.`,
    };
  })();

  const [adminDeliveryResult, customerDeliveryResult] = await Promise.all([
    sendAdminPromise,
    sendCustomerPromise,
  ]);

  const now = new Date().toISOString();
  const logs: EmailLog[] = [
    {
      id: `email-admin-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      leadId: lead.id,
      recipient: recipientSummary,
      sender: `${fromName} <${branding.siteEmail || 'info@simply-biz.com'}>`,
      subject: adminEmail.subject,
      htmlBody: adminEmail.html,
      type: 'admin_notification',
      sentAt: now,
      status: adminDeliveryResult.status,
      deliveryNote: adminDeliveryResult.note,
    },
    {
      id: `email-cust-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      leadId: lead.id,
      recipient: lead.email,
      sender: `Simply Biz Concierge <${branding.siteEmail || 'info@simply-biz.com'}>`,
      subject: customerEmail.subject,
      htmlBody: customerEmail.html,
      type: 'customer_confirmation',
      sentAt: now,
      status: customerDeliveryResult.status,
      deliveryNote: customerDeliveryResult.note,
    },
  ];

  persistEmailLogs(lead.id, logs);
  return logs;
}

/**
 * Dispatches an isolated real test quote email to verify inbox delivery without affecting real customers.
 */
export async function sendTestEmail(
  targetEmail: string,
  branding: SiteBranding,
  templateType: 'customer_confirmation' | 'admin_notification' | 'both' = 'both',
  customLeadData?: Partial<Lead>,
  emailSettings?: EmailSettings
): Promise<{ logs: EmailLog[]; realResult: RealEmailDispatchResult }> {
  const recipients = parseNotificationEmails(
    targetEmail,
    emailSettings?.notificationEmails || branding.siteEmail || 'info@simply-biz.com'
  );
  const recipientSummary = recipients.join(', ');
  const primaryRecipient = recipients[0] || targetEmail;

  const dummyLead: Lead = {
    id: `test-quote-${Date.now().toString().slice(-4)}`,
    name: customLeadData?.name || 'Alexander Vance (Test Prospect)',
    email: primaryRecipient || 'prospect.test@simply-biz.com',
    phone: customLeadData?.phone || '+971 52 732 9994',
    company: customLeadData?.company || 'Vance Global Enterprise LLC',
    jurisdiction: customLeadData?.jurisdiction || 'Mainland',
    activityType: customLeadData?.activityType || 'Management Consulting & Commercial Trade',
    visasNeeded: customLeadData?.visasNeeded || 2,
    message:
      customLeadData?.message ||
      'Verification test quote from Simply Biz Admin Panel to verify inbox delivery.',
    budget: customLeadData?.budget || 'AED 14,500 - 30,000',
    status: 'New',
    pipedriveStatus: 'synced',
    createdAt: new Date().toISOString(),
    formLabel: 'Admin Test Verification',
  };

  const smtpStatus = await checkServerSmtpStatus().catch(() => ({ configured: false }));
  const provider = emailSettings?.deliveryProvider || 'formsubmit';

  const admEmail = generateAdminEmail(
    dummyLead,
    branding,
    recipientSummary,
    emailSettings?.subjectPrefix || '[TEST QUOTE]'
  );
  const custEmail = generateCustomerEmail(dummyLead, branding);

  const shouldSendAdmin = templateType === 'admin_notification' || templateType === 'both';
  const shouldSendCustomer = templateType === 'customer_confirmation' || templateType === 'both';

  const [adminResult, customerResult] = await Promise.all([
    shouldSendAdmin
      ? executeExternalEmailDelivery(
          recipients,
          dummyLead,
          `[TEST] ${admEmail.subject}`,
          admEmail.html,
          emailSettings,
          [],
          smtpStatus.configured,
          buildAdminLeadText(dummyLead)
        )
      : Promise.resolve(null),
    (async (): Promise<RealEmailDispatchResult | null> => {
      if (!shouldSendCustomer) return null;
      const replyToSupport = branding.siteEmail || recipients[0] || 'info@simply-biz.com';
      if (
        (provider === 'google_apps_script' || provider === 'webhook') &&
        emailSettings?.webhookUrl?.trim()
      ) {
        return dispatchViaWebhook(
          recipients,
          dummyLead,
          `[TEST] ${custEmail.subject}`,
          custEmail.html,
          emailSettings,
          [],
          replyToSupport
        );
      }
      if (provider === 'server_smtp' || smtpStatus.configured) {
        return dispatchViaServerSmtp(
          recipients,
          dummyLead,
          `[TEST] ${custEmail.subject}`,
          custEmail.html,
          emailSettings,
          [],
          replyToSupport,
          true,
          false,
          buildCustomerWelcomeText(dummyLead)
        );
      }
      if (provider === 'emailjs' && emailSettings?.emailjsCustomerTemplateId?.trim()) {
        return dispatchViaEmailJS(
          primaryRecipient,
          emailSettings.emailjsCustomerTemplateId.trim(),
          dummyLead,
          `[TEST] ${custEmail.subject}`,
          custEmail.html,
          emailSettings
        );
      }
      return {
        ok: false,
        status: 'Failed',
        note: 'Server SMTP / Resend is not configured on this server yet, so test Customer Welcome Email could not be dispatched.',
      };
    })(),
  ]);

  let realResult: RealEmailDispatchResult;
  if (templateType === 'both' && adminResult && customerResult) {
    const bothOk = adminResult.ok && customerResult.ok;
    const anyPending =
      adminResult.status === 'Pending Activation' ||
      customerResult.status === 'Pending Activation';
    realResult = {
      ok: bothOk,
      status: bothOk
        ? 'Delivered'
        : anyPending
        ? 'Pending Activation'
        : adminResult.ok || customerResult.ok
        ? 'Sent'
        : 'Failed',
      note: `Admin Alert: ${adminResult.note} | Welcome Email: ${customerResult.note}`,
    };
  } else {
    realResult =
      (templateType === 'customer_confirmation' ? customerResult : adminResult) ||
      customerResult ||
      adminResult || {
        ok: false,
        status: 'Failed',
        note: 'No test email template selected.',
      };
  }

  const logs: EmailLog[] = [];
  const now = new Date().toISOString();

  if (shouldSendCustomer && customerResult) {
    logs.push({
      id: `email-test-cust-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      leadId: dummyLead.id,
      recipient: recipientSummary,
      sender: `Simply Biz Concierge <${branding.siteEmail || 'info@simply-biz.com'}>`,
      subject: `[TEST] ${custEmail.subject}`,
      htmlBody: custEmail.html,
      type: 'customer_confirmation',
      sentAt: now,
      status: customerResult.status,
      deliveryNote: customerResult.note,
    });
  }

  if (shouldSendAdmin && adminResult) {
    logs.push({
      id: `email-test-admin-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      leadId: dummyLead.id,
      recipient: recipientSummary,
      sender: `${emailSettings?.fromName || 'Simply Biz Quote Desk'} <${branding.siteEmail || 'info@simply-biz.com'}>`,
      subject: `[TEST] ${admEmail.subject}`,
      htmlBody: admEmail.html,
      type: 'admin_notification',
      sentAt: now,
      status: adminResult.status,
      deliveryNote: adminResult.note,
    });
  }

  persistEmailLogs(dummyLead.id, logs);
  return { logs, realResult };
}

/**
 * Real-time subscription to email logs from Cloud Firestore
 */
export function subscribeToEmailLogs(callback: (logs: EmailLog[]) => void): () => void {
  return subscribeToFirestoreEmailLogs(
    (firestoreLogs) => {
      if (firestoreLogs.length > 0) {
        try {
          localStorage.setItem(EMAIL_STORAGE_KEY, JSON.stringify(firestoreLogs));
        } catch {
          // ignore
        }
        callback(firestoreLogs);
      } else {
        callback(getEmailLogs());
      }
    },
    () => {
      callback(getEmailLogs());
    }
  );
}

/**
 * Retrieves all dispatched email logs.
 */
export function getEmailLogs(): EmailLog[] {
  try {
    const raw = localStorage.getItem(EMAIL_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (err) {
    console.error('Failed reading email logs:', err);
    return [];
  }
}

/**
 * Retrieves dispatched email logs for a specific lead ID.
 */
export function getEmailLogsForLead(leadId: string): EmailLog[] {
  const logs = getEmailLogs();
  return logs.filter((log) => log.leadId === leadId);
}

/**
 * Clears email logs.
 */
export function clearEmailLogs(): void {
  try {
    localStorage.removeItem(EMAIL_STORAGE_KEY);
  } catch (err) {
    console.error(err);
  }
}
