"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { act, checkbox, fail, list, opt, optDate, optInt, optNum, req } from "@/lib/actions";
import { audit } from "@/lib/audit";
import { nextCode } from "@/lib/sequence";
import { sha256 } from "@/lib/crypto";
import { detectExternalContact } from "@/lib/contact-filter";
import { notifyUsers, platformUsers, usersOfEntity, usersOfSupplier } from "@/lib/notify";
import { eligibleSuppliers } from "@/lib/requests";
import { syncTender } from "@/lib/tenders";

const need = (cond: unknown, ar: string, en: string): void => { if (!cond) fail(ar, en); };
const rv = (id?: string) => { for (const l of ["ar", "en"]) { revalidatePath(`/${l}/app/tenders`); if (id) revalidatePath(`/${l}/app/tenders/${id}`); revalidatePath(`/${l}/app/admin/tenders`); } };

/* ═════════════ Entity: create / edit / submit (S-51) ═════════════ */
// bidDeadline arrives from <input type="datetime-local"> as UAE local time (UTC+4, no DST).
const tenderSchema = z.object({
  id: opt(), intent: z.enum(["draft", "submit"]).default("draft"), serviceId: req(), title: req(4), description: req(10), scope: req(10), requirements: opt(), documentsNote: opt(),
  location: req(2), emirate: req(), eventDate: optDate(), audience: opt(), durationDays: optInt(), bidDeadline: z.preprocess((v) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v) ? new Date(`${v}:00+04:00`) : v), z.coerce.date()), paymentTerms: opt(), selectionCriteria: req(5),
  visibility: z.enum(["CATEGORY", "INVITE"]), disclosureRule: z.enum(["ANONYMOUS_UNTIL_CLOSE", "ANONYMOUS_ALWAYS"]), anonymousEntity: checkbox(), invites: list(), declaration: checkbox(),
});
export const saveTender = act({ schema: tenderSchema, kind: "ENTITY", perm: "tender.manage" }, async (i, { user, ar }) => {
  const entity = await db.entity.findUnique({ where: { id: user.entityId! } });
  need(entity?.status === "APPROVED", "يجب اعتماد الجهة قبل إنشاء مناقصة.", "Your organisation must be approved before creating a tender.");
  const card = await db.serviceCard.findUnique({ where: { id: i.serviceId } });
  need(card && ["OPEN", "APPROVED_CLOSED"].includes(card.status), "الخدمة غير متاحة للمناقصات.", "This service isn't available for tenders.");
  if (i.intent === "submit") {
    need(i.declaration, "يجب الإقرار بصحة البيانات وعدم التواصل خارج المنصة.", "You must confirm the data is accurate and that you won't contact suppliers off-platform.");
    need(i.bidDeadline > new Date(Date.now() + 24 * 3_600_000), "موعد إغلاق العروض يجب أن يكون بعد 24 ساعة على الأقل.", "The bid deadline must be at least 24 hours away.");
    if (i.visibility === "INVITE") need(i.invites.length > 0, "اختر مورداً مدعواً واحداً على الأقل.", "Choose at least one invited supplier.");
  }
  for (const text of [i.description, i.scope, i.requirements ?? ""]) need(!detectExternalContact(text), "لا تضع وسائل تواصل خارجية في المناقصة.", "Don't include external contact details in the tender.");
  const eligible = i.invites.length ? await eligibleSuppliers(i.serviceId) : [];
  const invites = i.invites.filter((id) => eligible.some((s) => s.id === id));
  const { id, intent, invites: _inv, declaration: _d, ...rest } = i;
  void _inv; void _d;
  const data = { ...rest, bidDeadline: i.bidDeadline as Date };
  let tenderId = id;
  if (id) {
    const tn = await db.tender.findFirst({ where: { id, entityId: user.entityId! } });
    need(tn && ["DRAFT", "NEEDS_COMPLETION"].includes(tn.status), "لا يمكن تعديل المناقصة بعد إرسالها.", "The tender can't be edited after submission.");
    await db.tender.update({ where: { id }, data: { ...data, status: intent === "submit" ? "UNDER_AUDIT" : tn!.status } });
    await db.tenderInvite.deleteMany({ where: { tenderId: id } });
  } else {
    const tn = await db.tender.create({ data: { ...data, ref: await nextCode("TND"), entityId: user.entityId!, createdById: user.id, status: intent === "submit" ? "UNDER_AUDIT" : "DRAFT" } });
    tenderId = tn.id;
  }
  if (invites.length) await db.tenderInvite.createMany({ data: invites.map((supplierId) => ({ tenderId: tenderId!, supplierId })), skipDuplicates: true });
  await audit({ actorId: user.id, action: `tender.${intent}`, targetType: "Tender", targetId: tenderId });
  if (intent === "submit") await notifyUsers(await platformUsers(["OWNER", "AUDITOR"]), { type: "tender.audit", titleAr: "مناقصة جديدة للتدقيق", titleEn: "New tender to audit", bodyAr: i.title, bodyEn: i.title, link: `/app/tenders/${tenderId}` });
  rv(tenderId);
  redirect(`/${ar ? "ar" : "en"}/app/tenders/${tenderId}?saved=${intent}`);
});

