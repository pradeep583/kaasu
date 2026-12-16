// Sends email through any SMTP service (Gmail with an app password, Resend, Amazon SES, ...).
// Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS and MAIL_FROM in apps/api/.env. Without them, outside
// production, the message is printed to the server console and kept in `outbox` so you can test without
// a mail account. In production with no SMTP, nothing is sent and the caller says so.
import { config } from "../config";

export interface Mail { to: string; subject: string; text: string }

/** The last few messages, outside production only. Used by tests. */
export const outbox: Mail[] = [];

export const mailConfigured = () => Boolean(process.env.SMTP_HOST && process.env.MAIL_FROM);

export async function sendMail(mail: Mail): Promise<void> {
  if (!mailConfigured()) {
    if (config.isProd) throw new Error("Email isn't set up on this server");
    outbox.push(mail);
    if (outbox.length > 5) outbox.shift();
    console.log(`[mail, not sent] to ${mail.to}: ${mail.subject}\n${mail.text}`);
    return;
  }
  // Loaded only when needed, so the phone app (which never sends email) doesn't carry it.
  const name = "nodemailer";
  const nodemailer = (await import(/* @vite-ignore */ name)) as typeof import("nodemailer");
  const port = Number(process.env.SMTP_PORT ?? 587);
  await nodemailer.createTransport({
    host: process.env.SMTP_HOST, port, secure: port === 465, requireTLS: port !== 465,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
  }).sendMail({ from: process.env.MAIL_FROM, to: mail.to, subject: mail.subject, text: mail.text });
}
