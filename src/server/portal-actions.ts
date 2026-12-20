"use server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { act, checkbox, email, fail, list, opt, optDate, optInt, optNum, req, strongPassword } from "@/lib/actions";
import { audit } from "@/lib/audit";
import { nextCode } from "@/lib/sequence";
import { encrypt, randomToken } from "@/lib/crypto";
import { issueOtp, verifyOtp } from "@/lib/otp";
import { destroyAllSessions } from "@/lib/session";
import { storeUpload, UploadError, uploadErrorText } from "@/lib/storage";
import { notifyUsers, platformUsers } from "@/lib/notify";
import { detectExternalContact } from "@/lib/contact-filter";
import { sendInvite } from "./admin-actions";

const need = (cond: unknown, ar: string, en: string, fe?: Record<string, string>): void => { if (!cond) fail(ar, en, fe); };
const rv = (...paths: string[]) => { for (const l of ["ar", "en"]) for (const p of paths) revalidatePath(`/${l}${p}`); };
async function upload(file: FormDataEntryValue | null, userId: string, field: string, ar: boolean, required = true) {
  if (!(file instanceof File) || file.size === 0) { if (required) fail("أرفق الملف.", "Attach the file.", { [field]: ar ? "مطلوب" : "Required" }); return null; }
  try { return await storeUpload(file, userId); } catch (e) { if (e instanceof UploadError) fail(uploadErrorText(e, true), uploadErrorText(e, false), { [field]: uploadErrorText(e, ar) }); throw e; }
}

/* ═════════════ Team & delegation (S-21 / S-09) ═════════════ */
const ENTITY_ROLE_SET = ["ENTITY_ADMIN", "REQUESTER", "REVIEWER", "FIN_APPROVER", "FINAL_APPROVER"];
const SUPPLIER_ROLE_SET = ["SUPPLIER_ADMIN", "SUP_REQUESTS", "SUP_OFFERS", "SUP_PROFILE", "SUP_DOCUMENTS", "SUP_FINANCE"];

export const inviteMember = act({ schema: z.object({ name: req(2), email: email(), title: opt(), roles: list(), financialLimit: optNum() }) }, async (i, { user, ar }) => {
  const isEntity = user.kind === "ENTITY";
  need(user.kind !== "PLATFORM" && user.roles.includes(isEntity ? "ENTITY_ADMIN" : "SUPPLIER_ADMIN"), "إدارة المستخدمين من صلاحية مدير الحساب.", "Only the account admin can manage users.");
  const allowed = isEntity ? ENTITY_ROLE_SET : SUPPLIER_ROLE_SET;
  const roles = i.roles.filter((r) => allowed.includes(r));
  need(roles.length, "اختر دوراً واحداً على الأقل.", "Choose at least one role.");
  need(!(await db.user.findUnique({ where: { email: i.email } })), "البريد مستخدم.", "Email already in use.", { email: ar ? "مستخدم" : "In use" });
  const u = await db.user.create({ data: {
    name: i.name, email: i.email, title: i.title, roles, kind: user.kind, entityId: user.entityId, supplierId: user.supplierId, financialLimit: isEntity ? i.financialLimit ?? null : null,
    passwordHash: await bcrypt.hash(randomToken(24), 12), createdById: user.id, locale: ar ? "ar" : "en",
  } });
  await sendInvite(u.email, ar);
  await audit({ actorId: user.id, action: "member.invite", targetType: "User", targetId: u.id, meta: { roles, financialLimit: i.financialLimit } });
  rv("/app/team");
  return { ok: true, message: ar ? "أُضيف المستخدم وأُرسلت له دعوة لتعيين كلمة المرور." : "User added and invited to set a password." };
});

