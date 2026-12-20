import "server-only";
import { db } from "./db";
import { audit } from "./audit";
import { notifyUsers, usersOfEntity } from "./notify";

/**
 * Closes a tender whose bid deadline has passed (OPEN → EVALUATING, or CLOSED_NO_BIDS when nothing was submitted).
 * Called lazily on every read/write and by the scheduled job, so the deadline is enforced even without the cron.
 */
export async function syncTender(id: string) {
  const tn = await db.tender.findUnique({ where: { id } });
  if (!tn || tn.status !== "OPEN" || tn.bidDeadline > new Date()) return tn;
  const bids = await db.tenderBid.count({ where: { tenderId: id, status: "SUBMITTED" } });
  const status = bids > 0 ? "EVALUATING" : "CLOSED_NO_BIDS";
  const res = await db.tender.updateMany({ where: { id, status: "OPEN" }, data: { status } });
  if (res.count) {
    await audit({ action: `tender.close.${status.toLowerCase()}`, targetType: "Tender", targetId: id, meta: { bids } });
    await notifyUsers(await usersOfEntity(tn.entityId, ["ENTITY_ADMIN", "REQUESTER", "FINAL_APPROVER"]), {
      type: "tender.closed", titleAr: bids ? `أُغلقت مهلة العروض للمناقصة ${tn.ref} — ${bids} عرض بانتظار التقييم` : `انتهت المناقصة ${tn.ref} دون عروض`,
      titleEn: bids ? `Bidding closed on ${tn.ref} — ${bids} bid(s) to evaluate` : `Tender ${tn.ref} closed with no bids`, link: `/app/tenders/${id}`,
    });
  }
  return db.tender.findUnique({ where: { id } });
}

export async function syncDueTenders() {
  const due = await db.tender.findMany({ where: { status: "OPEN", bidDeadline: { lte: new Date() } }, select: { id: true } });
  for (const t of due) await syncTender(t.id);
  return due.length;
}
