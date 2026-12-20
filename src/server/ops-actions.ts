"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { act, fail, opt, optDate, req } from "@/lib/actions";
import { audit } from "@/lib/audit";
import { nextCode } from "@/lib/sequence";
import { can } from "@/lib/permissions";
import { randomToken } from "@/lib/crypto";
import { emailLayout, sendEmail } from "@/lib/email";
import { escapeHtml, notifyUsers, platformUsers, usersOfEntity, usersOfSupplier } from "@/lib/notify";
import { eligibleSuppliers } from "@/lib/requests";

const rv = (...paths: string[]) => { for (const l of ["ar", "en"]) for (const p of paths) revalidatePath(`/${l}${p}`); };
const need = (cond: unknown, ar: string, en: string): void => { if (!cond) fail(ar, en); };

/** Emails a guest (no account) in their language. Used where the report requires the requester be told of an outcome. */
async function mailGuest(to: string | null | undefined, ar: boolean, title: string, body: string, link?: string) {
  if (to) await sendEmail(to, title, emailLayout(title, `<p>${escapeHtml(body)}</p>`, link, ar ? "rtl" : "ltr"));
}

/* ═════════════ Customer care (S-32 / S-33) ═════════════ */
export const careAssign = act({ schema: z.object({ caseId: req(), assigneeId: req() }), kind: "PLATFORM", perm: "admin.care" }, async (i, { user, ar }) => {
  const a = await db.user.findFirst({ where: { id: i.assigneeId, kind: "PLATFORM", status: "ACTIVE" } });
  need(a && a.roles.some((r) => r === "CARE" || r === "OWNER"), "الموظف غير صالح للإسناد.", "That staff member can't be assigned.");
  const c = await db.customerCase.update({ where: { id: i.caseId }, data: { assignedToId: a!.id, status: "IN_PROGRESS" } });
  await audit({ actorId: user.id, action: "case.assign", targetType: "CustomerCase", targetId: c.id, meta: { to: a!.id } });
  if (a!.id !== user.id) await notifyUsers([a!.id], { type: "case.assigned", titleAr: `أُسند إليك البلاغ ${c.ref}`, titleEn: `Case ${c.ref} assigned to you`, link: `/app/admin/care/${c.id}` });
  rv(`/app/admin/care/${c.id}`, "/app/admin/care");
  return { ok: true, message: ar ? "تم الإسناد." : "Assigned." };
});

export const careReply = act({ schema: z.object({ caseId: req(), body: req(2), internal: z.string().optional(), awaitReply: z.string().optional() }), kind: "PLATFORM", perm: "admin.care" }, async (i, { user, ar }) => {
  const c = await db.customerCase.findUnique({ where: { id: i.caseId } });
  need(c, "غير موجود.", "Not found.");
  need(c!.status !== "RESOLVED", "البلاغ محسوم.", "The case is resolved.");
  const internal = i.internal === "on";
  await db.caseMessage.create({ data: { caseId: c!.id, authorId: user.id, side: internal ? "INTERNAL" : user.roles.includes("OWNER") ? "OWNER" : "CARE", body: i.body } });
  if (!internal) {
    await db.customerCase.update({ where: { id: c!.id }, data: { status: i.awaitReply === "on" ? "AWAITING_REPLY" : c!.status === "RECEIVED" ? "IN_PROGRESS" : c!.status, assignedToId: c!.assignedToId ?? user.id } });
    const title = ar ? `رد على بلاغك ${c!.ref}` : `Reply on your case ${c!.ref}`;
    if (c!.createdById) await notifyUsers([c!.createdById], { type: "case.reply", titleAr: `رد على بلاغك ${c!.ref}`, titleEn: `Reply on your case ${c!.ref}`, bodyAr: i.body, bodyEn: i.body, link: `/contact/track?ref=${c!.ref}` });
    else await mailGuest(c!.guestEmail, ar, title, `${i.body}\n\n${ar ? "تابع البلاغ برقمه ورمز المتابعة المرسل إليك." : "Follow the case with its reference and the tracking code we sent you."}`, `/${ar ? "ar" : "en"}/contact/track?ref=${c!.ref}`);
  }
  await audit({ actorId: user.id, action: internal ? "case.note" : "case.reply", targetType: "CustomerCase", targetId: c!.id });
  rv(`/app/admin/care/${c!.id}`);
  return { ok: true, message: internal ? (ar ? "حُفظت الملاحظة الداخلية (لا يراها المتعامل)." : "Internal note saved (not visible to the customer).") : (ar ? "أُرسل الرد." : "Reply sent.") };
});

