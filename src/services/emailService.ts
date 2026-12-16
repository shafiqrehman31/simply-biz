import { Lead, SiteBranding, EmailLog, EmailSettings } from '../types';
import { saveEmailLogToFirestore, subscribeToFirestoreEmailLogs } from './firebase';
import {
  generateProposalPdfBase64,
  getProposalPdfFilename,
} from './pdfProposal';

const EMAIL_LOGO_URL = 'https://www.simply-biz.com/assets/aistudio/website-logo.png?v=2';
const EMAIL_WHATSAPP_DISPLAY = '+971 52 732 9994';
const EMAIL_WHATSAPP_DIGITS = '971527329994';
const EMAIL_OFFICE_ADDRESS = 'Regal Tower, 14th Floor, 1501, Al Mustaqbal Street, Business Bay, Dubai';

function resolveEmailLogoUrl(branding?: SiteBranding): string {
  const raw = branding?.logoUrl?.trim();
  if (
    raw &&
    !raw.includes('Simply-Biz-Logo-png_ca8d7e32.png') &&
    !raw.endsWith('/website-logo.png')
  ) {
    if (/^https?:\/\//i.test(raw)) {
      return raw;
    }
    if (raw.startsWith('/')) {
      return `https://www.simply-biz.com${raw}`;
    }
  }
  return EMAIL_LOGO_URL;
}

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
 * Generates an official, clean Customer Confirmation HTML email matching the Simply Biz template.
 */
