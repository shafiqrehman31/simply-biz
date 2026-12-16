import fs from 'fs';
import path from 'path';
import nodemailer from 'nodemailer';

export const config = {
  api: {
    bodyParser: {
      sizeLimit: '10mb',
    },
  },
};

function extractEmailAddress(raw?: string): string {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  const bracketMatch = trimmed.match(/<([^<>@\s]+@[^<>@\s]+\.[^<>@\s]+)>/);
  if (bracketMatch?.[1]) return bracketMatch[1].trim();
  const plainMatch = trimmed.match(/([^\s<>,"']+@[^\s<>,"']+\.[^\s<>,"']+)/);
  return plainMatch?.[1]?.trim() || '';
}

function extractDisplayName(raw?: string): string {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  const idx = trimmed.indexOf('<');
  if (idx > 0) {
    return trimmed.slice(0, idx).replace(/["<>\r\n]/g, '').trim();
  }
  return '';
}

function formatSenderAddress(
  requestedDisplayName: unknown,
  rawEnvFrom: string | undefined,
  fallbackEmail: string
): string {
  const email = extractEmailAddress(rawEnvFrom) || extractEmailAddress(fallbackEmail);
  if (!email) return '';
  const envDisplayName = extractDisplayName(rawEnvFrom);
  const reqName = typeof requestedDisplayName === 'string' ? requestedDisplayName : '';
  const cleanName = (reqName || envDisplayName || 'Simply Biz')
    .replace(/["<>\r\n]/g, '')
    .trim();
  return cleanName ? `"${cleanName}" <${email}>` : email;
}

function parseRecipientList(raw: unknown): string[] {
  const items = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
    ? raw.split(/[,;]+/)
    : [];
  const cleaned = items
    .map((item) => extractEmailAddress(typeof item === 'string' ? item : ''))
    .filter(Boolean);
  return Array.from(new Set(cleaned));
}

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  const smtpUser = process.env.SMTP_USER || '';
  const smtpPass = process.env.SMTP_PASS || '';
  const smtpHost = process.env.SMTP_HOST || 'smtp.gmail.com';
  const smtpPort = Number(process.env.SMTP_PORT || '465');
  const smtpSecure =
    typeof process.env.SMTP_SECURE === 'string' && process.env.SMTP_SECURE.length > 0
      ? process.env.SMTP_SECURE === 'true'
      : smtpPort === 465;
  const rejectUnauthorized =
    typeof process.env.SMTP_TLS_REJECT_UNAUTHORIZED === 'string'
      ? process.env.SMTP_TLS_REJECT_UNAUTHORIZED === 'true'
      : smtpHost === 'smtp.gmail.com';
  const smtpFromEnv = process.env.SMTP_FROM || smtpUser;
  const resendApiKey = process.env.RESEND_API_KEY || '';
  const resendFromEnv =
    process.env.RESEND_FROM || process.env.SMTP_FROM || smtpUser || 'Simply Biz <info@simply-biz.com>';
  const emailProviderEnv = (process.env.EMAIL_PROVIDER || 'auto').toLowerCase();

  const hasSmtp = Boolean(smtpUser && smtpPass);
  const hasResend = Boolean(resendApiKey);

  if (!hasSmtp && !hasResend) {
    return res.status(400).json({
      success: false,
      error:
        'Server email credentials (SMTP_USER + SMTP_PASS or RESEND_API_KEY) are not configured in server/Vercel environment variables.',
    });
  }

  const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
  const requestedTo = parseRecipientList(body.to);
  const toList =
    requestedTo.length > 0 ? requestedTo : parseRecipientList(process.env.ADMIN_LEAD_EMAIL);

  if (toList.length === 0) {
    return res.status(400).json({ success: false, error: 'No valid recipient email provided.' });
  }

  const emailAttachments: Array<{
    filename: string;
    content: Buffer;
    contentType?: string;
  }> = [];
  const seenFilenames = new Set<string>();

  const findExistingFile = (candidates: string[]): string | null => {
    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) return candidate;
    }
    return null;
  };

  if (body.attachCompanyProfile === true && !seenFilenames.has('Simply-Biz-Company-Profile.pdf')) {
    const companyProfilePath = findExistingFile([
      path.resolve(process.cwd(), 'public', 'assets', 'aistudio', 'Siimply_Biz_Company_Profile__1__5083de67.pdf'),
      path.resolve(process.cwd(), 'dist', 'assets', 'aistudio', 'Siimply_Biz_Company_Profile__1__5083de67.pdf'),
      path.resolve(process.cwd(), 'public', 'assets', 'aistudio', 'Siimply_Biz_Company_Profile_5083de67.pdf'),
      path.resolve(process.cwd(), 'dist', 'assets', 'aistudio', 'Siimply_Biz_Company_Profile_5083de67.pdf'),
      path.resolve(process.cwd(), 'public', 'Simply-Biz-Company-Profile.pdf'),
      path.resolve(process.cwd(), 'dist', 'Simply-Biz-Company-Profile.pdf'),
    ]);
    if (companyProfilePath) {
      seenFilenames.add('Simply-Biz-Company-Profile.pdf');
      emailAttachments.push({
        filename: 'Simply-Biz-Company-Profile.pdf',
        content: fs.readFileSync(companyProfilePath),
        contentType: 'application/pdf',
      });
    }
  }

  if (body.attachGuidePdf === true && !seenFilenames.has('Simply-Biz-UAE-Business-Setup-Guide.pdf')) {
    const guidePdfPath = findExistingFile([
      path.resolve(process.cwd(), 'public', 'assets', 'aistudio', 'UAE_Business_Visa_and_Company_Setup_Guide_86ecdcad.pdf'),
      path.resolve(process.cwd(), 'dist', 'assets', 'aistudio', 'UAE_Business_Visa_and_Company_Setup_Guide_86ecdcad.pdf'),
    ]);
    if (guidePdfPath) {
      seenFilenames.add('Simply-Biz-UAE-Business-Setup-Guide.pdf');
      emailAttachments.push({
        filename: 'Simply-Biz-UAE-Business-Setup-Guide.pdf',
        content: fs.readFileSync(guidePdfPath),
        contentType: 'application/pdf',
      });
    }
  }

  if (Array.isArray(body.attachments)) {
    for (const item of body.attachments.slice(0, 5)) {
      if (
        item &&
        typeof item.filename === 'string' &&
        typeof item.contentBase64 === 'string' &&
        item.contentBase64.length > 0 &&
        item.contentBase64.length <= 6 * 1024 * 1024
      ) {
        const safeFilename =
          path.basename(item.filename).replace(/[^a-zA-Z0-9._-]/g, '_') || 'attachment.pdf';
        if (!seenFilenames.has(safeFilename)) {
          seenFilenames.add(safeFilename);
          emailAttachments.push({
            filename: safeFilename,
            content: Buffer.from(item.contentBase64, 'base64'),
            contentType:
              typeof item.contentType === 'string' ? item.contentType : 'application/pdf',
          });
        }
      }
    }
  }

  const smtpFromHeader = formatSenderAddress(body.fromName, smtpFromEnv, smtpUser);
  const resendFromHeader = formatSenderAddress(
    body.fromName,
    resendFromEnv,
    smtpUser || 'info@simply-biz.com'
  );
  const replyToAddress = extractEmailAddress(typeof body.replyTo === 'string' ? body.replyTo : '');
  const subjectText = body.subject || 'New Simply Biz Quote Request';
  const plainText = body.text || 'New quote request received on Simply Biz.';
  const htmlContent = body.html || undefined;

  const sendViaSmtp = async (): Promise<{ messageId: string }> => {
    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpSecure,
      requireTLS: !smtpSecure && smtpPort === 587,
      tls: {
        minVersion: 'TLSv1.2',
        rejectUnauthorized,
      },
      connectionTimeout: 3500,
      greetingTimeout: 3500,
      socketTimeout: 7000,
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
    });

    const info = await transporter.sendMail({
      from: smtpFromHeader,
      to: toList.join(', '),
      replyTo: replyToAddress || undefined,
      subject: subjectText,
      text: plainText,
      html: htmlContent,
      attachments: emailAttachments.length > 0 ? emailAttachments : undefined,
    });

    return { messageId: info.messageId || '' };
  };

  const sendViaResend = async (): Promise<{ messageId: string }> => {
    const resendPayload: Record<string, unknown> = {
      from: resendFromHeader,
      to: toList,
      subject: subjectText,
      text: plainText,
      html: htmlContent,
    };
    if (replyToAddress) {
      resendPayload.reply_to = replyToAddress;
    }
    if (emailAttachments.length > 0) {
      resendPayload.attachments = emailAttachments.map((att) => ({
        filename: att.filename,
        content: att.content.toString('base64'),
      }));
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7500);
    try {
      const resendRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(resendPayload),
        signal: controller.signal,
      });
      const resendData = await resendRes.json().catch(() => ({}));
      if (!resendRes.ok) {
        throw new Error(
          resendData?.message || resendData?.error || `Resend API HTTP ${resendRes.status}`
        );
      }
      return { messageId: resendData?.id || '' };
    } finally {
      clearTimeout(timer);
    }
  };

  const preferResend = hasResend && (emailProviderEnv === 'resend' || !hasSmtp);

  if (preferResend) {
    try {
      const resendInfo = await sendViaResend();
      return res.status(200).json({
        success: true,
        provider: 'resend',
        messageId: resendInfo.messageId,
        recipients: toList,
        attachmentCount: emailAttachments.length,
      });
    } catch (resendErr: any) {
      const resendMsg = resendErr?.message || 'Resend delivery failed.';
      if (hasSmtp && emailProviderEnv !== 'resend') {
        try {
          const smtpInfo = await sendViaSmtp();
          return res.status(200).json({
            success: true,
            provider: 'smtp',
            messageId: smtpInfo.messageId,
            recipients: toList,
            attachmentCount: emailAttachments.length,
            fallbackFromResendError: resendMsg,
          });
        } catch (smtpErr: any) {
          return res.status(500).json({
            success: false,
            error: `Resend failed: ${resendMsg} | SMTP failed: ${smtpErr?.message || 'SMTP delivery failed.'}`,
          });
        }
      }
      return res.status(500).json({ success: false, error: resendMsg });
    }
  }

  try {
    const smtpInfo = await sendViaSmtp();
    return res.status(200).json({
      success: true,
      provider: 'smtp',
      messageId: smtpInfo.messageId,
      recipients: toList,
      attachmentCount: emailAttachments.length,
    });
  } catch (smtpErr: any) {
    const smtpMsg = smtpErr?.message || 'SMTP delivery failed.';
    if (hasResend) {
      try {
        const resendInfo = await sendViaResend();
        return res.status(200).json({
          success: true,
          provider: 'resend',
          messageId: resendInfo.messageId,
          recipients: toList,
          attachmentCount: emailAttachments.length,
          fallbackFromSmtpError: smtpMsg,
        });
      } catch (resendErr: any) {
        return res.status(500).json({
          success: false,
          error: `SMTP failed (${smtpHost}:${smtpPort}): ${smtpMsg} | Resend fallback failed: ${resendErr?.message || 'Resend delivery failed.'}`,
        });
      }
    }

    return res.status(500).json({
      success: false,
      error: `SMTP failed (${smtpHost}:${smtpPort}): ${smtpMsg}`,
    });
  }
}
