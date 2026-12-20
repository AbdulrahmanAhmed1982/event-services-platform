"use server";
import { z } from "zod";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { act, checkbox, email, fail, msg, opt, optDate, req } from "@/lib/actions";
import { nextCode } from "@/lib/sequence";
import { randomToken, sha256 } from "@/lib/crypto";
import { audit } from "@/lib/audit";
import { notifyUsers, platformUsers, escapeHtml } from "@/lib/notify";
import { sendEmail, emailLayout } from "@/lib/email";
import { getSettings } from "@/lib/settings";
import { getSessionUser } from "@/lib/session";
import { detectExternalContact } from "@/lib/contact-filter";

/* ── Saved search (S-50) ── */
export const saveSearch = act(
  { schema: z.object({ name: req(), q: opt(), filters: z.string().default("{}") }) },
  async (i, { user, ar }) => {
    let filters: Record<string, string> = {};
    try { filters = JSON.parse(i.filters); } catch { /* ignore malformed */ }
    const count = await db.savedSearch.count({ where: { userId: user.id, active: true } });
    if (count >= 20) fail("وصلت إلى الحد الأقصى (20 بحثاً محفوظاً).", "You have reached the limit of 20 saved searches.");
    await db.savedSearch.create({ data: { userId: user.id, name: i.name.slice(0, 80), query: i.q, filters, expiresAt: new Date(Date.now() + 180 * 86_400_000) } });
    return { ok: true, message: ar ? "حُفظ البحث. سنبلغك عند ظهور نتائج جديدة مطابقة." : "Search saved. We'll notify you when new matching results appear." };
  },
);

/* ── Missing service request (S-49) — entity users or visitors (if enabled) ── */
const missingSchema = z.object({
  description: req(10), goal: opt(), outputs: opt(), searchedFor: opt(), eventType: opt(), location: opt(), emirate: opt(), setting: opt(),
  eventDate: optDate(), neededBy: optDate(), audience: opt(), constraints: opt(), budgetNote: opt(),
  notifyOnAvailable: checkbox(), consent: checkbox(),
  guestName: opt(), guestEmail: z.string().trim().toLowerCase().optional(), guestPhone: opt(), guestOrg: opt(),
});
export const submitMissingService = act({ schema: missingSchema, public: true }, async (i, { ar }) => {
  const user = await getSessionUser();
  const s = await getSettings();
  if (!i.consent) fail("يجب الموافقة على معالجة البيانات لإرسال الطلب.", "You must consent to data processing to submit.", { consent: ar ? "مطلوب" : "Required" });
  if (!user) {
    if (!s.visibility.visitorMissingServiceForm) fail("يتطلب هذا النموذج تسجيل الدخول.", "This form requires signing in.");
    const fe: Record<string, string> = {};
    if (!i.guestName) fe.guestName = ar ? "الاسم مطلوب" : "Name is required";
    if (!i.guestEmail || !z.string().email().safeParse(i.guestEmail).success) fe.guestEmail = ar ? "بريد إلكتروني صالح مطلوب" : "A valid email is required";
    if (Object.keys(fe).length) fail("يرجى إكمال بيانات التواصل.", "Please complete your contact details.", fe);
  }
  if (i.eventDate && i.eventDate < new Date(Date.now() - 86_400_000)) fail("تاريخ الفعالية في الماضي.", "The event date is in the past.", { eventDate: ar ? "تاريخ غير صالح" : "Invalid date" });
  // duplicate guard (same requester + same description within 24h)
  const dup = await db.missingServiceRequest.findFirst({ where: { description: i.description, createdAt: { gte: new Date(Date.now() - 86_400_000) }, ...(user ? { createdById: user.id } : { guestEmail: i.guestEmail }) } });
  if (dup) fail(`أرسلت هذا الطلب من قبل برقم ${dup.ref}.`, `You already submitted this request as ${dup.ref}.`);
  const ref = await nextCode("MSR");
  const rec = await db.missingServiceRequest.create({
    data: {
      ref, description: i.description, goal: i.goal, outputs: i.outputs, searchedFor: i.searchedFor, eventType: i.eventType, location: i.location, emirate: i.emirate, setting: i.setting,
      eventDate: i.eventDate, neededBy: i.neededBy, audience: i.audience, constraints: i.constraints, budgetNote: i.budgetNote, notifyOnAvailable: i.notifyOnAvailable, consent: true,
      ...(user ? { createdById: user.id, entityId: user.entityId } : { guestName: i.guestName, guestEmail: i.guestEmail, guestPhone: i.guestPhone, guestOrg: i.guestOrg }),
    },
  });
  await audit({ actorId: user?.id, action: "missing.create", targetType: "MissingServiceRequest", targetId: rec.id, meta: { ref } });
  await notifyUsers(await platformUsers(["OWNER", "AUDITOR"]), {
    type: "missing.new", titleAr: `طلب خدمة غير موجودة ${ref}`, titleEn: `Missing-service request ${ref}`, bodyAr: i.description.slice(0, 200), bodyEn: i.description.slice(0, 200), link: `/app/admin/missing/${rec.id}`,
  });
  const to = user?.email ?? i.guestEmail;
  if (to) await sendEmail(to, ar ? `استلمنا طلبك ${ref}` : `We received your request ${ref}`, emailLayout(ar ? "استلمنا طلبك" : "We received your request",
    ar ? `<p>رقم الطلب: <b>${ref}</b>. سنراجع الطلب ونبحث عن مورد مناسب، وسنبلغك بالنتيجة. لا يعني الاستلام توفر الخدمة.</p>` : `<p>Reference: <b>${ref}</b>. We will review it, look for a suitable supplier and let you know. Receipt does not mean the service is available.</p>`, undefined, ar ? "rtl" : "ltr"));
  return { ok: true, message: ar ? `تم استلام طلبك برقم ${ref}. سنراجعه ونبلغك بالنتيجة؛ الاستلام لا يعني توفر الخدمة.` : `Request ${ref} received. We'll review it and tell you the outcome; receipt does not mean availability.` };
});

