import Link from "next/link";
import { notFound } from "next/navigation";
import { Lock } from "lucide-react";
import { guard } from "@/lib/page";
import { db } from "@/lib/db";
import { can } from "@/lib/permissions";
import { fmtDate } from "@/lib/format";
import { breakdown, fmtMoney } from "@/lib/money";
import { getSettings } from "@/lib/settings";
import { syncTender } from "@/lib/tenders";
import { eligibleSuppliers } from "@/lib/requests";
import { EMIRATES, FIXED, LEVELS, PRICE_UNITS, TENDER_STATUS } from "@/lib/constants";
import { ActionForm, ConfirmSubmit, SubmitButton } from "@/components/forms";
import { Badge, ButtonLink, Checkbox, KV, Notice, PageHeader, Section, TF, Table, Td } from "@/components/ui";
import { StatusBadge } from "@/components/app/bits";
import { answerTender, askTender, awardTender, cancelTender, submitBid, withdrawBid } from "@/server/tender-actions";
import { auditTender } from "@/server/ops-actions";

export default async function TenderPage({ params, searchParams }: { params: Promise<{ locale: string; id: string }>; searchParams: Promise<{ saved?: string }> }) {
  const { l, t, user } = await guard(params);
  const { id } = await params;
  const saved = (await searchParams).saved;
  const synced = await syncTender(id);
  if (!synced) notFound();
  const tn = await db.tender.findUnique({ where: { id }, include: { service: true, entity: { select: { legalName: true } }, invites: true, clarifications: { orderBy: { createdAt: "asc" } } } });
  if (!tn) notFound();
  const isEntity = user.kind === "ENTITY" && tn.entityId === user.entityId;
  const isPlatform = user.kind === "PLATFORM";
  const isSupplier = user.kind === "SUPPLIER";
  // Data isolation: entity sees its own; supplier sees only audited tenders in its approved category / invitations / ones it bid on.
  let myBid = null as Awaited<ReturnType<typeof db.tenderBid.findFirst>>;
  let supplierEligible = false;
  if (isSupplier) {
    myBid = await db.tenderBid.findFirst({ where: { tenderId: id, supplierId: user.supplierId! } });
    supplierEligible = (await eligibleSuppliers(tn.serviceId)).some((s) => s.id === user.supplierId) && (tn.visibility === "CATEGORY" || tn.invites.some((v) => v.supplierId === user.supplierId));
    if (!myBid && (!supplierEligible || ["DRAFT", "UNDER_AUDIT", "NEEDS_COMPLETION"].includes(tn.status))) notFound();
  } else if (!isEntity && !isPlatform) notFound();
  if (isPlatform && !can(user, "admin.audit")) notFound();

  const s = await getSettings();
  const closed = !["DRAFT", "UNDER_AUDIT", "NEEDS_COMPLETION", "OPEN"].includes(tn.status);
  const bids = (isEntity || isPlatform) && closed ? await db.tenderBid.findMany({ where: { tenderId: id, status: { in: ["SUBMITTED", "AWARDED", "NOT_AWARDED"] } }, orderBy: { createdAt: "asc" }, include: { supplier: { select: { id: true, legalName: true, tradeName: true, level: true, emirate: true, ratings: { where: { status: "PUBLISHED" }, select: { overall: true } } } } } }) : [];
  const bidCount = await db.tenderBid.count({ where: { tenderId: id, status: "SUBMITTED" } });
  const showNames = isPlatform || tn.disclosureRule === "ANONYMOUS_UNTIL_CLOSE" || tn.status === "AWARDED";
  const myQs = tn.clarifications.filter((c) => (isSupplier ? c.supplierId === user.supplierId || c.published : true));
  const fee = { mode: s.fee.mode, value: s.fee.value, whoPays: s.fee.whoPays, vatPercent: s.fee.vatPercent };
  return (
    <div className="max-w-6xl space-y-6">
      <PageHeader eyebrow={<Link href={`/${l}/app/${isPlatform ? "admin/" : ""}tenders`} className="hover:text-gold-600">{t("المناقصات", "Tenders")}</Link>} title={tn.title}
        description={<span className="flex flex-wrap items-center gap-2"><span dir="ltr">{tn.ref}</span><StatusBadge status={tn.status} map={TENDER_STATUS} l={l} /><span className="text-xs">{t("إغلاق العروض: ", "Bids close: ")}{fmtDate(tn.bidDeadline, l, true)}</span></span>}
        actions={isEntity && ["DRAFT", "NEEDS_COMPLETION"].includes(tn.status) && <ButtonLink href={`/${l}/app/tenders/new?edit=${tn.id}`} variant="outline">{t("تعديل وإرسال", "Edit & submit")}</ButtonLink>} />
      {saved === "submit" && <Notice tone="success">{t(`استُلمت مناقصتك برقم ${tn.ref} وهي قيد التدقيق — لا تُنشر للموردين قبل اعتمادها.`, `Tender ${tn.ref} received and under audit — it won't be published to suppliers until approved.`)}</Notice>}
      {saved === "draft" && <Notice tone="neutral">{t("حُفظت المسودة.", "Draft saved.")}</Notice>}
      {tn.auditNote && (isEntity || isPlatform) && <Notice tone="warning" title={t("ملاحظة التدقيق", "Audit note")}>{tn.auditNote}</Notice>}
      {tn.cancelReason && <Notice tone="danger" title={t("سبب الإلغاء", "Cancellation reason")}>{tn.cancelReason}</Notice>}
      {tn.status === "AWARDED" && tn.requestId && (isEntity || isPlatform) && <Notice tone="success">{t("تمت الترسية وتحويلها لطلب: ", "Awarded and converted to request: ")}<Link href={`/${l}/app/requests/${tn.requestId}`} className="underline">{t("فتح الطلب", "Open request")}</Link></Notice>}

      <Section title={t("تفاصيل المناقصة", "Tender details")}>
        <KV items={[
          [t("الخدمة", "Service"), l === "ar" ? tn.service.nameAr : tn.service.nameEn], [t("الجهة", "Entity"), isSupplier && tn.anonymousEntity ? t("جهة غير معلنة", "Undisclosed entity") : tn.entity.legalName],
          [t("المكان", "Location"), `${tn.location} · ${EMIRATES[tn.emirate as keyof typeof EMIRATES]?.[l] ?? tn.emirate}`], [t("تاريخ الفعالية", "Event date"), fmtDate(tn.eventDate, l)],
          [t("الجمهور", "Audience"), tn.audience ?? "—"], [t("المدة المطلوبة", "Required duration"), tn.durationDays ? `${tn.durationDays} ${t("يوم", "days")}` : "—"],
          [t("الشرح", "Description"), <span key="d" className="whitespace-pre-wrap">{tn.description}</span>], [t("النطاق", "Scope"), <span key="s" className="whitespace-pre-wrap">{tn.scope}</span>],
          [t("المتطلبات", "Requirements"), tn.requirements ?? "—"], [t("المستندات", "Documents"), tn.documentsNote ?? "—"], [t("شروط الدفع", "Payment terms"), tn.paymentTerms ?? "—"],
          [t("معايير الاختيار", "Selection criteria"), tn.selectionCriteria], [t("الظهور", "Visibility"), tn.visibility === "INVITE" ? t("بالدعوة", "By invitation") : t("التصنيف", "Category")],
          [t("الإفصاح", "Disclosure"), tn.disclosureRule === "ANONYMOUS_ALWAYS" ? t("مجهولة حتى الترسية", "Anonymous until award") : t("مجهولة حتى الإغلاق", "Anonymous until close")],
        ]} />
        <p className="mt-4 text-xs text-muted">{FIXED.noPromise[l]}</p>
      </Section>

      {isPlatform && ["UNDER_AUDIT", "NEEDS_COMPLETION", "OPEN"].includes(tn.status) && (
        <Section title={t("تدقيق المناقصة", "Tender audit")} className="border-gold-300">
          <ActionForm action={auditTender} className="space-y-3">
            <input type="hidden" name="tenderId" value={tn.id} />
            <TF name="note" label={t("ملاحظة / السبب", "Note / reason")} multiline={2} />
            <div className="flex flex-wrap gap-2">
              {tn.status !== "OPEN" && <><SubmitButton name="decision" value="OPEN" size="sm">{t("اعتماد ونشر للموردين", "Approve & publish")}</SubmitButton><SubmitButton name="decision" value="NEEDS_COMPLETION" size="sm" variant="outline">{t("طلب استكمال", "Ask to complete")}</SubmitButton></>}
              <SubmitButton name="decision" value="CANCEL" size="sm" variant="ghost">{t("رفض/إلغاء", "Reject / cancel")}</SubmitButton>
            </div>
          </ActionForm>
        </Section>
      )}

      {(tn.status === "OPEN" || closed) && (isEntity || isPlatform) && (
        <Section title={t("العروض", "Bids")}>
          {tn.status === "OPEN" ? <Notice tone="neutral" icon={<Lock className="size-5" />}>{t(`العروض مختومة حتى ${fmtDate(tn.bidDeadline, l, true)}. عدد العروض المقدمة: ${bidCount}.`, `Bids are sealed until ${fmtDate(tn.bidDeadline, l, true)}. Bids submitted: ${bidCount}.`)}</Notice> : bids.length === 0 ? <p className="text-sm text-muted">{t("لا عروض.", "No bids.")}</p> : (
            <>
              <Notice tone="gold">{t("لك الحرية الكاملة باختيار المورد الذي يناسبك دون إلزام بأقل سعر. رسم المنصة يظهر في الإجمالي.", "You're entirely free to choose the supplier that suits you — no obligation to the lowest price. The platform fee is shown in the total.")}</Notice>
              {!s.fee.approved && <Notice tone="warning">{t("رسم المنصة لم يُعتمد بعد؛ يمكنك الترسية لكن الموافقة المبدئية على الطلب تنتظر اعتماده.", "The platform fee isn't approved yet; you can award, but initial approval of the request waits for it.")}</Notice>}
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                {bids.map((b, n) => {
                  const bd = breakdown(Number(b.amount), fee);
                  const rs = b.supplier.ratings;
                  return (
                    <div key={b.id} className="rounded-2xl border border-line p-5">
                      <div className="flex items-center justify-between"><b>{showNames ? b.supplier.tradeName ?? b.supplier.legalName : `${t("عارض", "Bidder")} ${String.fromCharCode(65 + n)}`}</b>{b.status === "AWARDED" && <Badge tone="success">{t("الفائز", "Awarded")}</Badge>}</div>
                      <div className="mt-1 text-xs text-muted">{showNames && b.supplier.level !== "NONE" && LEVELS[b.supplier.level][l]} {rs.length ? `${t("تقييم", "Rating")} ${(rs.reduce((a, r) => a + Number(r.overall), 0) / rs.length).toFixed(1)}/5 (${rs.length})` : FIXED.noRating[l]}</div>
                      <KV cols={1} items={[
                        [t("السعر", "Price"), `${fmtMoney(b.amount, l)}${b.unit ? ` / ${PRICE_UNITS[b.unit as keyof typeof PRICE_UNITS]?.[l] ?? b.unit}` : ""} ${b.vatIncluded ? t("شامل الضريبة", "incl. VAT") : t("غير شامل الضريبة", "excl. VAT")}`],
                        [t("رسم المنصة + ضريبته", "Platform fee + VAT"), s.fee.approved ? fmtMoney(bd.fee + bd.feeVat, l) : t("لم يُعتمد بعد", "Not approved yet")], [t("الإجمالي عليك", "Your total"), s.fee.approved ? fmtMoney(bd.clientTotal, l) : "—"],
                        [t("المدة", "Duration"), `${b.durationDays} ${t("يوم", "days")}`], [t("يشمل", "Includes"), b.includes ?? "—"], [t("لا يشمل", "Excludes"), b.excludes ?? "—"],
                        [t("الجاهزية", "Readiness"), b.readiness ?? "—"], [t("الفريق والتعاقد من الباطن", "Team & subcontracting"), [b.team, b.subcontracting].filter(Boolean).join(" · ") || "—"],
                        [t("الدفع والإلغاء", "Payment & cancellation"), [b.paymentTerms, b.cancellationTerms].filter(Boolean).join(" · ") || "—"], [t("صالح حتى", "Valid until"), fmtDate(b.validUntil, l)],
                      ]} />
                      {isEntity && tn.status === "EVALUATING" && b.status === "SUBMITTED" && (
                        <ActionForm action={awardTender} className="mt-4 space-y-2">
                          <input type="hidden" name="tenderId" value={tn.id} /><input type="hidden" name="bidId" value={b.id} />
                          <TF name="reason" label={t("سبب الاختيار (اختياري)", "Reason for choice (optional)")} />
                          <Checkbox name="confirm" label={t("اطلعت على النطاق والسعر والرسم والمدة والشروط", "I've reviewed scope, price, fee, duration and terms")} />
                          <ConfirmSubmit label={t("اختر هذا المورد وارسِ المناقصة", "Choose this supplier & award")} confirmLabel={t("تأكيد الترسية", "Confirm award")} effect={t("تتحول المناقصة إلى طلب بانتظار موافقتك المبدئية ثم الدفع والتنفيذ كالمسار العادي، ويُبلغ بقية العارضين دون كشف الأسعار.", "The tender becomes a request awaiting your initial approval, then payment and delivery as usual; other bidders are told without revealing prices.")} />
                        </ActionForm>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </Section>
      )}

      {isSupplier && (
        <Section title={t("عرضك السري", "Your sealed bid")} subtitle={t("لا ترى عروض غيرك ولا يرى أحد عرضك قبل الإغلاق. يمكنك التعديل أو السحب حتى الموعد.", "You can't see other bids and nobody sees yours before closing. You can edit or withdraw until the deadline.")}>
          {myBid && <Notice tone={myBid.status === "AWARDED" ? "success" : "neutral"}>{{ SUBMITTED: t(`عرضك مقدم (${fmtMoney(myBid.amount, l)}) — البصمة ${myBid.hash.slice(0, 10)}، آخر تحديث ${fmtDate(myBid.updatedAt, l, true)}`, `Bid submitted (${fmtMoney(myBid.amount, l)}) — fingerprint ${myBid.hash.slice(0, 10)}, updated ${fmtDate(myBid.updatedAt, l, true)}`), WITHDRAWN: t("سحبت عرضك.", "You withdrew your bid."), AWARDED: t("رُسيت المناقصة عليك وتحولت إلى طلب في «الطلبات الواردة».", "You were awarded; it's now a request under “Incoming requests”."), NOT_AWARDED: t("لم تتم الترسية لعرضك. لا تُكشف أسعار الآخرين.", "Your bid wasn't selected. Others' prices aren't disclosed.") }[myBid.status]}</Notice>}
          {tn.status === "OPEN" && supplierEligible && can(user, "supplier.respond") && (
            <ActionForm action={submitBid} className="mt-4 space-y-4">
              <input type="hidden" name="tenderId" value={tn.id} />
              <div className="grid gap-4 sm:grid-cols-3">
                <TF name="amount" type="number" step="0.01" min="0" label={t("السعر الإجمالي (درهم)", "Total price (AED)")} required defaultValue={myBid?.amount?.toString()} dir="ltr" />
                <TF name="durationDays" type="number" min="1" label={t("مدة الإنجاز (يوم)", "Duration (days)")} required defaultValue={myBid?.durationDays?.toString()} dir="ltr" />
                <TF name="validUntil" type="date" label={t("صلاحية العرض حتى", "Valid until")} defaultValue={myBid?.validUntil?.toISOString().slice(0, 10)} dir="ltr" />
              </div>
              <Checkbox name="vatIncluded" defaultChecked={myBid?.vatIncluded} label={t("السعر شامل ضريبة القيمة المضافة", "Price includes VAT")} />
              <div className="grid gap-4 sm:grid-cols-2">
                <TF name="includes" label={t("يشمل", "Includes")} multiline={3} defaultValue={myBid?.includes ?? ""} /><TF name="excludes" label={t("لا يشمل", "Excludes")} multiline={3} defaultValue={myBid?.excludes ?? ""} />
                <TF name="readiness" label={t("الجاهزية والمراحل", "Readiness & stages")} multiline={2} defaultValue={myBid?.readiness ?? ""} /><TF name="documentsNote" label={t("المستندات المقدمة والناقصة", "Documents provided / pending")} multiline={2} defaultValue={myBid?.documentsNote ?? ""} />
                <TF name="team" label={t("الفريق والمعدات", "Team & equipment")} defaultValue={myBid?.team ?? ""} /><TF name="subcontracting" label={t("التعاقد من الباطن وتضارب المصالح", "Subcontracting & conflicts")} defaultValue={myBid?.subcontracting ?? ""} />
                <TF name="paymentTerms" label={t("شروط الدفع", "Payment terms")} defaultValue={myBid?.paymentTerms ?? ""} /><TF name="cancellationTerms" label={t("شروط الإلغاء والتعديل", "Cancellation & change terms")} defaultValue={myBid?.cancellationTerms ?? ""} />
              </div>
              <Checkbox name="declaration" label={t("أقر بصحة العرض وسريته وعدم التواصل الخارجي أو تنسيق الأسعار.", "I confirm the bid is accurate and confidential, with no off-platform contact or price coordination.")} />
              <SubmitButton>{myBid?.status === "SUBMITTED" ? t("تحديث العرض السري", "Update sealed bid") : t("تقديم عرض سري", "Submit sealed bid")}</SubmitButton>
            </ActionForm>
          )}
          {tn.status === "OPEN" && myBid?.status === "SUBMITTED" && <ActionForm action={withdrawBid} className="mt-3"><input type="hidden" name="tenderId" value={tn.id} /><ConfirmSubmit variant="ghost" size="sm" label={t("سحب العرض", "Withdraw bid")} confirmLabel={t("تأكيد السحب", "Confirm")} effect={t("يُسحب عرضك ويمكنك تقديم عرض جديد قبل الإغلاق.", "Your bid is withdrawn; you can submit again before the deadline.")} /></ActionForm>}
        </Section>
      )}

      {(tn.status === "OPEN" || myQs.length > 0) && (
        <Section title={t("أسئلة التوضيح", "Clarification questions")} subtitle={t("لا تُكشف هوية السائل لبقية الموردين. الردود المنشورة تصل لكل العارضين.", "The asker's identity is never shown to other suppliers. Published answers reach every bidder.")}>
          <div className="space-y-3">
            {myQs.map((c, n) => (
              <div key={c.id} className="rounded-xl border border-line p-3 text-sm">
                <div className="text-xs text-muted">{t("سؤال", "Question")} {n + 1} · {fmtDate(c.createdAt, l, true)}{c.published && ` · ${t("منشور", "published")}`}</div>
                <p className="mt-1">{c.question}</p>
                {c.answer ? <p className="mt-2 rounded-lg bg-gold-50 p-2"><b>{t("الرد: ", "Answer: ")}</b>{c.answer}</p> : (isEntity || isPlatform) && (
                  <ActionForm action={answerTender} className="mt-2 space-y-2"><input type="hidden" name="clarificationId" value={c.id} /><TF name="answer" label={t("الرد", "Answer")} multiline={2} required /><Checkbox name="publish" defaultChecked label={t("نشر الرد لكل العارضين", "Publish to all bidders")} /><SubmitButton size="sm">{t("إرسال الرد", "Send answer")}</SubmitButton></ActionForm>
                )}
              </div>
            ))}
          </div>
          {isSupplier && tn.status === "OPEN" && supplierEligible && <ActionForm action={askTender} className="mt-4 space-y-2" resetOnSuccess><input type="hidden" name="tenderId" value={tn.id} /><TF name="question" label={t("سؤال توضيح", "Clarification question")} multiline={2} required /><SubmitButton size="sm" variant="outline">{t("إرسال السؤال", "Send question")}</SubmitButton></ActionForm>}
        </Section>
      )}

      {isEntity && !["AWARDED", "CANCELLED", "CLOSED_NO_BIDS"].includes(tn.status) && can(user, "tender.manage") && (
        <Section title={t("إلغاء المناقصة", "Cancel the tender")}>
          <ActionForm action={cancelTender} className="space-y-2"><input type="hidden" name="tenderId" value={tn.id} /><TF name="reason" label={t("السبب", "Reason")} required /><ConfirmSubmit variant="ghost" size="sm" label={t("إلغاء", "Cancel")} confirmLabel={t("تأكيد الإلغاء", "Confirm cancellation")} effect={t("يُبلغ العارضون بالإلغاء وسببه.", "Bidders are told of the cancellation and reason.")} /></ActionForm>
        </Section>
      )}
    </div>
  );
}