export const careStatus = act({ schema: z.object({ caseId: req(), status: z.enum(["IN_PROGRESS", "ESCALATED", "RESOLVED"]), decision: opt() }), kind: "PLATFORM", perm: "admin.care" }, async (i, { user, ar }) => {
  const c = await db.customerCase.findUnique({ where: { id: i.caseId } });
  need(c, "غير موجود.", "Not found.");
  if (i.status === "RESOLVED") {
    need(i.decision, "اكتب القرار/الحل الذي سيبلغ به المتعامل.", "Write the decision/resolution the customer will be told.");
    // Escalated, safety and complaint decisions with financial/supplier impact are the owner's (report §7).
    need(!(c!.status === "ESCALATED" || c!.priority === "SAFETY") || can(user, "admin.careDecide"), "حسم البلاغ المصعد أو بلاغ السلامة من صلاحية المالك.", "Resolving an escalated or safety case is the owner's decision.");
  }
  if (i.status === "ESCALATED") need(i.decision, "اذكر سبب التصعيد.", "State why you're escalating.");
  await db.customerCase.update({ where: { id: c!.id }, data: { status: i.status, ...(i.status === "RESOLVED" ? { decision: i.decision, resolvedAt: new Date() } : {}) } });
  await db.caseMessage.create({ data: { caseId: c!.id, authorId: user.id, side: i.status === "ESCALATED" ? "INTERNAL" : user.roles.includes("OWNER") ? "OWNER" : "CARE", body: i.status === "RESOLVED" ? `${ar ? "القرار: " : "Decision: "}${i.decision}` : i.status === "ESCALATED" ? `${ar ? "تصعيد للمالك: " : "Escalated to owner: "}${i.decision}` : (ar ? "أعيد فتح البلاغ للمعالجة." : "Case reopened for handling.") } });
  if (i.status === "ESCALATED") await notifyUsers(await platformUsers(["OWNER"]), { type: "case.escalated", titleAr: `بلاغ مصعد ${c!.ref}`, titleEn: `Escalated case ${c!.ref}`, bodyAr: i.decision, bodyEn: i.decision, link: `/app/admin/care/${c!.id}` });
  if (i.status === "RESOLVED") {
    if (c!.createdById) await notifyUsers([c!.createdById], { type: "case.resolved", titleAr: `حُسم بلاغك ${c!.ref}`, titleEn: `Your case ${c!.ref} is resolved`, bodyAr: i.decision, bodyEn: i.decision, link: `/contact/track?ref=${c!.ref}` });
    else await mailGuest(c!.guestEmail, ar, ar ? `حُسم بلاغك ${c!.ref}` : `Your case ${c!.ref} is resolved`, i.decision!, `/${ar ? "ar" : "en"}/contact/track?ref=${c!.ref}`);
  }
  await audit({ actorId: user.id, action: `case.${i.status.toLowerCase()}`, targetType: "CustomerCase", targetId: c!.id, meta: { decision: i.decision } });
  rv(`/app/admin/care/${c!.id}`, "/app/admin/care");
  return { ok: true, message: ar ? "حُدّثت حالة البلاغ." : "Case updated." };
});

