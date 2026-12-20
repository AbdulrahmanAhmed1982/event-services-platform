"use server";
import { z } from "zod";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { act, checkbox, fail, list, msg, opt, optDate, optInt, optNum, req } from "@/lib/actions";
import { nextCode } from "@/lib/sequence";
import { audit } from "@/lib/audit";
import { notifyUsers, platformUsers, usersOfEntity, usersOfSupplier } from "@/lib/notify";
import { getSettings } from "@/lib/settings";
import { can } from "@/lib/permissions";
import { breakdown, round2 } from "@/lib/money";
import { storeUpload, UploadError, uploadErrorText } from "@/lib/storage";
import { EDITABLE, ENTITY_CANCELLABLE, eligibleSuppliers, getRequestFor, logEvent } from "@/lib/requests";
import type { SessionUser } from "@/lib/session";
import type { Prisma } from "@/generated/prisma/client";

const need = (cond: unknown, ar: string, en: string): void => { if (!cond) fail(ar, en); };
const link = (id: string) => `/app/requests/${id}`;
const refresh = (id: string) => { revalidatePath(`/ar/app/requests/${id}`); revalidatePath(`/en/app/requests/${id}`); };

async function upload(file: FormDataEntryValue | null, userId: string, ar: boolean) {
  if (!(file instanceof File) || file.size === 0) return null;
  try { return await storeUpload(file, userId); }
  catch (e) { if (e instanceof UploadError) fail(uploadErrorText(e, true), uploadErrorText(e, false)); throw e; }
}

async function load(user: SessionUser, id: string) {
  const r = await getRequestFor(user, id);
  if (!r) fail("الطلب غير موجود أو لا تملك صلاحية الوصول إليه.", "Request not found or you don't have access to it.");
  return r!;
}

/* ═════════════ Entity: create / edit / submit (S-23) ═════════════ */
const requestSchema = z.object({
  id: opt(), serviceId: req(), intent: z.enum(["draft", "submit"]).default("draft"),
  eventName: req(2), eventType: req(2), eventDate: optDate(), eventEndDate: optDate(), location: req(2), emirate: req(), setting: opt(),
  audienceSize: optInt(), audienceCategories: opt(), scope: req(10), quantities: opt(), constraints: opt(),
  contactName: opt(), contactRole: opt(), supervisionPackage: checkbox(), preferredSupplierId: opt(),
});
export const saveRequest = act({ schema: requestSchema, kind: "ENTITY", perm: "request.create" }, async (i, { user, ar, fd }) => {
  need(user.entity, "لا توجد جهة مرتبطة بحسابك.", "No organisation is linked to your account.");
  if (i.intent === "submit") need(user.entity!.status === "APPROVED", "لا يمكن إرسال الطلبات قبل اعتماد جهتك. يمكنك حفظها كمسودة.", "Requests can't be submitted before your organisation is approved. You can save them as drafts.");
  const service = await db.serviceCard.findUnique({ where: { id: i.serviceId } });
  need(service && service.status !== "SUSPENDED", "الخدمة غير متاحة.", "The service is not available.");
  if (i.intent === "submit") need(service!.status === "OPEN", "الخدمة غير مفتوحة للطلب بعد. احفظ الطلب كمسودة أو سجّل اهتمامك.", "The service isn't open for orders yet. Save as a draft or register interest.");
  if (i.eventDate && i.eventDate < new Date(new Date().toDateString())) fail("تاريخ الفعالية في الماضي.", "The event date is in the past.", { eventDate: ar ? "تاريخ غير صالح" : "Invalid date" });
  if (i.eventDate && i.eventEndDate && i.eventEndDate < i.eventDate) fail("تاريخ النهاية قبل البداية.", "End date is before start date.", { eventEndDate: ar ? "تاريخ غير صالح" : "Invalid date" });
  const s = await getSettings();
  const sensitive = (i.audienceSize ?? 0) >= s.sensitiveThresholdAudience || service!.conflictCheck;
  const data = {
    serviceId: i.serviceId, eventName: i.eventName, eventType: i.eventType, eventDate: i.eventDate ?? null, eventEndDate: i.eventEndDate ?? null, location: i.location, emirate: i.emirate,
    setting: i.setting ?? null, audienceSize: i.audienceSize ?? null, audienceCategories: i.audienceCategories ?? null, scope: i.scope, quantities: i.quantities ?? null, constraints: i.constraints ?? null,
    contactName: i.contactName ?? null, contactRole: i.contactRole ?? null, supervisionPackage: i.supervisionPackage, sensitive,
  };
  let reqId = i.id;
  if (reqId) {
    const existing = await db.serviceRequest.findFirst({ where: { id: reqId, entityId: user.entityId! } });
    need(existing, "الطلب غير موجود.", "Request not found.");
    need((EDITABLE as readonly string[]).includes(existing!.status), "لا يمكن تعديل الطلب في حالته الحالية.", "The request can't be edited in its current status.");
    await db.serviceRequest.update({ where: { id: reqId }, data: { ...data, version: existing!.status === "NEEDS_COMPLETION" ? { increment: 1 } : undefined } });
  } else {
    const r = await db.serviceRequest.create({ data: { ...data, entityId: user.entityId!, createdById: user.id } });
    reqId = r.id;
    await logEvent(reqId, "CREATED", user.id);
    // Record the user's final choice against the AI suggestion that led here (report §8.5 decision log).
    const aiId = fd.get("aiDecisionId");
    if (typeof aiId === "string" && aiId) await db.aiDecision.updateMany({ where: { id: aiId, userId: user.id }, data: { finalChoice: `service:${service!.slug};request:${reqId}`, status: "ACTED_ON" } });
  }
  for (const f of fd.getAll("attachments").slice(0, 8)) {
    const stored = await upload(f, user.id, ar);
    if (stored) await db.document.create({ data: { requestId: reqId, entityId: user.entityId, docType: "EVENT_FILE", title: stored.originalName, fileId: stored.id, uploadedById: user.id, status: "VALID" } });
  }
  if (i.intent === "submit") {
    const r = await db.serviceRequest.findUniqueOrThrow({ where: { id: reqId } });
    const number = r.number ?? (await nextCode("REQ"));
    await db.serviceRequest.update({ where: { id: reqId }, data: { status: "SUBMITTED", number, submittedAt: new Date() } });
    await logEvent(reqId, r.status === "NEEDS_COMPLETION" ? "RESUBMITTED" : "SUBMITTED", user.id, i.preferredSupplierId ? `preferred:${i.preferredSupplierId}` : null, i.preferredSupplierId ? { preferredSupplierId: i.preferredSupplierId } : undefined);
    await audit({ actorId: user.id, orgRef: user.entity!.code, action: "request.submit", targetType: "ServiceRequest", targetId: reqId, meta: { number, sensitive } });
    await notifyUsers(await platformUsers(["OWNER", "AUDITOR"]), { type: "request.submitted", titleAr: `طلب للتدقيق ${number}`, titleEn: `Request to audit ${number}`, bodyAr: `${service!.nameAr} — ${i.eventName}`, bodyEn: `${service!.nameEn} — ${i.eventName}`, link: link(reqId) });
  } else {
    await audit({ actorId: user.id, action: "request.saveDraft", targetType: "ServiceRequest", targetId: reqId });
  }
  redirect(`/${ar ? "ar" : "en"}/app/requests/${reqId}?saved=${i.intent}`);
});

