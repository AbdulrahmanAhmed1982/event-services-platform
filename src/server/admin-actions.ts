"use server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { act, checkbox, email, fail, list, opt, optInt, optNum, req } from "@/lib/actions";
import { audit } from "@/lib/audit";
import { nextCode } from "@/lib/sequence";
import { getSettings, saveSettings, type PlatformSettings } from "@/lib/settings";
import { notifyUsers, usersOfEntity, usersOfSupplier } from "@/lib/notify";
import { destroyAllSessions } from "@/lib/session";
import { randomToken, sha256 } from "@/lib/crypto";
import { sendEmail, emailLayout } from "@/lib/email";
import type { Prisma } from "@/generated/prisma/client";

const rv = (...paths: string[]) => { for (const l of ["ar", "en"]) for (const p of paths) revalidatePath(`/${l}${p}`); };

/* ═════════════ Settings (S-44) ═════════════ */
export const saveSettingsAction = act({
  schema: z.object({
    brandNameAr: z.string().trim().min(2), brandNameEn: z.string().trim().min(2), legalEntity: z.string().trim().min(2), commercialPermitIssued: checkbox(), brandProvisional: checkbox(), feeProvisional: checkbox(),
    feeMode: z.enum(["PERCENT", "FIXED"]), feeValue: z.coerce.number().min(0).max(100000), vatPercent: z.coerce.number().min(0).max(100), whoPays: z.enum(["ADDED_TO_CLIENT", "DEDUCTED_FROM_SUPPLIER"]), feeApproved: checkbox(),
    pricesToVisitors: checkbox(), ratingsToVisitors: checkbox(), supplierCodeToVisitors: checkbox(), visitorMissingServiceForm: checkbox(), visitorAi: checkbox(),
    supplierResponseHours: z.coerce.number().int().min(1), reviewObjectionDays: z.coerce.number().int().min(1), ratingEditDays: z.coerce.number().int().min(1), supplierReplyDays: z.coerce.number().int().min(1),
    caseNormal: z.coerce.number().int().min(1), caseUrgent: z.coerce.number().int().min(1), caseSafety: z.coerce.number().int().min(1), bankSafetyHours: z.coerce.number().int().min(0),
    documentAlertsDays: z.string(), sensitiveThresholdAudience: z.coerce.number().int().min(1), maxMb: z.coerce.number().int().min(1).max(50),
    paymentModel: z.enum(["CLIENT_PAYS_PLATFORM", "CLIENT_PAYS_SUPPLIER", "SPLIT_GATEWAY"]),
  }), kind: "PLATFORM", perm: "admin.settings",
}, async (i, { user, ar }) => {
  if (i.feeMode === "PERCENT" && i.feeValue > 100) fail("النسبة لا تتجاوز 100%.", "A percentage can't exceed 100%.", { feeValue: ar ? "قيمة غير صالحة" : "Invalid" });
  if (i.feeApproved && i.feeValue <= 0) fail("لا يمكن اعتماد رسم بقيمة صفر. أدخل القيمة المعتمدة.", "A zero fee can't be approved. Enter the approved value.", { feeValue: ar ? "مطلوب" : "Required" });
  const before = await getSettings();
  const alerts = i.documentAlertsDays.split(/[,،\s]+/).map(Number).filter((n) => n > 0).sort((a, b) => b - a);
  const next: PlatformSettings = {
    ...before, brandNameAr: i.brandNameAr, brandNameEn: i.brandNameEn, legalEntity: i.legalEntity, commercialPermitIssued: i.commercialPermitIssued, brandProvisional: i.brandProvisional,
    fee: { mode: i.feeMode, value: i.feeValue, vatPercent: i.vatPercent, whoPays: i.whoPays, approved: i.feeApproved, provisional: i.feeApproved && i.feeProvisional },
    visibility: { pricesToVisitors: i.pricesToVisitors, ratingsToVisitors: i.ratingsToVisitors, supplierCodeToVisitors: i.supplierCodeToVisitors, visitorMissingServiceForm: i.visitorMissingServiceForm, visitorAi: i.visitorAi },
    deadlines: { supplierResponseHours: i.supplierResponseHours, reviewObjectionDays: i.reviewObjectionDays, ratingEditDays: i.ratingEditDays, supplierReplyDays: i.supplierReplyDays, caseResponseHours: { NORMAL: i.caseNormal, URGENT: i.caseUrgent, SAFETY: i.caseSafety }, bankSafetyHours: i.bankSafetyHours },
    documentAlertsDays: alerts.length ? alerts : before.documentAlertsDays, sensitiveThresholdAudience: i.sensitiveThresholdAudience,
    attachments: { ...before.attachments, maxMb: i.maxMb }, paymentModel: i.paymentModel,
  };
  await saveSettings(next, user.id);
  await audit({ actorId: user.id, action: "settings.save", targetType: "Setting", targetId: "platform", meta: { before: before as unknown as Record<string, unknown>, after: next as unknown as Record<string, unknown> } });
  rv("/app/admin/settings", "/fees", "/");
  return { ok: true, message: ar ? "حُفظت الإعدادات وسُجل التغيير في سجل التدقيق." : "Settings saved and recorded in the audit log." };
});

