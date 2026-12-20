"use server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { db } from "@/lib/db";
import { act, checkbox, email, fail, list, msg, opt, optInt, req, strongPassword } from "@/lib/actions";
import { createSession, destroySession, destroyAllSessions, getSessionUser } from "@/lib/session";
import { clearPending, getPending, issueOtp, setPending, verifyOtp } from "@/lib/otp";
import { audit } from "@/lib/audit";
import { notifyUsers, platformUsers } from "@/lib/notify";
import { storeUpload, UploadError, uploadErrorText } from "@/lib/storage";
import { sha256 } from "@/lib/crypto";

const LOCK_AFTER = 5;
const LOCK_MS = 15 * 60_000;
const safeNext = (n?: string) => (n && /^\/(ar|en)\/app(\/|$|\?)/.test(n) ? n : undefined);

/* ── Step 1: credentials ── */
export const login = act(
  { public: true, schema: z.object({ orgCode: opt(), email: email(), password: z.string().min(1, msg("أدخل كلمة المرور", "Enter your password")), next: opt() }) },
  async (i, { ar }) => {
    const user = await db.user.findUnique({ where: { email: i.email }, include: { entity: true, supplier: true } });
    const generic = () => fail("بيانات الدخول غير صحيحة.", "The sign-in details are incorrect.");
    if (!user) { await bcrypt.compare(i.password, "$2a$10$invalidinvalidinvalidinvalidinvalidinvalidinv"); return generic(); }
    if (user.lockedUntil && user.lockedUntil > new Date()) fail("تم إيقاف الدخول مؤقتاً بعد محاولات متعددة. حاول بعد 15 دقيقة أو استعد كلمة المرور.", "Sign-in is temporarily locked after several attempts. Try again in 15 minutes or reset your password.");
    if (user.status !== "ACTIVE") fail("هذا الحساب موقوف. تواصل مع مدير حساب جهتك أو خدمة المتعاملين.", "This account is suspended. Contact your account admin or customer care.");
    const ok = await bcrypt.compare(i.password, user.passwordHash);
    const orgCode = user.entity?.code ?? user.supplier?.code;
    const codeOk = !orgCode || (i.orgCode ?? "").trim().toUpperCase() === orgCode;
    if (!ok || !codeOk) {
      const failed = user.failedLogins + 1;
      await db.user.update({ where: { id: user.id }, data: { failedLogins: failed >= LOCK_AFTER ? 0 : failed, lockedUntil: failed >= LOCK_AFTER ? new Date(Date.now() + LOCK_MS) : null } });
      await audit({ actorId: user.id, action: "auth.login", result: "DENIED", meta: { reason: !ok ? "password" : "orgCode" } });
      if (ok && !codeOk) fail("رمز الجهة أو المورد غير صحيح. يظهر الرمز (ENT-… أو SUP-…) في رسالة الاعتماد.", "Organisation code is incorrect. It appears (ENT-… or SUP-…) in your approval message.", { orgCode: ar ? "رمز غير صحيح" : "Incorrect code" });
      return generic();
    }
    const r = await issueOtp(user, "LOGIN");
    if (r.throttled) fail("طلبت رموزاً كثيرة. انتظر قليلاً ثم حاول.", "Too many codes requested. Please wait and try again.");
    await setPending(user.id, "LOGIN", r.devCode);
    redirect(`/${ar ? "ar" : "en"}/login/verify${i.next ? `?next=${encodeURIComponent(i.next)}` : ""}`);
  },
);

/* ── Step 2: OTP ── */
export const verifyLogin = act({ public: true, schema: z.object({ code: z.string().trim().regex(/^\d{6}$/, msg("الرمز 6 أرقام", "The code is 6 digits")), next: opt() }) }, async (i, { ar }) => {
  const p = await getPending("LOGIN");
  if (!p) fail("انتهت صلاحية خطوة الدخول. ابدأ من جديد.", "The sign-in step expired. Please start again.");
  const res = await verifyOtp(p!.userId, "LOGIN", i.code);
  if (res === "WRONG") fail("الرمز غير صحيح.", "The code is incorrect.", { code: ar ? "رمز غير صحيح" : "Incorrect code" });
  if (res === "LOCKED") fail("تجاوزت عدد المحاولات. اطلب رمزاً جديداً.", "Too many attempts. Request a new code.");
  if (res === "EXPIRED") fail("انتهت صلاحية الرمز. اطلب رمزاً جديداً.", "The code expired. Request a new code.");
  await clearPending();
  const user = await db.user.update({ where: { id: p!.userId }, data: { failedLogins: 0, lockedUntil: null, lastLoginAt: new Date(), emailVerified: true } });
  await createSession(user.id);
  await audit({ actorId: user.id, actorRole: user.roles.join(","), action: "auth.login" });
  redirect(safeNext(i.next) ?? `/${user.locale === "en" && !ar ? "en" : ar ? "ar" : "en"}/app`);
});