export const updateMember = act({ schema: z.object({ userId: req(), mode: z.enum(["roles", "status"]), roles: list(), financialLimit: optNum(), status: z.enum(["ACTIVE", "SUSPENDED"]).optional() }) }, async (i, { user, ar }) => {
  const isEntity = user.kind === "ENTITY";
  need(user.kind !== "PLATFORM" && user.roles.includes(isEntity ? "ENTITY_ADMIN" : "SUPPLIER_ADMIN"), "إدارة المستخدمين من صلاحية مدير الحساب.", "Only the account admin can manage users.");
  const target = await db.user.findFirst({ where: { id: i.userId, ...(isEntity ? { entityId: user.entityId } : { supplierId: user.supplierId }) } });
  need(target, "غير موجود.", "Not found.");
  const adminRole = isEntity ? "ENTITY_ADMIN" : "SUPPLIER_ADMIN";
  const admins = await db.user.count({ where: { ...(isEntity ? { entityId: user.entityId } : { supplierId: user.supplierId }), status: "ACTIVE", roles: { has: adminRole } } });
  if (i.mode === "roles") {
    const roles = i.roles.filter((r) => (isEntity ? ENTITY_ROLE_SET : SUPPLIER_ROLE_SET).includes(r));
    need(roles.length, "اختر دوراً.", "Choose a role.");
    need(!(target!.roles.includes(adminRole) && !roles.includes(adminRole) && admins <= 1), "لا يمكن إزالة آخر مدير.", "You can't remove the last admin.");
    await db.user.update({ where: { id: target!.id }, data: { roles, financialLimit: isEntity ? i.financialLimit ?? null : null } });
  } else {
    need(target!.id !== user.id, "لا يمكنك إيقاف حسابك.", "You can't suspend yourself.");
    need(!(i.status === "SUSPENDED" && target!.roles.includes(adminRole) && admins <= 1), "لا يمكن إيقاف آخر مدير.", "You can't suspend the last admin.");
    await db.user.update({ where: { id: target!.id }, data: { status: i.status ?? "ACTIVE" } });
    if (i.status === "SUSPENDED") await destroyAllSessions(target!.id);
  }
  await audit({ actorId: user.id, action: `member.${i.mode}`, targetType: "User", targetId: target!.id, meta: { roles: i.roles, status: i.status, financialLimit: i.financialLimit } });
  rv("/app/team");
  return { ok: true, message: ar ? "تم." : "Done." };
});

/* ═════════════ Account (password, language, notification preferences) ═════════════ */
export const changePassword = act({ schema: z.object({ current: req(), password: strongPassword(), confirm: z.string() }) }, async (i, { user, ar }) => {
  need(i.password === i.confirm, "كلمتا المرور غير متطابقتين.", "Passwords don't match.", { confirm: ar ? "غير متطابقة" : "Doesn't match" });
  const u = await db.user.findUnique({ where: { id: user.id } });
  need(u && (await bcrypt.compare(i.current, u.passwordHash)), "كلمة المرور الحالية غير صحيحة.", "Current password is incorrect.", { current: ar ? "غير صحيحة" : "Incorrect" });
  await db.user.update({ where: { id: user.id }, data: { passwordHash: await bcrypt.hash(i.password, 12) } });
  await audit({ actorId: user.id, action: "account.password", targetType: "User", targetId: user.id });
  return { ok: true, message: ar ? "تم تغيير كلمة المرور." : "Password changed." };
});

export const savePreferences = act({ schema: z.object({ locale: z.enum(["ar", "en"]), phone: opt(), optOut: list() }) }, async (i, { user, ar }) => {
  await db.user.update({ where: { id: user.id }, data: { locale: i.locale, phone: i.phone ?? null } });
  // Only non-essential notification types can be switched off by email; in-app notifications always stay.
  const types = ["missing.status", "savedSearch.match", "tender.open", "rating.published"];
  for (const type of types) await db.notificationPreference.upsert({ where: { userId_type: { userId: user.id, type } }, create: { userId: user.id, type, email: !i.optOut.includes(type) }, update: { email: !i.optOut.includes(type) } });
  rv("/app/account");
  return { ok: true, message: ar ? "حُفظت التفضيلات." : "Preferences saved." };
});