/* ═════════════ Entities ═════════════ */
export const decideEntity = act({ schema: z.object({ entityId: req(), decision: z.enum(["APPROVE", "INCOMPLETE", "SUSPEND", "REJECT", "REACTIVATE"]), reason: opt() }), kind: "PLATFORM", perm: "admin.entities" }, async (i, { user, ar }) => {
  const e = await db.entity.findUnique({ where: { id: i.entityId } });
  if (!e) fail("غير موجود.", "Not found.");
  if (i.decision !== "APPROVE" && i.decision !== "REACTIVATE" && !i.reason) fail("اذكر السبب.", "State the reason.", { reason: ar ? "مطلوب" : "Required" });
  const status = { APPROVE: "APPROVED", INCOMPLETE: "INCOMPLETE", SUSPEND: "SUSPENDED", REJECT: "REJECTED", REACTIVATE: "APPROVED" }[i.decision] as "APPROVED";
  const code = status === "APPROVED" && !e!.code ? await nextCode("ENT") : e!.code;
  await db.entity.update({ where: { id: e!.id }, data: { status, statusReason: i.reason ?? null, code, ...(status === "APPROVED" ? { approvedAt: e!.approvedAt ?? new Date(), approvedById: user.id } : {}) } });
  await audit({ actorId: user.id, action: `entity.${i.decision.toLowerCase()}`, targetType: "Entity", targetId: e!.id, meta: { reason: i.reason, code } });
  await notifyUsers(await usersOfEntity(e!.id), {
    type: "entity.status", titleAr: status === "APPROVED" ? `اعتُمدت جهتك — رمز الجهة ${code}` : `تحديث حالة الجهة: ${i.decision}`, titleEn: status === "APPROVED" ? `Your organisation is approved — code ${code}` : `Organisation status update: ${i.decision}`,
    bodyAr: status === "APPROVED" ? `استخدم الرمز ${code} عند تسجيل الدخول.` : i.reason, bodyEn: status === "APPROVED" ? `Use code ${code} when signing in.` : i.reason, link: "/app",
  });
  rv(`/app/admin/entities/${e!.id}`, "/app/admin/entities");
  return { ok: true, message: ar ? `تم. ${code ? `رمز الجهة: ${code}` : ""}` : `Done. ${code ? `Code: ${code}` : ""}` };
});