export function generateCustomerEmail(
  lead: Lead,
  branding: SiteBranding,
  _pdfFilename?: string
): { subject: string; html: string } {
  const subject = `Welcome to Simply Biz — Thank You for Your UAE Business Setup Inquiry [Ref: ${lead.id}]`;
  const logoUrl = resolveEmailLogoUrl(branding);
  const contactEmail = branding.siteEmail || 'info@simply-biz.com';
  const visasCount = Math.max(0, Number(lead.visasNeeded) || 0);
  const jurisdictionLabel = lead.jurisdiction || 'Free Zone';
  const setupPackageLabel = `${jurisdictionLabel} (${visasCount}-Visa)`;
  const whatsappUrl = `https://wa.me/${EMAIL_WHATSAPP_DIGITS}?text=${encodeURIComponent(
    `Hello Simply Biz, my inquiry reference is ${lead.id}. I would like to discuss my UAE business setup.`
  )}`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(subject)}</title>
  <style>
    .footer-white a, .footer-white span, .footer-white a[x-apple-data-detectors] { color: #ffffff !important; text-decoration: none !important; }
  </style>
</head>
<body style="margin: 0; padding: 24px 12px; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e293b;">
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width: 620px; margin: 0 auto; background-color: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; box-shadow: 0 8px 24px rgba(0, 16, 107, 0.08);">
    <!-- White Header with Simply Biz Logo (Left) + Call Now & WhatsApp Buttons (Right) -->
    <tr>
      <td style="background-color: #ffffff; padding: 14px 28px; border-bottom: 2px solid #f85508;">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
          <tr>
            <td align="left" style="vertical-align: middle;">
              <a href="https://www.simply-biz.com" style="text-decoration: none; display: inline-block;">
                <img src="${escapeHtml(logoUrl)}" alt="Simply Biz" height="96" style="display: block; height: 96px; width: auto; max-width: 220px; border: 0;" />
              </a>
            </td>
            <td align="right" style="vertical-align: middle; white-space: nowrap;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="display: inline-table;">
                <tr>
                  <td style="padding-right: 8px;">
                    <a href="tel:+${EMAIL_WHATSAPP_DIGITS}" style="display: inline-block; background-color: #00106b; color: #ffffff; text-decoration: none; padding: 10px 15px; border-radius: 7px; font-size: 12px; font-weight: 700; line-height: 1.2;">
                      Call Now
                    </a>
                  </td>
                  <td>
                    <a href="${whatsappUrl}" target="_blank" style="display: inline-block; background-color: #25D366; color: #ffffff; text-decoration: none; padding: 10px 15px; border-radius: 7px; font-size: 12px; font-weight: 700; line-height: 1.2;">
                      WhatsApp
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>

    <!-- Main Body -->
    <tr>
      <td style="padding: 32px;">
        <div style="font-size: 11px; font-weight: 800; letter-spacing: 1.2px; color: #f85508; text-transform: uppercase; margin-bottom: 8px;">
          SIMPLY BIZ &bull; UAE BUSINESS SETUP ADVISORY
        </div>
        <h1 style="margin: 0 0 14px 0; font-size: 26px; line-height: 1.25; font-weight: 800; color: #00106b;">
          Thank You, ${escapeHtml(lead.name)}!
        </h1>
        <div style="width: 44px; height: 3px; background-color: #f85508; margin-bottom: 18px;"></div>

        <p style="margin: 0 0 22px 0; font-size: 14px; line-height: 1.65; color: #475569;">
          We have received your UAE business setup inquiry. Our advisory team at
          <a href="https://www.simply-biz.com" style="color: #00106b; font-weight: 600; text-decoration: none;">www.simply-biz.com</a>
          will reach out shortly &mdash; meanwhile, you can review our company profile in the attachment.
        </p>

        <!-- Reference ID Card -->
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-left: 4px solid #f85508; border-radius: 10px; margin-bottom: 26px;">
          <tr>
            <td style="padding: 14px 18px;">
              <div style="font-size: 10px; text-transform: uppercase; letter-spacing: 1px; color: #64748b; font-weight: 700; margin-bottom: 4px;">
                REFERENCE ID
              </div>
              <div style="font-family: 'Courier New', Courier, monospace; font-size: 17px; font-weight: 800; color: #00106b; letter-spacing: 0.5px;">
                ${escapeHtml(lead.id)}
              </div>
            </td>
          </tr>
        </table>

        <!-- Submitted Query Summary -->
        <div style="font-size: 12px; font-weight: 800; letter-spacing: 0.8px; color: #00106b; text-transform: uppercase; margin-bottom: 12px;">
          YOUR SUBMITTED QUERY
        </div>

        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse: collapse; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden;">
          <tr>
            <td style="padding: 12px 16px; font-size: 13px; color: #64748b; width: 38%; border-bottom: 1px solid #e2e8f0; background-color: #ffffff;">Name</td>
            <td style="padding: 12px 16px; font-size: 13px; color: #00106b; font-weight: 700; border-bottom: 1px solid #e2e8f0; background-color: #ffffff;">${escapeHtml(lead.name)}</td>
          </tr>
          <tr>
            <td style="padding: 12px 16px; font-size: 13px; color: #64748b; width: 38%; border-bottom: 1px solid #e2e8f0; background-color: #f8fafc;">Email</td>
            <td style="padding: 12px 16px; font-size: 13px; color: #00106b; font-weight: 700; border-bottom: 1px solid #e2e8f0; background-color: #f8fafc;">
              <a href="mailto:${escapeHtml(lead.email)}" style="color: #00106b; text-decoration: none;">${escapeHtml(lead.email)}</a>
            </td>
          </tr>
          <tr>
            <td style="padding: 12px 16px; font-size: 13px; color: #64748b; width: 38%; border-bottom: 1px solid #e2e8f0; background-color: #ffffff;">Phone / WhatsApp</td>
            <td style="padding: 12px 16px; font-size: 13px; color: #00106b; font-weight: 600; border-bottom: 1px solid #e2e8f0; background-color: #ffffff;">${escapeHtml(lead.phone)}</td>
          </tr>
          ${lead.company ? `
          <tr>
            <td style="padding: 12px 16px; font-size: 13px; color: #64748b; width: 38%; border-bottom: 1px solid #e2e8f0; background-color: #f8fafc;">Company Name</td>
            <td style="padding: 12px 16px; font-size: 13px; color: #00106b; font-weight: 600; border-bottom: 1px solid #e2e8f0; background-color: #f8fafc;">${escapeHtml(lead.company)}</td>
          </tr>` : ''}
          <tr>
            <td style="padding: 12px 16px; font-size: 13px; color: #64748b; width: 38%; border-bottom: 1px solid #e2e8f0; background-color: ${lead.company ? '#ffffff' : '#f8fafc'};">Setup Package</td>
            <td style="padding: 12px 16px; font-size: 13px; color: #f85508; font-weight: 700; border-bottom: 1px solid #e2e8f0; background-color: ${lead.company ? '#ffffff' : '#f8fafc'};">${escapeHtml(setupPackageLabel)}</td>
          </tr>
          <tr>
            <td style="padding: 12px 16px; font-size: 13px; color: #64748b; width: 38%; border-bottom: 1px solid #e2e8f0; background-color: ${lead.company ? '#f8fafc' : '#ffffff'};">Jurisdiction &amp; Visas</td>
            <td style="padding: 12px 16px; font-size: 13px; color: #00106b; font-weight: 600; border-bottom: 1px solid #e2e8f0; background-color: ${lead.company ? '#f8fafc' : '#ffffff'};">${escapeHtml(jurisdictionLabel)} &bull; ${visasCount} Residence Visa${visasCount === 1 ? '' : 's'}</td>
          </tr>
          <tr>
            <td style="padding: 12px 16px; font-size: 13px; color: #64748b; width: 38%; border-bottom: 1px solid #e2e8f0; background-color: ${lead.company ? '#ffffff' : '#f8fafc'};">Business Activity</td>
            <td style="padding: 12px 16px; font-size: 13px; color: #00106b; font-weight: 600; border-bottom: 1px solid #e2e8f0; background-color: ${lead.company ? '#ffffff' : '#f8fafc'};">${escapeHtml(lead.activityType || 'UAE Business Formation')}</td>
          </tr>
          <tr>
            <td style="padding: 12px 16px; font-size: 13px; color: #64748b; width: 38%;${lead.message ? ' border-bottom: 1px solid #e2e8f0;' : ''} background-color: ${lead.company ? '#f8fafc' : '#ffffff'};">Estimated Total</td>
            <td style="padding: 12px 16px; font-size: 13px; color: #00106b; font-weight: 700;${lead.message ? ' border-bottom: 1px solid #e2e8f0;' : ''} background-color: ${lead.company ? '#f8fafc' : '#ffffff'};">${escapeHtml(lead.budget || 'Tailored Proposal')}</td>
          </tr>
          ${lead.message ? `
          <tr>
            <td style="padding: 12px 16px; font-size: 13px; color: #64748b; width: 38%; background-color: ${lead.company ? '#ffffff' : '#f8fafc'};">Notes</td>
            <td style="padding: 12px 16px; font-size: 13px; color: #334155; font-weight: 400; background-color: ${lead.company ? '#ffffff' : '#f8fafc'};">${escapeHtml(lead.message)}</td>
          </tr>` : ''}
        </table>

        <p style="margin: 14px 0 0 0; font-size: 12px; color: #64748b; line-height: 1.5;">
          Need to update anything? Simply reply to
          <a href="mailto:${escapeHtml(contactEmail)}" style="color: #475569; text-decoration: none; font-weight: 600;">${escapeHtml(contactEmail)}</a>
          or reach us on WhatsApp below.
        </p>
      </td>
    </tr>

    <!-- Orange WhatsApp CTA Banner -->
    <tr>
      <td style="background-color: #f85508; padding: 20px 28px;">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
          <tr>
            <td style="vertical-align: middle; padding-right: 14px;">
              <div style="font-size: 16px; font-weight: 800; color: #ffffff; margin: 0 0 4px 0;">
                Let&#39;s Set Up Your Business in the UAE
              </div>
              <div style="font-size: 12px; color: #fff7ed; margin: 0;">
                Speak with a Simply Biz advisor directly on WhatsApp.
              </div>
            </td>
            <td align="right" style="vertical-align: middle; white-space: nowrap;">
              <a href="${whatsappUrl}" style="display: inline-block; background-color: #00106b; color: #ffffff; text-decoration: none; padding: 11px 18px; border-radius: 8px; font-weight: 700; font-size: 12px;">
                WhatsApp ${EMAIL_WHATSAPP_DISPLAY}
              </a>
            </td>
          </tr>
        </table>
      </td>
    </tr>

    <!-- Navy Corporate Footer -->
    <tr>
      <td class="footer-white" style="background-color: #00106b; padding: 24px 28px; color: #ffffff;">
        <div style="font-size: 13px; font-weight: 800; color: #ffffff; margin: 0 0 12px 0;">
          Simply Biz &mdash; UAE Business Setup &amp; Corporate Services
        </div>
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="font-size: 12px; line-height: 1.75;">
          <tr>
            <td style="width: 92px; color: #f85508; font-weight: 700; padding: 2px 0; vertical-align: top;">Telephone:</td>
            <td style="color: #ffffff; padding: 2px 0;">
              <a href="tel:+${EMAIL_WHATSAPP_DIGITS}" style="color: #ffffff; text-decoration: none;">${EMAIL_WHATSAPP_DISPLAY}</a>
            </td>
          </tr>
          <tr>
            <td style="width: 92px; color: #f85508; font-weight: 700; padding: 2px 0; vertical-align: top;">Email:</td>
            <td style="color: #ffffff; padding: 2px 0;">
              <a href="mailto:${escapeHtml(contactEmail)}" style="color: #ffffff; text-decoration: none;">${escapeHtml(contactEmail)}</a>
            </td>
          </tr>
          <tr>
            <td style="width: 92px; color: #f85508; font-weight: 700; padding: 2px 0; vertical-align: top;">Website:</td>
            <td style="color: #ffffff; padding: 2px 0;">
              <a href="https://www.simply-biz.com" style="color: #ffffff; text-decoration: none;">www.simply-biz.com</a>
            </td>
          </tr>
          <tr>
            <td style="width: 92px; color: #f85508; font-weight: 700; padding: 2px 0; vertical-align: top;">Address:</td>
            <td style="color: #ffffff; padding: 2px 0;"><span style="color: #ffffff; text-decoration: none;">${EMAIL_OFFICE_ADDRESS}</span></td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, html };
}

