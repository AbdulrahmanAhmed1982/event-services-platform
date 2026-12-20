"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { act, fail, opt, req } from "@/lib/actions";
import { audit } from "@/lib/audit";
import { round2 } from "@/lib/money";
import { notifyUsers, platformUsers, usersOfEntity, usersOfSupplier } from "@/lib/notify";
import { maybeClose } from "./request-actions";
import { gatewayConfigured } from "@/lib/payments";

const rv = () => { for (const l of ["ar", "en"]) { revalidatePath(`/${l}/app/payments`); revalidatePath(`/${l}/app/admin/finance`); revalidatePath(`/${l}/app/finance`); } };

/* Entity records a bank transfer against a due invoice (S-28). Idempotent by key. */
export const submitPayment = act({ schema: z.object({ invoiceId: req(), method: z.enum(["BANK_TRANSFER", "GATEWAY"]), reference: opt(), key: req() }), kind: "ENTITY", perm: "payment.approve" }, async (i, { user, ar }) => {
  const inv = await db.invoice.findFirst({ where: { id: i.invoiceId, request: { entityId: user.entityId! } }, include: { request: true, payments: true } });
  if (!inv) fail("الفاتورة غير موجودة.", "Invoice not found.");
  if (inv!.status !== "DUE") fail("الفاتورة غير مستحقة الدفع الآن.", "This invoice is not payable now.");
  if (inv!.payments.some((p) => p.status === "PENDING")) fail("يوجد دفع مسجل بانتظار تأكيد المالية.", "A payment is already awaiting finance confirmation.");
  if (user.financialLimit != null && Number(user.financialLimit) < Number(inv!.total)) fail("المبلغ يتجاوز حدك المالي.", "The amount exceeds your financial limit.");
  if (i.method === "GATEWAY" && !gatewayConfigured()) fail("بوابة الدفع الإلكتروني غير مفعلة. استخدم التحويل البنكي.", "The online payment gateway is not enabled. Use bank transfer.");
  if (i.method === "BANK_TRANSFER" && !i.reference) fail("أدخل رقم مرجع التحويل.", "Enter the transfer reference.", { reference: ar ? "مطلوب" : "Required" });
  const dup = await db.payment.findUnique({ where: { idempotencyKey: i.key } });
  if (dup) return { ok: true, message: ar ? "سبق تسجيل هذا الدفع." : "This payment was already recorded." };
  const p = await db.payment.create({ data: { requestId: inv!.requestId, invoiceId: inv!.id, amount: inv!.total, method: i.method, reference: i.reference, idempotencyKey: i.key, submittedById: user.id } });
  await audit({ actorId: user.id, orgRef: user.entity?.code, action: "payment.submit", targetType: "Payment", targetId: p.id, meta: { invoice: inv!.number, amount: Number(inv!.total), method: i.method } });
  await notifyUsers(await platformUsers(["FINANCE", "OWNER"]), { type: "payment.submitted", titleAr: `دفع بانتظار التأكيد — ${inv!.number}`, titleEn: `Payment awaiting confirmation — ${inv!.number}`, link: "/app/admin/finance" });
  rv();
  return { ok: true, message: ar ? "سُجل الدفع وأُرسل للمالية للتأكيد عند وصول المبلغ." : "Payment recorded and sent to finance for confirmation on receipt." };
});

/* Finance confirms receipt → invoice paid → supplier payout created (S-42). */
export const confirmPayment = act({ schema: z.object({ paymentId: req(), decision: z.enum(["CONFIRM", "REJECT"]), note: opt() }), kind: "PLATFORM", perm: "admin.finance" }, async (i, { user, ar }) => {
  const p = await db.payment.findUnique({ where: { id: i.paymentId }, include: { invoice: true, request: true } });
  if (!p || p.status !== "PENDING") fail("الدفع غير موجود أو معالج.", "Payment not found or already processed.");
  const r = p!.request;
  if (i.decision === "REJECT") {
    if (!i.note) fail("اذكر سبب الرفض.", "State the reason.");
    await db.payment.update({ where: { id: p!.id }, data: { status: "FAILED", confirmedById: user.id, confirmedAt: new Date(), gatewayRef: i.note } });
    await notifyUsers(await usersOfEntity(r.entityId, ["ENTITY_ADMIN", "FIN_APPROVER"]), { type: "payment.rejected", titleAr: `لم يُطابق الدفع للفاتورة ${p!.invoice.number}`, titleEn: `Payment for ${p!.invoice.number} could not be matched`, bodyAr: i.note, bodyEn: i.note, link: "/app/payments" });
  } else {
    const inv = p!.invoice;
    const amount = Number(inv.amount), fee = Number(inv.fee), vat = Number(inv.vat);
    const net = round2(r.feeWhoPays === "ADDED_TO_CLIENT" ? amount : amount - fee - vat);
    const bank = r.supplierId ? await db.supplierBankAccount.findFirst({ where: { supplierId: r.supplierId, status: "ACTIVE" } }) : null;
    const bankReady = bank && (!bank.activeFrom || bank.activeFrom <= new Date());
    const held = inv.status === "HELD";
    await db.$transaction([
      db.payment.update({ where: { id: p!.id }, data: { status: "CONFIRMED", confirmedById: user.id, confirmedAt: new Date() } }),
      db.invoice.update({ where: { id: inv.id }, data: { status: held ? "HELD" : "PAID", paidAt: new Date() } }),
      db.payout.create({ data: { requestId: r.id, supplierId: r.supplierId!, invoiceId: inv.id, checkpointId: inv.checkpointId, gross: amount, fee: round2(fee + vat), net, bankAccountId: bank?.id, status: held ? "HELD" : bankReady ? "DUE" : "PENDING_VERIFICATION", holdReason: held ? "objection" : bankReady ? null : "bank_not_active" } }),
    ]);
    if (r.supplierId) await notifyUsers(await usersOfSupplier(r.supplierId, ["SUPPLIER_ADMIN", "SUP_FINANCE"]), { type: "payout.created", titleAr: `مستحق جديد على ${r.number}`, titleEn: `New payout on ${r.number}`, link: "/app/finance" });
    await notifyUsers(await usersOfEntity(r.entityId, ["ENTITY_ADMIN", "FIN_APPROVER"]), { type: "payment.confirmed", titleAr: `تأكد استلام دفعتك ${inv.number}`, titleEn: `Your payment ${inv.number} was confirmed`, link: "/app/payments" });
    await maybeClose(r.id);
  }
  await audit({ actorId: user.id, action: `payment.${i.decision.toLowerCase()}`, targetType: "Payment", targetId: p!.id, meta: { note: i.note } });
  rv();
  return { ok: true, message: ar ? "تم." : "Done." };
});