export const deleteDocument = act({ schema: z.object({ documentId: req(), requestId: req() }), kind: "ENTITY" }, async (i, { user, ar }) => {
  const r = await load(user, i.requestId);
  need((EDITABLE as readonly string[]).includes(r.status), "لا يمكن حذف المرفق الآن.", "Attachments can't be removed now.");
  await db.document.deleteMany({ where: { id: i.documentId, requestId: r.id } });
  refresh(r.id);
  return { ok: true, message: ar ? "حُذف المرفق." : "Attachment removed." };
});

export const cancelRequest = act({ schema: z.object({ requestId: req(), reason: req(3) }), kind: "ENTITY", perm: "request.create" }, async (i, { user, ar }) => {
  const r = await load(user, i.requestId);
  need((ENTITY_CANCELLABLE as readonly string[]).includes(r.status), "بعد بدء التنفيذ يتم الإلغاء عبر خدمة المتعاملين.", "After work has started, cancellation goes through customer care.");
  await db.$transaction([
    db.serviceRequest.update({ where: { id: r.id }, data: { status: "CANCELLED", cancelReason: i.reason } }),
    db.offer.updateMany({ where: { requestId: r.id, status: { in: ["INVITED", "SUBMITTED"] } }, data: { status: "WITHDRAWN" } }),
  ]);
  await logEvent(r.id, "CANCELLED", user.id, i.reason);
  await audit({ actorId: user.id, action: "request.cancel", targetType: "ServiceRequest", targetId: r.id, meta: { reason: i.reason } });
  const supIds = r.offers.map((o) => o.supplierId);
  for (const sid of supIds) await notifyUsers(await usersOfSupplier(sid), { type: "request.cancelled", titleAr: `أُلغي الطلب ${r.number}`, titleEn: `Request ${r.number} was cancelled`, link: link(r.id) });
  refresh(r.id);
  return { ok: true, message: ar ? "أُلغي الطلب." : "Request cancelled." };
});

/* ═════════════ Platform: audit (S-41) ═════════════ */
export const auditRequest = act({
  schema: z.object({ requestId: req(), decision: z.enum(["COMPLETE", "SEND", "NO_SUPPLIER"]), note: opt(), supplierIds: list(), sensitive: checkbox() }),
  kind: "PLATFORM", perm: "admin.audit",
}, async (i, { user, ar }) => {
  const r = await load(user, i.requestId);
  need(["SUBMITTED", "NO_SUPPLIER"].includes(r.status), "الطلب ليس في مرحلة التدقيق.", "The request is not awaiting audit.");
  if (i.decision === "COMPLETE") {
    need(i.note, "اكتب ما يجب استكماله.", "Write what needs to be completed.");
    await db.serviceRequest.update({ where: { id: r.id }, data: { status: "NEEDS_COMPLETION", auditNotes: i.note, auditedById: user.id, auditedAt: new Date() } });
    await logEvent(r.id, "NEEDS_COMPLETION", user.id, i.note);
    await notifyUsers(await usersOfEntity(r.entityId), { type: "request.needsCompletion", titleAr: `الطلب ${r.number} يحتاج استكمالاً`, titleEn: `Request ${r.number} needs completion`, bodyAr: i.note, bodyEn: i.note, link: link(r.id) });
  } else if (i.decision === "NO_SUPPLIER") {
    await db.serviceRequest.update({ where: { id: r.id }, data: { status: "NO_SUPPLIER", auditNotes: i.note, auditedById: user.id, auditedAt: new Date() } });
    const existing = await db.supplierSearchCase.findFirst({ where: { requestId: r.id } });
    if (!existing) await db.supplierSearchCase.create({ data: { ref: await nextCode("SRCH"), requestId: r.id, serviceId: r.serviceId, reason: "NO_SUPPLIER", specs: `${r.service.nameAr}\n${r.scope}`, status: "SEARCHING", publicNote: i.note } });
    await logEvent(r.id, "NO_SUPPLIER", user.id, i.note);
    await notifyUsers(await usersOfEntity(r.entityId), { type: "request.noSupplier", titleAr: `لا يوجد مورد معتمد حالياً للطلب ${r.number}`, titleEn: `No approved supplier yet for ${r.number}`, bodyAr: "فتحنا حالة بحث عن مورد وسنبلغك بالنتيجة.", bodyEn: "We opened a supplier search and will tell you the outcome.", link: link(r.id) });
  } else {
    need(i.supplierIds.length > 0, "اختر مورداً معتمداً واحداً على الأقل.", "Choose at least one approved supplier.");
    const eligible = await eligibleSuppliers(r.serviceId, r.emirate);
    const ok = i.supplierIds.filter((id) => eligible.some((e) => e.id === id));
    need(ok.length === i.supplierIds.length, "أحد الموردين المختارين لم يعد مؤهلاً (موقوف أو وثائق منتهية).", "One of the chosen suppliers is no longer eligible (suspended or expired documents).");
    const sensitive = i.sensitive || r.sensitive;
    await db.serviceRequest.update({ where: { id: r.id }, data: { sensitive, auditNotes: i.note, auditedById: user.id, auditedAt: new Date() } });
    if (sensitive && !can(user, "admin.approveSensitive")) {
      await db.serviceRequest.update({ where: { id: r.id }, data: { status: "PENDING_OWNER_APPROVAL" } });
      await logEvent(r.id, "PENDING_OWNER_APPROVAL", user.id, i.note, { supplierIds: ok });
      await notifyUsers(await platformUsers(["OWNER"]), { type: "request.sensitive", titleAr: `طلب حساس بانتظار اعتمادك ${r.number}`, titleEn: `Sensitive request awaiting your approval ${r.number}`, link: link(r.id) });
    } else {
      await sendToSuppliers(r.id, ok, user.id);
    }
  }
  await audit({ actorId: user.id, action: `request.audit.${i.decision}`, targetType: "ServiceRequest", targetId: r.id, meta: { note: i.note, suppliers: i.supplierIds } });
  refresh(r.id);
  return { ok: true, message: ar ? "حُفظ قرار التدقيق." : "Audit decision saved." };
});

