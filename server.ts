import express from 'express';
import fs from 'fs';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { fileURLToPath } from 'url';
import 'dotenv/config';

const execFileAsync = promisify(execFile);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const UPLOAD_DIR = path.resolve(__dirname, 'uploads', 'videos');
const MAX_UPLOAD_BYTES = 250 * 1024 * 1024; // 250 MB

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

interface ProbeStream {
  codec_type?: string;
  codec_name?: string;
  pix_fmt?: string;
  width?: number;
  height?: number;
}

interface ProbeResult {
  format?: {
    format_name?: string;
  };
  streams?: ProbeStream[];
}

async function probeVideo(filePath: string): Promise<ProbeResult | null> {
  try {
    const { stdout } = await execFileAsync('ffprobe', [
      '-v',
      'error',
      '-show_entries',
      'format=format_name:stream=codec_type,codec_name,pix_fmt,width,height',
      '-of',
      'json',
      filePath,
    ]);
    return JSON.parse(stdout) as ProbeResult;
  } catch {
    return null;
  }
}

async function normalizeToUniversalMp4(
  inputPath: string,
  outputPath: string
): Promise<{ orientation: 'portrait' | 'landscape' | 'auto' }> {
  const probe = await probeVideo(inputPath);
  const streams = probe?.streams || [];
  const videoStream = streams.find((s) => s.codec_type === 'video');
  const audioStream = streams.find((s) => s.codec_type === 'audio');
  const formatName = probe?.format?.format_name || '';

  let orientation: 'portrait' | 'landscape' | 'auto' = 'auto';
  if (videoStream?.width && videoStream?.height) {
    orientation = videoStream.height > videoStream.width ? 'portrait' : 'landscape';
  }

  const isUniversalVideo =
    videoStream?.codec_name === 'h264' &&
    videoStream?.pix_fmt === 'yuv420p';
  const isUniversalAudio = !audioStream || audioStream.codec_name === 'aac';
  const isMp4Container = formatName.includes('mp4');

  if (isMp4Container && isUniversalVideo && isUniversalAudio) {
    try {
      await execFileAsync('ffmpeg', [
        '-y',
        '-i',
        inputPath,
        '-c',
        'copy',
        '-movflags',
        '+faststart',
        outputPath,
      ]);
      return { orientation };
    } catch {
      // Fall through to full re-encode
    }
  }

  // Transcode any format (.mov, HEVC/H.265, .webm, .mkv, .avi, etc.) to universal H.264/AAC MP4
  await execFileAsync('ffmpeg', [
    '-y',
    '-i',
    inputPath,
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '23',
    '-pix_fmt',
    'yuv420p',
    '-profile:v',
    'main',
    '-level',
    '4.0',
    '-c:a',
    'aac',
    '-b:a',
    '128k',
    '-movflags',
    '+faststart',
    outputPath,
  ]);

  return { orientation };
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  // Enable cross-origin playback and upload access across preview/shared origins and browsers
  app.use('/api', (req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-File-Name, Range');
    res.setHeader('Access-Control-Expose-Headers', 'Content-Range, Accept-Ranges, Content-Length');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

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

// If SMTP fails due to firewall/port-block/auth-disabled while Resend works, skip 3.5s SMTP waits for 10 mins
let smtpBypassUntil = 0;

  // Server SMTP / Resend configuration status check (never leaks credentials)
  app.get('/api/email/status', (_req, res) => {
    const smtpUser = process.env.SMTP_USER || '';
    const smtpPass = process.env.SMTP_PASS || '';
    const smtpHost = process.env.SMTP_HOST || 'smtp.gmail.com';
    const smtpPort = Number(process.env.SMTP_PORT || '465');
    const resendApiKey = process.env.RESEND_API_KEY || '';
    const adminLeadEmail = parseRecipientList(process.env.ADMIN_LEAD_EMAIL).join(', ');
    const emailProviderEnv = (process.env.EMAIL_PROVIDER || 'auto').toLowerCase();
    const smtpConfigured = Boolean(smtpUser && smtpPass);
    const resendConfigured = Boolean(resendApiKey);
    const useResendPrimary =
      resendConfigured && (emailProviderEnv === 'resend' || !smtpConfigured || Date.now() < smtpBypassUntil);

    res.json({
      configured: smtpConfigured || resendConfigured,
      provider: useResendPrimary ? 'resend' : smtpConfigured ? 'smtp' : resendConfigured ? 'resend' : 'none',
      smtpConfigured,
      resendConfigured,
      smtpHost: useResendPrimary ? 'api.resend.com' : smtpConfigured ? smtpHost : resendConfigured ? 'api.resend.com' : smtpHost,
      smtpPort: useResendPrimary ? 443 : smtpConfigured ? smtpPort : 443,
      smtpUser: smtpUser
        ? smtpUser.replace(/(.{2}).+(@.+)/, '$1***$2')
        : resendConfigured
        ? 'Resend API Key Active'
        : '',
      adminLeadEmail,
    });
  });

  // Server-side Office365 / GoDaddy / Gmail / SMTP + Resend email sender (scoped JSON parser so binary video upload stays untouched)
  app.post('/api/email/send', express.json({ limit: '10mb' }), async (req, res) => {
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
      res.status(400).json({
        success: false,
        error:
          'Server email credentials (SMTP_USER + SMTP_PASS or RESEND_API_KEY) are not configured in GoDaddy/server .env variables.',
      });
      return;
    }

    const body = req.body || {};
    const requestedTo = parseRecipientList(body.to);
    const toList =
      requestedTo.length > 0 ? requestedTo : parseRecipientList(process.env.ADMIN_LEAD_EMAIL);

    if (toList.length === 0) {
      res.status(400).json({ success: false, error: 'No valid recipient email provided.' });
      return;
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
        path.resolve(__dirname, 'public', 'assets', 'aistudio', 'Siimply_Biz_Company_Profile__1__5083de67.pdf'),
        path.resolve(__dirname, 'dist', 'assets', 'aistudio', 'Siimply_Biz_Company_Profile__1__5083de67.pdf'),
        path.resolve(process.cwd(), 'public', 'assets', 'aistudio', 'Siimply_Biz_Company_Profile__1__5083de67.pdf'),
        path.resolve(process.cwd(), 'dist', 'assets', 'aistudio', 'Siimply_Biz_Company_Profile__1__5083de67.pdf'),
        path.resolve(__dirname, 'public', 'assets', 'aistudio', 'Siimply_Biz_Company_Profile_5083de67.pdf'),
        path.resolve(__dirname, 'dist', 'assets', 'aistudio', 'Siimply_Biz_Company_Profile_5083de67.pdf'),
        path.resolve(process.cwd(), 'public', 'assets', 'aistudio', 'Siimply_Biz_Company_Profile_5083de67.pdf'),
        path.resolve(process.cwd(), 'dist', 'assets', 'aistudio', 'Siimply_Biz_Company_Profile_5083de67.pdf'),
        path.resolve(__dirname, 'public', 'Simply-Biz-Company-Profile.pdf'),
        path.resolve(__dirname, 'dist', 'Simply-Biz-Company-Profile.pdf'),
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
        path.resolve(__dirname, 'public', 'assets', 'aistudio', 'UAE_Business_Visa_and_Company_Setup_Guide_86ecdcad.pdf'),
        path.resolve(__dirname, 'dist', 'assets', 'aistudio', 'UAE_Business_Visa_and_Company_Setup_Guide_86ecdcad.pdf'),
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
      const { default: nodemailer } = await import('nodemailer');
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

    const preferResend =
      hasResend &&
      (emailProviderEnv === 'resend' || !hasSmtp || Date.now() < smtpBypassUntil);

    if (preferResend) {
      try {
        const resendInfo = await sendViaResend();
        res.json({
          success: true,
          provider: 'resend',
          messageId: resendInfo.messageId,
          recipients: toList,
          attachmentCount: emailAttachments.length,
        });
        return;
      } catch (resendErr: any) {
        const resendMsg = resendErr?.message || 'Resend delivery failed.';
        console.error('[Simply Biz Email] Resend delivery failed:', resendMsg);
        if (hasSmtp && emailProviderEnv !== 'resend') {
          try {
            const smtpInfo = await sendViaSmtp();
            smtpBypassUntil = 0;
            res.json({
              success: true,
              provider: 'smtp',
              messageId: smtpInfo.messageId,
              recipients: toList,
              attachmentCount: emailAttachments.length,
              fallbackFromResendError: resendMsg,
            });
            return;
          } catch (smtpErr: any) {
            const smtpMsg = smtpErr?.message || 'SMTP delivery failed.';
            console.error('[Simply Biz Email] SMTP fallback also failed:', smtpMsg);
            res.status(500).json({
              success: false,
              error: `Resend failed: ${resendMsg} | SMTP failed: ${smtpMsg}`,
            });
            return;
          }
        }
        res.status(500).json({ success: false, error: resendMsg });
        return;
      }
    }

    try {
      const smtpInfo = await sendViaSmtp();
      smtpBypassUntil = 0;
      res.json({
        success: true,
        provider: 'smtp',
        messageId: smtpInfo.messageId,
        recipients: toList,
        attachmentCount: emailAttachments.length,
      });
      return;
    } catch (smtpErr: any) {
      const smtpMsg = smtpErr?.message || 'SMTP delivery failed.';
      console.error(`[Simply Biz Email] SMTP (${smtpHost}:${smtpPort}) failed:`, smtpMsg);

      if (hasResend) {
        try {
          const resendInfo = await sendViaResend();
          if (/ETIMEDOUT|ECONN|ENOTFOUND|EHOSTUNREACH|535|SmtpClientAuthentication|Greeting/i.test(smtpMsg)) {
            smtpBypassUntil = Date.now() + 10 * 60 * 1000;
          }
          res.json({
            success: true,
            provider: 'resend',
            messageId: resendInfo.messageId,
            recipients: toList,
            attachmentCount: emailAttachments.length,
            fallbackFromSmtpError: smtpMsg,
          });
          return;
        } catch (resendErr: any) {
          const resendMsg = resendErr?.message || 'Resend delivery failed.';
          console.error('[Simply Biz Email] Resend fallback also failed:', resendMsg);
          res.status(500).json({
            success: false,
            error: `SMTP failed (${smtpHost}:${smtpPort}): ${smtpMsg} | Resend fallback failed: ${resendMsg}`,
          });
          return;
        }
      }

      res.status(500).json({
        success: false,
        error: `SMTP failed (${smtpHost}:${smtpPort}): ${smtpMsg}`,
      });
    }
  });

  // Stream uploaded video with full HTTP 206 Range support for Chrome, Safari, Firefox, Edge & mobile
  app.get('/api/videos/stream/:filename', (req, res) => {
    const safeName = path.basename(req.params.filename || '');
    if (!/^[a-zA-Z0-9_.-]+\.(mp4|webm|mov)$/.test(safeName)) {
      res.status(400).json({ error: 'Invalid video filename.' });
      return;
    }

    const filePath = path.join(UPLOAD_DIR, safeName);
    if (!fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Video file not found.' });
      return;
    }

    const stat = fs.statSync(filePath);
    const fileSize = stat.size;
    const ext = path.extname(safeName).toLowerCase();
    const contentType =
      ext === '.webm'
        ? 'video/webm'
        : ext === '.mov'
        ? 'video/quicktime'
        : 'video/mp4';

    const range = req.headers.range;
    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;

      if (Number.isNaN(start) || start >= fileSize || end >= fileSize || start > end) {
        res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
        return;
      }

      const chunkSize = end - start + 1;
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${fileSize}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunkSize,
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=31536000, immutable',
      });
      fs.createReadStream(filePath, { start, end }).pipe(res);
    } else {
      res.writeHead(200, {
        'Content-Length': fileSize,
        'Accept-Ranges': 'bytes',
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=31536000, immutable',
      });
      fs.createReadStream(filePath).pipe(res);
    }
  });

  // Streamed binary video upload + automatic universal H.264/AAC MP4 normalization
  app.post('/api/videos/upload', (req, res) => {
    const rawNameHeader = req.headers['x-file-name'];
    const originalName =
      typeof rawNameHeader === 'string'
        ? decodeURIComponent(rawNameHeader)
        : 'upload.mp4';
    const rawExt = path.extname(path.basename(originalName)).toLowerCase();
    const safeExt = /\.(mp4|mov|webm|m4v|mkv|avi|ogg|3gp)$/.test(rawExt) ? rawExt : '.mp4';

    const videoId = `video-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const tempPath = path.join(UPLOAD_DIR, `tmp-${videoId}${safeExt}`);
    const finalFilename = `${videoId}.mp4`;
    const finalPath = path.join(UPLOAD_DIR, finalFilename);

    let receivedBytes = 0;
    let aborted = false;
    const writeStream = fs.createWriteStream(tempPath);

    req.on('data', (chunk: Buffer) => {
      receivedBytes += chunk.length;
      if (receivedBytes > MAX_UPLOAD_BYTES && !aborted) {
        aborted = true;
        writeStream.destroy();
        fs.unlink(tempPath, () => {});
        res.status(413).json({
          error: 'Video exceeds the 250 MB upload limit. Please compress or trim the video.',
        });
      }
    });

    req.on('error', (err) => {
      if (aborted) return;
      aborted = true;
      writeStream.destroy();
      fs.unlink(tempPath, () => {});
      res.status(500).json({ error: `Upload stream error: ${err.message}` });
    });

    writeStream.on('error', (err) => {
      if (aborted) return;
      aborted = true;
      fs.unlink(tempPath, () => {});
      res.status(500).json({ error: `Failed writing video upload: ${err.message}` });
    });

    writeStream.on('finish', async () => {
      if (aborted) return;
      if (receivedBytes === 0) {
        fs.unlink(tempPath, () => {});
        res.status(400).json({ error: 'Uploaded video file is empty.' });
        return;
      }

      try {
        const { orientation } = await normalizeToUniversalMp4(tempPath, finalPath);
        const finalStats = fs.statSync(finalPath);
        res.json({
          success: true,
          id: videoId,
          filename: finalFilename,
          videoUrl: `/api/videos/stream/${finalFilename}`,
          fileSizeBytes: finalStats.size,
          detectedOrientation: orientation,
        });
      } catch (err) {
        console.error('Video normalization failed:', err);
        // Fallback: if temp file is already MP4, rename it instead of failing completely
        if (safeExt === '.mp4' && fs.existsSync(tempPath)) {
          try {
            fs.renameSync(tempPath, finalPath);
            const finalStats = fs.statSync(finalPath);
            res.json({
              success: true,
              id: videoId,
              filename: finalFilename,
              videoUrl: `/api/videos/stream/${finalFilename}`,
              fileSizeBytes: finalStats.size,
              detectedOrientation: 'auto',
            });
            return;
          } catch {
            // fall through
          }
        }
        res.status(422).json({
          error:
            err instanceof Error
              ? `Could not process video format: ${err.message}`
              : 'Could not convert video to web-compatible MP4.',
        });
      } finally {
        fs.unlink(tempPath, () => {});
      }
    });

    req.pipe(writeStream);
  });

  // Delete uploaded video file
  app.delete('/api/videos/:filename', (req, res) => {
    const safeName = path.basename(req.params.filename || '');
    if (!/^[a-zA-Z0-9_.-]+\.(mp4|webm|mov)$/.test(safeName)) {
      res.status(400).json({ error: 'Invalid filename.' });
      return;
    }
    const filePath = path.join(UPLOAD_DIR, safeName);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
    res.json({ success: true });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith(`${path.sep}index.html`) || filePath.endsWith('/index.html')) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
          }
        },
      })
    );
    app.get('/{*splat}', (_req, res) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Simply Biz server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Simply Biz server:', err);
  process.exit(1);
});