export const resendOtp = act({ public: true }, async (_i, { ar }) => {
  const p = await getPending("LOGIN") ?? await getPending("RECOVERY");
  if (!p) fail("انتهت صلاحية الخطوة. ابدأ من جديد.", "This step expired. Please start again.");
  const purpose = (await getPending("LOGIN")) ? "LOGIN" : "RECOVERY";
  const user = await db.user.findUniqueOrThrow({ where: { id: p!.userId } });
  const r = await issueOtp(user, purpose);
  if (r.throttled) fail("طلبت رموزاً كثيرة. انتظر قليلاً.", "Too many codes requested. Please wait.");
  await setPending(user.id, purpose, r.devCode);
  return { ok: true, message: ar ? "أُرسل رمز جديد." : "A new code was sent." };
});

export async function logout() {
  const u = await getSessionUser();
  await destroySession();
  if (u) await audit({ actorId: u.id, action: "auth.logout" });
  const ref = (await headers()).get("referer") ?? "";
  redirect(/\/en(\/|$)/.test(new URL(ref || "http://x/ar").pathname) ? "/en" : "/ar");
}

/* ── Recovery (S-34) ── */
export const startRecovery = act({ public: true, schema: z.object({ email: email() }) }, async (i, { ar }) => {
  const user = await db.user.findUnique({ where: { email: i.email } });
  // Same response whether or not the account exists (no account enumeration).
  if (user && user.status === "ACTIVE") {
    const r = await issueOtp(user, "RECOVERY");
    if (!r.throttled) await setPending(user.id, "RECOVERY", r.devCode);
    await audit({ actorId: user.id, action: "auth.recovery.start" });
  } else {
    await setPending("none", "RECOVERY");
  }
  redirect(`/${ar ? "ar" : "en"}/recover/verify`);
});

export const finishRecovery = act({ public: true, schema: z.object({ code: z.string().trim().regex(/^\d{6}$/, msg("الرمز 6 أرقام", "The code is 6 digits")), password: strongPassword(), confirm: z.string() }) }, async (i, { ar }) => {
  if (i.password !== i.confirm) fail("كلمتا المرور غير متطابقتين.", "Passwords do not match.", { confirm: ar ? "غير متطابقة" : "Does not match" });
  const p = await getPending("RECOVERY");
  if (!p || p.userId === "none") fail("الرمز غير صحيح أو منتهي.", "The code is incorrect or expired.");
  const res = await verifyOtp(p!.userId, "RECOVERY", i.code);
  if (res !== "OK") fail("الرمز غير صحيح أو منتهي.", "The code is incorrect or expired.", { code: ar ? "رمز غير صحيح" : "Incorrect code" });
  await db.user.update({ where: { id: p!.userId }, data: { passwordHash: await bcrypt.hash(i.password, 12), failedLogins: 0, lockedUntil: null } });
  await destroyAllSessions(p!.userId);
  await clearPending();
  await audit({ actorId: p!.userId, action: "auth.recovery.done" });
  redirect(`/${ar ? "ar" : "en"}/login?reset=1`);
});

/* ── Agreements ── */
async function currentAgreement(type: "ENTITY" | "SUPPLIER") {
  const a = await db.agreement.findFirst({ where: { type, isCurrent: true } });
  if (!a) fail("لا توجد اتفاقية منشورة حالياً. تواصل مع المنصة.", "No agreement is currently published. Please contact the platform.");
  return a!;
}
async function ip() { return (await headers()).get("x-forwarded-for")?.split(",")[0] ?? null; }