/**
 * Generates an executive Admin Notification HTML email for the configured recipient address(es).
 */
export function generateAdminEmail(
  lead: Lead,
  branding: SiteBranding,
  recipientSummary = 'info@simply-biz.com',
  subjectPrefix = ''
): { subject: string; html: string } {
  const rawPrefix = subjectPrefix.trim();
  const customPrefix =
    rawPrefix && rawPrefix !== '[Simply Biz Quote]' ? `${rawPrefix} ` : '';
  const subject = `${customPrefix}New Lead Alert: ${lead.name} — ${lead.jurisdiction} (${lead.visasNeeded} Visas) [${lead.id}]`;
  const cleanPhone = lead.phone.replace(/[^0-9]/g, '');
  const logoUrl = resolveEmailLogoUrl(branding);

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(subject)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f0f4f8; margin: 0; padding: 24px; color: #1e293b; }
    .container { max-width: 640px; margin: 0 auto; background: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 25px rgba(0, 16, 107, 0.12); border: 2px solid #00106b; }
    .logo-bar { background: #ffffff; padding: 14px 32px; border-bottom: 2px solid #f85508; }
    .header { background: #00106b; padding: 24px 32px; color: #ffffff; }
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
    <div class="logo-bar">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr>
          <td align="left" style="vertical-align: middle;">
            <a href="https://www.simply-biz.com" style="text-decoration: none; display: inline-block;">
              <img src="${escapeHtml(logoUrl)}" alt="Simply Biz" height="88" style="display: block; height: 88px; width: auto; max-width: 220px; border: 0;" />
            </a>
          </td>
          <td align="right" style="vertical-align: middle; white-space: nowrap;">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="display: inline-table;">
              <tr>
                <td style="padding-right: 8px;">
                  <a href="tel:${lead.phone}" style="display: inline-block; background-color: #00106b; color: #ffffff; text-decoration: none; padding: 10px 14px; border-radius: 7px; font-size: 12px; font-weight: 700; line-height: 1.2;">
                    Call Lead
                  </a>
                </td>
                <td>
                  <a href="https://wa.me/${cleanPhone}?text=${encodeURIComponent(`Hello ${lead.name}, thank you for requesting a quote from Simply Biz UAE. I am following up on your request #${lead.id}.`)}" target="_blank" style="display: inline-block; background-color: #25D366; color: #ffffff; text-decoration: none; padding: 10px 14px; border-radius: 7px; font-size: 12px; font-weight: 700; line-height: 1.2;">
                    WhatsApp
                  </a>
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    </div>
    <div class="header">
      <span class="badge">New Lead Notification</span>
      <h1>New Lead: ${escapeHtml(lead.name)}</h1>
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
  const visasCount = Math.max(0, Number(lead.visasNeeded) || 0);
  const jurisdictionLabel = lead.jurisdiction || 'Free Zone';
  return [
    `Thank You, ${lead.name}!`,
    ``,
    `We have received your UAE business setup inquiry. Our advisory team at www.simply-biz.com will reach out shortly — meanwhile, you can review our company profile in the attachment.`,
    ``,
    `Reference ID: ${lead.id}`,
    ``,
    `Your Submitted Query:`,
    `Name: ${lead.name}`,
    `Email: ${lead.email}`,
    `Phone / WhatsApp: ${lead.phone}`,
    lead.company ? `Company Name: ${lead.company}` : '',
    `Setup Package: ${jurisdictionLabel} (${visasCount}-Visa)`,
    `Jurisdiction & Visas: ${jurisdictionLabel} • ${visasCount} Residence Visa${visasCount === 1 ? '' : 's'}`,
    `Business Activity: ${lead.activityType || 'UAE Business Formation'}`,
    `Estimated Total: ${lead.budget || 'Tailored Proposal'}`,
    ``,
    `Simply Biz — UAE Business Setup & Corporate Services`,
    `Telephone: ${EMAIL_WHATSAPP_DISPLAY}`,
    `Email: info@simply-biz.com`,
    `Website: www.simply-biz.com`,
    `Address: ${EMAIL_OFFICE_ADDRESS}`,
  ]
    .filter((line, idx, arr) => line !== '' || arr[idx - 1] !== '')
    .join('\n');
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
  plainTextOverride?: string,
  fromNameOverride?: string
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
          fromName: fromNameOverride || settings?.fromName || 'Simply Biz',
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
      if (attachCompanyProfile && !attNames.includes('Simply-Biz-Company-Profile.pdf')) {
        attNames.unshift('Simply-Biz-Company-Profile.pdf');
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
  plainTextOverride?: string,
  fromNameOverride?: string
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
      plainTextOverride || buildAdminLeadText(lead),
      fromNameOverride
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
      plainTextOverride || buildAdminLeadText(lead),
      fromNameOverride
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
  const subjectPrefix = emailSettings?.subjectPrefix || '';
  const adminSenderName = 'Simply Biz New Leads';
  const customerSenderName = 'Simply Biz Advisory';

  const provider = emailSettings?.deliveryProvider || 'formsubmit';
  const proposalFilename = getProposalPdfFilename(lead);
  let proposalAttachment: EmailAttachmentPayload | null = null;
  try {
    const contentBase64 = generateProposalPdfBase64(lead, branding);
    proposalAttachment = {
      filename: proposalFilename,
      contentBase64,
      contentType: 'application/pdf',
    };
  } catch (pdfErr) {
    console.error('Failed generating proposal PDF attachment:', pdfErr);
  }

  // Admin notification does not include PDF attachments; user welcome email gets the generated proposal PDF
  const adminAttachments: EmailAttachmentPayload[] = [];
  const customerAttachments: EmailAttachmentPayload[] = proposalAttachment
    ? [proposalAttachment]
    : [];

  const customerEmail = generateCustomerEmail(lead, branding);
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
          buildAdminLeadText(lead),
          adminSenderName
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
        note: `Welcome email with ${proposalFilename} ready on Thank You page.`,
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
        customerAttachments,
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
        customerAttachments,
        replyToSupport,
        false,
        false,
        buildCustomerWelcomeText(lead),
        customerSenderName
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
      note: `Welcome message with ${proposalFilename} ready. Configure SMTP_USER/SMTP_PASS (or RESEND_API_KEY) on GoDaddy .env or Google Apps Script in Admin -> Email Settings for direct client inbox delivery.`,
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
      sender: `${adminSenderName} <${branding.siteEmail || 'info@simply-biz.com'}>`,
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
      sender: `${customerSenderName} <${branding.siteEmail || 'info@simply-biz.com'}>`,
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
          buildAdminLeadText(dummyLead),
          'Simply Biz New Leads'
        )
      : Promise.resolve(null),
    (async (): Promise<RealEmailDispatchResult | null> => {
      if (!shouldSendCustomer) return null;
      const replyToSupport = branding.siteEmail || recipients[0] || 'info@simply-biz.com';
      let testProposalAttachment: EmailAttachmentPayload[] = [];
      try {
        testProposalAttachment = [
          {
            filename: getProposalPdfFilename(dummyLead),
            contentBase64: generateProposalPdfBase64(dummyLead, branding),
            contentType: 'application/pdf',
          },
        ];
      } catch {
        // ignore PDF failure in test
      }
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
          testProposalAttachment,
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
          testProposalAttachment,
          replyToSupport,
          false,
          false,
          buildCustomerWelcomeText(dummyLead),
          'Simply Biz Advisory'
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
