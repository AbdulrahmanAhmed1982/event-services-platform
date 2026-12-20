import "server-only";
import { db } from "./db";
import { audit } from "./audit";
import { logEvent } from "./requests";
import { notifyUsers, platformUsers, usersOfEntity, usersOfSupplier } from "./notify";
import { syncDueTenders } from "./tenders";
import { searchServices, type CatalogFilters } from "./catalog";

/**
 * Scheduled jobs (report §3.6 documents, §8 deadlines, §8.6 saved searches, §10.5 tenders, §13 sessions).
 * Every job is idempotent: running it twice does not send duplicate alerts or repeat transitions.
 */

const DAY = 86_400_000;
const STAGES = [60, 30, 7] as const;

/** Document expiry alerts at 60/30/7 days, expiry marking, and automatic suspension of suppliers whose essential documents expired. */
export async function documentExpiryJob(now = new Date()) {
  let alerts = 0, expired = 0, suspended = 0;
  const docs = await db.document.findMany({
    where: { expiryDate: { not: null, lte: new Date(now.getTime() + 60 * DAY) }, status: { in: ["VALID", "EXPIRING"] }, OR: [{ supplierId: { not: null } }, { entityId: { not: null } }] },
    include: { supplier: { select: { id: true, tradeName: true, legalName: true, status: true } }, entity: { select: { id: true } } },
  });
  for (const d of docs) {
    const days = Math.ceil((d.expiryDate!.getTime() - now.getTime()) / DAY);
    const owners = d.supplierId ? await usersOfSupplier(d.supplierId, ["SUPPLIER_ADMIN", "SUP_DOCUMENTS"]) : d.entityId ? await usersOfEntity(d.entityId, ["ENTITY_ADMIN"]) : [];
    const name = d.title ?? d.docType;
    const link = d.supplierId ? "/app/documents" : "/app/account";
    if (days <= 0) {
      await db.document.update({ where: { id: d.id }, data: { status: "EXPIRED", alertStage: 1 } });
      expired++;
      await notifyUsers(owners, { type: "document.expired", titleAr: `انتهت صلاحية مستند: ${name}`, titleEn: `Document expired: ${name}`, bodyAr: "ارفع نسخة سارية لتجنب الإيقاف.", bodyEn: "Upload a valid copy to avoid suspension.", link });
      await audit({ action: "document.expired", targetType: "Document", targetId: d.id, meta: { system: true } });
      continue;
    }
    const stage = STAGES.filter((s) => days <= s).sort((a, b) => a - b)[0];
    if (stage && (d.alertStage === 0 || d.alertStage > stage)) {
      await db.document.update({ where: { id: d.id }, data: { alertStage: stage, status: "EXPIRING" } });
      alerts++;
      await notifyUsers(owners, {
        type: "document.expiring", titleAr: `مستند ينتهي خلال ${days} يوماً: ${name}`, titleEn: `Document expires in ${days} days: ${name}`,
        bodyAr: "جدّد المستند وارفع النسخة الجديدة من صفحة الوثائق.", bodyEn: "Renew the document and upload the new copy from the documents page.", link,
      });
    }
  }
  // Auto-suspension: approved suppliers with an expired essential document (report §3.6).
  const toSuspend = await db.supplier.findMany({ where: { status: "APPROVED", documents: { some: { essential: true, status: "EXPIRED" } } }, select: { id: true } });
  for (const s of toSuspend) {
    await db.supplier.update({ where: { id: s.id }, data: { status: "SUSPENDED", suspendedAuto: true, statusReason: "Essential document expired / انتهاء مستند أساسي" } });
    suspended++;
    await notifyUsers(await usersOfSupplier(s.id), { type: "supplier.autoSuspended", titleAr: "أُوقفت منشأتك تلقائياً", titleEn: "Your company was suspended automatically", bodyAr: "انتهت صلاحية مستند أساسي. ارفع نسخة سارية لتعيد المراجعة التفعيل.", bodyEn: "An essential document expired. Upload a valid copy so the review can reactivate you.", link: "/app/documents" });
    await notifyUsers(await platformUsers(["OWNER", "AUDITOR"]), { type: "supplier.autoSuspended", titleAr: "إيقاف تلقائي لمورد", titleEn: "Supplier auto-suspended", bodyAr: "انتهى مستند أساسي لمورد معتمد.", bodyEn: "An approved supplier's essential document expired.", link: `/app/admin/suppliers/${s.id}` });
    await audit({ action: "supplier.autoSuspend", targetType: "Supplier", targetId: s.id, meta: { system: true } });
  }
  return { alerts, expired, suspended };
}