export const cancelTender = act({ schema: z.object({ tenderId: req(), reason: req(5) }), kind: "ENTITY", perm: "tender.manage" }, async (i, { user, ar }) => {
  const tn = await db.tender.findFirst({ where: { id: i.tenderId, entityId: user.entityId! }, include: { bids: true } });
  need(tn && !["AWARDED", "CANCELLED", "CLOSED_NO_BIDS"].includes(tn.status), "لا يمكن إلغاء المناقصة الآن.", "The tender can't be cancelled now.");
  await db.tender.update({ where: { id: tn!.id }, data: { status: "CANCELLED", cancelReason: i.reason } });
  for (const b of tn!.bids.filter((b) => b.status === "SUBMITTED")) await notifyUsers(await usersOfSupplier(b.supplierId, ["SUPPLIER_ADMIN", "SUP_OFFERS"]), { type: "tender.cancelled", titleAr: `أُلغيت المناقصة ${tn!.ref}`, titleEn: `Tender ${tn!.ref} was cancelled`, bodyAr: i.reason, bodyEn: i.reason, link: `/app/tenders/${tn!.id}` });
  await audit({ actorId: user.id, action: "tender.cancel", targetType: "Tender", targetId: tn!.id, meta: { reason: i.reason } });
  rv(tn!.id);
  return { ok: true, message: ar ? "أُلغيت المناقصة." : "Tender cancelled." };
});

/* ═════════════ Clarifications ═════════════ */
export const askTender = act({ schema: z.object({ tenderId: req(), question: req(5) }), kind: "SUPPLIER", perm: "supplier.respond" }, async (i, { user, ar }) => {
  const tn = await db.tender.findUnique({ where: { id: i.tenderId } });
  need(tn && tn.status === "OPEN" && tn.bidDeadline > new Date(), "المناقصة ليست مفتوحة.", "The tender isn't open.");
  need(!detectExternalContact(i.question), "لا تضع وسائل تواصل خارجية.", "Don't include external contact details.");
  await db.tenderClarification.create({ data: { tenderId: tn!.id, supplierId: user.supplierId!, question: i.question } });
  await notifyUsers(await usersOfEntity(tn!.entityId, ["ENTITY_ADMIN", "REQUESTER"]), { type: "tender.question", titleAr: `سؤال توضيح على المناقصة ${tn!.ref}`, titleEn: `Clarification question on tender ${tn!.ref}`, link: `/app/tenders/${tn!.id}` });
  await audit({ actorId: user.id, action: "tender.question", targetType: "Tender", targetId: tn!.id });
  rv(tn!.id);
  return { ok: true, message: ar ? "أُرسل سؤالك. لا تُكشف هويتك لبقية الموردين." : "Question sent. Your identity isn't revealed to other suppliers." };
});

export const answerTender = act({ schema: z.object({ clarificationId: req(), answer: req(2), publish: checkbox() }) }, async (i, { user, ar }) => {
  const c = await db.tenderClarification.findUnique({ where: { id: i.clarificationId }, include: { tender: true } });
  need(c, "غير موجود.", "Not found.");
  need((user.kind === "ENTITY" && c!.tender.entityId === user.entityId) || user.kind === "PLATFORM", "لا تملك صلاحية الرد.", "You can't answer this.");
  need(!detectExternalContact(i.answer), "لا تضع وسائل تواصل خارجية.", "Don't include external contact details.");
  await db.tenderClarification.update({ where: { id: c!.id }, data: { answer: i.answer, published: i.publish, answeredAt: new Date() } });
  const targets = i.publish ? [...new Set([...(await db.tenderBid.findMany({ where: { tenderId: c!.tenderId }, select: { supplierId: true } })).map((b) => b.supplierId), c!.supplierId])] : [c!.supplierId];
  for (const s of targets) await notifyUsers(await usersOfSupplier(s, ["SUPPLIER_ADMIN", "SUP_OFFERS"]), { type: "tender.answer", titleAr: `رد توضيح على المناقصة ${c!.tender.ref}`, titleEn: `Clarification answer on tender ${c!.tender.ref}`, link: `/app/tenders/${c!.tenderId}` });
  await audit({ actorId: user.id, action: "tender.answer", targetType: "Tender", targetId: c!.tenderId, meta: { published: i.publish } });
  rv(c!.tenderId);
  return { ok: true, message: ar ? "أُرسل الرد." : "Answer sent." };
});