/* ═════════════ Missing services (S-46 / S-47) ═════════════ */
export const decideMissing = act({
  schema: z.object({ id: req(), status: z.enum(["UNDER_AUDIT", "AWAITING_CLARIFICATION", "CONVERTED", "SEARCHING", "AVAILABLE", "UNAVAILABLE", "CANCELLED"]), clarification: opt(), publicNote: opt(), serviceId: opt() }),
  kind: "PLATFORM", perm: "admin.audit",
}, async (i, { user, ar }) => {
  const m = await db.missingServiceRequest.findUnique({ where: { id: i.id } });
  need(m, "غير موجود.", "Not found.");
  if (i.status === "AWAITING_CLARIFICATION") need(i.clarification, "اكتب سؤال التوضيح.", "Write the clarification question.");
  if (i.status === "CONVERTED" || i.status === "AVAILABLE") {
    need(i.serviceId, "اختر الخدمة الموجودة/المتاحة.", "Choose the existing/available service.");
    const card = await db.serviceCard.findUnique({ where: { id: i.serviceId! } });
    need(card && card.status === "OPEN", "الخدمة المختارة ليست مفتوحة للطلب.", "The chosen service isn't open for requests.");
    if (i.status === "AVAILABLE") need((await eligibleSuppliers(i.serviceId!)).length > 0, "لا يوجد مورد معتمد مؤهل لهذه الخدمة بعد.", "There's no eligible approved supplier for this service yet.");
  }
  if (i.status === "UNAVAILABLE") need(i.publicNote, "اذكر السبب والبدائل المقترحة.", "State the reason and suggested alternatives.");
  let searchRef: string | undefined;
  if (i.status === "SEARCHING") {
    const existing = await db.supplierSearchCase.findFirst({ where: { missingRequestId: m!.id } });
    if (!existing) {
      searchRef = await nextCode("SRCH");
      await db.supplierSearchCase.create({ data: { ref: searchRef, missingRequestId: m!.id, serviceId: i.serviceId ?? null, reason: "NEW_SERVICE", specs: [m!.description, m!.goal, m!.outputs].filter(Boolean).join("\n"), status: "SEARCHING", publicNote: i.publicNote } });
    }
  }
  await db.missingServiceRequest.update({ where: { id: m!.id }, data: {
    status: i.status, publicNote: i.publicNote ?? m!.publicNote, ...(i.clarification ? { clarification: i.clarification, clarificationReply: null } : {}),
    ...(i.serviceId && ["CONVERTED", "AVAILABLE", "SEARCHING"].includes(i.status) ? { convertedServiceId: i.serviceId } : {}),
  } });
  await audit({ actorId: user.id, action: `missing.${i.status.toLowerCase()}`, targetType: "MissingServiceRequest", targetId: m!.id, meta: { note: i.publicNote, serviceId: i.serviceId, searchRef } });
  const msg = {
    UNDER_AUDIT: ["طلبك قيد التدقيق والتكييف.", "Your request is under review."], AWAITING_CLARIFICATION: [`نحتاج توضيحاً: ${i.clarification}`, `We need a clarification: ${i.clarification}`],
    CONVERTED: ["وجدنا خدمة قائمة تلبي طلبك ويمكنك طلبها الآن.", "We matched your request to an existing service you can request now."], SEARCHING: ["بدأنا البحث عن مورد مناسب لطلبك.", "We've started looking for a suitable supplier."],
    AVAILABLE: ["أصبحت الخدمة متاحة للطلب عبر المنصة.", "The service is now available to request on the platform."], UNAVAILABLE: [`تعذر توفير الخدمة حالياً. ${i.publicNote ?? ""}`, `We can't provide this service at the moment. ${i.publicNote ?? ""}`],
    CANCELLED: ["أُلغي الطلب.", "The request was cancelled."],
  }[i.status];
  const notifyNow = i.status !== "AVAILABLE" || m!.notifyOnAvailable;
  if (notifyNow) {
    const link = m!.entityId ? `/app/missing` : `/${ar ? "ar" : "en"}/missing-service`;
    if (m!.entityId) await notifyUsers(m!.createdById ? [m!.createdById] : await usersOfEntity(m!.entityId, ["ENTITY_ADMIN", "REQUESTER"]), { type: "missing.status", titleAr: `تحديث طلبك ${m!.ref}`, titleEn: `Update on ${m!.ref}`, bodyAr: msg[0], bodyEn: msg[1], link });
    else await mailGuest(m!.guestEmail, ar, ar ? `تحديث طلبك ${m!.ref}` : `Update on ${m!.ref}`, ar ? msg[0] : msg[1], link);
  }
  rv(`/app/admin/missing/${m!.id}`, "/app/admin/missing", "/app/missing");
  return { ok: true, message: ar ? `حُفظ القرار${searchRef ? ` وفُتحت حالة بحث ${searchRef}` : ""}.` : `Decision saved${searchRef ? `; search case ${searchRef} opened` : ""}.` };
});