/* ═════════════ Suppliers (S-39) ═════════════ */
export const decideSupplier = act({
  schema: z.object({ supplierId: req(), decision: z.enum(["APPROVE", "INCOMPLETE_DOCS", "SUSPEND", "EXCLUDE", "REJECT", "REACTIVATE", "LEVEL"]), reason: opt(), level: opt() }), kind: "PLATFORM", perm: "admin.suppliersReview",
}, async (i, { user, ar }) => {
  const s = await db.supplier.findUnique({ where: { id: i.supplierId }, include: { documents: true } });
  if (!s) fail("غير موجود.", "Not found.");
  const ownerOnly = ["APPROVE", "SUSPEND", "EXCLUDE", "REACTIVATE", "LEVEL", "REJECT"];
  if (ownerOnly.includes(i.decision) && !user.roles.includes("OWNER")) fail("هذا القرار من صلاحية مالك المنصة.", "This decision is reserved for the platform owner.");
  if (i.decision === "LEVEL") {
    if (!["NONE", "APPROVED", "DISTINGUISHED", "TRUSTED"].includes(i.level ?? "")) fail("اختر المستوى.", "Choose a level.");
    if (s!.status !== "APPROVED" && i.level !== "NONE") fail("المستوى يُمنح للمورد المعتمد فقط.", "Levels apply to approved suppliers only.");
    await db.supplier.update({ where: { id: s!.id }, data: { level: i.level as never } });
    await audit({ actorId: user.id, action: "supplier.level", targetType: "Supplier", targetId: s!.id, meta: { level: i.level, reason: i.reason } });
    rv(`/app/admin/suppliers/${s!.id}`);
    return { ok: true, message: ar ? "حُدّث المستوى." : "Level updated." };
  }
  if (!["APPROVE", "REACTIVATE"].includes(i.decision) && !i.reason) fail("اذكر السبب.", "State the reason.", { reason: ar ? "مطلوب" : "Required" });
  if (i.decision === "APPROVE" || i.decision === "REACTIVATE") {
    const now = new Date();
    const essential = s!.documents.filter((d) => d.essential);
    if (!essential.length) fail("لا توجد وثيقة أساسية (الرخصة التجارية) للمورد.", "The supplier has no essential document (trade licence).");
    if (essential.some((d) => d.status !== "VALID" && d.status !== "EXPIRING")) fail("يجب التحقق من كل الوثائق الأساسية واعتمادها أولاً.", "All essential documents must be verified as valid first.");
    if (essential.some((d) => d.expiryDate && d.expiryDate <= now)) fail("إحدى الوثائق الأساسية منتهية.", "An essential document has expired.");
  }
  const status = { APPROVE: "APPROVED", REACTIVATE: "APPROVED", INCOMPLETE_DOCS: "INCOMPLETE_DOCS", SUSPEND: "SUSPENDED", EXCLUDE: "EXCLUDED", REJECT: "REJECTED" }[i.decision] as "APPROVED" | "INCOMPLETE_DOCS" | "SUSPENDED" | "EXCLUDED" | "REJECTED";
  const code = status === "APPROVED" && !s!.code ? await nextCode("SUP") : s!.code;
  await db.supplier.update({ where: { id: s!.id }, data: {
    status, statusReason: i.reason ?? null, code, suspendedAuto: false,
    ...(status === "APPROVED" ? { approvedAt: s!.approvedAt ?? new Date(), approvedById: user.id, lastVerifiedAt: new Date(), level: s!.level === "NONE" ? "APPROVED" : s!.level } : {}),
  } });
  if (status === "SUSPENDED" || status === "EXCLUDED") {
    // A suspended supplier can't receive new requests; pending invitations are withdrawn.
    await db.offer.updateMany({ where: { supplierId: s!.id, status: "INVITED" }, data: { status: "WITHDRAWN" } });
  }
  await audit({ actorId: user.id, action: `supplier.${i.decision.toLowerCase()}`, targetType: "Supplier", targetId: s!.id, meta: { reason: i.reason, code } });
  await notifyUsers(await usersOfSupplier(s!.id), {
    type: "supplier.status", titleAr: status === "APPROVED" ? `اعتُمدت منشأتك — رمز المورد ${code}` : `تحديث حالة المنشأة`, titleEn: status === "APPROVED" ? `Your company is approved — supplier code ${code}` : `Company status update`,
    bodyAr: status === "APPROVED" ? `استخدم الرمز ${code} عند تسجيل الدخول. ستظهر للجهات وتستقبل الطلبات المدققة للخدمات المعتمدة لك.` : i.reason, bodyEn: status === "APPROVED" ? `Use code ${code} to sign in. You'll be visible and receive audited requests for your approved services.` : i.reason, link: "/app",
  });
  rv(`/app/admin/suppliers/${s!.id}`, "/app/admin/suppliers", "/suppliers");
  return { ok: true, message: ar ? `تم.${code ? ` رمز المورد: ${code}` : ""}` : `Done.${code ? ` Supplier code: ${code}` : ""}` };
});

