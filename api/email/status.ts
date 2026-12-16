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
  const smtpFrom = process.env.SMTP_FROM || smtpUser;
  const resendApiKey = process.env.RESEND_API_KEY || '';
  const resendFrom = process.env.RESEND_FROM || process.env.SMTP_FROM || 'Simply Biz <info@simply-biz.com>';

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
  const toList: string[] = Array.isArray(body.to)
    ? body.to
    : typeof body.to === 'string'
    ? body.to.split(',').map((s: string) => s.trim()).filter(Boolean)
    : [];

  if (toList.length === 0) {
    return res.status(400).json({ success: false, error: 'No recipient email provided.' });
  }

  const emailAttachments: Array<{
    filename: string;
    content: Buffer;
    contentType?: string;
  }> = [];
  const seenFilenames = new Set<string>();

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

  if (body.attachCompanyProfile === true && !seenFilenames.has('Simply-Biz-Company-Profile.pdf')) {
    const companyProfilePath = path.resolve(
      process.cwd(),
      'public',
      'assets',
      'aistudio',
      'Siimply_Biz_Company_Profile_5083de67.pdf'
    );
    if (fs.existsSync(companyProfilePath)) {
      seenFilenames.add('Simply-Biz-Company-Profile.pdf');
      emailAttachments.push({
        filename: 'Simply-Biz-Company-Profile.pdf',
        content: fs.readFileSync(companyProfilePath),
        contentType: 'application/pdf',
      });
    }
  }

  if (body.attachGuidePdf === true && !seenFilenames.has('Simply-Biz-UAE-Business-Setup-Guide.pdf')) {
    const guidePdfPath = path.resolve(
      process.cwd(),
      'public',
      'assets',
      'aistudio',
      'UAE_Business_Visa_and_Company_Setup_Guide_86ecdcad.pdf'
    );
    if (fs.existsSync(guidePdfPath)) {
      seenFilenames.add('Simply-Biz-UAE-Business-Setup-Guide.pdf');
      emailAttachments.push({
        filename: 'Simply-Biz-UAE-Business-Setup-Guide.pdf',
        content: fs.readFileSync(guidePdfPath),
        contentType: 'application/pdf',
      });
    }
  }

  try {
    if (hasSmtp) {
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpPort === 465,
        connectionTimeout: 7000,
        greetingTimeout: 7000,
        socketTimeout: 9000,
        auth: {
          user: smtpUser,
          pass: smtpPass,
        },
      });

      const info = await transporter.sendMail({
        from: `${body.fromName || 'Simply Biz Quote Desk'} <${smtpFrom}>`,
        to: toList.join(', '),
        replyTo: body.replyTo || undefined,
        subject: body.subject || 'New Simply Biz Quote Request',
        text: body.text || 'New quote request received on Simply Biz.',
        html: body.html || undefined,
        attachments: emailAttachments.length > 0 ? emailAttachments : undefined,
      });

      return res.status(200).json({
        success: true,
        provider: 'smtp',
        messageId: info.messageId,
        recipients: toList,
        attachmentCount: emailAttachments.length,
      });
    }

    // Resend API delivery fallback when RESEND_API_KEY is configured
    const resendPayload: Record<string, unknown> = {
      from: resendFrom,
      to: toList,
      subject: body.subject || 'New Simply Biz Quote Request',
      text: body.text || 'New quote request received on Simply Biz.',
      html: body.html || undefined,
    };
    if (body.replyTo) {
      resendPayload.reply_to = body.replyTo;
    }
    if (emailAttachments.length > 0) {
      resendPayload.attachments = emailAttachments.map((att) => ({
        filename: att.filename,
        content: att.content.toString('base64'),
      }));
    }

    const resendRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(resendPayload),
    });

    const resendData = await resendRes.json().catch(() => ({}));
    if (resendRes.ok) {
      return res.status(200).json({
        success: true,
        provider: 'resend',
        messageId: resendData?.id || '',
        recipients: toList,
        attachmentCount: emailAttachments.length,
      });
    }

    return res.status(resendRes.status || 500).json({
      success: false,
      error: resendData?.message || resendData?.error || 'Resend API send failed.',
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || 'Email delivery failed.',
    });
  }
}
