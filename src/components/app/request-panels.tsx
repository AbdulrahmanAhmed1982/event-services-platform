import Link from "next/link";
import { randomUUID } from "node:crypto";
import { Check, Paperclip, MessageCircleQuestion, Scale, ShieldAlert, Upload, AlertTriangle, Star, Clock } from "lucide-react";
import type { Locale, T } from "@/lib/i18n";
import { pick } from "@/lib/i18n";
import type { FullRequest } from "@/lib/requests";
import type { SessionUser } from "@/lib/session";
import type { PlatformSettings } from "@/lib/settings";
import { can } from "@/lib/permissions";
import { breakdown } from "@/lib/money";
import { fmtMoney } from "@/lib/money";
import { fmtDate } from "@/lib/format";
import { CHECKPOINT_STATUS, INVOICE_STATUS, OFFER_STATUS, PRICE_UNITS, REQUEST_EVENTS, REQUEST_STATUS } from "@/lib/constants";
import { ActionForm, ConfirmSubmit, SubmitButton } from "@/components/forms";
import { Badge, Checkbox, Field, Input, KV, Notice, Section, Select, TF, Textarea, cx } from "@/components/ui";
import { StatusBadge } from "./bits";
import { AiCompare } from "./ai-compare";
import { FIXED } from "@/lib/constants";
import {
  answerClarification, auditRequest, ownerApproveSensitive, respondToRequest, selectOffer, submitDeliverable, reviewCheckpoint,
  reportDelay, finalApprove, resolveObjection, submitRating, addComment, cancelRequest,
} from "@/server/request-actions";

type P = { r: FullRequest; user: SessionUser; l: Locale; t: T; s: PlatformSettings };
const fileLink = (l: Locale, id: string) => `/api/files/${id}`;

/* ── Lifecycle stepper ── */
export function Stepper({ r, l }: { r: FullRequest; l: Locale }) {
  const steps: [string[], string, string][] = [
    [["DRAFT"], "المسودة", "Draft"],
    [["SUBMITTED", "NEEDS_COMPLETION", "PENDING_OWNER_APPROVAL", "NO_SUPPLIER"], "التدقيق", "Audit"],
    [["SENT_TO_SUPPLIER", "SUPPLIER_RESPONDED"], "العروض", "Offers"],
    [["AWAITING_INITIAL_APPROVAL"], "الموافقة المبدئية", "Initial approval"],
    [["IN_PROGRESS"], "التنفيذ", "Delivery"],
    [["FINAL_APPROVED"], "الاعتماد النهائي", "Final approval"],
    [["CLOSED"], "الإغلاق", "Closed"],
  ];
  const idx = steps.findIndex((s) => s[0].includes(r.status));
  if (r.status === "CANCELLED") return <Notice tone="neutral">{l === "ar" ? `أُلغي الطلب: ${r.cancelReason ?? ""}` : `Cancelled: ${r.cancelReason ?? ""}`}</Notice>;
  return (
    <ol className="flex flex-wrap gap-y-3 text-xs">
      {steps.map(([, ar, en], i) => (
        <li key={i} className="flex items-center">
          <span className={cx("flex items-center gap-1.5 rounded-full px-3 py-1.5", i < idx ? "bg-gold-50 text-gold-700" : i === idx ? "bg-ink-900 text-gold-200" : "bg-ivory text-muted")}>
            {i < idx ? <Check className="size-3.5" /> : <span className="font-display">{i + 1}</span>}{l === "ar" ? ar : en}
          </span>
          {i < steps.length - 1 && <span className={cx("mx-1 h-px w-4", i < idx ? "bg-gold-400" : "bg-line")} />}
        </li>
      ))}
    </ol>
  );
}