export const reviewDocument = act({ schema: z.object({ documentId: req(), decision: z.enum(["VALID", "REJECTED"]), note: opt(), essential: checkbox() }), kind: "PLATFORM", perm: "admin.suppliersReview" }, async (i, { user, ar }) => {
  const d = await db.document.findUnique({ where: { id: i.documentId } });
  if (!d) fail("غير موجود.", "Not found.");
  if (i.decision === "REJECTED" && !i.note) fail("اذكر سبب الرفض.", "State the reason.", { note: ar ? "مطلوب" : "Required" });
  if (i.decision === "VALID" && d!.expiryDate && d!.expiryDate <= new Date()) fail("الوثيقة منتهية؛ لا يمكن اعتمادها.", "The document has expired and can't be accepted.");
  await db.document.update({ where: { id: d!.id }, data: { status: i.decision, reviewNote: i.note, reviewedById: user.id, reviewedAt: new Date(), essential: i.essential, alertStage: 0 } });
  // Renewal lifts an automatic suspension once all essential documents are valid again.
  if (d!.supplierId && i.decision === "VALID") {
    const sup = await db.supplier.findUnique({ where: { id: d!.supplierId }, include: { documents: { where: { essential: true } } } });
    if (sup?.suspendedAuto && sup.documents.every((x) => x.status === "VALID" && (!x.expiryDate || x.expiryDate > new Date()))) {
      await db.supplier.update({ where: { id: sup.id }, data: { status: "APPROVED", suspendedAuto: false, statusReason: null, lastVerifiedAt: new Date() } });
      await audit({ action: "supplier.autoReactivate", targetType: "Supplier", targetId: sup.id });
    }
  }
  await audit({ actorId: user.id, action: `document.${i.decision.toLowerCase()}`, targetType: "Document", targetId: d!.id, meta: { note: i.note } });
  if (d!.supplierId) await notifyUsers(await usersOfSupplier(d!.supplierId, ["SUPPLIER_ADMIN", "SUP_DOCUMENTS"]), { type: "document.review", titleAr: i.decision === "VALID" ? "اعتُمدت وثيقة" : "رُفضت وثيقة", titleEn: i.decision === "VALID" ? "A document was accepted" : "A document was rejected", bodyAr: i.note, bodyEn: i.note, link: "/app/documents" });
  rv(`/app/admin/suppliers/${d!.supplierId}`);
  return { ok: true, message: ar ? "تم." : "Done." };
});

export const decideSupplierService = act({ schema: z.object({ linkId: req(), decision: z.enum(["APPROVED", "REJECTED", "SUSPENDED", "PENDING"]) }), kind: "PLATFORM", perm: "admin.suppliers" }, async (i, { user, ar }) => {
  const s = await db.supplierService.update({ where: { id: i.linkId }, data: { status: i.decision, approvedAt: i.decision === "APPROVED" ? new Date() : null, approvedById: user.id }, include: { service: true } });
  await audit({ actorId: user.id, action: `supplierService.${i.decision.toLowerCase()}`, targetType: "SupplierService", targetId: s.id });
  await notifyUsers(await usersOfSupplier(s.supplierId, ["SUPPLIER_ADMIN", "SUP_PROFILE"]), { type: "service.link", titleAr: `تحديث خدمة: ${s.service.nameAr}`, titleEn: `Service update: ${s.service.nameEn}`, bodyAr: i.decision, bodyEn: i.decision, link: "/app/services" });
  rv(`/app/admin/suppliers/${s.supplierId}`, "/services");
  return { ok: true, message: ar ? "تم." : "Done." };
});

export const decidePricing = act({ schema: z.object({ pricingId: req(), decision: z.enum(["APPROVED", "REJECTED"]) }), kind: "PLATFORM", perm: "admin.suppliers" }, async (i, { user, ar }) => {
  const p = await db.pricing.findUnique({ where: { id: i.pricingId }, include: { supplierService: true } });
  if (!p) fail("غير موجود.", "Not found.");
  if (i.decision === "APPROVED") await db.pricing.updateMany({ where: { supplierServiceId: p!.supplierServiceId, status: "APPROVED", unit: p!.unit, id: { not: p!.id } }, data: { status: "EXPIRED" } });
  await db.pricing.update({ where: { id: p!.id }, data: { status: i.decision, approvedById: user.id, approvedAt: new Date() } });
  await audit({ actorId: user.id, action: `pricing.${i.decision.toLowerCase()}`, targetType: "Pricing", targetId: p!.id, meta: { price: Number(p!.price), unit: p!.unit } });
  await notifyUsers(await usersOfSupplier(p!.supplierService.supplierId, ["SUPPLIER_ADMIN", "SUP_PROFILE"]), { type: "pricing.review", titleAr: i.decision === "APPROVED" ? "اعتُمد تسعير" : "رُفض تسعير", titleEn: i.decision === "APPROVED" ? "Pricing approved" : "Pricing rejected", link: "/app/services" });
  rv(`/app/admin/suppliers/${p!.supplierService.supplierId}`);
  return { ok: true, message: ar ? "تم." : "Done." };
});