export const ownerApproveSensitive = act({ schema: z.object({ requestId: req(), decision: z.enum(["APPROVE", "RETURN"]), note: opt() }), kind: "PLATFORM", perm: "admin.approveSensitive" }, async (i, { user, ar }) => {
  const r = await load(user, i.requestId);
  need(r.status === "PENDING_OWNER_APPROVAL", "الطلب ليس بانتظار اعتمادك.", "The request is not awaiting your approval.");
  if (i.decision === "RETURN") {
    await db.serviceRequest.update({ where: { id: r.id }, data: { status: "SUBMITTED", auditNotes: i.note } });
    await logEvent(r.id, "OWNER_RETURNED", user.id, i.note);
  } else {
    const ev = r.events.find((e) => e.type === "PENDING_OWNER_APPROVAL");
    const ids = ((ev?.data as { supplierIds?: string[] } | null)?.supplierIds ?? []);
    const eligible = await eligibleSuppliers(r.serviceId, r.emirate);
    const ok = ids.filter((id) => eligible.some((e) => e.id === id));
    need(ok.length, "لم يعد أي من الموردين المقترحين مؤهلاً. أعد الطلب للتدقيق.", "None of the proposed suppliers is eligible any more. Return it to audit.");
    await db.serviceRequest.update({ where: { id: r.id }, data: { ownerApprovedById: user.id } });
    await sendToSuppliers(r.id, ok, user.id);
  }
  await audit({ actorId: user.id, action: `request.owner.${i.decision}`, targetType: "ServiceRequest", targetId: r.id });
  refresh(r.id);
  return { ok: true, message: ar ? "تم." : "Done." };
});

async function sendToSuppliers(requestId: string, supplierIds: string[], actorId: string) {
  const s = await getSettings();
  const due = new Date(Date.now() + s.deadlines.supplierResponseHours * 3_600_000);
  const r = await db.serviceRequest.update({ where: { id: requestId }, data: { status: "SENT_TO_SUPPLIER", responseDueAt: due }, include: { service: true } });
  for (const sid of supplierIds) {
    const exists = await db.offer.findFirst({ where: { requestId, supplierId: sid } });
    if (!exists) await db.offer.create({ data: { requestId, supplierId: sid, responseType: "PENDING", status: "INVITED", submittedById: actorId } });
    await notifyUsers(await usersOfSupplier(sid), { type: "request.received", titleAr: `طلب جديد ${r.number}`, titleEn: `New request ${r.number}`, bodyAr: `${r.service.nameAr} — يرجى الرد قبل انتهاء المهلة.`, bodyEn: `${r.service.nameEn} — please respond before the deadline.`, link: link(requestId) });
  }
  await logEvent(requestId, "SENT_TO_SUPPLIER", actorId, null, { supplierIds });
  await notifyUsers(await usersOfEntity(r.entityId), { type: "request.sent", titleAr: `أُرسل طلبك ${r.number} إلى موردين معتمدين`, titleEn: `Your request ${r.number} was sent to approved suppliers`, link: link(requestId) });
}

/* ═════════════ Supplier: respond (S-14) ═════════════ */
const respondSchema = z.object({
  offerId: req(), responseType: z.enum(["ACCEPT", "DECLINE", "CLARIFY", "OFFER"]),
  amount: optNum(), unit: opt(), quantity: optNum(), includes: opt(), excludes: opt(), vatIncluded: checkbox(), durationDays: optInt(), readiness: opt(),
  documentsNote: opt(), paymentTerms: opt(), cancellationTerms: opt(), validUntil: optDate(), message: opt(), declineReason: opt(), question: opt(), milestones: opt(),
});
export const respondToRequest = act({ schema: respondSchema, kind: "SUPPLIER", perm: "supplier.respond" }, async (i, { user, ar }) => {
  const offer = await db.offer.findFirst({ where: { id: i.offerId, supplierId: user.supplierId! }, include: { request: { include: { service: true } } } });
  need(offer, "الطلب غير موجود.", "Request not found.");
  const r = offer!.request;
  need(user.supplier?.status === "APPROVED", "حسابك غير معتمد أو موقوف حالياً.", "Your account is not approved or is suspended.");
  need(["SENT_TO_SUPPLIER", "SUPPLIER_RESPONDED"].includes(r.status) && ["INVITED", "SUBMITTED"].includes(offer!.status), "لم يعد الطلب يقبل ردوداً.", "The request no longer accepts responses.");
  need(!r.responseDueAt || r.responseDueAt > new Date(), "انتهت مهلة الرد على هذا الطلب.", "The response deadline for this request has passed.");
  if (i.responseType === "CLARIFY") {
    need(i.question, "اكتب سؤال التوضيح.", "Write your clarification question.");
    await db.clarification.create({ data: { requestId: r.id, fromRole: "SUPPLIER", question: i.question!, askedById: user.id } });
    await logEvent(r.id, "CLARIFICATION_ASKED", user.id);
    await notifyUsers(await usersOfEntity(r.entityId), { type: "request.clarification", titleAr: `استفسار من مورد على ${r.number}`, titleEn: `Supplier question on ${r.number}`, link: link(r.id) });
    refresh(r.id);
    return { ok: true, message: ar ? "أُرسل الاستفسار للجهة." : "Your question was sent." };
  }
  if (i.responseType === "DECLINE") {
    need(i.declineReason, "اذكر سبب الاعتذار.", "State the reason for declining.");
    await db.offer.update({ where: { id: offer!.id }, data: { responseType: "DECLINE", declineReason: i.declineReason, status: "DECLINED", submittedById: user.id } });
  } else {
    let amount = i.amount;
    if (i.responseType === "ACCEPT") {
      const link2 = await db.supplierService.findUnique({ where: { supplierId_serviceId: { supplierId: user.supplierId!, serviceId: r.serviceId } }, include: { pricing: { where: { status: "APPROVED" } } } });
      const p = link2?.pricing[0];
      need(p || amount, "لا يوجد تسعير معتمد لهذه الخدمة. قدّم عرضاً بقيمة محددة.", "No approved pricing exists for this service. Submit an offer with an amount.");
      amount = amount ?? Number(p!.price) * (i.quantity ?? 1);
    }
    need(amount && amount > 0, "أدخل قيمة العرض.", "Enter the offer amount.");
    need(i.durationDays, "أدخل مدة التنفيذ.", "Enter the delivery duration.");
    let milestones: { title: string; percent: number }[] | undefined;
    if (i.milestones) {
      milestones = i.milestones.split("\n").map((l) => l.split("|")).filter((x) => x.length === 2).map(([title, pct]) => ({ title: title.trim(), percent: Number(pct) }));
      const total = milestones.reduce((a, m) => a + m.percent, 0);
      need(milestones.every((m) => m.title && m.percent > 0) && Math.abs(total - 100) < 0.01, "جدول الدفعات يجب أن يكون «العنوان|النسبة» في كل سطر ومجموعه 100%.", "The payment schedule must be “title|percent” per line and total 100%.");
    }
    await db.offer.update({ where: { id: offer!.id }, data: {
      responseType: i.responseType, amount: round2(amount!), unit: i.unit, quantity: i.quantity, includes: i.includes, excludes: i.excludes, vatIncluded: i.vatIncluded, durationDays: i.durationDays,
      readiness: i.readiness, documentsNote: i.documentsNote, paymentTerms: i.paymentTerms, cancellationTerms: i.cancellationTerms, validUntil: i.validUntil, message: i.message,
      milestones: milestones as Prisma.InputJsonValue | undefined, status: "SUBMITTED", submittedById: user.id, createdAt: new Date(),
    } });
    await db.serviceRequest.update({ where: { id: r.id }, data: { status: "SUPPLIER_RESPONDED" } });
  }
  await logEvent(r.id, `SUPPLIER_${i.responseType}`, user.id, i.declineReason ?? null, { supplierId: user.supplierId });
  await audit({ actorId: user.id, orgRef: user.supplier?.code, action: `offer.${i.responseType.toLowerCase()}`, targetType: "Offer", targetId: offer!.id, meta: { amount: i.amount } });
  await notifyUsers(await usersOfEntity(r.entityId), { type: "offer.received", titleAr: i.responseType === "DECLINE" ? `اعتذر مورد عن الطلب ${r.number}` : `عرض جديد على الطلب ${r.number}`, titleEn: i.responseType === "DECLINE" ? `A supplier declined ${r.number}` : `New offer on ${r.number}`, link: link(r.id) });
  // If every invited supplier declined, flag for the platform to find alternatives.
  const open = await db.offer.count({ where: { requestId: r.id, status: { in: ["INVITED", "SUBMITTED"] } } });
  if (open === 0) {
    await db.serviceRequest.update({ where: { id: r.id }, data: { status: "SUBMITTED" } });
    await logEvent(r.id, "ALL_DECLINED", null);
    await notifyUsers(await platformUsers(["OWNER", "AUDITOR"]), { type: "request.allDeclined", titleAr: `اعتذر كل الموردين عن ${r.number}`, titleEn: `All suppliers declined ${r.number}`, link: link(r.id) });
  }
  refresh(r.id);
  return { ok: true, message: ar ? "أُرسل ردك." : "Your response was sent." };
});