/* ═════════════ Supplier: sealed bid (S-52) ═════════════ */
const bidSchema = z.object({
  tenderId: req(), amount: z.coerce.number().positive(), unit: opt(), includes: opt(), excludes: opt(), vatIncluded: checkbox(), durationDays: z.coerce.number().int().positive(),
  readiness: opt(), documentsNote: opt(), team: opt(), subcontracting: opt(), paymentTerms: opt(), cancellationTerms: opt(), validUntil: optDate(), declaration: checkbox(),
});
export const submitBid = act({ schema: bidSchema, kind: "SUPPLIER", perm: "supplier.respond" }, async (i, { user, ar }) => {
  const tn = await syncTender(i.tenderId);
  need(tn && tn.status === "OPEN" && tn.bidDeadline > new Date(), "انتهت مهلة العروض أو المناقصة غير مفتوحة.", "The bid deadline has passed or the tender isn't open.");
  need(i.declaration, "يجب الإقرار بصحة العرض وسريته وعدم التنسيق أو التواصل الخارجي.", "You must confirm the bid is accurate and confidential, with no price coordination or off-platform contact.");
  const eligible = await eligibleSuppliers(tn!.serviceId);
  need(eligible.some((s) => s.id === user.supplierId), "منشأتك غير معتمدة لتصنيف هذه المناقصة أو وثائقها غير سارية.", "Your company isn't approved for this tender's category or its documents aren't valid.");
  if (tn!.visibility === "INVITE") need(await db.tenderInvite.findUnique({ where: { tenderId_supplierId: { tenderId: tn!.id, supplierId: user.supplierId! } } }), "هذه المناقصة بالدعوة فقط.", "This tender is invitation-only.");
  for (const text of [i.includes, i.excludes, i.readiness, i.team, i.paymentTerms].filter(Boolean) as string[]) need(!detectExternalContact(text), "لا تضع وسائل تواصل خارجية في العرض.", "Don't include external contact details in the bid.");
  if (i.validUntil) need(i.validUntil > tn!.bidDeadline, "يجب أن تمتد صلاحية العرض بعد موعد الإغلاق.", "The bid must remain valid beyond the deadline.");
  const { tenderId, declaration: _d, ...data } = i;
  void _d;
  const hash = sha256(JSON.stringify({ tenderId, supplierId: user.supplierId, ...data, at: Date.now() }));
  const bid = await db.tenderBid.upsert({
    where: { tenderId_supplierId: { tenderId, supplierId: user.supplierId! } },
    create: { tenderId, supplierId: user.supplierId!, ...data, hash, submittedById: user.id, status: "SUBMITTED" },
    update: { ...data, hash, submittedById: user.id, status: "SUBMITTED" },
  });
  await audit({ actorId: user.id, action: "tender.bid", targetType: "TenderBid", targetId: bid.id, meta: { tenderId, hash } }); // amount is not logged in clear to keep the bid sealed
  rv(tenderId);
  return { ok: true, message: ar ? `استُلم عرضك سرياً (البصمة ${hash.slice(0, 10)}). لا يراه أي مورد آخر.` : `Your sealed bid was received (fingerprint ${hash.slice(0, 10)}). No other supplier can see it.` };
});

export const withdrawBid = act({ schema: z.object({ tenderId: req() }), kind: "SUPPLIER", perm: "supplier.respond" }, async (i, { user, ar }) => {
  const tn = await syncTender(i.tenderId);
  need(tn && tn.status === "OPEN" && tn.bidDeadline > new Date(), "لا يمكن السحب بعد إغلاق المهلة.", "Bids can't be withdrawn after the deadline.");
  await db.tenderBid.updateMany({ where: { tenderId: i.tenderId, supplierId: user.supplierId! }, data: { status: "WITHDRAWN" } });
  await audit({ actorId: user.id, action: "tender.bid.withdraw", targetType: "Tender", targetId: i.tenderId });
  rv(i.tenderId);
  return { ok: true, message: ar ? "سُحب العرض." : "Bid withdrawn." };
});