export const decideBankAccount = act({ schema: z.object({ accountId: req(), decision: z.enum(["ACTIVE", "REJECTED", "INCOMPLETE", "SUSPENDED"]), note: opt(), nameMatches: checkbox() }), kind: "PLATFORM", perm: "admin.finance" }, async (i, { user, ar }) => {
  const a = await db.supplierBankAccount.findUnique({ where: { id: i.accountId } });
  if (!a) fail("غير موجود.", "Not found.");
  if (i.decision === "ACTIVE" && !i.nameMatches) fail("يجب التحقق من تطابق اسم المستفيد مع الاسم القانوني للمورد.", "Confirm the beneficiary name matches the supplier's legal name.", { nameMatches: ar ? "مطلوب" : "Required" });
  if (i.decision !== "ACTIVE" && !i.note) fail("اذكر السبب.", "State the reason.");
  const s = await getSettings();
  await db.$transaction(async (tx) => {
    if (i.decision === "ACTIVE") await tx.supplierBankAccount.updateMany({ where: { supplierId: a!.supplierId, status: "ACTIVE", id: { not: a!.id } }, data: { status: "REPLACED" } });
    await tx.supplierBankAccount.update({ where: { id: a!.id }, data: { status: i.decision, reviewNote: i.note, nameMatches: i.nameMatches, approvedById: user.id, approvedAt: new Date(), activeFrom: i.decision === "ACTIVE" ? new Date(Date.now() + s.deadlines.bankSafetyHours * 3_600_000) : null } });
  });
  await audit({ actorId: user.id, action: `bank.${i.decision.toLowerCase()}`, targetType: "SupplierBankAccount", targetId: a!.id, meta: { last4: a!.ibanLast4, note: i.note } });
  await notifyUsers(await usersOfSupplier(a!.supplierId, ["SUPPLIER_ADMIN"]), { type: "bank.review", titleAr: `حالة الحساب البنكي ****${a!.ibanLast4}: ${i.decision}`, titleEn: `Bank account ****${a!.ibanLast4}: ${i.decision}`, bodyAr: i.decision === "ACTIVE" ? `يُستخدم للتحويل بعد فترة أمان ${s.deadlines.bankSafetyHours} ساعة.` : i.note, bodyEn: i.decision === "ACTIVE" ? `Used for transfers after a ${s.deadlines.bankSafetyHours}h safety window.` : i.note, link: "/app/bank" });
  rv("/app/admin/finance");
  return { ok: true, message: ar ? "تم." : "Done." };
});

