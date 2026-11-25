import nodemailer, { Transporter } from 'nodemailer';
import { env } from '../config/env';

let smtpTransport: Transporter | null = null;

export const resolveEmailFrom = (
  emailFrom: string = env.EMAIL_FROM,
  smtpUser: string = env.SMTP_USER,
  provider: 'smtp' | 'resend' = env.EMAIL_PROVIDER
): string => {
  const cleanFrom = (emailFrom || '').replace(/[\r\n]+/g, ' ').trim();
  if (cleanFrom.includes('@')) {
    return cleanFrom;
  }

  const cleanSmtpUser = (smtpUser || '').replace(/[\r\n]+/g, '').trim();
  if (provider === 'smtp' && cleanSmtpUser.includes('@')) {
    const displayName = cleanFrom
      .replace(/^["']+|["']+$/g, '')
      .replace(/"/g, '\\"')
      .trim();
    return displayName ? `"${displayName}" <${cleanSmtpUser}>` : cleanSmtpUser;
  }

  return cleanFrom;
};

const getSmtpTransport = (): Transporter => {
  if (!smtpTransport) {
    smtpTransport = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
    });
  }
  return smtpTransport;
};

export const isEmailConfigured = (): boolean => {
  const resolvedFrom = resolveEmailFrom();
  if (!resolvedFrom.includes('@')) return false;
  if (env.EMAIL_PROVIDER === 'smtp') {
    return Boolean(env.SMTP_USER && env.SMTP_PASSWORD);
  }
  return Boolean(env.RESEND_API_KEY);
};

export const sendEmail = async (
  to: string,
  subject: string,
  text: string,
  html: string
): Promise<void> => {
  const from = resolveEmailFrom();
  if (!from.includes('@')) {
    throw new Error('Email sender address (EMAIL_FROM) is invalid.');
  }

  if (env.EMAIL_PROVIDER === 'smtp') {
    await getSmtpTransport().sendMail({
      from,
      to,
      subject,
      text,
      html,
    });
    return;
  }

  if (!env.RESEND_API_KEY) {
    throw new Error('Email provider is not configured.');
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from, to: [to], subject, text, html }),
    signal: AbortSignal.timeout(5000),
  });

  if (!response.ok) {
    throw new Error(`Email provider returned HTTP ${response.status}`);
  }
};
