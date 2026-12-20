"use server";
import { z } from "zod";
import { redirect } from "next/navigation";
import { act, actionLocale, checkbox, fail, opt, optInt, req } from "@/lib/actions";
import { aiConfigured, assistRateLimited, compareOffers, runAssistant, type CompareRow } from "@/lib/ai";
import { getSettings } from "@/lib/settings";
import { db } from "@/lib/db";
import { breakdown } from "@/lib/money";
import { audit } from "@/lib/audit";
import { supplierRating } from "@/lib/catalog";

const assistSchema = z.object({
  description: req(3).pipe(z.string().max(2000)), emirate: opt(), size: opt(), setting: opt(), date: opt(), audience: optInt(), budgetNote: opt(), serviceSlug: opt(),
  consent: checkbox(),
});

/** S-04: run the assistant and show its saved decision. */
export const assistAction = act({ schema: assistSchema, public: true }, async (i, { user }) => {
  const s = await getSettings();
  if (!user && !s.visibility.visitorAi) fail("المساعد الذكي متاح للمستخدمين المسجلين فقط حالياً.", "The AI assistant is currently available to signed-in users only.");
  const { limited, ipHash } = await assistRateLimited(user?.id ?? null);
  if (limited) fail("تجاوزت عدد المحاولات المسموح خلال ساعة. حاول لاحقاً.", "You've reached the hourly limit for the assistant. Please try again later.");
  const id = await runAssistant(
    { description: i.description, emirate: i.emirate, size: i.size, setting: i.setting, date: i.date, audience: i.audience, budgetNote: i.budgetNote, serviceSlug: i.serviceSlug },
    { userId: user?.id ?? null, ipHash, allowProvider: aiConfigured() && i.consent },
  );
  const l = await actionLocale();
  redirect(`/${l}/assistant?d=${id}`);
});

/** S-25 / S-53: guidance-only comparison of offers the entity can already see. */
export const compareOffersAction = act({ schema: z.object({ requestId: opt(), tenderId: opt() }), kind: "ENTITY" }, async (i, { user, ar }) => {
  const settings = await getSettings();
  let rows: CompareRow[] = [];
  let ref = "";
  if (i.requestId) {
    const r = await db.serviceRequest.findFirst({ where: { id: i.requestId, entityId: user.entityId! }, include: { offers: { where: { status: { in: ["SUBMITTED", "SELECTED"] }, responseType: "OFFER" }, include: { supplier: true } } } });
    if (!r) fail("الطلب غير موجود.", "Request not found.");
    ref = r!.number ?? r!.id;
    const fee = r!.feeMode ? { mode: r!.feeMode, value: Number(r!.feeValue), whoPays: r!.feeWhoPays, vatPercent: Number(r!.feeVatPercent) } : { mode: settings.fee.mode, value: settings.fee.value, whoPays: settings.fee.whoPays, vatPercent: settings.fee.vatPercent };
    rows = await Promise.all(r!.offers.map(async (o, idx) => {
      const amount = Number(o.amount ?? 0);
      const b = breakdown(amount, fee as Parameters<typeof breakdown>[1]);
      const rating = await supplierRating(o.supplierId);
      return {
        label: `${ar ? "عرض" : "Offer"} ${idx + 1} — ${o.supplier.tradeName || o.supplier.legalName}`, price: amount ? `AED ${amount}` : "-", fee: `AED ${b.fee + b.feeVat}`, total: `AED ${b.clientTotal}`,
        duration: o.durationDays ? `${o.durationDays}d` : "-", validUntil: o.validUntil ? o.validUntil.toISOString().slice(0, 10) : "-", docs: o.documentsNote ?? "-", rating: rating ? `${rating.avg.toFixed(1)} (${rating.count})` : "none yet",
        notes: [o.includes && `includes: ${o.includes}`, o.excludes && `excludes: ${o.excludes}`, o.paymentTerms && `payment: ${o.paymentTerms}`, o.cancellationTerms && `cancellation: ${o.cancellationTerms}`].filter(Boolean).join(" / ").slice(0, 800),
      };
    }));
  }
  if (rows.length < 2) fail("تحتاج عرضين على الأقل للمقارنة.", "You need at least two offers to compare.");
  const out = await compareOffers(rows, user.id, ref);
  await audit({ actorId: user.id, action: "AI_COMPARE", targetType: "ServiceRequest", targetId: i.requestId ?? i.tenderId, meta: { engine: out.engine } });
  return { ok: true, message: JSON.stringify(out) };
});