export const markNotificationsRead = act({ schema: z.object({ id: opt() }) }, async (i, { user }) => {
  await db.notification.updateMany({ where: { userId: user.id, readAt: null, ...(i.id ? { id: i.id } : {}) }, data: { readAt: new Date() } });
  rv("/app/notifications", "/app");
  return { ok: true };
});

export const toggleSavedSearch = act({ schema: z.object({ id: req(), op: z.enum(["toggle", "delete"]) }) }, async (i, { user, ar }) => {
  const s = await db.savedSearch.findFirst({ where: { id: i.id, userId: user.id } });
  need(s, "غير موجود.", "Not found.");
  if (i.op === "delete") await db.savedSearch.delete({ where: { id: s!.id } });
  else await db.savedSearch.update({ where: { id: s!.id }, data: { active: !s!.active } });
  rv("/app/saved-searches");
  return { ok: true, message: ar ? "تم." : "Done." };
});

export const cancelMissing = act({ schema: z.object({ id: req() }), kind: "ENTITY" }, async (i, { user, ar }) => {
  const m = await db.missingServiceRequest.findFirst({ where: { id: i.id, entityId: user.entityId! } });
  need(m && !["AVAILABLE", "UNAVAILABLE", "CANCELLED", "CONVERTED"].includes(m.status), "لا يمكن الإلغاء الآن.", "It can't be cancelled now.");
  await db.missingServiceRequest.update({ where: { id: m!.id }, data: { status: "CANCELLED" } });
  await audit({ actorId: user.id, action: "missing.cancel", targetType: "MissingServiceRequest", targetId: m!.id });
  rv("/app/missing");
  return { ok: true, message: ar ? "أُلغي الطلب." : "Request cancelled." };
});

/* ═════════════ Supplier: services & pricing (S-11) ═════════════ */
export const requestServiceLink = act({ schema: z.object({ serviceId: req(), share: opt(), durationDays: optInt() }), kind: "SUPPLIER", perm: "supplier.profile" }, async (i, { user, ar }) => {
  const card = await db.serviceCard.findUnique({ where: { id: i.serviceId } });
  need(card && card.status !== "SUSPENDED", "الخدمة غير متاحة.", "The service isn't available.");
  const existing = await db.supplierService.findUnique({ where: { supplierId_serviceId: { supplierId: user.supplierId!, serviceId: i.serviceId } } });
  need(!existing || existing.status === "REJECTED", "طلبت هذه الخدمة من قبل.", "You already requested this service.");
  if (existing) await db.supplierService.update({ where: { id: existing.id }, data: { status: "PENDING", share: i.share, durationDays: i.durationDays } });
  else await db.supplierService.create({ data: { supplierId: user.supplierId!, serviceId: i.serviceId, share: i.share, durationDays: i.durationDays } });
  await audit({ actorId: user.id, action: "supplierService.request", targetType: "ServiceCard", targetId: i.serviceId });
  await notifyUsers(await platformUsers(["OWNER"]), { type: "service.linkRequest", titleAr: `مورد يطلب اعتماد خدمة: ${card!.nameAr}`, titleEn: `Supplier requests service approval: ${card!.nameEn}`, link: `/app/admin/suppliers/${user.supplierId}` });
  rv("/app/services");
  return { ok: true, message: ar ? "أُرسل الطلب لاعتماد المنصة. لن تظهر للخدمة قبل الاعتماد." : "Sent for platform approval. You won't appear for the service before approval." };
});