export const answerClarification = act({ schema: z.object({ clarificationId: req(), answer: req(2) }), kind: "ENTITY" }, async (i, { user, ar }) => {
  const c = await db.clarification.findFirst({ where: { id: i.clarificationId, request: { entityId: user.entityId! } }, include: { request: { include: { offers: true } } } });
  need(c && !c.answer, "الاستفسار غير موجود أو مُجاب.", "Question not found or already answered.");
  await db.clarification.update({ where: { id: c!.id }, data: { answer: i.answer, answeredById: user.id, answeredAt: new Date() } });
  await logEvent(c!.requestId, "CLARIFICATION_ANSWERED", user.id);
  for (const o of c!.request.offers) await notifyUsers(await usersOfSupplier(o.supplierId), { type: "request.clarified", titleAr: `ردت الجهة على استفسار ${c!.request.number}`, titleEn: `Entity answered a question on ${c!.request.number}`, link: link(c!.requestId) });
  refresh(c!.requestId);
  return { ok: true, message: ar ? "أُرسل الرد." : "Answer sent." };
});

/* ═════════════ Entity: select offer & initial approval (S-25) ═════════════ */
export const selectOffer = act({ schema: z.object({ offerId: req(), key: req(), feeAck: checkbox() }), kind: "ENTITY" }, async (i, { user, ar }) => {
  const offer = await db.offer.findFirst({ where: { id: i.offerId, request: { entityId: user.entityId! } }, include: { request: { include: { service: { include: { checkpoints: { orderBy: { order: "asc" } } } } } }, supplier: true } });
  need(offer && offer.status === "SUBMITTED" && offer.amount, "العرض غير متاح للاختيار.", "This offer can't be selected.");
  const r = offer!.request;
  need(["SUPPLIER_RESPONDED", "AWAITING_INITIAL_APPROVAL"].includes(r.status), "لا يمكن اختيار عرض في حالة الطلب الحالية.", "An offer can't be selected in the request's current status.");
  need(!offer!.validUntil || offer!.validUntil > new Date(), "انتهت صلاحية العرض.", "The offer has expired.");
  need(offer!.supplier.status === "APPROVED", "المورد لم يعد معتمداً (موقوف). لا يمكن قبول عرضه.", "The supplier is no longer approved (suspended). Its offer can't be accepted.");
  const s = await getSettings();
  need(s.fee.approved, "لا يمكن الموافقة قبل اعتماد رسم المنصة من المالك ونشره.", "Approval isn't possible before the owner approves and publishes the platform fee.");
  need(i.feeAck, "يرجى تأكيد اطلاعك على رسم المنصة والضريبة.", "Please confirm you have seen the platform fee and VAT.");
  const amount = Number(offer!.amount);
  const fee = { mode: s.fee.mode, value: s.fee.value, whoPays: s.fee.whoPays, vatPercent: s.fee.vatPercent };
  const b = breakdown(amount, fee);
  const canApprove = can(user, "request.initialApprove") && (user.financialLimit == null || Number(user.financialLimit) >= b.clientTotal);
  if (!canApprove) {
    // Requester (or approver over limit) selects; an authorised approver must confirm.
    await db.serviceRequest.update({ where: { id: r.id }, data: { status: "AWAITING_INITIAL_APPROVAL", acceptedOfferId: null } });
    await logEvent(r.id, "OFFER_SELECTED", user.id, null, { offerId: offer!.id });
    const approvers = await db.user.findMany({ where: { entityId: user.entityId!, status: "ACTIVE", roles: { hasSome: ["ENTITY_ADMIN", "FINAL_APPROVER", "FIN_APPROVER"] } } });
    const eligible = approvers.filter((a) => a.financialLimit == null || Number(a.financialLimit) >= b.clientTotal).map((a) => a.id);
    await notifyUsers(eligible, { type: "request.approvalNeeded", titleAr: `موافقة مبدئية مطلوبة على ${r.number}`, titleEn: `Initial approval needed on ${r.number}`, link: link(r.id) });
    await audit({ actorId: user.id, action: "offer.select", targetType: "Offer", targetId: offer!.id, meta: { total: b.clientTotal, reason: can(user, "request.initialApprove") ? "over_limit" : "no_permission" } });
    refresh(r.id);
    return { ok: true, message: ar ? "اخترت العرض. أُرسل لصاحب صلاحية الموافقة ضمن حدوده المالية." : "Offer selected. It was sent to an approver within their financial limit." };
  }
  // Idempotent initial approval
  const dup = await db.approval.findUnique({ where: { idempotencyKey: i.key } });
  if (dup) return { ok: true, message: ar ? "سبق تسجيل هذه الموافقة." : "This approval was already recorded." };
  const cps = r.service.checkpoints.length ? r.service.checkpoints : [{ order: 1, titleAr: "التسليم", titleEn: "Delivery", criteriaAr: null, criteriaEn: null, evidenceAr: null, evidenceEn: null, responsible: "SUPPLIER", relativeDay: null }];
  const ms = (offer!.milestones as { title: string; percent: number }[] | null) ?? null;
  const pcts = ms && ms.length === cps.length ? ms.map((m) => m.percent) : cps.map((_, k) => (k < cps.length - 1 ? Math.floor(100 / cps.length) : 100 - Math.floor(100 / cps.length) * (cps.length - 1)));
  const start = new Date();
  const totalDays = offer!.durationDays ?? 30;
  await db.$transaction(async (tx) => {
    await tx.approval.create({ data: { requestId: r.id, type: "INITIAL", approverId: user.id, approverRole: user.roles.join(","), idempotencyKey: i.key, note: `offer:${offer!.id}` } });
    await tx.serviceRequest.update({ where: { id: r.id }, data: {
      status: "IN_PROGRESS", supplierId: offer!.supplierId, acceptedOfferId: offer!.id, startedAt: start, dueAt: new Date(start.getTime() + totalDays * 86_400_000),
      feeMode: fee.mode, feeValue: fee.value, feeWhoPays: fee.whoPays, feeVatPercent: fee.vatPercent,
    } });
    await tx.offer.update({ where: { id: offer!.id }, data: { status: "SELECTED" } });
    await tx.offer.updateMany({ where: { requestId: r.id, id: { not: offer!.id }, status: { in: ["SUBMITTED", "INVITED"] } }, data: { status: "NOT_SELECTED" } });
    let allocated = 0;
    for (const [k, cp] of cps.entries()) {
      const pct = pcts[k];
      const last = k === cps.length - 1;
      const part = last ? round2(amount - allocated) : round2((amount * pct) / 100);
      allocated = round2(allocated + part);
      const pb = breakdown(part, fee);
      const created = await tx.requestCheckpoint.create({ data: {
        requestId: r.id, order: k + 1, title: ms && ms.length === cps.length ? ms[k].title : (ar ? cp.titleAr : cp.titleEn), criteria: ar ? cp.criteriaAr : cp.criteriaEn, evidence: ar ? cp.evidenceAr : cp.evidenceEn,
        responsible: cp.responsible, paymentPercent: pct, dueDate: new Date(start.getTime() + Math.round((totalDays * (k + 1)) / cps.length) * 86_400_000), status: k === 0 ? "IN_PROGRESS" : "NOT_STARTED",
      } });
      await tx.invoice.create({ data: {
        number: await nextCode("INV"), requestId: r.id, checkpointId: created.id, kind: "MILESTONE", label: `${created.title} (${pct}%)`,
        amount: pb.amount, fee: pb.fee, vat: pb.feeVat, total: pb.clientTotal, status: "PENDING",
      } });
    }
    for (const ch of ["ENTITY_SUPPLIER", "ENTITY_PLATFORM", "SUPPLIER_PLATFORM"]) {
      await tx.conversation.upsert({ where: { requestId_channel: { requestId: r.id, channel: ch } }, create: { requestId: r.id, channel: ch }, update: {} });
    }
  });
  await logEvent(r.id, "INITIAL_APPROVED", user.id, null, { offerId: offer!.id, ...b });
  await audit({ actorId: user.id, orgRef: user.entity?.code, action: "request.initialApprove", targetType: "ServiceRequest", targetId: r.id, meta: { offerId: offer!.id, ...b, fee } });
  await notifyUsers(await usersOfSupplier(offer!.supplierId), { type: "offer.accepted", titleAr: `قُبل عرضك على ${r.number} — ابدأ التنفيذ`, titleEn: `Your offer on ${r.number} was accepted — start delivery`, link: link(r.id) });
  const others = await db.offer.findMany({ where: { requestId: r.id, status: "NOT_SELECTED" } });
  for (const o of others) await notifyUsers(await usersOfSupplier(o.supplierId), { type: "offer.notSelected", titleAr: `لم يُختر عرضك على ${r.number}`, titleEn: `Your offer on ${r.number} was not selected`, link: link(r.id), essential: false });
  refresh(r.id);
  return { ok: true, message: ar ? "تمت الموافقة المبدئية وبدأ التنفيذ." : "Initial approval recorded; delivery has started." };
});