/** Entity answers a clarification question on its missing-service request. */
export const answerMissing = act({ schema: z.object({ id: req(), reply: req(2) }), kind: "ENTITY" }, async (i, { user, ar }) => {
  const m = await db.missingServiceRequest.findFirst({ where: { id: i.id, entityId: user.entityId! } });
  need(m && m.status === "AWAITING_CLARIFICATION", "لا يوجد سؤال بانتظار ردك.", "No question is awaiting your reply.");
  await db.missingServiceRequest.update({ where: { id: m!.id }, data: { clarificationReply: i.reply, status: "UNDER_AUDIT" } });
  await audit({ actorId: user.id, action: "missing.reply", targetType: "MissingServiceRequest", targetId: m!.id });
  await notifyUsers(await platformUsers(["OWNER", "AUDITOR"]), { type: "missing.reply", titleAr: `رد توضيح على ${m!.ref}`, titleEn: `Clarification reply on ${m!.ref}`, bodyAr: i.reply, bodyEn: i.reply, link: `/app/admin/missing/${m!.id}` });
  rv("/app/missing", `/app/admin/missing/${m!.id}`);
  return { ok: true, message: ar ? "أُرسل التوضيح." : "Clarification sent." };
});

/* ═════════════ Supplier search cases (S-45) ═════════════ */
export const updateSearchCase = act({
  schema: z.object({ caseId: req(), status: z.enum(["SEARCHING", "CANDIDATES_PENDING", "CONTACTING", "OFFERS_RECEIVED", "AGREEMENT", "AVAILABLE", "UNAVAILABLE"]), publicNote: opt(), alternatives: opt(), unavailableReason: opt(), followUpAt: optDate(), linkedSupplierId: opt() }),
  kind: "PLATFORM", perm: "admin.search",
}, async (i, { user, ar }) => {
  const c = await db.supplierSearchCase.findUnique({ where: { id: i.caseId }, include: { request: true } });
  need(c, "غير موجود.", "Not found.");
  if (i.status === "AVAILABLE") {
    need(c!.serviceId, "اربط الحالة بخدمة في الدليل أولاً.", "Link the case to a catalogue service first.");
    need(i.linkedSupplierId, "اختر المورد المعتمد الذي أصبح متاحاً.", "Choose the approved supplier that is now available.");
    const ok = (await eligibleSuppliers(c!.serviceId!)).some((s) => s.id === i.linkedSupplierId);
    need(ok, "المورد ليس معتمداً لهذه الخدمة أو وثائقه غير سارية.", "That supplier isn't approved for this service or has invalid documents.");
  }
  if (i.status === "UNAVAILABLE") need(i.unavailableReason, "اذكر سبب التعذر.", "State why it isn't possible.");
  await db.supplierSearchCase.update({ where: { id: c!.id }, data: { status: i.status, publicNote: i.publicNote, alternatives: i.alternatives, unavailableReason: i.unavailableReason, followUpAt: i.followUpAt ?? null, linkedSupplierId: i.linkedSupplierId ?? c!.linkedSupplierId } });
  // An available supplier returns the original request to the audit queue so it can be sent.
  if (i.status === "AVAILABLE" && c!.request && c!.request.status === "NO_SUPPLIER") {
    await db.serviceRequest.update({ where: { id: c!.request.id }, data: { status: "SUBMITTED" } });
    await db.requestEvent.create({ data: { requestId: c!.request.id, type: "SUPPLIER_FOUND", actorId: user.id, note: i.publicNote } });
  }
  if (c!.missingRequestId && (i.status === "AVAILABLE" || i.status === "UNAVAILABLE")) {
    await db.missingServiceRequest.update({ where: { id: c!.missingRequestId }, data: { status: i.status, publicNote: i.publicNote ?? i.unavailableReason, ...(i.status === "AVAILABLE" ? { convertedServiceId: c!.serviceId } : {}) } });
  }
  if (c!.request && ["AVAILABLE", "UNAVAILABLE"].includes(i.status)) {
    await notifyUsers(await usersOfEntity(c!.request.entityId), {
      type: "search.outcome", titleAr: i.status === "AVAILABLE" ? `أصبح مورد متاحاً لطلبك ${c!.request.number}` : `تعذر توفير مورد لطلبك ${c!.request.number}`, titleEn: i.status === "AVAILABLE" ? `A supplier is now available for ${c!.request.number}` : `No supplier could be found for ${c!.request.number}`,
      bodyAr: i.status === "AVAILABLE" ? "عاد طلبك إلى التدقيق للإرسال." : `${i.unavailableReason ?? ""} ${i.alternatives ? `البدائل: ${i.alternatives}` : ""}`, bodyEn: i.status === "AVAILABLE" ? "Your request is back in audit to be sent." : `${i.unavailableReason ?? ""} ${i.alternatives ? `Alternatives: ${i.alternatives}` : ""}`, link: `/app/requests/${c!.request.id}`,
    });
  }
  await audit({ actorId: user.id, action: `search.${i.status.toLowerCase()}`, targetType: "SupplierSearchCase", targetId: c!.id, meta: { supplier: i.linkedSupplierId } });
  rv(`/app/admin/search/${c!.id}`, "/app/admin/search");
  return { ok: true, message: ar ? "حُدّثت حالة البحث." : "Search case updated." };
});