/* ═════════════ Catalogue (S-38) ═════════════ */
const cardSchema = z.object({
  cardId: opt(), nodeId: req(), kind: z.enum(["CONSULTING", "ADDITIONAL", "EXECUTIVE", "MARKETING"]), nameAr: req(2), nameEn: req(2), summaryAr: req(5), summaryEn: req(5),
  descriptionAr: opt(), descriptionEn: opt(), includesAr: opt(), includesEn: opt(), excludesAr: opt(), excludesEn: opt(), responsibilityAr: opt(), responsibilityEn: opt(),
  requirementsAr: opt(), requirementsEn: opt(), documentsAr: opt(), documentsEn: opt(), scopeNoteAr: opt(), scopeNoteEn: opt(),
  requestTypes: list(), eventSizes: list(), emirates: list(), durationDays: optInt(), durationNote: opt(), conflictCheck: checkbox(), marketingNature: opt(), changeReason: opt(),
});
export const saveServiceCard = act({ schema: cardSchema, kind: "PLATFORM", perm: "admin.catalogEdit" }, async (i, { user, ar }) => {
  const { cardId, changeReason, ...data } = i;
  const clean = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v === undefined ? null : v])) as typeof data;
  if (cardId) {
    const before = await db.serviceCard.findUnique({ where: { id: cardId } });
    if (!before) fail("غير موجود.", "Not found.");
    if (!changeReason) fail("اذكر سبب التعديل (يُحفظ في سجل النسخ).", "State the reason for the change (kept in version history).", { changeReason: ar ? "مطلوب" : "Required" });
    await db.$transaction([
      db.serviceCardVersion.create({ data: { serviceId: cardId, version: before!.version, snapshot: before as unknown as Prisma.InputJsonValue, reason: changeReason, actorId: user.id } }),
      db.serviceCard.update({ where: { id: cardId }, data: { ...clean, durationDays: clean.durationDays ?? null, version: { increment: 1 }, changeReason } }),
    ]);
    await audit({ actorId: user.id, action: "catalog.edit", targetType: "ServiceCard", targetId: cardId, meta: { reason: changeReason } });
    rv(`/app/admin/catalog/${cardId}`, "/services");
    return { ok: true, message: ar ? "حُفظت البطاقة كنسخة جديدة." : "Card saved as a new version." };
  }
  const prefix = { CONSULTING: "C", ADDITIONAL: "X", EXECUTIVE: "E", MARKETING: "M" }[i.kind];
  const count = await db.serviceCard.count({ where: { kind: i.kind } });
  const code = `${prefix}-${String(count + 1).padStart(3, "0")}`;
  const slug = `${i.nameEn.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 60)}-${randomToken(3).toLowerCase()}`;
  const card = await db.serviceCard.create({ data: { ...clean, durationDays: clean.durationDays ?? null, code, slug, status: "DRAFT", checkpoints: { create: [
    { order: 1, titleAr: "اعتماد خطة العمل", titleEn: "Work plan approved", responsible: "SUPPLIER" },
    { order: 2, titleAr: "التنفيذ المرحلي", titleEn: "Staged delivery", responsible: "SUPPLIER" },
    { order: 3, titleAr: "التسليم النهائي والقبول", titleEn: "Final delivery & acceptance", responsible: "SUPPLIER" },
  ] } } });
  await audit({ actorId: user.id, action: "catalog.create", targetType: "ServiceCard", targetId: card.id, meta: { code } });
  redirect(`/${ar ? "ar" : "en"}/app/admin/catalog/${card.id}?created=1`);
});

export const setCardStatus = act({ schema: z.object({ cardId: req(), status: z.enum(["DRAFT", "INCOMPLETE", "APPROVED_CLOSED", "OPEN", "SUSPENDED"]), reason: opt() }), kind: "PLATFORM", perm: "admin.catalog" }, async (i, { user, ar }) => {
  const c = await db.serviceCard.findUnique({ where: { id: i.cardId }, include: { checkpoints: true } });
  if (!c) fail("غير موجود.", "Not found.");
  if (["APPROVED_CLOSED", "OPEN"].includes(i.status)) {
    const missing = [
      !c!.includesAr && "includes", !c!.excludesAr && "excludes", !c!.requirementsAr && "requirements", !c!.responsibilityAr && "responsibility", !c!.checkpoints.length && "checkpoints",
    ].filter(Boolean);
    if (missing.length) fail(`لا يمكن اعتماد بطاقة ناقصة. أكمل: ${missing.join("، ")}`, `An incomplete card can't be approved. Complete: ${missing.join(", ")}`);
  }
  if (i.status === "SUSPENDED" && !i.reason) fail("اذكر سبب الإيقاف.", "State the reason.");
  await db.serviceCard.update({ where: { id: c!.id }, data: { status: i.status, ...(["APPROVED_CLOSED", "OPEN"].includes(i.status) ? { approvedById: user.id, approvedAt: new Date() } : {}), changeReason: i.reason ?? c!.changeReason } });
  await audit({ actorId: user.id, action: "catalog.status", targetType: "ServiceCard", targetId: c!.id, meta: { from: c!.status, to: i.status, reason: i.reason } });
  rv(`/app/admin/catalog/${c!.id}`, "/app/admin/catalog", "/services", `/services/${c!.slug}`);
  return { ok: true, message: ar ? "حُدّثت حالة البطاقة." : "Card status updated." };
});