/* ═════════════ Delivery & checkpoints (S-19, S-26, S-27) ═════════════ */
async function checkpointFor(user: SessionUser, checkpointId: string) {
  const cp = await db.requestCheckpoint.findUnique({ where: { id: checkpointId }, include: { request: true } });
  need(cp, "نقطة التحقق غير موجودة.", "Checkpoint not found.");
  await load(user, cp!.requestId);
  need(cp!.request.status === "IN_PROGRESS", "الطلب ليس قيد التنفيذ.", "The request is not in progress.");
  return cp!;
}

export const submitDeliverable = act({ schema: z.object({ checkpointId: req(), title: req(2), note: opt() }), kind: "SUPPLIER", perm: "supplier.deliver" }, async (i, { user, ar, fd }) => {
  const cp = await checkpointFor(user, i.checkpointId);
  need(cp.request.supplierId === user.supplierId, "لست المورد المنفذ لهذا الطلب.", "You are not the delivering supplier.");
  need(["IN_PROGRESS", "CHANGES_REQUESTED", "NOT_STARTED"].includes(cp.status), "لا يمكن التسليم في حالة النقطة الحالية.", "You can't submit in the checkpoint's current status.");
  const stored = await upload(fd.get("file"), user.id, ar);
  need(stored || i.note, "أرفق ملفاً أو اكتب ملاحظة التسليم.", "Attach a file or write a delivery note.");
  let d = await db.deliverable.findFirst({ where: { checkpointId: cp.id, title: i.title } });
  d ??= await db.deliverable.create({ data: { requestId: cp.requestId, checkpointId: cp.id, title: i.title } });
  const last = await db.deliverableVersion.findFirst({ where: { deliverableId: d.id }, orderBy: { versionNo: "desc" } });
  await db.$transaction([
    db.deliverableVersion.updateMany({ where: { deliverableId: d.id, status: { in: ["SUBMITTED", "CHANGES_REQUESTED"] } }, data: { status: "SUPERSEDED" } }),
    db.deliverableVersion.create({ data: { deliverableId: d.id, versionNo: (last?.versionNo ?? 0) + 1, fileId: stored?.id, note: i.note, submittedById: user.id } }),
    db.requestCheckpoint.update({ where: { id: cp.id }, data: { status: "SUBMITTED", submittedAt: new Date() } }),
  ]);
  await logEvent(cp.requestId, "DELIVERABLE_SUBMITTED", user.id, i.title, { checkpointId: cp.id, version: (last?.versionNo ?? 0) + 1 });
  await audit({ actorId: user.id, action: "deliverable.submit", targetType: "RequestCheckpoint", targetId: cp.id, meta: { sha: stored?.sha256 } });
  await notifyUsers(await usersOfEntity(cp.request.entityId), { type: "deliverable.submitted", titleAr: `مخرج جديد للمراجعة على ${cp.request.number}`, titleEn: `New deliverable to review on ${cp.request.number}`, bodyAr: cp.title, bodyEn: cp.title, link: link(cp.requestId) });
  refresh(cp.requestId);
  return { ok: true, message: ar ? "رُفع المخرج وأُرسل للمراجعة." : "Deliverable uploaded and sent for review." };
});