export const updatePayout = act({ schema: z.object({ payoutId: req(), decision: z.enum(["TRANSFER", "HOLD", "RELEASE", "VERIFY"]), reference: opt(), reason: opt() }), kind: "PLATFORM", perm: "admin.finance" }, async (i, { user, ar }) => {
  const po = await db.payout.findUnique({ where: { id: i.payoutId }, include: { request: true } });
  if (!po) fail("غير موجود.", "Not found.");
  const bank = await db.supplierBankAccount.findFirst({ where: { supplierId: po!.supplierId, status: "ACTIVE" } });
  if (i.decision === "TRANSFER") {
    if (po!.status !== "DUE") fail("المستحق غير جاهز للتحويل.", "This payout is not ready to transfer.");
    if (!bank || (bank.activeFrom && bank.activeFrom > new Date())) fail("لا يوجد حساب بنكي مفعل أو ما زالت فترة الأمان سارية بعد تغيير الحساب.", "No active bank account, or the post-change safety window is still running.");
    if (!i.reference) fail("أدخل مرجع التحويل.", "Enter the transfer reference.", { reference: ar ? "مطلوب" : "Required" });
    await db.payout.update({ where: { id: po!.id }, data: { status: "TRANSFERRED", transferRef: i.reference, transferredAt: new Date(), bankAccountId: bank!.id } });
    await notifyUsers(await usersOfSupplier(po!.supplierId, ["SUPPLIER_ADMIN", "SUP_FINANCE"]), { type: "payout.transferred", titleAr: `حُوّل مستحقك على ${po!.request.number}`, titleEn: `Your payout on ${po!.request.number} was transferred`, bodyAr: `${Number(po!.net)} AED — ${bank!.bankName} ****${bank!.ibanLast4}`, bodyEn: `AED ${Number(po!.net)} — ${bank!.bankName} ****${bank!.ibanLast4}`, link: "/app/finance" });
  } else if (i.decision === "HOLD") {
    if (!i.reason) fail("اذكر سبب الاحتجاز.", "State the hold reason.");
    await db.payout.update({ where: { id: po!.id }, data: { status: "HELD", holdReason: i.reason } });
  } else if (i.decision === "VERIFY") {
    if (po!.status !== "PENDING_VERIFICATION") fail("الحالة لا تسمح.", "Not allowed in this status.");
    if (!bank || (bank.activeFrom && bank.activeFrom > new Date())) fail("لا يوجد حساب بنكي مفعل بعد.", "There is no active bank account yet.");
    await db.payout.update({ where: { id: po!.id }, data: { status: "DUE", holdReason: null, bankAccountId: bank!.id } });
  } else {
    if (po!.status !== "HELD") fail("المستحق غير محتجز.", "The payout is not held.");
    const open = po!.checkpointId ? await db.objection.count({ where: { checkpointId: po!.checkpointId, status: "OPEN" } }) : 0;
    if (open) fail("يوجد اعتراض مفتوح على هذه المرحلة.", "There is an open objection on this stage.");
    await db.payout.update({ where: { id: po!.id }, data: { status: bank ? "DUE" : "PENDING_VERIFICATION", holdReason: null } });
  }
  await audit({ actorId: user.id, action: `payout.${i.decision.toLowerCase()}`, targetType: "Payout", targetId: po!.id, meta: { reference: i.reference, reason: i.reason } });
  rv();
  return { ok: true, message: ar ? "تم." : "Done." };
});