/* ── Customer care case (S-32) ── */
const caseSchema = z.object({
  kind: z.enum(["COMPLAINT", "INQUIRY", "SUGGESTION"], { message: msg("اختر نوع البلاغ", "Choose a type") }),
  category: req(), priority: z.enum(["NORMAL", "URGENT", "SAFETY"]).default("NORMAL"),
  subject: req(3), body: req(10), requestRef: opt(), supplierCode: opt(),
  guestName: opt(), guestEmail: z.string().trim().toLowerCase().optional(), consent: checkbox(),
});
export const submitCase = act({ schema: caseSchema, public: true }, async (i, { ar }) => {
  const user = await getSessionUser();
  const s = await getSettings();
  if (!user) {
    const fe: Record<string, string> = {};
    if (!i.guestName) fe.guestName = ar ? "الاسم مطلوب" : "Name is required";
    if (!i.guestEmail || !z.string().email().safeParse(i.guestEmail).success) fe.guestEmail = ar ? "بريد إلكتروني صالح مطلوب" : "A valid email is required";
    if (!i.consent) fe.consent = ar ? "مطلوب" : "Required";
    if (Object.keys(fe).length) fail("يرجى إكمال الحقول المطلوبة.", "Please complete the required fields.", fe);
  }
  let requestId: string | undefined;
  if (i.requestRef) {
    const r = await db.serviceRequest.findFirst({ where: { number: i.requestRef.toUpperCase(), ...(user?.entityId ? { entityId: user.entityId } : {}) } });
    if (!r) fail("رقم الطلب غير موجود أو لا يخص جهتك.", "Request number not found or not yours.", { requestRef: ar ? "غير موجود" : "Not found" });
    requestId = r!.id;
  }
  const ref = await nextCode("CASE");
  const token = user ? null : randomToken(12);
  const hours = s.deadlines.caseResponseHours[i.priority] ?? 72;
  const c = await db.customerCase.create({
    data: {
      ref, kind: i.kind, category: i.category, priority: i.priority, subject: i.subject, body: i.body, requestId, supplierCode: i.supplierCode,
      entityId: user?.entityId, createdById: user?.id, guestName: user ? null : i.guestName, guestEmail: user ? null : i.guestEmail,
      guestTokenHash: token ? sha256(token) : null, dueAt: new Date(Date.now() + hours * 3_600_000),
      messages: { create: { side: "CUSTOMER", authorId: user?.id, body: i.body } },
    },
  });
  await audit({ actorId: user?.id, action: "case.create", targetType: "CustomerCase", targetId: c.id, meta: { ref, priority: i.priority } });
  await notifyUsers(await platformUsers(i.priority === "SAFETY" ? ["OWNER", "CARE"] : ["CARE", "OWNER"]), {
    type: "case.new", titleAr: `${i.priority === "SAFETY" ? "⚠ بلاغ سلامة" : "بلاغ جديد"} ${ref}`, titleEn: `${i.priority === "SAFETY" ? "⚠ Safety case" : "New case"} ${ref}`, bodyAr: i.subject, bodyEn: i.subject, link: `/app/admin/care/${c.id}`,
  });
  const to = user?.email ?? i.guestEmail!;
  const trackLink = `/${ar ? "ar" : "en"}/contact/track?ref=${ref}${token ? `&token=${token}` : ""}`;
  await sendEmail(to, ar ? `استلمنا بلاغك ${ref}` : `We received your case ${ref}`, emailLayout(ar ? "استلمنا بلاغك" : "We received your case",
    ar ? `<p>رقم البلاغ: <b>${ref}</b><br>الموضوع: ${escapeHtml(i.subject)}</p>${token ? `<p>رمز المتابعة: <b>${token}</b></p>` : ""}` : `<p>Case: <b>${ref}</b><br>Subject: ${escapeHtml(i.subject)}</p>${token ? `<p>Tracking code: <b>${token}</b></p>` : ""}`, trackLink, ar ? "rtl" : "ltr"));
  redirect(`${trackLink}&new=1`);
});