/* ── Entity registration (S-20) ── */
const entitySchema = z.object({
  legalName: req(2), nameEn: opt(), orgType: req(), licenseNumber: opt(), emirate: req(), address: opt(), website: opt(),
  billingName: opt(), billingAddress: opt(), taxNumber: opt(),
  name: req(2), title: opt(), email: email(), phone: req(7), password: strongPassword(), confirm: z.string(),
  agree: checkbox(), consent: checkbox(),
});
export const registerEntity = act({ public: true, schema: entitySchema }, async (i, { ar }) => {
  const fe: Record<string, string> = {};
  if (i.password !== i.confirm) fe.confirm = ar ? "غير متطابقة" : "Does not match";
  if (!i.agree) fe.agree = ar ? "يجب قبول الاتفاقية" : "You must accept the agreement";
  if (!i.consent) fe.consent = ar ? "مطلوب" : "Required";
  if (await db.user.findUnique({ where: { email: i.email } })) fe.email = ar ? "البريد مسجل مسبقاً" : "Email already registered";
  if (Object.keys(fe).length) fail("يرجى تصحيح الحقول المشار إليها.", "Please correct the highlighted fields.", fe);
  const ag = await currentAgreement("ENTITY");
  const entity = await db.entity.create({
    data: {
      legalName: i.legalName, nameEn: i.nameEn, orgType: i.orgType, licenseNumber: i.licenseNumber, emirate: i.emirate, address: i.address, website: i.website,
      billingName: i.billingName, billingAddress: i.billingAddress, taxNumber: i.taxNumber,
      users: { create: { email: i.email, name: i.name, title: i.title, phone: i.phone, passwordHash: await bcrypt.hash(i.password, 12), kind: "ENTITY", roles: ["ENTITY_ADMIN"], locale: ar ? "ar" : "en" } },
    },
    include: { users: true },
  });
  const u = entity.users[0];
  await db.agreementAcceptance.create({ data: { agreementId: ag.id, userId: u.id, entityId: entity.id, role: "ENTITY_ADMIN", hash: ag.hash, ip: await ip() } });
  await audit({ actorId: u.id, action: "entity.register", targetType: "Entity", targetId: entity.id });
  await notifyUsers(await platformUsers(["OWNER", "AUDITOR"]), { type: "entity.new", titleAr: `طلب تسجيل جهة: ${i.legalName}`, titleEn: `Entity registration: ${i.legalName}`, link: `/app/admin/entities/${entity.id}` });
  await createSession(u.id);
  redirect(`/${ar ? "ar" : "en"}/app?welcome=1`);
});

/* ── Supplier registration (S-07) ── */
const supplierSchema = z.object({
  legalName: req(2), tradeName: req(2), tradeNameEn: opt(), legalForm: opt(), foundedYear: optInt(), emirate: req(), city: opt(), address: opt(),
  coverage: list(), canTravel: checkbox(), travelNote: opt(), bioAr: opt(), bioEn: opt(), teamSize: optInt(), maxConcurrent: optInt(), minLeadDays: optInt(),
  eventSizes: list(), equipment: opt(), capabilities: opt(), urgentReadiness: opt(), workingHours: opt(), notOffered: opt(), pastWork: opt(),
  conflictDisclosure: opt(), contactEmail: opt(), contactPhone: req(7), emergencyContact: opt(),
  services: list(), licenseNumber: req(2), licenseIssuer: req(2), licenseExpiry: z.string().min(1, msg("تاريخ الانتهاء مطلوب", "Expiry date is required")),
  name: req(2), title: opt(), email: email(), phone: req(7), password: strongPassword(), confirm: z.string(),
  agree: checkbox(), declaration: checkbox(),
});
export const registerSupplier = act({ public: true, schema: supplierSchema }, async (i, { ar, fd }) => {
  const fe: Record<string, string> = {};
  if (i.password !== i.confirm) fe.confirm = ar ? "غير متطابقة" : "Does not match";
  if (!i.agree) fe.agree = ar ? "يجب قبول الاتفاقية" : "You must accept the agreement";
  if (!i.declaration) fe.declaration = ar ? "مطلوب" : "Required";
  if (!i.coverage.length) fe.coverage = ar ? "اختر إمارة واحدة على الأقل" : "Choose at least one emirate";
  if (!i.services.length) fe.services = ar ? "اختر خدمة واحدة على الأقل" : "Choose at least one service";
  const expiry = new Date(i.licenseExpiry);
  if (isNaN(+expiry) || expiry <= new Date()) fe.licenseExpiry = ar ? "الرخصة منتهية أو التاريخ غير صالح" : "Licence expired or invalid date";
  if (await db.user.findUnique({ where: { email: i.email } })) fe.email = ar ? "البريد مسجل مسبقاً" : "Email already registered";
  const file = fd.get("licenseFile");
  if (!(file instanceof File) || file.size === 0) fe.licenseFile = ar ? "أرفق الرخصة التجارية" : "Attach the trade licence";
  if (Object.keys(fe).length) fail("يرجى تصحيح الحقول المشار إليها.", "Please correct the highlighted fields.", fe);
  const dup = await db.supplier.findFirst({ where: { legalName: { equals: i.legalName, mode: "insensitive" } } });
  if (dup) fail("يوجد ملف مسجل بهذا الاسم القانوني. تواصل مع المنصة لاستعادة الوصول.", "A profile with this legal name exists. Contact the platform to recover access.", { legalName: ar ? "مسجل" : "Exists" });
  let stored;
  try { stored = await storeUpload(file as File); } catch (e) { if (e instanceof UploadError) fail(uploadErrorText(e, true), uploadErrorText(e, false), { licenseFile: uploadErrorText(e, ar) }); throw e; }
  const extra = fd.getAll("extraDocs").filter((f): f is File => f instanceof File && f.size > 0).slice(0, 5);
  const extraStored = [];
  for (const f of extra) { try { extraStored.push(await storeUpload(f)); } catch (e) { if (e instanceof UploadError) fail(uploadErrorText(e, true), uploadErrorText(e, false)); throw e; } }
  const services = await db.serviceCard.findMany({ where: { id: { in: i.services } }, select: { id: true } });
  const ag = await currentAgreement("SUPPLIER");
  const sup = await db.supplier.create({
    data: {
      legalName: i.legalName, tradeName: i.tradeName, tradeNameEn: i.tradeNameEn, legalForm: i.legalForm, foundedYear: i.foundedYear, emirate: i.emirate, city: i.city, address: i.address,
      coverage: i.coverage, canTravel: i.canTravel, travelNote: i.travelNote, bioAr: i.bioAr, bioEn: i.bioEn, teamSize: i.teamSize, maxConcurrent: i.maxConcurrent, minLeadDays: i.minLeadDays,
      eventSizes: i.eventSizes, equipment: i.equipment, capabilities: i.capabilities, urgentReadiness: i.urgentReadiness, workingHours: i.workingHours, notOffered: i.notOffered, pastWork: i.pastWork,
      conflictDisclosure: i.conflictDisclosure, contactEmail: i.contactEmail ?? i.email, contactPhone: i.contactPhone, emergencyContact: i.emergencyContact,
      status: "UNDER_REVIEW", submittedAt: new Date(),
      services: { create: services.map((s) => ({ serviceId: s.id })) },
      documents: { create: [
        { docType: "TRADE_LICENSE", essential: true, number: i.licenseNumber, issuer: i.licenseIssuer, expiryDate: expiry, fileId: stored.id, title: ar ? "الرخصة التجارية" : "Trade licence" },
        ...extraStored.map((f) => ({ docType: "OTHER", fileId: f.id, title: f.originalName })),
      ] },
      users: { create: { email: i.email, name: i.name, title: i.title, phone: i.phone, passwordHash: await bcrypt.hash(i.password, 12), kind: "SUPPLIER", roles: ["SUPPLIER_ADMIN"], locale: ar ? "ar" : "en" } },
    },
    include: { users: true },
  });
  const u = sup.users[0];
  await db.storedFile.updateMany({ where: { id: { in: [stored.id, ...extraStored.map((f) => f.id)] } }, data: { uploadedById: u.id } });
  await db.agreementAcceptance.create({ data: { agreementId: ag.id, userId: u.id, supplierId: sup.id, role: "SUPPLIER_ADMIN", hash: ag.hash, ip: await ip() } });
  await audit({ actorId: u.id, action: "supplier.register", targetType: "Supplier", targetId: sup.id, meta: { services: services.length, fileSha: stored.sha256 } });
  await notifyUsers(await platformUsers(["OWNER", "AUDITOR", "GROWTH"]), { type: "supplier.new", titleAr: `طلب انضمام مورد: ${i.tradeName}`, titleEn: `Supplier application: ${i.tradeName}`, link: `/app/admin/suppliers/${sup.id}` });
  await createSession(u.id);
  redirect(`/${ar ? "ar" : "en"}/app?welcome=1`);
});