export const reportDelay = act({ schema: z.object({ checkpointId: req(), reason: req(5) }), kind: "SUPPLIER", perm: "supplier.deliver" }, async (i, { user, ar }) => {
  const cp = await checkpointFor(user, i.checkpointId);
  need(cp.request.supplierId === user.supplierId, "لست المورد المنفذ.", "You are not the delivering supplier.");
  await db.requestCheckpoint.update({ where: { id: cp.id }, data: { delayReason: i.reason } });
  await logEvent(cp.requestId, "DELAY_REPORTED", user.id, i.reason, { checkpointId: cp.id });
  await notifyUsers([...(await usersOfEntity(cp.request.entityId)), ...(await platformUsers(["OWNER", "AUDITOR"]))], { type: "checkpoint.delay", titleAr: `إبلاغ عن تأخير في ${cp.request.number}`, titleEn: `Delay reported on ${cp.request.number}`, bodyAr: i.reason, bodyEn: i.reason, link: link(cp.requestId) });
  refresh(cp.requestId);
  return { ok: true, message: ar ? "سُجل سبب التأخير وأُبلغت الأطراف." : "Delay recorded and parties notified." };
});

export const reviewCheckpoint = act({
  schema: z.object({ checkpointId: req(), decision: z.enum(["APPROVE", "CHANGES", "OBJECT"]), body: opt(), itemRef: opt(), impactScope: opt(), impactPrice: optNum(), impactDays: optInt(), key: req() }),
  kind: "ENTITY",
}, async (i, { user, ar }) => {
  const cp = await checkpointFor(user, i.checkpointId);
  need(cp.status === "SUBMITTED" || (i.decision === "OBJECT" && cp.status === "APPROVED"), "لا يوجد تسليم بانتظار المراجعة في هذه النقطة.", "There is no submission awaiting review at this checkpoint.");
  const r = cp.request;
  const sup = r.supplierId!;
  if (i.decision === "APPROVE") {
    need(can(user, "request.milestoneApprove"), "لا تملك صلاحية اعتماد المراحل.", "You don't have permission to approve stages.");
    const inv = await db.invoice.findFirst({ where: { checkpointId: cp.id } });
    if (inv && user.financialLimit != null) need(Number(user.financialLimit) >= Number(inv.total), "قيمة الدفعة تتجاوز حدك المالي.", "The payment exceeds your financial limit.");
    const dup = await db.approval.findUnique({ where: { idempotencyKey: i.key } });
    if (dup) return { ok: true, message: ar ? "سبق تسجيل هذه الموافقة." : "Already recorded." };
    const s = await getSettings();
    await db.$transaction([
      db.approval.create({ data: { requestId: r.id, type: "MILESTONE", checkpointId: cp.id, approverId: user.id, approverRole: user.roles.join(","), idempotencyKey: i.key, note: i.body } }),
      db.requestCheckpoint.update({ where: { id: cp.id }, data: { status: "APPROVED", approvedAt: new Date() } }),
      db.deliverableVersion.updateMany({ where: { deliverable: { checkpointId: cp.id }, status: "SUBMITTED" }, data: { status: "APPROVED" } }),
      db.invoice.updateMany({ where: { checkpointId: cp.id, status: "PENDING" }, data: { status: "DUE", dueAt: new Date(Date.now() + s.deadlines.reviewObjectionDays * 86_400_000) } }),
      db.requestCheckpoint.updateMany({ where: { requestId: r.id, order: cp.order + 1, status: "NOT_STARTED" }, data: { status: "IN_PROGRESS" } }),
    ]);
    await logEvent(r.id, "CHECKPOINT_APPROVED", user.id, cp.title, { checkpointId: cp.id });
    await notifyUsers(await usersOfSupplier(sup), { type: "checkpoint.approved", titleAr: `اعتُمدت مرحلة «${cp.title}» على ${r.number}`, titleEn: `Stage “${cp.title}” approved on ${r.number}`, link: link(r.id) });
    const payers = await db.user.findMany({ where: { entityId: r.entityId, status: "ACTIVE", roles: { hasSome: ["ENTITY_ADMIN", "FIN_APPROVER"] } }, select: { id: true } });
    await notifyUsers(payers.map((p) => p.id), { type: "invoice.due", titleAr: `فاتورة مستحقة على ${r.number}`, titleEn: `Invoice due on ${r.number}`, link: `/app/payments` });
  } else if (i.decision === "CHANGES") {
    need(can(user, "request.comment"), "لا تملك صلاحية التعليق.", "You can't comment.");
    need(i.body, "اكتب التعديل المطلوب.", "Describe the requested change.");
    const v = await db.deliverableVersion.findFirst({ where: { deliverable: { checkpointId: cp.id }, status: "SUBMITTED" }, orderBy: { createdAt: "desc" } });
    await db.$transaction([
      db.comment.create({ data: { requestId: r.id, checkpointId: cp.id, deliverableVersionId: v?.id, authorId: user.id, authorSide: "ENTITY", kind: "CHANGE_REQUEST", body: i.body!, itemRef: i.itemRef, impactScope: i.impactScope, impactPrice: i.impactPrice, impactDays: i.impactDays } }),
      db.requestCheckpoint.update({ where: { id: cp.id }, data: { status: "CHANGES_REQUESTED" } }),
      ...(v ? [db.deliverableVersion.update({ where: { id: v.id }, data: { status: "CHANGES_REQUESTED" } })] : []),
    ]);
    await logEvent(r.id, "CHANGES_REQUESTED", user.id, i.body, { checkpointId: cp.id });
    await notifyUsers(await usersOfSupplier(sup), { type: "checkpoint.changes", titleAr: `طلب تعديل على «${cp.title}» (${r.number})`, titleEn: `Change requested on “${cp.title}” (${r.number})`, bodyAr: i.body, bodyEn: i.body, link: link(r.id) });
  } else {
    need(can(user, "request.milestoneApprove"), "لا تملك صلاحية الاعتراض.", "You don't have permission to object.");
    need(i.body, "اذكر سبب الاعتراض.", "State the reason for the objection.");
    const inv = await db.invoice.findFirst({ where: { checkpointId: cp.id } });
    await db.$transaction([
      db.objection.create({ data: { requestId: r.id, checkpointId: cp.id, raisedById: user.id, reason: i.body!, heldAmount: inv?.total } }),
      db.requestCheckpoint.update({ where: { id: cp.id }, data: { status: "DISPUTED" } }),
      db.invoice.updateMany({ where: { checkpointId: cp.id, status: { in: ["PENDING", "DUE"] } }, data: { status: "HELD" } }),
      db.payout.updateMany({ where: { checkpointId: cp.id, status: { in: ["PENDING_VERIFICATION", "DUE"] } }, data: { status: "HELD", holdReason: "objection" } }),
    ]);
    await logEvent(r.id, "OBJECTION", user.id, i.body, { checkpointId: cp.id });
    await notifyUsers([...(await usersOfSupplier(sup)), ...(await platformUsers(["OWNER", "FINANCE"]))], { type: "objection.raised", titleAr: `اعتراض على «${cp.title}» (${r.number}) — الدفعة محتجزة`, titleEn: `Objection on “${cp.title}” (${r.number}) — payment held`, bodyAr: i.body, bodyEn: i.body, link: link(r.id) });
  }
  await audit({ actorId: user.id, action: `checkpoint.${i.decision.toLowerCase()}`, targetType: "RequestCheckpoint", targetId: cp.id, meta: { note: i.body } });
  refresh(r.id);
  return { ok: true, message: ar ? "حُفظ قرارك." : "Your decision was saved." };
});