export const linkSearchService = act({ schema: z.object({ caseId: req(), serviceId: req() }), kind: "PLATFORM", perm: "admin.search" }, async (i, { user, ar }) => {
  await db.supplierSearchCase.update({ where: { id: i.caseId }, data: { serviceId: i.serviceId } });
  await audit({ actorId: user.id, action: "search.linkService", targetType: "SupplierSearchCase", targetId: i.caseId, meta: { serviceId: i.serviceId } });
  rv(`/app/admin/search/${i.caseId}`);
  return { ok: true, message: ar ? "رُبطت الخدمة." : "Service linked." };
});

export const addCandidate = act({ schema: z.object({ caseId: req(), companyName: req(2), source: req(2), specialty: opt(), evidence: opt(), conflict: opt() }), kind: "PLATFORM", perm: "admin.search" }, async (i, { user, ar }) => {
  const { caseId, ...data } = i;
  const cand = await db.searchCandidate.create({ data: { caseId, ...data } });
  const c = await db.supplierSearchCase.update({ where: { id: caseId }, data: { status: "CANDIDATES_PENDING" } });
  await audit({ actorId: user.id, action: "search.candidate", targetType: "SearchCandidate", targetId: cand.id, meta: { company: i.companyName } });
  await notifyUsers(await platformUsers(["OWNER"]), { type: "search.candidate", titleAr: `مرشح بانتظار اعتمادك للمخاطبة (${c.ref})`, titleEn: `Candidate awaiting your approval to contact (${c.ref})`, bodyAr: i.companyName, bodyEn: i.companyName, link: `/app/admin/search/${caseId}` });
  rv(`/app/admin/search/${caseId}`);
  return { ok: true, message: ar ? "أُضيف المرشح وأُبلغ المالك. لا مخاطبة قبل اعتماده." : "Candidate added and the owner notified. No contact before approval." };
});