/* ── Request details ── */
export function Details({ r, user, l, t }: P) {
  const showEntity = user.kind !== "SUPPLIER" || r.supplierId === user.supplierId;
  return (
    <Section title={t("تفاصيل الطلب", "Request details")} subtitle={t(`النسخة ${r.version}`, `Version ${r.version}`)}>
      <KV cols={3} items={[
        [t("الخدمة", "Service"), <Link key="s" href={`/${l}/services/${r.service.slug}`} className="text-gold-700 hover:underline">{pick(l, r.service, "name")}</Link>],
        [t("الجهة", "Entity"), showEntity ? `${r.entity.legalName}${r.entity.code ? ` (${r.entity.code})` : ""}` : t("جهة معتمدة (تظهر بعد الترسية)", "Approved entity (shown after award)")],
        [t("الفعالية", "Event"), `${r.eventName} · ${r.eventType}`],
        [t("التاريخ", "Date"), `${fmtDate(r.eventDate, l)}${r.eventEndDate ? ` → ${fmtDate(r.eventEndDate, l)}` : ""}`],
        [t("الموقع", "Location"), r.location],
        [t("الحضور", "Attendance"), r.audienceSize?.toLocaleString() ?? "—"],
        [t("فئات الجمهور", "Audience"), r.audienceCategories],
        [t("باقة الإشراف", "Supervision"), r.supervisionPackage ? t("مطلوبة", "Requested") : t("لا", "No")],
        [t("مسؤول المتابعة", "Follow-up contact"), [r.contactName, r.contactRole].filter(Boolean).join(" — ")],
      ]} />
      <div className="mt-5 space-y-4">
        <KV cols={1} items={[[t("النطاق", "Scope"), r.scope], [t("الكميات والمواصفات", "Quantities"), r.quantities], [t("القيود", "Constraints"), r.constraints]]} />
        {r.documents.length > 0 && (
          <div><div className="text-xs text-muted">{t("المرفقات", "Attachments")}</div>
            <ul className="mt-1 flex flex-wrap gap-2">{r.documents.map((d) => <li key={d.id}><a href={fileLink(l, d.fileId)} className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1 text-xs hover:border-gold-300"><Paperclip className="size-3.5" />{d.title ?? d.docType}</a></li>)}</ul>
          </div>
        )}
        {r.auditNotes && user.kind !== "SUPPLIER" && <Notice tone="neutral" title={t("ملاحظات التدقيق", "Audit notes")}>{r.auditNotes}</Notice>}
      </div>
    </Section>
  );
}

/* ── Platform audit (S-41) ── */
export function AuditPanel({ r, user, l, t, eligible }: P & { eligible: { id: string; tradeName: string | null; legalName: string; coversEmirate: boolean; hasPricing: boolean; level: string }[] }) {
  if (user.kind !== "PLATFORM") return null;
  const preferred = (r.events.find((e) => e.type === "SUBMITTED" || e.type === "RESUBMITTED")?.data as { preferredSupplierId?: string } | null)?.preferredSupplierId;
  if (r.status === "PENDING_OWNER_APPROVAL") {
    if (!can(user, "admin.approveSensitive")) return <Notice tone="warning">{t("بانتظار اعتماد مالك المنصة.", "Awaiting platform owner approval.")}</Notice>;
    return (
      <Section title={t("طلب حساس — قرار المالك", "Sensitive request — owner decision")} className="border-warning/40">
        <ActionForm action={ownerApproveSensitive} className="space-y-3">
          <input type="hidden" name="requestId" value={r.id} />
          <TF name="note" label={t("ملاحظة", "Note")} multiline={2} />
          <div className="flex flex-wrap gap-2">
            <SubmitButton name="decision" value="APPROVE">{t("اعتماد وإرسال للموردين المقترحين", "Approve and send to proposed suppliers")}</SubmitButton>
            <SubmitButton name="decision" value="RETURN" variant="outline">{t("إعادة للتدقيق", "Return to audit")}</SubmitButton>
          </div>
        </ActionForm>
      </Section>
    );
  }
  if (!["SUBMITTED", "NO_SUPPLIER"].includes(r.status) || !can(user, "admin.audit")) return null;
  return (
    <Section title={t("تدقيق الطلب", "Audit this request")} subtitle={t("تحقق من الاكتمال والحساسية وتعارض المصالح، ثم اختر الموردين المؤهلين.", "Check completeness, sensitivity and conflicts, then choose eligible suppliers.")} className="border-gold-300">
      <ActionForm action={auditRequest} className="space-y-4">
        <input type="hidden" name="requestId" value={r.id} />
        <fieldset className="space-y-2">
          <legend className="mb-1 text-sm font-medium">{t("الموردون المؤهلون (معتمدون، وثائقهم سارية، الخدمة معتمدة لهم)", "Eligible suppliers (approved, valid documents, service approved)")}</legend>
          {eligible.length === 0 ? <Notice tone="warning">{t("لا يوجد مورد مؤهل لهذه الخدمة. اختر «لا يوجد مورد» لفتح حالة بحث.", "No eligible supplier for this service. Choose “No supplier” to open a search case.")}</Notice> :
            eligible.map((e) => <Checkbox key={e.id} name="supplierIds" value={e.id} defaultChecked={preferred === e.id} label={<span>{e.tradeName ?? e.legalName} {!e.coversEmirate && <Badge tone="warning">{t("خارج التغطية", "Outside coverage")}</Badge>} {e.hasPricing && <Badge tone="success">{t("تسعير معتمد", "Approved pricing")}</Badge>} {preferred === e.id && <Badge tone="gold">{t("مفضل لدى الجهة", "Entity's preference")}</Badge>}</span>} />)}
        </fieldset>
        <Checkbox name="sensitive" defaultChecked={r.sensitive} label={t("طلب حساس — يحتاج اعتماد المالك قبل الإرسال", "Sensitive — needs owner approval before sending")} />
        <TF name="note" label={t("ملاحظات التدقيق (تظهر للجهة عند طلب الاستكمال)", "Audit notes (shown to the entity when asking for completion)")} multiline={3} />
        <div className="flex flex-wrap gap-2">
          <SubmitButton name="decision" value="SEND">{t("اعتماد التدقيق والإرسال", "Approve audit & send")}</SubmitButton>
          <SubmitButton name="decision" value="COMPLETE" variant="outline">{t("طلب استكمال من الجهة", "Ask entity to complete")}</SubmitButton>
          <SubmitButton name="decision" value="NO_SUPPLIER" variant="ghost">{t("لا يوجد مورد — فتح بحث", "No supplier — open search")}</SubmitButton>
        </div>
      </ActionForm>
    </Section>
  );
}

/* ── Clarifications ── */
export function Clarifications({ r, user, l, t }: P) {
  if (!r.clarifications.length) return null;
  return (
    <Section title={t("الاستفسارات", "Clarifications")}>
      <ul className="space-y-4">
        {r.clarifications.map((c) => (
          <li key={c.id} className="rounded-xl bg-ivory p-4 text-sm">
            <div className="flex items-center gap-2 font-medium"><MessageCircleQuestion className="size-4 text-gold-500" />{c.question}</div>
            <div className="mt-1 text-xs text-muted">{c.fromRole === "SUPPLIER" ? t("من مورد", "From a supplier") : t("من المدقق", "From the auditor")} · {fmtDate(c.createdAt, l, true)}</div>
            {c.answer ? <p className="mt-3 border-s-2 border-gold-300 ps-3">{c.answer}</p> : user.kind === "ENTITY" ? (
              <ActionForm action={answerClarification} className="mt-3 flex gap-2" resetOnSuccess>
                <input type="hidden" name="clarificationId" value={c.id} />
                <Input name="answer" placeholder={t("ردك", "Your answer")} required />
                <SubmitButton size="sm" variant="ink">{t("رد", "Answer")}</SubmitButton>
              </ActionForm>
            ) : <p className="mt-2 text-xs text-warning">{t("بانتظار رد الجهة", "Awaiting the entity's answer")}</p>}
          </li>
        ))}
      </ul>
    </Section>
  );
}

/* ── Supplier response (S-14) ── */
export function SupplierResponse({ r, user, l, t, s }: P) {
  if (user.kind !== "SUPPLIER") return null;
  const mine = r.offers.find((o) => o.supplierId === user.supplierId);
  if (!mine) return null;
  const open = ["SENT_TO_SUPPLIER", "SUPPLIER_RESPONDED"].includes(r.status) && ["INVITED", "SUBMITTED"].includes(mine.status) && (!r.responseDueAt || r.responseDueAt > new Date());
  const pending = r.clarifications.filter((c) => c.fromRole === "SUPPLIER" && !c.answer).length;
  return (
    <Section title={t("ردك على الطلب", "Your response")} subtitle={r.responseDueAt ? `${t("مهلة الرد: ", "Response deadline: ")}${fmtDate(r.responseDueAt, l, true)}` : undefined}>
      {mine.status !== "INVITED" && (
        <div className="mb-4 rounded-xl bg-ivory p-4 text-sm">
          <div className="flex items-center justify-between"><span>{t("حالة ردك", "Your response status")}</span><Badge tone={mine.status === "SELECTED" ? "success" : mine.status === "NOT_SELECTED" || mine.status === "DECLINED" ? "neutral" : "gold"}>{mine.status}</Badge></div>
          {mine.amount && <div className="mt-2 font-display text-xl">{fmtMoney(mine.amount, l)} {mine.unit && `/ ${PRICE_UNITS[mine.unit]?.[l]}`}</div>}
          {mine.declineReason && <div className="mt-2 text-muted">{mine.declineReason}</div>}
        </div>
      )}
      {pending > 0 && <div className="mb-4"><Notice>{t("استفسارك بانتظار رد الجهة.", "Your question is awaiting the entity's answer.")}</Notice></div>}
      {open && can(user, "supplier.respond") ? (
        <ActionForm action={respondToRequest} className="space-y-4">
          <input type="hidden" name="offerId" value={mine.id} />
          <div className="grid gap-4 sm:grid-cols-3">
            <TF name="amount" type="number" step="0.01" min={0} label={t("قيمة العرض (درهم)", "Offer amount (AED)")} defaultValue={mine.amount?.toString()} hint={t("لـ«قبول بالسعر المعتمد» اتركه فارغاً.", "Leave empty to accept at your approved price.")} />
            <Field label={t("الوحدة", "Unit")} htmlFor="unit"><Select id="unit" name="unit" options={Object.entries(PRICE_UNITS).map(([v, x]) => ({ value: v, label: x[l] }))} placeholder="—" defaultValue={mine.unit ?? ""} /></Field>
            <TF name="quantity" type="number" step="0.01" min={0} label={t("الكمية", "Quantity")} defaultValue={mine.quantity?.toString()} />
            <TF name="durationDays" type="number" min={1} label={t("مدة التنفيذ (أيام)", "Duration (days)")} defaultValue={mine.durationDays?.toString()} />
            <TF name="validUntil" type="date" label={t("صلاحية العرض حتى", "Offer valid until")} />
            <div className="pt-7"><Checkbox name="vatIncluded" defaultChecked={mine.vatIncluded} label={t("القيمة شاملة الضريبة", "Amount includes VAT")} /></div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <TF name="includes" label={t("يشمل", "Includes")} multiline={3} defaultValue={mine.includes ?? undefined} />
            <TF name="excludes" label={t("لا يشمل", "Excludes")} multiline={3} defaultValue={mine.excludes ?? undefined} />
            <TF name="readiness" label={t("الجاهزية والفريق", "Readiness & team")} multiline={2} />
            <TF name="documentsNote" label={t("الوثائق والتصاريح ذات الصلة", "Relevant documents & permits")} multiline={2} />
            <TF name="paymentTerms" label={t("شروط الدفع", "Payment terms")} multiline={2} />
            <TF name="cancellationTerms" label={t("شروط الإلغاء", "Cancellation terms")} multiline={2} />
          </div>
          <TF name="milestones" label={t("جدول الدفعات المقترح (اختياري): سطر لكل مرحلة «العنوان|النسبة»", "Proposed payment schedule (optional): one line per stage “title|percent”")} multiline={3} placeholder={"خطة العمل|30\nالتنفيذ|40\nالتسليم النهائي|30"} />
          <TF name="message" label={t("رسالة للجهة", "Message to the entity")} multiline={2} />
          <details className="rounded-xl border border-line p-4">
            <summary className="cursor-pointer text-sm font-medium">{t("اعتذار أو طلب توضيح", "Decline or ask for clarification")}</summary>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <TF name="question" label={t("سؤال التوضيح", "Clarification question")} multiline={2} />
              <TF name="declineReason" label={t("سبب الاعتذار", "Reason for declining")} multiline={2} />
            </div>
          </details>
          <p className="text-xs text-muted">{t(`رسم المنصة: ${s.fee.approved ? `${s.fee.value}${s.fee.mode === "PERCENT" ? "%" : " درهم"} ${s.fee.whoPays === "DEDUCTED_FROM_SUPPLIER" ? "يُخصم من مستحقك" : "يُضاف على الجهة"}${s.fee.provisional ? " — رسم مؤقت لفترة الإطلاق" : ""}` : "بانتظار اعتماد المالك"}.`, `Platform fee: ${s.fee.approved ? `${s.fee.value}${s.fee.mode === "PERCENT" ? "%" : " AED"} ${s.fee.whoPays === "DEDUCTED_FROM_SUPPLIER" ? "deducted from your payout" : "added to the entity"}${s.fee.provisional ? " — temporary launch fee" : ""}` : "awaiting owner approval"}.`)}</p>
          <div className="flex flex-wrap gap-2">
            <SubmitButton name="responseType" value="OFFER">{t("تقديم العرض", "Submit offer")}</SubmitButton>
            <SubmitButton name="responseType" value="ACCEPT" variant="ink">{t("قبول بالسعر المعتمد", "Accept at approved price")}</SubmitButton>
            <SubmitButton name="responseType" value="CLARIFY" variant="outline">{t("إرسال سؤال توضيح", "Send question")}</SubmitButton>
            <SubmitButton name="responseType" value="DECLINE" variant="ghost">{t("اعتذار", "Decline")}</SubmitButton>
          </div>
        </ActionForm>
      ) : mine.status === "INVITED" ? <Notice tone="warning">{t("انتهت مهلة الرد أو أُغلق الطلب.", "The response window has closed.")}</Notice> : null}
    </Section>
  );
}

/* ── Offer comparison & initial approval (S-25) ── */
export function Offers({ r, user, l, t, s }: P) {
  if (user.kind === "SUPPLIER") return null;
  const offers = r.offers.filter((o) => o.status !== "INVITED" || user.kind === "PLATFORM");
  if (!offers.length) return null;
  const fee = r.feeMode ? { mode: r.feeMode, value: Number(r.feeValue), whoPays: r.feeWhoPays, vatPercent: Number(r.feeVatPercent) } : { mode: s.fee.mode, value: s.fee.value, whoPays: s.fee.whoPays, vatPercent: s.fee.vatPercent };
  const selectable = user.kind === "ENTITY" && ["SUPPLIER_RESPONDED", "AWAITING_INITIAL_APPROVAL"].includes(r.status);
  const selectedEv = r.events.find((e) => e.type === "OFFER_SELECTED");
  const selectedId = (selectedEv?.data as { offerId?: string } | null)?.offerId;
  return (
    <Section title={t("العروض والمقارنة", "Offers & comparison")} subtitle={t("يظهر رسم المنصة والضريبة قبل الموافقة. السعر الأقل ليس بالضرورة الأنسب؛ قارن النطاق والمدة والشروط.", "The platform fee and VAT are shown before approval. The lowest price isn't always the best fit; compare scope, duration and terms.")}>
      {!s.fee.approved && !r.feeMode && <div className="mb-4"><Notice tone="danger">{t("رسم المنصة غير معتمد بعد؛ لا يمكن إعطاء الموافقة المبدئية حتى يعتمده المالك.", "The platform fee isn't approved yet; initial approval is blocked until the owner approves it.")}</Notice></div>}
      {r.status === "AWAITING_INITIAL_APPROVAL" && <div className="mb-4"><Notice>{t("اختير عرض ويحتاج موافقة صاحب صلاحية ضمن حده المالي.", "An offer was selected and needs approval by someone within their financial limit.")}</Notice></div>}
      <div className="grid gap-4 lg:grid-cols-2">
        {offers.map((o) => {
          const b = o.amount ? breakdown(Number(o.amount), fee) : null;
          return (
            <div key={o.id} className={cx("rounded-2xl border p-5", o.status === "SELECTED" ? "border-success bg-emerald-50/40" : selectedId === o.id ? "border-gold-400 bg-gold-50/40" : "border-line")}>
              <div className="flex items-start justify-between gap-3">
                <div><div className="font-display text-lg">{(l === "ar" ? o.supplier.tradeName : o.supplier.tradeNameEn ?? o.supplier.tradeName) ?? o.supplier.legalName}</div><div className="text-xs text-muted">{o.supplier.code}</div></div>
                <Badge tone={o.status === "SELECTED" ? "success" : o.status === "DECLINED" ? "danger" : "gold"}>{o.responseType === "DECLINE" ? t("اعتذر", "Declined") : OFFER_STATUS[o.status]?.[l] ?? o.status}</Badge>
              </div>
              {o.responseType === "DECLINE" ? <p className="mt-3 text-sm text-muted">{o.declineReason}</p> : b && (
                <>
                  <dl className="mt-4 space-y-1.5 text-sm">
                    <div className="flex justify-between"><dt className="text-muted">{t("قيمة العرض", "Offer amount")}{o.vatIncluded ? t(" (شامل الضريبة)", " (incl. VAT)") : ""}</dt><dd>{fmtMoney(b.amount, l)}</dd></div>
                    <div className="flex justify-between"><dt className="text-muted">{t("رسم المنصة", "Platform fee")}</dt><dd>{fmtMoney(b.fee, l)}</dd></div>
                    <div className="flex justify-between"><dt className="text-muted">{t(`ضريبة على الرسم (${fee.vatPercent}%)`, `VAT on fee (${fee.vatPercent}%)`)}</dt><dd>{fmtMoney(b.feeVat, l)}</dd></div>
                    <div className="flex justify-between border-t border-line pt-1.5 font-semibold"><dt>{t("إجمالي ما تدفعه الجهة", "Total payable by the entity")}</dt><dd>{fmtMoney(b.clientTotal, l)}</dd></div>
                    {user.kind === "PLATFORM" && <div className="flex justify-between text-xs text-muted"><dt>{t("صافي المورد", "Supplier net")}</dt><dd>{fmtMoney(b.supplierNet, l)}</dd></div>}
                  </dl>
                  <KV cols={2} items={[[t("المدة", "Duration"), o.durationDays ? t(`${o.durationDays} يوم`, `${o.durationDays} days`) : "—"], [t("صلاحية العرض", "Valid until"), fmtDate(o.validUntil, l)], [t("يشمل", "Includes"), o.includes], [t("لا يشمل", "Excludes"), o.excludes], [t("شروط الدفع", "Payment terms"), o.paymentTerms], [t("الإلغاء", "Cancellation"), o.cancellationTerms]]} />
                  {Array.isArray(o.milestones) && <div className="mt-3 text-xs text-muted">{t("جدول الدفعات: ", "Schedule: ")}{(o.milestones as { title: string; percent: number }[]).map((m) => `${m.title} ${m.percent}%`).join(" · ")}</div>}
                  {o.message && <p className="mt-3 rounded-lg bg-ivory p-3 text-sm">{o.message}</p>}
                  {selectable && o.status === "SUBMITTED" && (
                    <ActionForm action={selectOffer} className="mt-4 space-y-3">
                      <input type="hidden" name="offerId" value={o.id} /><input type="hidden" name="key" value={randomUUID()} />
                      <Checkbox name="feeAck" label={t(`اطلعت على رسم المنصة (${fmtMoney(b.fee, l)}) والضريبة وإجمالي ${fmtMoney(b.clientTotal, l)}.`, `I've seen the platform fee (${fmtMoney(b.fee, l)}), VAT and the total of ${fmtMoney(b.clientTotal, l)}.`)} />
                      <ConfirmSubmit label={can(user, "request.initialApprove") ? t("اختيار وموافقة مبدئية", "Select & approve") : t("اختيار هذا العرض", "Select this offer")} confirmLabel={t("تأكيد", "Confirm")}
                        effect={t("ستُنشأ نقاط التحقق والفواتير المرحلية ويبدأ المورد التنفيذ، وتُبلَّغ العروض الأخرى بعدم الاختيار. يثبت الرسم على الطلب.", "Checkpoints and stage invoices will be created, the supplier starts delivery and other offers are marked not selected. The fee is fixed on the request.")} />
                    </ActionForm>
                  )}
                </>
              )}
            </div>
          );
        })}
      </div>
      {user.kind === "ENTITY" && offers.filter((o) => o.responseType === "OFFER").length >= 2 && <AiCompare requestId={r.id} l={l} disclosure={FIXED.aiDisclosure[l]} />}
    </Section>
  );
}

/* ── Checkpoints, deliverables, reviews (S-19, S-26, S-27) ── */
export function Checkpoints({ r, user, l, t }: P) {
  if (!r.checkpoints.length) return null;
  const isSupplier = user.kind === "SUPPLIER" && r.supplierId === user.supplierId;
  const live = r.status === "IN_PROGRESS";
  return (
    <Section title={t("نقاط التحقق والمخرجات", "Checkpoints & deliverables")}>
      <ol className="space-y-5">
        {r.checkpoints.map((cp) => {
          const inv = r.invoices.find((v) => v.checkpointId === cp.id);
          const obj = r.objections.find((o) => o.checkpointId === cp.id && o.status === "OPEN");
          const changes = r.comments.filter((c) => c.checkpointId === cp.id);
          return (
            <li key={cp.id} className="rounded-2xl border border-line p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2"><span className="grid size-7 place-items-center rounded-full bg-ink-900 font-display text-xs text-gold-300">{cp.order}</span><span className="font-medium">{cp.title}</span></div>
                  <div className="mt-1 flex flex-wrap gap-x-4 text-xs text-muted">
                    {cp.dueDate && <span className="flex items-center gap-1"><Clock className="size-3" />{fmtDate(cp.dueDate, l)}</span>}
                    {cp.paymentPercent && <span>{t("نسبة الدفعة: ", "Payment: ")}{cp.paymentPercent.toString()}%</span>}
                    {inv && <span>{fmtMoney(inv.total, l)} · {INVOICE_STATUS[inv.status]?.[l]}</span>}
                  </div>
                </div>
                <StatusBadge status={cp.status} map={CHECKPOINT_STATUS} l={l} />
              </div>
              {cp.criteria && <p className="mt-3 text-sm text-muted">{t("معيار القبول: ", "Acceptance: ")}{cp.criteria}</p>}
              {cp.delayReason && <div className="mt-3"><Notice tone="warning" icon={<AlertTriangle className="size-4" />}>{t("تأخير مبلغ عنه: ", "Reported delay: ")}{cp.delayReason}</Notice></div>}
              {obj && <div className="mt-3"><Notice tone="danger" icon={<ShieldAlert className="size-4" />} title={t("اعتراض مفتوح — الدفعة محتجزة", "Open objection — payment held")}>{obj.reason}</Notice></div>}
              {cp.deliverables.length > 0 && (
                <ul className="mt-4 space-y-2">
                  {cp.deliverables.map((d) => (
                    <li key={d.id} className="rounded-xl bg-ivory p-3 text-sm">
                      <div className="font-medium">{d.title}</div>
                      <ul className="mt-1 space-y-1">
                        {d.versions.map((v) => (
                          <li key={v.id} className="flex flex-wrap items-center gap-2 text-xs">
                            <Badge dot={false}>v{v.versionNo}</Badge><span className="text-muted">{fmtDate(v.createdAt, l, true)}</span>
                            <span className={v.status === "APPROVED" ? "text-success" : v.status === "CHANGES_REQUESTED" ? "text-warning" : "text-muted"}>{v.status}</span>
                            {v.fileId && <a href={fileLink(l, v.fileId)} className="inline-flex items-center gap-1 text-gold-700 hover:underline"><Paperclip className="size-3" />{t("الملف", "File")}</a>}
                            {v.note && <span className="w-full text-ink-700">{v.note}</span>}
                          </li>
                        ))}
                      </ul>
                    </li>
                  ))}
                </ul>
              )}
              {changes.length > 0 && <ul className="mt-3 space-y-2 text-sm">{changes.map((c) => <li key={c.id} className="border-s-2 border-warning/60 ps-3"><span className="text-xs text-muted">{c.kind === "CHANGE_REQUEST" ? t("طلب تعديل", "Change request") : t("تعليق", "Comment")} · {fmtDate(c.createdAt, l, true)}{c.itemRef ? ` · ${c.itemRef}` : ""}</span><div>{c.body}</div>{(c.impactPrice || c.impactDays) && <div className="text-xs text-warning">{t("أثر: ", "Impact: ")}{c.impactPrice ? fmtMoney(c.impactPrice, l) : ""} {c.impactDays ? t(`${c.impactDays} يوم`, `${c.impactDays} days`) : ""} {c.impactScope ?? ""}</div>}</li>)}</ul>}

              {live && isSupplier && can(user, "supplier.deliver") && ["IN_PROGRESS", "CHANGES_REQUESTED", "NOT_STARTED"].includes(cp.status) && (
                <details className="mt-4 rounded-xl border border-gold-300/60 p-4" open={cp.status !== "NOT_STARTED"}>
                  <summary className="flex cursor-pointer items-center gap-2 text-sm font-medium"><Upload className="size-4 text-gold-600" />{t("رفع مخرج / نسخة جديدة", "Upload a deliverable / new version")}</summary>
                  <ActionForm action={submitDeliverable} className="mt-3 space-y-3" resetOnSuccess>
                    <input type="hidden" name="checkpointId" value={cp.id} />
                    <TF name="title" label={t("عنوان المخرج", "Deliverable title")} required defaultValue={cp.deliverables[0]?.title ?? cp.title} />
                    <Field label={t("الملف", "File")} htmlFor={`f-${cp.id}`}><input id={`f-${cp.id}`} name="file" type="file" className="field-input" /></Field>
                    <TF name="note" label={t("ملاحظة التسليم / الرد على التعديلات", "Delivery note / response to changes")} multiline={2} />
                    <SubmitButton size="sm">{t("إرسال للمراجعة", "Submit for review")}</SubmitButton>
                  </ActionForm>
                  <ActionForm action={reportDelay} className="mt-4 flex gap-2 border-t border-line pt-4">
                    <input type="hidden" name="checkpointId" value={cp.id} />
                    <Input name="reason" placeholder={t("سبب التأخير المتوقع", "Reason for expected delay")} />
                    <SubmitButton size="sm" variant="ghost">{t("إبلاغ عن تأخير", "Report delay")}</SubmitButton>
                  </ActionForm>
                </details>
              )}

              {live && user.kind === "ENTITY" && cp.status === "SUBMITTED" && (
                <ActionForm action={reviewCheckpoint} className="mt-4 space-y-3 rounded-xl border border-gold-300/60 bg-gold-50/30 p-4">
                  <input type="hidden" name="checkpointId" value={cp.id} /><input type="hidden" name="key" value={randomUUID()} />
                  <TF name="body" label={t("ملاحظتك (مطلوبة عند طلب التعديل أو الاعتراض)", "Your note (required for changes or objection)")} multiline={2} />
                  <details><summary className="cursor-pointer text-xs text-muted">{t("تفاصيل طلب التعديل وأثره", "Change details & impact")}</summary>
                    <div className="mt-2 grid gap-3 sm:grid-cols-4">
                      <Input name="itemRef" placeholder={t("البند", "Item")} /><Input name="impactScope" placeholder={t("أثر النطاق", "Scope impact")} />
                      <Input name="impactPrice" type="number" placeholder={t("أثر السعر", "Price impact")} /><Input name="impactDays" type="number" placeholder={t("أثر المدة (أيام)", "Days impact")} />
                    </div>
                  </details>
                  <div className="flex flex-wrap gap-2">
                    {can(user, "request.milestoneApprove") && <ConfirmSubmit name="decision" value="APPROVE" label={t("اعتماد المرحلة", "Approve stage")} confirmLabel={t("تأكيد الاعتماد", "Confirm approval")} effect={t(`تصبح فاتورة هذه المرحلة${inv ? ` (${fmtMoney(inv.total, l)})` : ""} مستحقة الدفع، وتبدأ المرحلة التالية.`, `This stage's invoice${inv ? ` (${fmtMoney(inv.total, l)})` : ""} becomes payable and the next stage starts.`)} />}
                    <SubmitButton name="decision" value="CHANGES" variant="outline">{t("طلب تعديل", "Request changes")}</SubmitButton>
                    {can(user, "request.milestoneApprove") && <SubmitButton name="decision" value="OBJECT" variant="danger">{t("اعتراض واحتجاز الدفعة", "Object & hold payment")}</SubmitButton>}
                  </div>
                </ActionForm>
              )}
              {user.kind === "PLATFORM" && obj && can(user, "admin.careDecide") && (
                <ActionForm action={resolveObjection} className="mt-4 space-y-3 rounded-xl border border-danger/30 p-4">
                  <input type="hidden" name="objectionId" value={obj.id} />
                  <TF name="resolution" label={t("قرار الحسم وأسبابه", "Resolution & reasons")} multiline={2} required />
                  <div className="flex flex-wrap gap-2">
                    <SubmitButton name="outcome" value="RELEASE" size="sm">{t("رفض الاعتراض وتحرير الدفعة", "Reject objection & release")}</SubmitButton>
                    <SubmitButton name="outcome" value="REDO" size="sm" variant="outline">{t("إعادة العمل على المرحلة", "Redo the stage")}</SubmitButton>
                    <SubmitButton name="outcome" value="REFUND" size="sm" variant="danger">{t("قبول الاعتراض وإلغاء/استرداد", "Uphold & void/refund")}</SubmitButton>
                  </div>
                </ActionForm>
              )}
            </li>
          );
        })}
      </ol>
      {user.kind === "ENTITY" && r.status === "IN_PROGRESS" && r.checkpoints.every((c) => c.status === "APPROVED") && can(user, "request.finalApprove") && (
        <ActionForm action={finalApprove} className="mt-6 space-y-3 rounded-2xl border border-success/40 bg-emerald-50/40 p-5">
          <input type="hidden" name="requestId" value={r.id} /><input type="hidden" name="key" value={randomUUID()} />
          <div className="font-display text-lg">{t("كل المراحل معتمدة", "All stages approved")}</div>
          <TF name="note" label={t("ملاحظة الإغلاق", "Closing note")} multiline={2} />
          <ConfirmSubmit label={t("الاعتماد النهائي للطلب", "Give final approval")} confirmLabel={t("تأكيد", "Confirm")} effect={t("يُعتمد الطلب نهائياً ويُفتح التقييم، ويُغلق تلقائياً بعد تسوية كل الفواتير.", "The request receives final approval and rating opens; it closes automatically once all invoices are settled.")} />
        </ActionForm>
      )}
    </Section>
  );
}

/* ── Ratings (S-29) ── */
export function Ratings({ r, user, l, t }: P) {
  if (!["FINAL_APPROVED", "CLOSED"].includes(r.status)) return null;
  if (user.kind === "SUPPLIER") {
    const rt = r.ratings.find((x) => x.kind === "SUPPLIER" && x.status === "PUBLISHED");
    return rt ? <Section title={t("تقييم الجهة لك", "Entity's rating of you")}><div className="font-display text-2xl">{Number(rt.overall).toFixed(1)} / 5</div>{rt.comment && <p className="mt-2 text-sm">{rt.comment}</p>}<Link href={`/${l}/app/ratings`} className="mt-3 inline-block text-sm text-gold-700 underline">{t("الرد على التقييمات", "Reply to ratings")}</Link></Section> : null;
  }
  if (user.kind !== "ENTITY" || !can(user, "rating.submit")) return null;
  const kinds: ["SUPPLIER" | "SERVICE" | "PLATFORM", string, string][] = [["SUPPLIER", "تقييم المورد", "Rate the supplier"], ["SERVICE", "تقييم الخدمة", "Rate the service"], ["PLATFORM", "تقييم المنصة", "Rate the platform"]];
  const crit: [string, string, string][] = [["quality", "الجودة", "Quality"], ["timeliness", "الالتزام بالوقت", "Timeliness"], ["communication", "التواصل", "Communication"], ["compliance", "الالتزام بالنطاق والسلامة", "Scope & safety compliance"]];
  return (
    <Section title={t("التقييم", "Ratings")} subtitle={t("التقييم مرتبط بهذا الطلب المنفذ، ويُنشر بعد مراجعة المنصة. يمكن تعديله خلال المهلة.", "Ratings are tied to this completed request and published after review. Editable within the window.")}>
      <div className="grid gap-4 lg:grid-cols-3">
        {kinds.map(([k, ar, en]) => {
          const ex = r.ratings.find((x) => x.kind === k);
          const sc = (ex?.scores ?? {}) as Record<string, number>;
          const locked = ex && ex.editableUntil < new Date();
          return (
            <div key={k} className="rounded-2xl border border-line p-4">
              <div className="flex items-center justify-between"><span className="flex items-center gap-1.5 font-medium"><Star className="size-4 text-gold-500" />{t(ar, en)}</span>{ex && <Badge tone={ex.status === "PUBLISHED" ? "success" : "info"}>{ex.status === "PUBLISHED" ? t("منشور", "Published") : t("قيد المراجعة", "Under review")}</Badge>}</div>
              {locked ? <div className="mt-3 font-display text-xl">{Number(ex!.overall).toFixed(1)} / 5</div> : (
                <ActionForm action={submitRating} className="mt-3 space-y-2">
                  <input type="hidden" name="requestId" value={r.id} /><input type="hidden" name="kind" value={k} />
                  {crit.map(([c, car, cen]) => (
                    <label key={c} className="flex items-center justify-between gap-2 text-sm"><span>{t(car, cen)}</span>
                      <select name={c} defaultValue={sc[c] ?? 5} className="field-input w-20 py-1">{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n}</option>)}</select>
                    </label>
                  ))}
                  <Textarea name="comment" rows={2} placeholder={t("تعليق (دون أسماء أشخاص)", "Comment (no personal names)")} defaultValue={ex?.comment ?? ""} />
                  {k === "PLATFORM" && <Textarea name="suggestion" rows={2} placeholder={t("مقترح للتحسين", "Suggestion")} defaultValue={ex?.suggestion ?? ""} />}
                  <Checkbox name="hideEntityName" defaultChecked={ex?.hideEntityName ?? true} label={t("إخفاء اسم جهتي عند النشر", "Hide my organisation's name when published")} />
                  <SubmitButton size="sm" variant="ink">{ex ? t("تحديث", "Update") : t("إرسال", "Submit")}</SubmitButton>
                </ActionForm>
              )}
            </div>
          );
        })}
      </div>
    </Section>
  );
}

