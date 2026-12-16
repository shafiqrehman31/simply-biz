export default function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  const smtpUser = process.env.SMTP_USER || '';
  const smtpPass = process.env.SMTP_PASS || '';
  const smtpHost = process.env.SMTP_HOST || 'smtp.gmail.com';
  const smtpPort = Number(process.env.SMTP_PORT || '465');
  const resendApiKey = process.env.RESEND_API_KEY || '';
  const adminLeadEmail = (process.env.ADMIN_LEAD_EMAIL || '').trim();
  const emailProviderEnv = (process.env.EMAIL_PROVIDER || 'auto').toLowerCase();
  const smtpConfigured = Boolean(smtpUser && smtpPass);
  const resendConfigured = Boolean(resendApiKey);
  const configured = smtpConfigured || resendConfigured;
  const useResendPrimary =
    resendConfigured && (emailProviderEnv === 'resend' || !smtpConfigured);

  return res.status(200).json({
    configured,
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
}