/* ═════════════ Entity: award (S-53) ═════════════ */
export const awardTender = act({ schema: z.object({ tenderId: req(), bidId: req(), reason: opt(), confirm: checkbox() }), kind: "ENTITY", perm: "tender.manage" }, async (i, { user, ar }) => {
  const tn = await syncTender(i.tenderId);
  need(tn && tn.entityId === user.entityId && tn.status === "EVALUATING", "المناقصة ليست في مرحلة التقييم.", "The tender isn't being evaluated.");
  need(i.confirm, "أكّد اطلاعك على النطاق والسعر والرسم والمدة والشروط.", "Confirm you've reviewed the scope, price, fee, duration and terms.");
  const bid = await db.tenderBid.findFirst({ where: { id: i.bidId, tenderId: tn!.id, status: "SUBMITTED" }, include: { supplier: true } });
  need(bid, "العرض غير متاح.", "Bid not available.");
  need(bid!.supplier.status === "APPROVED", "المورد لم يعد معتمداً.", "The supplier is no longer approved.");
  need(!bid!.validUntil || bid!.validUntil > new Date(), "انتهت صلاحية العرض.", "The bid has expired.");
  const number = await nextCode("REQ");
  const aud = Number((tn!.audience ?? "").replace(/[^\d]/g, "")) || null;
  const r = await db.$transaction(async (tx) => {
    const r = await tx.serviceRequest.create({ data: {
      number, entityId: tn!.entityId, createdById: user.id, serviceId: tn!.serviceId, supplierId: null, tenderId: tn!.id, eventName: tn!.title, eventType: "TENDER", eventDate: tn!.eventDate,
      location: tn!.location, emirate: tn!.emirate, audienceSize: aud, scope: `${tn!.scope}\n\n${tn!.description}`, constraints: tn!.requirements, status: "SUPPLIER_RESPONDED", submittedAt: new Date(), auditedAt: new Date(),
    } });
    await tx.offer.create({ data: {
      requestId: r.id, supplierId: bid!.supplierId, responseType: "OFFER", amount: bid!.amount, unit: bid!.unit, includes: bid!.includes, excludes: bid!.excludes, vatIncluded: bid!.vatIncluded,
      durationDays: bid!.durationDays, readiness: bid!.readiness, documentsNote: bid!.documentsNote, paymentTerms: bid!.paymentTerms, cancellationTerms: bid!.cancellationTerms, validUntil: bid!.validUntil, status: "SUBMITTED", submittedById: bid!.submittedById, message: `${ar ? "من المناقصة" : "From tender"} ${tn!.ref}`,
    } });
    await tx.requestEvent.create({ data: { requestId: r.id, type: "TENDER_AWARDED", actorId: user.id, note: i.reason, data: { tenderId: tn!.id, bidId: bid!.id } } });
    await tx.tenderBid.update({ where: { id: bid!.id }, data: { status: "AWARDED" } });
    await tx.tenderBid.updateMany({ where: { tenderId: tn!.id, id: { not: bid!.id }, status: "SUBMITTED" }, data: { status: "NOT_AWARDED" } });
    await tx.tender.update({ where: { id: tn!.id }, data: { status: "AWARDED", awardedBidId: bid!.id, awardReason: i.reason, requestId: r.id } });
    return r;
  });
  await notifyUsers(await usersOfSupplier(bid!.supplierId), { type: "tender.won", titleAr: `رُسيت عليك المناقصة ${tn!.ref}`, titleEn: `You were awarded tender ${tn!.ref}`, bodyAr: `تحولت لطلب ${number} بانتظار الموافقة المبدئية من الجهة.`, bodyEn: `It became request ${number}, awaiting the entity's initial approval.`, link: `/app/requests/${r.id}` });
  const losers = await db.tenderBid.findMany({ where: { tenderId: tn!.id, status: "NOT_AWARDED" }, select: { supplierId: true } });
  for (const l of losers) await notifyUsers(await usersOfSupplier(l.supplierId, ["SUPPLIER_ADMIN", "SUP_OFFERS"]), { type: "tender.lost", titleAr: `نتيجة المناقصة ${tn!.ref}`, titleEn: `Result of tender ${tn!.ref}`, bodyAr: "لم تتم الترسية لعرضك. لا تُكشف أسعار العروض الأخرى.", bodyEn: "Your bid wasn't selected. Other bids' prices aren't disclosed.", link: `/app/tenders/${tn!.id}` });
  await audit({ actorId: user.id, action: "tender.award", targetType: "Tender", targetId: tn!.id, meta: { bidId: bid!.id, requestId: r.id, reason: i.reason } });
  rv(tn!.id);
  redirect(`/${ar ? "ar" : "en"}/app/requests/${r.id}`);
});