export const proposePricing = act({
  schema: z.object({ supplierServiceId: req(), unit: z.enum(["HOUR", "DAY", "PERSON", "METER", "DEVICE", "REQUEST", "PROJECT", "PACKAGE"]), price: z.coerce.number().positive(), minCharge: optNum(), includes: opt(), excludes: opt(), vatIncluded: checkbox(), paymentTerms: opt(), cancellationTerms: opt(), validUntil: optDate() }),
  kind: "SUPPLIER", perm: "supplier.profile",
}, async (i, { user, ar }) => {
  const ss = await db.supplierService.findFirst({ where: { id: i.supplierServiceId, supplierId: user.supplierId! }, include: { service: true } });
  need(ss && ss.status === "APPROVED", "يجب اعتماد الخدمة لك قبل اقتراح تسعيرها.", "The service must be approved for you before proposing pricing.");
  if (i.validUntil) need(i.validUntil > new Date(), "تاريخ الصلاحية في الماضي.", "The validity date is in the past.");
  const { supplierServiceId, ...data } = i;
  const p = await db.pricing.create({ data: { supplierServiceId, ...data, status: "PENDING" } });
  await audit({ actorId: user.id, action: "pricing.propose", targetType: "Pricing", targetId: p.id, meta: { price: i.price, unit: i.unit } });
  await notifyUsers(await platformUsers(["OWNER"]), { type: "pricing.new", titleAr: `تسعير مقترح بانتظار الاعتماد: ${ss!.service.nameAr}`, titleEn: `Pricing awaiting approval: ${ss!.service.nameEn}`, link: `/app/admin/suppliers/${user.supplierId}` });
  rv("/app/services");
  return { ok: true, message: ar ? "أُرسل التسعير للاعتماد. لن يظهر قبل اعتماده." : "Pricing sent for approval. It won't show before approval." };
});

/* ═════════════ Supplier: service proposal (S-48) ═════════════ */
export const saveProposal = act({
  schema: z.object({ proposalType: z.enum(["NEW", "ADD_SHARE", "EXPAND"]), existingServiceId: opt(), nameAr: req(3), nameEn: req(3), kind: z.enum(["CONSULTING", "ADDITIONAL", "EXECUTIVE", "MARKETING"]), nodeId: opt(), requestTypes: list(), description: req(20), includes: opt(), excludes: opt(), checkpoints: opt(), requirements: opt(), durationNote: opt(), readiness: opt(), coverage: list(), pricingNote: opt(), licensesNote: opt(), subcontracting: opt(), references: opt(), declaration: checkbox() }),
  kind: "SUPPLIER", perm: "supplier.profile",
}, async (i, { user, ar }) => {
  need(i.declaration, "يجب الإقرار بصحة المقترح وملاءمته لرخصتك.", "You must confirm the proposal is accurate and within your licence.", { declaration: ar ? "مطلوب" : "Required" });
  if (i.proposalType !== "NEW") need(i.existingServiceId, "اختر الخدمة القائمة.", "Choose the existing service.");
  need(!detectExternalContact(`${i.description} ${i.references ?? ""}`), "لا تضع وسائل تواصل خارجية.", "Don't include external contact details.");
  const ref = await nextCode("PRP");
  const p = await db.serviceProposal.create({ data: { ...i, existingServiceId: i.existingServiceId ?? null, nodeId: i.nodeId ?? null, ref, supplierId: user.supplierId!, createdById: user.id, status: "SUBMITTED" } });
  await audit({ actorId: user.id, action: "proposal.submit", targetType: "ServiceProposal", targetId: p.id, meta: { ref } });
  await notifyUsers(await platformUsers(["OWNER", "AUDITOR"]), { type: "proposal.new", titleAr: `مقترح خدمة ${ref}`, titleEn: `Service proposal ${ref}`, bodyAr: i.nameAr, bodyEn: i.nameEn, link: `/app/admin/proposals/${p.id}` });
  rv("/app/proposals");
  return { ok: true, message: ar ? `استُلم مقترحك برقم ${ref} وهو قيد التدقيق. لا يُدرج قبل اعتماد المالك.` : `Proposal ${ref} received and under audit. It won't be listed before the owner approves.` };
});