export const decideCandidate = act({
  schema: z.object({ candidateId: req(), decision: z.enum(["APPROVED_TO_CONTACT", "REJECTED", "CONTACTED", "OFFER_RECEIVED", "AGREED", "REGISTERED"]), note: opt(), supplierId: opt() }),
  kind: "PLATFORM", perm: "admin.search",
}, async (i, { user, ar }) => {
  const cand = await db.searchCandidate.findUnique({ where: { id: i.candidateId } });
  need(cand, "غير موجود.", "Not found.");
  if (["APPROVED_TO_CONTACT", "REJECTED"].includes(i.decision)) need(can(user, "admin.approveContact"), "اعتماد المخاطبة من صلاحية المالك.", "Approving contact is the owner's decision.");
  const order = ["PROPOSED", "APPROVED_TO_CONTACT", "CONTACTED", "OFFER_RECEIVED", "AGREED", "REGISTERED"];
  if (["CONTACTED", "OFFER_RECEIVED", "AGREED", "REGISTERED"].includes(i.decision)) {
    need(order.indexOf(cand!.status) >= 1, "لا يجوز مخاطبة المرشح قبل اعتماد المالك.", "The candidate can't be contacted before the owner approves.");
  }
  if (i.decision === "REGISTERED") need(i.supplierId, "اختر حساب المورد الذي سجّل.", "Choose the supplier account that registered.");
  await db.searchCandidate.update({ where: { id: cand!.id }, data: { status: i.decision, decisionNote: i.note, decidedById: ["APPROVED_TO_CONTACT", "REJECTED"].includes(i.decision) ? user.id : cand!.decidedById, supplierId: i.supplierId ?? cand!.supplierId } });
  const caseStatus = { APPROVED_TO_CONTACT: "CONTACTING", CONTACTED: "CONTACTING", OFFER_RECEIVED: "OFFERS_RECEIVED", AGREED: "AGREEMENT", REGISTERED: "AGREEMENT", REJECTED: undefined }[i.decision];
  if (caseStatus) await db.supplierSearchCase.update({ where: { id: cand!.caseId }, data: { status: caseStatus } });
  await audit({ actorId: user.id, action: `search.candidate.${i.decision.toLowerCase()}`, targetType: "SearchCandidate", targetId: cand!.id, meta: { note: i.note } });
  rv(`/app/admin/search/${cand!.caseId}`);
  return { ok: true, message: ar ? "تم." : "Done." };
});

/* ═════════════ Core list (S-43) ═════════════ */
const CORE_ORDER = ["PROPOSED", "APPROVED_FOR_CONTACT", "CONTACTED", "REPLIED_NO_OFFER", "OFFER_RECEIVED", "UNDER_AGREEMENT", "AGREED"];
export const saveCore = act({
  schema: z.object({ id: opt(), companyName: req(2), serviceHint: opt(), share: opt(), classification: opt(), contactStatus: z.enum(["PROPOSED", "APPROVED_FOR_CONTACT", "CONTACTED", "REPLIED_NO_OFFER", "OFFER_RECEIVED", "UNDER_AGREEMENT", "AGREED", "UNDELIVERABLE", "EXCLUDED"]), nextStep: opt(), notes: opt(), supplierId: opt() }),
  kind: "PLATFORM", perm: "admin.core",
}, async (i, { user, ar }) => {
  const before = i.id ? await db.coreRecord.findUnique({ where: { id: i.id } }) : null;
  const from = before?.contactStatus ?? "PROPOSED";
  if (i.contactStatus !== from && ["APPROVED_FOR_CONTACT", "EXCLUDED"].includes(i.contactStatus)) need(can(user, "admin.approveContact"), "اعتماد المخاطبة أو الاستبعاد من صلاحية المالك.", "Approving contact or excluding is the owner's decision.");
  if (CORE_ORDER.indexOf(i.contactStatus) >= 2) need(CORE_ORDER.indexOf(from) >= 1, "لا مخاطبة قبل اعتماد المالك («معتمد للمخاطبة»).", "No contact before the owner approves (“approved for contact”).");
  const { id, ...data } = i;
  const clean = { ...data, supplierId: data.supplierId || null };
  const rec = id ? await db.coreRecord.update({ where: { id }, data: clean }) : await db.coreRecord.create({ data: { ...clean, code: await nextCode("CORE") } });
  await audit({ actorId: user.id, action: id ? "core.update" : "core.create", targetType: "CoreRecord", targetId: rec.id, meta: { from, to: i.contactStatus } });
  rv("/app/admin/core");
  return { ok: true, message: ar ? "حُفظ السجل." : "Record saved." };
});

