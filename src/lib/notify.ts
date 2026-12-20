import { db } from "./db";
import { emailLayout, sendEmail } from "./email";

export type NotifyInput = {
  type: string;
  titleAr: string;
  titleEn: string;
  bodyAr?: string;
  bodyEn?: string;
  link?: string; // locale-less path, e.g. /app/requests/xyz
  essential?: boolean;
};

/** Creates in-app notifications (always) and emails when the user has not opted out of a non-essential type (report §9). */
export async function notifyUsers(userIds: string[], n: NotifyInput) {
  const ids = [...new Set(userIds)].filter(Boolean);
  if (!ids.length) return;
  const users = await db.user.findMany({ where: { id: { in: ids }, status: "ACTIVE" }, include: { notificationPrefs: { where: { type: n.type } } } });
  for (const u of users) {
    const notif = await db.notification.create({
      data: { userId: u.id, type: n.type, titleAr: n.titleAr, titleEn: n.titleEn, bodyAr: n.bodyAr, bodyEn: n.bodyEn, link: n.link, essential: n.essential ?? true },
    });
    const optedOut = n.essential === false && u.notificationPrefs[0]?.email === false;
    if (!optedOut) {
      const ar = u.locale !== "en";
      const title = ar ? n.titleAr : n.titleEn;
      const body = (ar ? n.bodyAr : n.bodyEn) ?? "";
      await sendEmail(u.email, title, emailLayout(title, `<p>${escapeHtml(body)}</p>`, n.link ? `/${ar ? "ar" : "en"}${n.link}` : undefined, ar ? "rtl" : "ltr"));
      await db.notification.update({ where: { id: notif.id }, data: { emailedAt: new Date() } });
    }
  }
}

export async function usersOfEntity(entityId: string, roles?: string[]) {
  const us = await db.user.findMany({ where: { entityId, status: "ACTIVE" }, select: { id: true, roles: true } });
  return us.filter((u) => !roles || u.roles.some((r) => roles.includes(r))).map((u) => u.id);
}
export async function usersOfSupplier(supplierId: string, roles?: string[]) {
  const us = await db.user.findMany({ where: { supplierId, status: "ACTIVE" }, select: { id: true, roles: true } });
  return us.filter((u) => !roles || u.roles.some((r) => roles.includes(r) || r === "SUPPLIER_ADMIN")).map((u) => u.id);
}
export async function platformUsers(roles: string[] = ["OWNER"]) {
  const us = await db.user.findMany({ where: { kind: "PLATFORM", status: "ACTIVE" }, select: { id: true, roles: true } });
  return us.filter((u) => u.roles.some((r) => roles.includes(r))).map((u) => u.id);
}

export function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