/* ═════════════ Supplier: documents (S-12) ═════════════ */
export const uploadDocument = act({ schema: z.object({ docType: z.enum(["TRADE_LICENSE", "PERMIT", "INSURANCE", "ACCREDITATION", "CERTIFICATE", "OTHER"]), title: opt(), number: opt(), issuer: opt(), scope: opt(), issueDate: optDate(), expiryDate: optDate(), replaces: opt() }), kind: "SUPPLIER", perm: "supplier.documents" }, async (i, { user, ar, fd }) => {
  if (["TRADE_LICENSE", "PERMIT", "INSURANCE"].includes(i.docType)) need(i.expiryDate, "تاريخ الانتهاء مطلوب لهذه الوثيقة.", "An expiry date is required for this document.", { expiryDate: ar ? "مطلوب" : "Required" });
  if (i.expiryDate) need(i.expiryDate > new Date(), "الوثيقة منتهية.", "The document has expired.", { expiryDate: ar ? "منتهٍ" : "Expired" });
  const f = await upload(fd.get("file"), user.id, "file", ar);
  const prev = i.replaces ? await db.document.findFirst({ where: { id: i.replaces, supplierId: user.supplierId! } }) : null;
  const doc = await db.document.create({ data: { supplierId: user.supplierId!, docType: i.docType, title: i.title, number: i.number, issuer: i.issuer, scope: i.scope, issueDate: i.issueDate, expiryDate: i.expiryDate, fileId: f!.id, uploadedById: user.id, essential: prev?.essential ?? i.docType === "TRADE_LICENSE" } });
  await audit({ actorId: user.id, action: prev ? "document.renew" : "document.upload", targetType: "Document", targetId: doc.id, meta: { replaces: prev?.id, sha: f!.sha256 } });
  await notifyUsers(await platformUsers(["OWNER", "AUDITOR", "GROWTH"]), { type: "document.new", titleAr: prev ? "تجديد وثيقة مورد للتحقق" : "وثيقة مورد جديدة للتحقق", titleEn: prev ? "Supplier document renewal to verify" : "New supplier document to verify", link: `/app/admin/suppliers/${user.supplierId}` });
  rv("/app/documents");
  return { ok: true, message: ar ? "رُفعت الوثيقة وهي قيد التحقق." : "Document uploaded and under verification." };
});

/* ═════════════ Supplier: company profile (S-10) ═════════════ */
export const saveCompany = act({
  schema: z.object({ tradeName: req(2), tradeNameEn: opt(), bioAr: opt(), bioEn: opt(), city: opt(), address: opt(), coverage: list(), canTravel: checkbox(), travelNote: opt(), workingHours: opt(), teamSize: optInt(), equipment: opt(), capabilities: opt(), maxConcurrent: optInt(), urgentReadiness: opt(), minLeadDays: optInt(), eventSizes: list(), notOffered: opt(), pastWork: opt(), conflictDisclosure: opt(), contactEmail: opt(), contactPhone: opt(), emergencyContact: opt() }),
  kind: "SUPPLIER", perm: "supplier.profile",
}, async (i, { user, ar }) => {
  need(i.coverage.length, "اختر إمارة واحدة على الأقل.", "Choose at least one emirate.");
  need(!detectExternalContact(`${i.bioAr ?? ""} ${i.bioEn ?? ""} ${i.pastWork ?? ""}`), "لا تضع وسائل تواصل في النبذة أو الأعمال السابقة؛ تبقى بيانات التواصل لدى المنصة.", "Don't put contact details in the bio or past work; contact details stay with the platform.");
  const before = await db.supplier.findUnique({ where: { id: user.supplierId! } });
  await db.supplier.update({ where: { id: user.supplierId! }, data: Object.fromEntries(Object.entries(i).map(([k, v]) => [k, v === undefined ? null : v])) });
  await audit({ actorId: user.id, action: "supplier.profile", targetType: "Supplier", targetId: user.supplierId!, meta: { changed: Object.keys(i).filter((k) => JSON.stringify((before as Record<string, unknown>)?.[k] ?? null) !== JSON.stringify((i as Record<string, unknown>)[k] ?? null)) } });
  rv("/app/company", `/suppliers/${user.supplierId}`);
  return { ok: true, message: ar ? "حُفظ ملف المنشأة." : "Company profile saved." };
});