export const resolveObjection = act({ schema: z.object({ objectionId: req(), outcome: z.enum(["RELEASE", "REFUND", "REDO"]), resolution: req(5) }), kind: "PLATFORM", perm: "admin.careDecide" }, async (i, { user, ar }) => {
  const o = await db.objection.findUnique({ where: { id: i.objectionId }, include: { request: true } });
  need(o && o.status === "OPEN", "الاعتراض غير موجود أو محسوم.", "Objection not found or already resolved.");
  const cpId = o!.checkpointId;
  await db.$transaction(async (tx) => {
    await tx.objection.update({ where: { id: o!.id }, data: { status: i.outcome === "REFUND" ? "RESOLVED_REFUND" : "RESOLVED_RELEASE", resolution: i.resolution, resolvedById: user.id, resolvedAt: new Date() } });
    if (!cpId) return;
    if (i.outcome === "RELEASE") {
      await tx.requestCheckpoint.update({ where: { id: cpId }, data: { status: "APPROVED", approvedAt: new Date() } });
      await tx.invoice.updateMany({ where: { checkpointId: cpId, status: "HELD" }, data: { status: (await tx.payment.count({ where: { invoice: { checkpointId: cpId }, status: "CONFIRMED" } })) ? "PAID" : "DUE" } });
      await tx.payout.updateMany({ where: { checkpointId: cpId, status: "HELD", holdReason: "objection" }, data: { status: "DUE", holdReason: null } });
    } else if (i.outcome === "REDO") {
      await tx.requestCheckpoint.update({ where: { id: cpId }, data: { status: "CHANGES_REQUESTED" } });
      await tx.invoice.updateMany({ where: { checkpointId: cpId, status: "HELD" }, data: { status: "PENDING" } });
    } else {
      await tx.invoice.updateMany({ where: { checkpointId: cpId, status: "HELD" }, data: { status: "VOID" } });
      await tx.invoice.updateMany({ where: { checkpointId: cpId, status: "PAID" }, data: { status: "REFUNDED" } });
      await tx.payout.updateMany({ where: { checkpointId: cpId, status: { in: ["HELD", "DUE", "PENDING_VERIFICATION"] } }, data: { status: "CANCELLED", holdReason: "refund" } });
      await tx.requestCheckpoint.update({ where: { id: cpId }, data: { status: "APPROVED", approvedAt: new Date() } });
    }
  });
  await logEvent(o!.requestId, `OBJECTION_${i.outcome}`, user.id, i.resolution);
  await audit({ actorId: user.id, action: `objection.${i.outcome.toLowerCase()}`, targetType: "Objection", targetId: o!.id, meta: { resolution: i.resolution } });
  await notifyUsers([...(await usersOfEntity(o!.request.entityId)), ...(o!.request.supplierId ? await usersOfSupplier(o!.request.supplierId) : [])], { type: "objection.resolved", titleAr: `حُسم الاعتراض على ${o!.request.number}`, titleEn: `Objection resolved on ${o!.request.number}`, bodyAr: i.resolution, bodyEn: i.resolution, link: link(o!.requestId) });
  await maybeClose(o!.requestId);
  refresh(o!.requestId);
  return { ok: true, message: ar ? "حُسم الاعتراض." : "Objection resolved." };
});

export const finalApprove = act({ schema: z.object({ requestId: req(), key: req(), note: opt() }), kind: "ENTITY", perm: "request.finalApprove" }, async (i, { user, ar }) => {
  const r = await load(user, i.requestId);
  need(r.status === "IN_PROGRESS", "الطلب ليس قيد التنفيذ.", "The request is not in progress.");
  need(r.checkpoints.length && r.checkpoints.every((c) => c.status === "APPROVED"), "يجب اعتماد كل نقاط التحقق أولاً.", "All checkpoints must be approved first.");
  need(!r.objections.some((o) => o.status === "OPEN"), "يوجد اعتراض مفتوح.", "There is an open objection.");
  const dup = await db.approval.findUnique({ where: { idempotencyKey: i.key } });
  if (dup) return { ok: true, message: ar ? "سبق تسجيل الاعتماد." : "Already recorded." };
  await db.$transaction([
    db.approval.create({ data: { requestId: r.id, type: "FINAL", approverId: user.id, approverRole: user.roles.join(","), idempotencyKey: i.key, note: i.note } }),
    db.serviceRequest.update({ where: { id: r.id }, data: { status: "FINAL_APPROVED", finalApprovedAt: new Date() } }),
  ]);
  await logEvent(r.id, "FINAL_APPROVED", user.id, i.note);
  await audit({ actorId: user.id, action: "request.finalApprove", targetType: "ServiceRequest", targetId: r.id });
  await notifyUsers(await usersOfSupplier(r.supplierId!), { type: "request.finalApproved", titleAr: `اعتُمد الطلب ${r.number} نهائياً`, titleEn: `Request ${r.number} received final approval`, link: link(r.id) });
  await maybeClose(r.id);
  refresh(r.id);
  return { ok: true, message: ar ? "تم الاعتماد النهائي. يمكنك الآن تقييم المورد والخدمة." : "Final approval recorded. You can now rate the supplier and service." };
});