export const saveCheckpointTemplate = act({ schema: z.object({ cardId: req(), templateId: opt(), op: z.enum(["save", "delete"]).default("save"), order: optInt(), titleAr: opt(), titleEn: opt(), criteriaAr: opt(), criteriaEn: opt(), evidenceAr: opt(), evidenceEn: opt(), responsible: opt() }), kind: "PLATFORM", perm: "admin.catalogEdit" }, async (i, { user, ar }) => {
  if (i.op === "delete" && i.templateId) {
    await db.checkpointTemplate.deleteMany({ where: { id: i.templateId, serviceId: i.cardId } });
  } else {
    if (!i.titleAr || !i.titleEn) fail("العنوان بالعربية والإنجليزية مطلوب.", "Title in both languages is required.");
    const data = { order: i.order ?? 1, titleAr: i.titleAr!, titleEn: i.titleEn!, criteriaAr: i.criteriaAr, criteriaEn: i.criteriaEn, evidenceAr: i.evidenceAr, evidenceEn: i.evidenceEn, responsible: i.responsible };
    if (i.templateId) await db.checkpointTemplate.update({ where: { id: i.templateId }, data });
    else await db.checkpointTemplate.create({ data: { ...data, serviceId: i.cardId } });
  }
  await audit({ actorId: user.id, action: `catalog.checkpoint.${i.op}`, targetType: "ServiceCard", targetId: i.cardId });
  rv(`/app/admin/catalog/${i.cardId}`);
  return { ok: true, message: ar ? "حُفظت نقاط التحقق." : "Checkpoints saved." };
});

export const saveNode = act({ schema: z.object({ nodeId: opt(), kind: z.enum(["CONSULTING", "ADDITIONAL", "EXECUTIVE", "MARKETING"]), nameAr: req(2), nameEn: req(2), status: z.enum(["PROPOSED", "APPROVED", "SUSPENDED"]), order: optInt() }), kind: "PLATFORM", perm: "admin.catalog" }, async (i, { user, ar }) => {
  const data = { kind: i.kind, nameAr: i.nameAr, nameEn: i.nameEn, status: i.status, order: i.order ?? 99 };
  const n = i.nodeId ? await db.taxonomyNode.update({ where: { id: i.nodeId }, data }) : await db.taxonomyNode.create({ data: { ...data, slug: `${i.nameEn.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40)}-${randomToken(2).toLowerCase()}` } });
  await audit({ actorId: user.id, action: "catalog.node", targetType: "TaxonomyNode", targetId: n.id });
  rv("/app/admin/catalog", "/services");
  return { ok: true, message: ar ? "حُفظت المجموعة." : "Group saved." };
});

/* ═════════════ Platform users (S-40) ═════════════ */
export const createStaff = act({ schema: z.object({ name: req(2), email: email(), roles: list() }), kind: "PLATFORM", perm: "admin.users" }, async (i, { user, ar }) => {
  if (!i.roles.length) fail("اختر دوراً واحداً على الأقل.", "Choose at least one role.");
  if (await db.user.findUnique({ where: { email: i.email } })) fail("البريد مستخدم.", "Email already in use.", { email: ar ? "مستخدم" : "In use" });
  const u = await db.user.create({ data: { name: i.name, email: i.email, roles: i.roles, kind: "PLATFORM", passwordHash: await bcrypt.hash(randomToken(24), 12), createdById: user.id } });
  await sendInvite(u.email, ar);
  await audit({ actorId: user.id, action: "user.create", targetType: "User", targetId: u.id, meta: { roles: i.roles } });
  rv("/app/admin/users");
  return { ok: true, message: ar ? "أُنشئ الحساب وأُرسلت دعوة لتعيين كلمة المرور عبر «استعادة الوصول»." : "Account created; an invitation to set a password via “Recover access” was sent." };
});

export async function sendInvite(to: string, ar: boolean) {
  await sendEmail(to, ar ? "دعوة للانضمام إلى المنصة" : "Invitation to the platform", emailLayout(ar ? "تمت إضافتك" : "You've been added",
    ar ? "<p>أُنشئ لك حساب. لتعيين كلمة المرور استخدم «استعادة الوصول» ببريدك هذا.</p>" : "<p>An account was created for you. To set your password, use “Recover access” with this email.</p>", `/${ar ? "ar" : "en"}/recover`, ar ? "rtl" : "ltr"));
}