/* ── Accept a newer agreement version (S-33 / S-18) ── */
export const acceptAgreement = act({ schema: z.object({ agreementId: req(), agree: checkbox() }) }, async (i, { user, ar }) => {
  if (!i.agree) fail("يجب تأكيد القبول.", "Please confirm acceptance.", { agree: ar ? "مطلوب" : "Required" });
  const ag = await db.agreement.findUnique({ where: { id: i.agreementId } });
  if (!ag || !ag.isCurrent) fail("هذه النسخة لم تعد سارية.", "This version is no longer current.");
  if (ag!.type !== (user.kind === "ENTITY" ? "ENTITY" : "SUPPLIER")) fail("الاتفاقية لا تخص حسابك.", "This agreement does not apply to you.");
  const adminRole = user.kind === "ENTITY" ? "ENTITY_ADMIN" : "SUPPLIER_ADMIN";
  if (!user.roles.includes(adminRole)) fail("القبول من صلاحية مدير الحساب.", "Only the account admin can accept.");
  await db.agreementAcceptance.create({ data: { agreementId: ag!.id, userId: user.id, entityId: user.entityId, supplierId: user.supplierId, role: adminRole, hash: ag!.hash, ip: await ip() } });
  await audit({ actorId: user.id, action: "agreement.accept", targetType: "Agreement", targetId: ag!.id, meta: { version: ag!.version, hash: sha256(ag!.hash) } });
  return { ok: true, message: ar ? "تم تسجيل قبولك للنسخة الحالية." : "Your acceptance of the current version was recorded." };
});
