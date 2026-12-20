import "server-only";
import { cookies } from "next/headers";
import { db } from "./db";
import { hmac, otpCode, safeEqual, sha256 } from "./crypto";
import { emailConfigured, emailLayout, sendEmail } from "./email";

const OTP_TTL = 10 * 60_000;
const MAX_ATTEMPTS = 5;

/**
 * On-screen OTP is allowed only when no SMTP is configured and either we are not in production,
 * or the operator explicitly set ALLOW_OTP_ON_SCREEN=true (insecure, demo deployments only — documented).
 */
export const otpOnScreen = () => !emailConfigured() && (process.env.NODE_ENV !== "production" || process.env.ALLOW_OTP_ON_SCREEN === "true");

export async function issueOtp(user: { id: string; email: string; locale: string }, purpose: "LOGIN" | "RECOVERY" | "SENSITIVE") {
  // throttle: at most 5 codes per 15 minutes
  const recent = await db.otpCode.count({ where: { userId: user.id, purpose, createdAt: { gte: new Date(Date.now() - 15 * 60_000) } } });
  if (recent >= 5) return { throttled: true as const };
  await db.otpCode.updateMany({ where: { userId: user.id, purpose, consumedAt: null }, data: { consumedAt: new Date() } });
  const code = otpCode();
  await db.otpCode.create({ data: { userId: user.id, purpose, codeHash: sha256(`${user.id}:${code}`), expiresAt: new Date(Date.now() + OTP_TTL) } });
  const ar = user.locale !== "en";
  await sendEmail(user.email, ar ? "رمز التحقق" : "Your verification code",
    emailLayout(ar ? "رمز التحقق" : "Verification code", `<p style="font-size:28px;letter-spacing:8px;font-weight:bold">${code}</p><p>${ar ? "صالح لمدة 10 دقائق. لا تشاركه مع أحد." : "Valid for 10 minutes. Never share it."}</p>`, undefined, ar ? "rtl" : "ltr"));
  return { throttled: false as const, devCode: otpOnScreen() ? code : undefined };
}

export async function verifyOtp(userId: string, purpose: string, code: string) {
  const row = await db.otpCode.findFirst({ where: { userId, purpose, consumedAt: null }, orderBy: { createdAt: "desc" } });
  if (!row || row.expiresAt < new Date()) return "EXPIRED" as const;
  if (row.attempts >= MAX_ATTEMPTS) return "LOCKED" as const;
  if (!safeEqual(row.codeHash, sha256(`${userId}:${code.trim()}`))) {
    await db.otpCode.update({ where: { id: row.id }, data: { attempts: { increment: 1 } } });
    return "WRONG" as const;
  }
  await db.otpCode.update({ where: { id: row.id }, data: { consumedAt: new Date() } });
  return "OK" as const;
}

/* A short-lived signed cookie carries the pending step (password verified, OTP not yet). */
const PENDING = "evp_pending";
export async function setPending(userId: string, purpose: string, devCode?: string) {
  const exp = Date.now() + OTP_TTL;
  const payload = `${userId}.${purpose}.${exp}`;
  const jar = await cookies();
  jar.set(PENDING, `${payload}.${hmac(payload)}`, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: OTP_TTL / 1000 });
  if (devCode) jar.set("evp_devotp", devCode, { httpOnly: true, sameSite: "lax", path: "/", maxAge: OTP_TTL / 1000 });
  else jar.delete("evp_devotp");
}
export async function getPending(purpose: string) {
  const jar = await cookies();
  const v = jar.get(PENDING)?.value;
  if (!v) return null;
  const [userId, p, exp, sig] = v.split(".");
  if (!sig || !safeEqual(sig, hmac(`${userId}.${p}.${exp}`)) || p !== purpose || Number(exp) < Date.now()) return null;
  return { userId, devCode: jar.get("evp_devotp")?.value };
}
export async function clearPending() {
  const jar = await cookies();
  jar.delete(PENDING);
  jar.delete("evp_devotp");
}
