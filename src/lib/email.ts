import nodemailer from "nodemailer";
import { db } from "./db";

/**
 * Email delivery. Uses SMTP when SMTP_HOST is configured; otherwise the message is recorded in the
 * EmailOutbox with status LOGGED so nothing is silently claimed as sent (report §19.2: provider is an open decision).
 */
let transporter: ReturnType<typeof nodemailer.createTransport> | null = null;
function getTransport() {
  if (!process.env.SMTP_HOST) return null;
  transporter ??= nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: process.env.SMTP_SECURE === "true",
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
  });
  return transporter;
}

export const emailConfigured = () => Boolean(process.env.SMTP_HOST);

export async function sendEmail(to: string, subject: string, html: string) {
  const row = await db.emailOutbox.create({ data: { to, subject, html, status: "QUEUED" } });
  const t = getTransport();
  if (!t) {
    await db.emailOutbox.update({ where: { id: row.id }, data: { status: "LOGGED" } });
    if (process.env.NODE_ENV !== "production") console.info(`[email:logged] to=${to} subject=${subject}`);
    return { delivered: false };
  }
  try {
    await t.sendMail({ from: process.env.EMAIL_FROM ?? "no-reply@example.com", to, subject, html });
    await db.emailOutbox.update({ where: { id: row.id }, data: { status: "SENT", sentAt: new Date() } });
    return { delivered: true };
  } catch (e) {
    await db.emailOutbox.update({ where: { id: row.id }, data: { status: "FAILED", error: String(e).slice(0, 500) } });
    return { delivered: false };
  }
}

export function emailLayout(title: string, body: string, link?: string, dir: "rtl" | "ltr" = "rtl") {
  const url = link ? `${process.env.APP_URL ?? ""}${link}` : null;
  return `<!doctype html><html dir="${dir}"><body style="margin:0;background:#f5f1e8;font-family:Tahoma,Arial,sans-serif">
  <table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 12px">
  <table width="560" cellpadding="0" cellspacing="0" style="background:#fff;border-radius:14px;overflow:hidden">
  <tr><td style="background:#0b1630;padding:22px 28px;color:#d6b56d;font-size:18px;font-weight:bold">${title}</td></tr>
  <tr><td style="padding:28px;color:#1d2433;font-size:15px;line-height:1.8">${body}
  ${url ? `<p style="margin-top:24px"><a href="${url}" style="background:#c9a24d;color:#0b1630;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:bold">${dir === "rtl" ? "فتح في المنصة" : "Open in platform"}</a></p>` : ""}
  </td></tr></table></td></tr></table></body></html>`;
}