/* ═════════════ Service proposals (S-48 review) ═════════════ */
export const decideProposal = act({
  schema: z.object({ proposalId: req(), decision: z.enum(["UNDER_AUDIT", "INCOMPLETE", "PENDING_AGREEMENT", "APPROVED", "MERGED", "REJECTED"]), note: opt(), mergedServiceId: opt(), nodeId: opt() }),
  kind: "PLATFORM", perm: "admin.catalogEdit",
}, async (i, { user, ar }) => {
  const p = await db.serviceProposal.findUnique({ where: { id: i.proposalId } });
  need(p, "غير موجود.", "Not found.");
  need(!["APPROVED", "MERGED", "REJECTED"].includes(p!.status), "المقترح محسوم.", "The proposal is already decided.");
  if (["INCOMPLETE", "REJECTED"].includes(i.decision)) need(i.note, "اذكر السبب أو المطلوب.", "State the reason or what's needed.");
  if (["APPROVED", "MERGED"].includes(i.decision)) need(can(user, "admin.catalog"), "إدراج الخدمة في الدليل من صلاحية المالك.", "Listing a service in the catalogue is the owner's decision.");
  let cardId: string | undefined;
  if (i.decision === "MERGED") {
    need(i.mergedServiceId, "اختر الخدمة القائمة للدمج.", "Choose the existing service to merge into.");
    cardId = i.mergedServiceId;
  }
  if (i.decision === "APPROVED") {
    const nodeId = i.nodeId ?? p!.nodeId;
    need(nodeId, "اختر المجموعة التي تُدرج فيها الخدمة.", "Choose the group to list the service under.");
    const prefix = { CONSULTING: "C", ADDITIONAL: "X", EXECUTIVE: "E", MARKETING: "M" }[p!.kind];
    const code = `${prefix}-${String((await db.serviceCard.count({ where: { kind: p!.kind } })) + 1).padStart(3, "0")}`;
    const slug = `${p!.nameEn.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 60)}-${randomToken(3).toLowerCase()}`;
    // The card starts as a DRAFT: the owner must still complete scope/checkpoints in both languages and open it.
    const card = await db.serviceCard.create({ data: {
      code, slug, nodeId: nodeId!, kind: p!.kind, nameAr: p!.nameAr, nameEn: p!.nameEn, summaryAr: p!.description.slice(0, 280), summaryEn: p!.nameEn,
      descriptionAr: p!.description, includesAr: p!.includes, excludesAr: p!.excludes, requirementsAr: p!.requirements, durationNote: p!.durationNote, requestTypes: p!.requestTypes, emirates: p!.coverage, status: "DRAFT",
      changeReason: `${ar ? "من مقترح" : "From proposal"} ${p!.ref}`,
      checkpoints: { create: (p!.checkpoints ?? "").split(/\n+/).map((x) => x.trim()).filter(Boolean).slice(0, 12).map((x, n) => ({ order: n + 1, titleAr: x, titleEn: x, responsible: "SUPPLIER" })) },
    } });
    cardId = card.id;
  }
  if (cardId) await db.supplierService.upsert({ where: { supplierId_serviceId: { supplierId: p!.supplierId, serviceId: cardId } }, create: { supplierId: p!.supplierId, serviceId: cardId, status: "PENDING" }, update: {} });
  await db.serviceProposal.update({ where: { id: p!.id }, data: { status: i.decision, auditNote: i.note, mergedServiceId: cardId ?? null, decidedById: user.id, decidedAt: new Date() } });
  await audit({ actorId: user.id, action: `proposal.${i.decision.toLowerCase()}`, targetType: "ServiceProposal", targetId: p!.id, meta: { note: i.note, cardId } });
  const label = { UNDER_AUDIT: ["قيد التدقيق", "under audit"], INCOMPLETE: ["ناقص — يرجى الاستكمال", "incomplete — please complete"], PENDING_AGREEMENT: ["قيد الاتفاق", "pending agreement"], APPROVED: ["معتمد وسيُدرج بعد استكمال البطاقة", "approved; it will be listed once the card is complete"], MERGED: ["دُمج في خدمة قائمة", "merged into an existing service"], REJECTED: ["مرفوض", "rejected"] }[i.decision];
  await notifyUsers(await usersOfSupplier(p!.supplierId, ["SUPPLIER_ADMIN", "SUP_PROFILE"]), { type: "proposal.status", titleAr: `مقترحك ${p!.ref}: ${label[0]}`, titleEn: `Your proposal ${p!.ref}: ${label[1]}`, bodyAr: i.note, bodyEn: i.note, link: "/app/proposals" });
  rv("/app/admin/proposals", `/app/admin/proposals/${p!.id}`);
  return { ok: true, message: cardId && i.decision === "APPROVED" ? (ar ? "اعتُمد المقترح وأُنشئت بطاقة مسودة؛ أكملها وافتحها من الدليل." : "Approved; a draft card was created — complete and open it in the catalogue.") : (ar ? "حُفظ القرار." : "Decision saved.") };
});