/* ═════════════ Supplier: bank account with step-up OTP (S-16) ═════════════ */
function ibanValid(raw: string) {
  const iban = raw.replace(/\s+/g, "").toUpperCase();
  if (!/^AE\d{21}$/.test(iban)) return null; // UAE IBAN: AE + 2 check digits + 3 bank code + 16 account
  const moved = iban.slice(4) + iban.slice(0, 4);
  const digits = moved.replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  let rem = 0;
  for (const ch of digits) rem = (rem * 10 + Number(ch)) % 97;
  return rem === 1 ? iban : null;
}

export const requestBankOtp = act({ kind: "SUPPLIER", perm: "supplier.bank" }, async (_i, { user, ar }) => {
  const r = await issueOtp({ id: user.id, email: user.email, locale: ar ? "ar" : "en" }, "SENSITIVE");
  need(!r.throttled, "طلبت رموزاً كثيرة. انتظر 15 دقيقة.", "Too many codes requested. Wait 15 minutes.");
  return { ok: true, message: r.devCode ? (ar ? `رمز التحقق (بيئة تطوير بلا بريد): ${r.devCode}` : `Verification code (dev, no email): ${r.devCode}`) : (ar ? "أرسلنا رمز تحقق إلى بريدك." : "We emailed you a verification code.") };
});

export const saveBankAccount = act({ schema: z.object({ iban: req(15), beneficiary: req(3), bankName: req(2), swift: opt(), code: z.string().trim().regex(/^\d{6}$/), confirm: checkbox() }), kind: "SUPPLIER", perm: "supplier.bank" }, async (i, { user, ar, fd }) => {
  const iban = ibanValid(i.iban);
  need(iban, "رقم الآيبان غير صالح (يجب أن يكون آيبان إماراتياً صحيح الرقم التحققي).", "Invalid IBAN (must be a valid UAE IBAN).", { iban: ar ? "غير صالح" : "Invalid" });
  need(i.confirm, "أكّد أن الحساب باسم المنشأة القانوني.", "Confirm the account is in the company's legal name.");
  const v = await verifyOtp(user.id, "SENSITIVE", i.code);
  need(v === "OK", v === "WRONG" ? "رمز التحقق غير صحيح." : "رمز التحقق منتهٍ أو مقفل. اطلب رمزاً جديداً.", v === "WRONG" ? "Wrong verification code." : "The code expired or is locked. Request a new one.", { code: ar ? "غير صحيح" : "Invalid" });
  const proof = await upload(fd.get("proof"), user.id, "proof", ar);
  const acct = await db.supplierBankAccount.create({ data: { supplierId: user.supplierId!, ibanEnc: encrypt(iban!), ibanLast4: iban!.slice(-4), beneficiary: i.beneficiary, bankName: i.bankName, bankCode: iban!.slice(4, 7), swift: i.swift, proofFileId: proof!.id, createdById: user.id, status: "PENDING" } });
  await audit({ actorId: user.id, action: "bank.submit", targetType: "SupplierBankAccount", targetId: acct.id, meta: { last4: acct.ibanLast4 } });
  // Security notice to every admin of the company: a bank change is a common fraud vector.
  const admins = await db.user.findMany({ where: { supplierId: user.supplierId!, roles: { has: "SUPPLIER_ADMIN" }, status: "ACTIVE" }, select: { id: true } });
  await notifyUsers(admins.map((a) => a.id), { type: "bank.changed", titleAr: `طلب تغيير الحساب البنكي إلى ****${acct.ibanLast4}`, titleEn: `Bank account change requested to ****${acct.ibanLast4}`, bodyAr: "إن لم تطلب ذلك تواصل مع المنصة فوراً.", bodyEn: "If you didn't request this, contact the platform immediately.", link: "/app/bank" });
  await notifyUsers(await platformUsers(["FINANCE", "OWNER"]), { type: "bank.review", titleAr: "حساب بنكي مورد بانتظار التحقق", titleEn: "Supplier bank account awaiting verification", link: "/app/admin/finance?tab=bank" });
  rv("/app/bank");
  return { ok: true, message: ar ? "أُرسل الحساب للتحقق. يُستخدم للتحويل بعد اعتماده وانقضاء فترة الأمان." : "Account sent for verification. It's used for payouts after approval and the safety window." };
});