/* ── Guest/user reply on a case ── */
export const replyCase = act({ schema: z.object({ ref: req(), token: opt(), body: req(2) }), public: true }, async (i, { ar }) => {
  const user = await getSessionUser();
  const c = await db.customerCase.findUnique({ where: { ref: i.ref } });
  const allowed = c && ((user && (c.createdById === user.id || (user.entityId && c.entityId === user.entityId))) || (i.token && c.guestTokenHash === sha256(i.token)));
  if (!c || !allowed) fail("لا يمكن الوصول إلى هذا البلاغ.", "You can't access this case.");
  if (c!.status === "RESOLVED") fail("البلاغ مغلق. أنشئ بلاغاً جديداً إن لزم.", "This case is closed. Open a new one if needed.");
  await db.caseMessage.create({ data: { caseId: c!.id, side: "CUSTOMER", authorId: user?.id, body: i.body } });
  await db.customerCase.update({ where: { id: c!.id }, data: { status: c!.status === "AWAITING_REPLY" ? "IN_PROGRESS" : c!.status } });
  if (c!.assignedToId) await notifyUsers([c!.assignedToId], { type: "case.reply", titleAr: `رد جديد على ${c!.ref}`, titleEn: `New reply on ${c!.ref}`, link: `/app/admin/care/${c!.id}` });
  return { ok: true, message: ar ? "أُرسل ردك." : "Your reply was sent." };
});

/* ── Chat anti-circumvention helper exposed for client previews ── */
export async function checkContact(text: string) { return detectExternalContact(text); }