/* ═════════════ Tender audit (S-49 platform side) ═════════════ */
export const auditTender = act({ schema: z.object({ tenderId: req(), decision: z.enum(["OPEN", "NEEDS_COMPLETION", "CANCEL"]), note: opt() }), kind: "PLATFORM", perm: "admin.audit" }, async (i, { user, ar }) => {
  const tn = await db.tender.findUnique({ where: { id: i.tenderId }, include: { invites: true } });
  need(tn, "غير موجود.", "Not found.");
  need(["UNDER_AUDIT", "NEEDS_COMPLETION"].includes(tn!.status) || (i.decision === "CANCEL" && tn!.status === "OPEN"), "المناقصة ليست في مرحلة التدقيق.", "The tender isn't awaiting audit.");
  if (i.decision !== "OPEN") need(i.note, "اكتب الملاحظة/السبب.", "Write the note/reason.");
  let notified = 0;
  if (i.decision === "OPEN") {
    need(tn!.bidDeadline > new Date(Date.now() + 3_600_000), "موعد إغلاق العروض قريب جداً أو منتهٍ؛ اطلب تعديله من الجهة.", "The bid deadline is too close or past; ask the entity to change it.");
    const eligible = await eligibleSuppliers(tn!.serviceId, tn!.emirate);
    const targets = tn!.visibility === "INVITE" ? eligible.filter((s) => tn!.invites.some((v) => v.supplierId === s.id)) : eligible;
    need(targets.length > 0, "لا يوجد مورد معتمد مؤهل لهذه المناقصة.", "No eligible approved supplier for this tender.");
    for (const s of targets) {
      await notifyUsers(await usersOfSupplier(s.id, ["SUPPLIER_ADMIN", "SUP_OFFERS"]), { type: "tender.open", titleAr: `مناقصة جديدة: ${tn!.title}`, titleEn: `New tender: ${tn!.title}`, bodyAr: `آخر موعد للعروض: ${tn!.bidDeadline.toISOString().slice(0, 16).replace("T", " ")}`, bodyEn: `Bid deadline: ${tn!.bidDeadline.toISOString().slice(0, 16).replace("T", " ")}`, link: `/app/tenders/${tn!.id}` });
      notified++;
    }
  }
  const status = { OPEN: "OPEN", NEEDS_COMPLETION: "NEEDS_COMPLETION", CANCEL: "CANCELLED" }[i.decision];
  await db.tender.update({ where: { id: tn!.id }, data: { status, auditNote: i.note, ...(i.decision === "CANCEL" ? { cancelReason: i.note } : {}) } });
  await audit({ actorId: user.id, action: `tender.audit.${i.decision.toLowerCase()}`, targetType: "Tender", targetId: tn!.id, meta: { note: i.note, notified } });
  await notifyUsers(await usersOfEntity(tn!.entityId, ["ENTITY_ADMIN", "REQUESTER"]), { type: "tender.audit", titleAr: `المناقصة ${tn!.ref}: ${i.decision === "OPEN" ? "فُتحت للعروض" : i.decision === "CANCEL" ? "أُلغيت" : "تحتاج استكمالاً"}`, titleEn: `Tender ${tn!.ref}: ${i.decision === "OPEN" ? "open for bids" : i.decision === "CANCEL" ? "cancelled" : "needs completion"}`, bodyAr: i.note, bodyEn: i.note, link: `/app/tenders/${tn!.id}` });
  rv(`/app/tenders/${tn!.id}`, "/app/admin/tenders");
  return { ok: true, message: i.decision === "OPEN" ? (ar ? `فُتحت المناقصة وأُبلغ ${notified} مورد.` : `Tender opened; ${notified} supplier(s) notified.`) : (ar ? "تم." : "Done.") };
});