export const setUserStatus = act({ schema: z.object({ userId: req(), status: z.enum(["ACTIVE", "SUSPENDED", "REVOKED"]), roles: list(), financialLimit: optNum(), mode: z.enum(["status", "roles"]).default("status") }), kind: "PLATFORM", perm: "admin.users" }, async (i, { user, ar }) => {
  if (i.userId === user.id && i.status !== "ACTIVE") fail("لا يمكنك إيقاف حسابك.", "You can't suspend your own account.");
  const target = await db.user.findUnique({ where: { id: i.userId } });
  if (!target) fail("غير موجود.", "Not found.");
  if (i.mode === "roles") {
    if (!i.roles.length) fail("اختر دوراً.", "Choose a role.");
    if (target!.roles.includes("OWNER") && !i.roles.includes("OWNER") && (await db.user.count({ where: { roles: { has: "OWNER" }, status: "ACTIVE" } })) <= 1) fail("لا يمكن إزالة آخر مالك.", "You can't remove the last owner.");
    await db.user.update({ where: { id: target!.id }, data: { roles: i.roles, financialLimit: i.financialLimit ?? null } });
  } else {
    await db.user.update({ where: { id: target!.id }, data: { status: i.status } });
    if (i.status !== "ACTIVE") await destroyAllSessions(target!.id);
  }
  await audit({ actorId: user.id, action: `user.${i.mode}`, targetType: "User", targetId: target!.id, meta: { status: i.status, roles: i.roles } });
  rv("/app/admin/users");
  return { ok: true, message: ar ? "تم." : "Done." };
});

/* ═════════════ Agreements (S-44) ═════════════ */
export const publishAgreement = act({ schema: z.object({ type: z.enum(["ENTITY", "SUPPLIER"]), version: req(1), titleAr: req(), titleEn: req(), summaryAr: req(), summaryEn: req(), bodyAr: req(50), bodyEn: req(50), changeNote: opt(), material: checkbox() }), kind: "PLATFORM", perm: "admin.settings" }, async (i, { user, ar }) => {
  if (await db.agreement.findFirst({ where: { type: i.type, version: i.version } })) fail("رقم النسخة مستخدم.", "Version number already used.", { version: ar ? "مستخدم" : "Used" });
  const hash = sha256(`${i.type}|${i.version}|${i.bodyAr}|${i.bodyEn}`);
  const a = await db.$transaction(async (tx) => {
    await tx.agreement.updateMany({ where: { type: i.type, isCurrent: true }, data: { isCurrent: false } });
    return tx.agreement.create({ data: { ...i, hash, isCurrent: true } });
  });
  await audit({ actorId: user.id, action: "agreement.publish", targetType: "Agreement", targetId: a.id, meta: { type: i.type, version: i.version, material: i.material, hash } });
  if (i.material) {
    const admins = await db.user.findMany({ where: { status: "ACTIVE", roles: { has: i.type === "ENTITY" ? "ENTITY_ADMIN" : "SUPPLIER_ADMIN" } }, select: { id: true } });
    await notifyUsers(admins.map((x) => x.id), { type: "agreement.new", titleAr: `نسخة جديدة من الاتفاقية (${i.version}) تحتاج قبولك`, titleEn: `A new agreement version (${i.version}) needs your acceptance`, bodyAr: i.changeNote, bodyEn: i.changeNote, link: "/app/agreement" });
  }
  rv("/terms", "/app/admin/settings");
  return { ok: true, message: ar ? "نُشرت النسخة الجديدة." : "New version published." };
});

/** Owner: run the scheduled jobs now (same code as /api/cron). */
export const runJobsNow = act({ perm: "admin.settings", kind: "PLATFORM" }, async (_i, { ar }) => {
  const { runJobs } = await import("@/lib/jobs");
  const r = await runJobs();
  const ok = Object.values(r).every((x) => (x as { ok?: boolean }).ok);
  return ok ? { ok: true, message: (ar ? "اكتمل التشغيل: " : "Run complete: ") + JSON.stringify(r) } : { error: (ar ? "فشلت بعض المهام: " : "Some jobs failed: ") + JSON.stringify(r) };
});