/* ── Comments ── */
export function Comments({ r, user, l, t }: P) {
  const general = r.comments.filter((c) => !c.checkpointId);
  const canPost = r.status !== "DRAFT" && r.status !== "CANCELLED" && (user.kind !== "SUPPLIER" || r.supplierId === user.supplierId) && r.supplierId;
  if (!general.length && !canPost) return null;
  return (
    <Section title={t("الملاحظات الرسمية على الطلب", "Formal notes on the request")} subtitle={t("للتواصل اليومي استخدم المحادثة. الملاحظات هنا جزء من سجل الطلب.", "Use the chat for day-to-day contact. Notes here are part of the request record.")}>
      <ul className="space-y-3">{general.map((c) => <li key={c.id} className="rounded-xl bg-ivory p-3 text-sm"><div className="text-xs text-muted">{c.authorSide === "ENTITY" ? t("الجهة", "Entity") : c.authorSide === "SUPPLIER" ? t("المورد", "Supplier") : t("المنصة", "Platform")} · {fmtDate(c.createdAt, l, true)}</div><p className="mt-1 whitespace-pre-line">{c.body}</p></li>)}</ul>
      {canPost && (
        <ActionForm action={addComment} className="mt-4 flex gap-2" resetOnSuccess>
          <input type="hidden" name="requestId" value={r.id} />
          <Input name="body" placeholder={t("أضف ملاحظة رسمية", "Add a formal note")} required />
          <SubmitButton size="sm" variant="ink">{t("إضافة", "Add")}</SubmitButton>
        </ActionForm>
      )}
    </Section>
  );
}