/** Closes a final-approved request once all invoices are settled and no objection is open (report §11.7). */
export async function maybeClose(requestId: string) {
  const r = await db.serviceRequest.findUnique({ where: { id: requestId }, include: { invoices: true, objections: true } });
  if (!r || r.status !== "FINAL_APPROVED") return;
  if (r.objections.some((o) => o.status === "OPEN")) return;
  if (r.invoices.some((v) => !["PAID", "VOID", "REFUNDED"].includes(v.status))) return;
  await db.serviceRequest.update({ where: { id: requestId }, data: { status: "CLOSED", closedAt: new Date() } });
  await logEvent(requestId, "CLOSED", null);
  await audit({ action: "request.close", targetType: "ServiceRequest", targetId: requestId });
}

/* ═════════════ Comments (S-27) ═════════════ */
export const addComment = act({ schema: z.object({ requestId: req(), body: req(2), checkpointId: opt(), kind: z.enum(["COMMENT", "RESPONSE"]).default("COMMENT") }) }, async (i, { user, ar }) => {
  const r = await load(user, i.requestId);
  need(user.kind !== "SUPPLIER" || r.supplierId === user.supplierId, "التعليق متاح للمورد المنفذ فقط.", "Only the delivering supplier can comment.");
  if (user.kind === "ENTITY") need(can(user, "request.comment"), "لا تملك صلاحية التعليق.", "You can't comment.");
  const side = user.kind === "ENTITY" ? "ENTITY" : user.kind === "SUPPLIER" ? "SUPPLIER" : "PLATFORM";
  await db.comment.create({ data: { requestId: r.id, checkpointId: i.checkpointId, authorId: user.id, authorSide: side, kind: i.kind, body: i.body } });
  const targets = side === "ENTITY" ? (r.supplierId ? await usersOfSupplier(r.supplierId) : []) : await usersOfEntity(r.entityId);
  await notifyUsers(targets, { type: "comment.new", titleAr: `تعليق جديد على ${r.number}`, titleEn: `New comment on ${r.number}`, link: link(r.id), essential: false });
  refresh(r.id);
  return { ok: true, message: ar ? "أُضيف التعليق." : "Comment added." };
});

/* ═════════════ Ratings (S-29, S-17) ═════════════ */
export const submitRating = act({
  schema: z.object({ requestId: req(), kind: z.enum(["SUPPLIER", "SERVICE", "PLATFORM"]), quality: z.coerce.number().int().min(1).max(5), timeliness: z.coerce.number().int().min(1).max(5), communication: z.coerce.number().int().min(1).max(5), compliance: z.coerce.number().int().min(1).max(5), comment: opt(), suggestion: opt(), hideEntityName: checkbox() }),
  kind: "ENTITY", perm: "rating.submit",
}, async (i, { user, ar }) => {
  const r = await load(user, i.requestId);
  need(["FINAL_APPROVED", "CLOSED"].includes(r.status), "التقييم متاح بعد الاعتماد النهائي فقط.", "Rating is available only after final approval.");
  const s = await getSettings();
  const scores = { quality: i.quality, timeliness: i.timeliness, communication: i.communication, compliance: i.compliance };
  const overall = round2((i.quality + i.timeliness + i.communication + i.compliance) / 4);
  const existing = await db.rating.findUnique({ where: { requestId_kind: { requestId: r.id, kind: i.kind } } });
  if (existing) {
    need(existing.editableUntil > new Date(), "انتهت مهلة تعديل التقييم.", "The rating edit window has closed.");
    await db.rating.update({ where: { id: existing.id }, data: { scores, overall, comment: i.comment, suggestion: i.suggestion, hideEntityName: i.hideEntityName, status: "UNDER_REVIEW" } });
  } else {
    await db.rating.create({ data: {
      requestId: r.id, kind: i.kind, entityId: r.entityId, supplierId: i.kind === "SUPPLIER" ? r.supplierId : null, serviceId: i.kind === "SERVICE" ? r.serviceId : null,
      scores, overall, comment: i.comment, suggestion: i.suggestion, hideEntityName: i.hideEntityName, editableUntil: new Date(Date.now() + s.deadlines.ratingEditDays * 86_400_000), createdById: user.id,
    } });
  }
  await audit({ actorId: user.id, action: "rating.submit", targetType: "ServiceRequest", targetId: r.id, meta: { kind: i.kind, overall } });
  await notifyUsers(await platformUsers(["OWNER", "AUDITOR"]), { type: "rating.review", titleAr: `تقييم بانتظار المراجعة (${r.number})`, titleEn: `Rating awaiting review (${r.number})`, link: `/app/admin/ratings`, essential: false });
  refresh(r.id);
  return { ok: true, message: ar ? "شكراً. يُنشر التقييم بعد مراجعته." : "Thank you. The rating is published after review." };
});

export const replyRating = act({ schema: z.object({ ratingId: req(), reply: req(3) }), kind: "SUPPLIER", perm: "supplier.ratingReply" }, async (i, { user, ar }) => {
  const rt = await db.rating.findFirst({ where: { id: i.ratingId, supplierId: user.supplierId! } });
  need(rt && rt.status === "PUBLISHED" && !rt.reply, "لا يمكن الرد على هذا التقييم.", "You can't reply to this rating.");
  const s = await getSettings();
  need(rt!.updatedAt.getTime() + s.deadlines.supplierReplyDays * 86_400_000 > Date.now(), "انتهت مهلة الرد.", "The reply window has closed.");
  await db.rating.update({ where: { id: rt!.id }, data: { reply: i.reply, repliedAt: new Date() } });
  await audit({ actorId: user.id, action: "rating.reply", targetType: "Rating", targetId: rt!.id });
  return { ok: true, message: ar ? "نُشر ردك." : "Your reply was published." };
});

export const moderateRating = act({ schema: z.object({ ratingId: req(), decision: z.enum(["PUBLISH", "REJECT"]), note: opt() }), kind: "PLATFORM", perm: "admin.audit" }, async (i, { user, ar }) => {
  const rt = await db.rating.findUnique({ where: { id: i.ratingId }, include: { request: true } });
  need(rt, "غير موجود.", "Not found.");
  await db.rating.update({ where: { id: rt!.id }, data: { status: i.decision === "PUBLISH" ? "PUBLISHED" : "REJECTED" } });
  await audit({ actorId: user.id, action: `rating.${i.decision.toLowerCase()}`, targetType: "Rating", targetId: rt!.id, meta: { note: i.note } });
  if (i.decision === "PUBLISH" && rt!.supplierId) await notifyUsers(await usersOfSupplier(rt!.supplierId), { type: "rating.published", titleAr: "نُشر تقييم جديد لمنشأتك", titleEn: "A new rating for your company was published", link: "/app/ratings" });
  revalidatePath("/ar/app/admin/ratings");
  return { ok: true, message: ar ? "تم." : "Done." };
});