/** Supplier response deadlines and offer validity. */
export async function deadlinesJob(now = new Date()) {
  let requests = 0, offers = 0;
  const due = await db.serviceRequest.findMany({ where: { status: { in: ["SENT_TO_SUPPLIER", "SUPPLIER_RESPONDED"] }, responseDueAt: { lt: now }, offers: { some: { status: "INVITED" } } }, include: { offers: true } });
  for (const r of due) {
    await db.offer.updateMany({ where: { requestId: r.id, status: "INVITED" }, data: { status: "EXPIRED" } });
    const answered = r.offers.some((o) => o.status === "SUBMITTED" && o.responseType === "OFFER");
    if (!answered && r.status === "SENT_TO_SUPPLIER") {
      // Back to the audit queue so the platform can re-route or open a supplier search.
      await db.serviceRequest.update({ where: { id: r.id }, data: { status: "SUBMITTED", responseDueAt: null } });
      await notifyUsers(await platformUsers(["OWNER", "AUDITOR"]), { type: "request.noResponse", titleAr: `لا ردود من الموردين على ${r.number}`, titleEn: `No supplier replies on ${r.number}`, bodyAr: "انتهت مهلة الرد وعاد الطلب لقائمة التدقيق لإعادة التوجيه.", bodyEn: "The response deadline passed; the request is back in the audit queue for re-routing.", link: `/app/requests/${r.id}` });
      await notifyUsers(await usersOfEntity(r.entityId), { type: "request.noResponse", titleAr: `تأخر رد الموردين على ${r.number}`, titleEn: `Suppliers haven't replied on ${r.number}`, bodyAr: "يعيد فريق المنصة توجيه طلبك، ولا يلزمك أي إجراء الآن.", bodyEn: "The platform team is re-routing your request; no action is needed from you now.", link: `/app/requests/${r.id}` });
    }
    await logEvent(r.id, "RESPONSE_DEADLINE_PASSED", null, answered ? "partial" : "none");
    requests++;
  }
  const stale = await db.offer.findMany({ where: { status: "SUBMITTED", validUntil: { lt: now } }, include: { request: { select: { id: true, number: true, entityId: true, status: true } } } });
  for (const o of stale) {
    if (!["SENT_TO_SUPPLIER", "SUPPLIER_RESPONDED"].includes(o.request.status)) continue;
    await db.offer.update({ where: { id: o.id }, data: { status: "EXPIRED" } });
    await logEvent(o.requestId, "OFFER_EXPIRED", null, null, { offerId: o.id });
    await notifyUsers(await usersOfEntity(o.request.entityId), { type: "offer.expired", titleAr: `انتهت صلاحية عرض على ${o.request.number}`, titleEn: `An offer expired on ${o.request.number}`, link: `/app/requests/${o.requestId}` });
    offers++;
  }
  return { requests, offers };
}

/** Saved searches: alert when a matching service becomes open for orders with an approved supplier (report §8.6). */
export async function savedSearchJob(now = new Date()) {
  let matched = 0;
  const searches = await db.savedSearch.findMany({ where: { active: true, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] } });
  for (const s of searches) {
    const f = { ...(s.filters as CatalogFilters), q: s.query ?? undefined, open: "1" };
    const cards = await searchServices(f);
    const fresh = cards.filter((c) => c.orderable && !s.seenIds.includes(c.id));
    if (!fresh.length) continue;
    await db.savedSearch.update({ where: { id: s.id }, data: { seenIds: [...s.seenIds, ...fresh.map((c) => c.id)], lastMatchAt: now } });
    await notifyUsers([s.userId], {
      type: "savedSearch.match", essential: false,
      titleAr: `خدمة متاحة الآن لبحثك «${s.name}»`, titleEn: `Now available for your search “${s.name}”`,
      bodyAr: fresh.map((c) => c.nameAr).join("، "), bodyEn: fresh.map((c) => c.nameEn).join(", "),
      link: fresh.length === 1 ? `/services/${fresh[0].slug}` : "/app/saved-searches",
    });
    matched++;
  }
  // expire old searches
  await db.savedSearch.updateMany({ where: { active: true, expiresAt: { lt: now } }, data: { active: false } });
  return { matched };
}

/** Removes expired sessions and OTP codes. */
export async function cleanupJob(now = new Date()) {
  const [sessions, otps] = await Promise.all([
    db.session.deleteMany({ where: { expiresAt: { lt: now } } }),
    db.otpCode.deleteMany({ where: { OR: [{ expiresAt: { lt: new Date(now.getTime() - DAY) } }, { consumedAt: { lt: new Date(now.getTime() - DAY) } }] } }),
  ]);
  return { sessions: sessions.count, otps: otps.count };
}

export const JOBS = {
  documents: documentExpiryJob,
  deadlines: deadlinesJob,
  tenders: async () => ({ synced: await syncDueTenders() }),
  savedSearches: savedSearchJob,
  cleanup: cleanupJob,
} as const;
export type JobName = keyof typeof JOBS;

export async function runJobs(names: JobName[] = Object.keys(JOBS) as JobName[]) {
  const results: Record<string, unknown> = {};
  for (const n of names) {
    const started = Date.now();
    try { results[n] = { ok: true, ...(await JOBS[n]()), ms: Date.now() - started }; }
    catch (e) { console.error(`[jobs] ${n} failed`, e); results[n] = { ok: false, error: e instanceof Error ? e.message : String(e) }; }
  }
  await audit({ action: "jobs.run", targetType: "System", meta: results as never });
  return results;
}