/* ── Timeline ── */
export function Timeline({ r, l, t }: P) {
  return (
    <Section title={t("سجل الطلب", "Request history")}>
      <ol className="relative space-y-4 border-s border-line ps-5 text-sm">
        {r.events.map((e) => (
          <li key={e.id} className="relative">
            <span className="absolute -start-[1.6rem] top-1.5 size-2.5 rotate-45 bg-gold-400" />
            <div className="font-medium">{REQUEST_EVENTS[e.type]?.[l] ?? REQUEST_STATUS[e.type]?.[l] ?? e.type.replaceAll("_", " ").toLowerCase()}</div>
            <div className="text-xs text-muted">{fmtDate(e.createdAt, l, true)}</div>
            {e.note && <div className="mt-0.5 text-ink-700">{e.note}</div>}
          </li>
        ))}
      </ol>
    </Section>
  );
}

/* ── Cancel ── */
export function Cancel({ r, user, t }: P) {
  if (user.kind !== "ENTITY" || !can(user, "request.create")) return null;
  if (!["DRAFT", "SUBMITTED", "NEEDS_COMPLETION", "PENDING_OWNER_APPROVAL", "NO_SUPPLIER", "SENT_TO_SUPPLIER", "SUPPLIER_RESPONDED", "AWAITING_INITIAL_APPROVAL"].includes(r.status)) return null;
  return (
    <details className="rounded-2xl border border-line bg-white p-5 text-sm">
      <summary className="cursor-pointer text-danger">{t("إلغاء الطلب", "Cancel request")}</summary>
      <ActionForm action={cancelRequest} className="mt-3 space-y-3">
        <input type="hidden" name="requestId" value={r.id} />
        <TF name="reason" label={t("سبب الإلغاء", "Reason")} required />
        <ConfirmSubmit variant="danger" size="sm" label={t("إلغاء الطلب", "Cancel request")} confirmLabel={t("تأكيد الإلغاء", "Confirm cancellation")} effect={t("يُبلَّغ الموردون وتُسحب الدعوات والعروض المفتوحة. لا يمكن التراجع.", "Suppliers are notified and open invitations and offers are withdrawn. This can't be undone.")} />
      </ActionForm>
    </details>
  );
}

export { Scale };
