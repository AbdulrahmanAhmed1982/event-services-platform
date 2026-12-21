import Link from "next/link";
import { notFound } from "next/navigation";
import { FileText } from "lucide-react";
import { guard } from "@/lib/page";
import { db } from "@/lib/db";
import { can } from "@/lib/permissions";
import { fmtDate, daysUntil } from "@/lib/format";
import { fmtMoney } from "@/lib/money";
import { BANK_STATUS, DOC_STATUS, DOC_TYPES, EMIRATES, EVENT_SIZES, LEVELS, OFFER_STATUS, PRICE_UNITS, SUPPLIER_STATUS, REQUEST_STATUS, optionsOf, statusLabel } from "@/lib/constants";
import { ActionForm, ConfirmSubmit, SubmitButton } from "@/components/forms";
import { Badge, Checkbox, KV, Notice, PageHeader, Section, SF, TF, Table, Td } from "@/components/ui";
import { StatusBadge } from "@/components/app/bits";
import { decidePricing, decideSupplier, decideSupplierService, reviewDocument } from "@/server/admin-actions";

export default async function AdminSupplier({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { l, t, user } = await guard(params, { kind: "PLATFORM", perm: "admin.suppliersReview" });
  const { id } = await params;
  const s = await db.supplier.findUnique({
    where: { id },
    include: {
      users: { select: { id: true, name: true, email: true, roles: true, status: true, lastLoginAt: true } },
      documents: { orderBy: { createdAt: "desc" } },
      services: { include: { service: true, pricing: { orderBy: { createdAt: "desc" } } }, orderBy: { createdAt: "desc" } },
      bankAccounts: { orderBy: { createdAt: "desc" } },
      offers: { take: 10, orderBy: { createdAt: "desc" }, include: { request: { select: { id: true, number: true, status: true } } } },
      acceptances: { include: { agreement: true }, orderBy: { acceptedAt: "desc" }, take: 3 },
    },
  });
  if (!s) notFound();
  const owner = user.roles.includes("OWNER");
  const canLinks = can(user, "admin.suppliers");
  const em = (k: string) => EMIRATES[k as keyof typeof EMIRATES]?.[l] ?? k;
  const essentialOk = s.documents.filter((d) => d.essential).length > 0 && s.documents.filter((d) => d.essential).every((d) => d.status === "VALID" || d.status === "EXPIRING");
  return (
    <div className="max-w-6xl space-y-6">
      <PageHeader eyebrow={<Link href={`/${l}/app/admin/suppliers`} className="hover:text-gold-600">{t("الموردون", "Suppliers")}</Link>} title={s.tradeName ?? s.legalName}
        description={<span className="flex flex-wrap items-center gap-2"><StatusBadge status={s.status} map={SUPPLIER_STATUS} l={l} />{s.code && <Badge tone="gold" dot={false}><span dir="ltr">{s.code}</span></Badge>}{s.level !== "NONE" && <Badge tone="gold">{LEVELS[s.level][l]}</Badge>}{s.suspendedAuto && <Badge tone="danger">{t("إيقاف آلي بسبب وثيقة", "Auto-suspended (document)")}</Badge>}</span>} />
      {s.statusReason && <Notice tone="warning" title={t("سبب الحالة", "Status reason")}>{s.statusReason}</Notice>}

      <div className="grid gap-6 lg:grid-cols-3">
        <Section title={t("بيانات المنشأة", "Company details")} className="lg:col-span-2">
          <KV items={[
            [t("الاسم القانوني", "Legal name"), s.legalName], [t("الاسم التجاري", "Trade name"), `${s.tradeName ?? "—"}${s.tradeNameEn ? ` / ${s.tradeNameEn}` : ""}`],
            [t("الإمارة / المدينة", "Emirate / city"), `${em(s.emirate)}${s.city ? ` — ${s.city}` : ""}`], [t("نطاق التغطية", "Coverage"), s.coverage.map(em).join("، ") || "—"],
            [t("أحجام الفعاليات", "Event sizes"), s.eventSizes.map((x) => EVENT_SIZES[x as keyof typeof EVENT_SIZES]?.[l] ?? x).join("، ") || "—"], [t("حجم الفريق", "Team size"), s.teamSize ?? "—"],
            [t("أقل مهلة (يوم)", "Min lead (days)"), s.minLeadDays ?? "—"], [t("الطاقة المتزامنة", "Concurrent capacity"), s.maxConcurrent ?? "—"],
            [t("التواصل", "Contact"), <span key="c" dir="ltr">{s.contactEmail ?? "—"} · {s.contactPhone ?? "—"}</span>], [t("الطوارئ", "Emergency"), s.emergencyContact ?? "—"],
            [t("الإمكانات", "Capabilities"), s.capabilities ?? "—"], [t("ما لا يقدمه", "Not offered"), s.notOffered ?? "—"],
            [t("أعمال سابقة", "Past work"), s.pastWork ?? "—"], [t("إفصاح تعارض المصالح", "Conflict disclosure"), s.conflictDisclosure ?? "—"],
            [t("تاريخ التقديم", "Submitted"), fmtDate(s.submittedAt ?? s.createdAt, l)], [t("آخر تحقق", "Last verified"), fmtDate(s.lastVerifiedAt, l)],
          ]} />
        </Section>
        <Section title={t("قرار المنصة", "Platform decision")} subtitle={owner ? t("الاعتماد والإيقاف والاستبعاد والمستوى من صلاحية المالك.", "Approval, suspension, exclusion and level are owner decisions.") : t("يمكنك طلب استكمال المستندات؛ القرارات الأخرى للمالك.", "You can request missing documents; other decisions are the owner's.")}>
          {!essentialOk && <Notice tone="warning">{t("لا يمكن الاعتماد قبل التحقق من الوثائق الأساسية (الرخصة التجارية).", "Approval requires verified essential documents (trade licence).")}</Notice>}
          <ActionForm action={decideSupplier} className="mt-3 space-y-3">
            <input type="hidden" name="supplierId" value={s.id} />
            <TF name="reason" label={t("السبب / الملاحظة", "Reason / note")} multiline={3} />
            <div className="flex flex-wrap gap-2">
              {owner && s.status !== "APPROVED" && <SubmitButton name="decision" value={["SUSPENDED", "EXCLUDED"].includes(s.status) ? "REACTIVATE" : "APPROVE"} size="sm">{["SUSPENDED", "EXCLUDED"].includes(s.status) ? t("إعادة التفعيل", "Reactivate") : t("اعتماد وإصدار الرمز", "Approve & issue code")}</SubmitButton>}
              <SubmitButton name="decision" value="INCOMPLETE_DOCS" variant="outline" size="sm">{t("طلب استكمال مستندات", "Request documents")}</SubmitButton>
              {owner && s.status === "APPROVED" && <ConfirmSubmit name="decision" value="SUSPEND" variant="outline" size="sm" label={t("إيقاف", "Suspend")} confirmLabel={t("تأكيد الإيقاف", "Confirm suspension")} effect={t("لن يظهر المورد ولن يستقبل طلبات، وتُسحب الدعوات المعلقة. الطلبات الجارية تستمر.", "The supplier disappears and receives no requests; pending invitations are withdrawn. Running requests continue.")} />}
              {owner && <ConfirmSubmit name="decision" value="EXCLUDE" variant="ghost" size="sm" label={t("استبعاد", "Exclude")} confirmLabel={t("تأكيد الاستبعاد", "Confirm exclusion")} effect={t("استبعاد دائم من المنصة مع حفظ السجل.", "Permanent exclusion with the record kept.")} />}
              {owner && ["UNDER_REVIEW", "INCOMPLETE_DOCS"].includes(s.status) && <SubmitButton name="decision" value="REJECT" variant="ghost" size="sm">{t("رفض التسجيل", "Reject registration")}</SubmitButton>}
            </div>
          </ActionForm>
          {owner && s.status === "APPROVED" && (
            <ActionForm action={decideSupplier} className="mt-5 flex items-end gap-2 border-t border-line pt-4">
              <input type="hidden" name="supplierId" value={s.id} /><input type="hidden" name="decision" value="LEVEL" />
              <SF name="level" label={t("مستوى المورد", "Supplier level")} defaultValue={s.level} options={optionsOf(LEVELS, l).map((o) => o.value === "NONE" ? { ...o, label: t("بدون", "None") } : o)} className="flex-1" />
              <SubmitButton size="sm" variant="ink">{t("حفظ", "Save")}</SubmitButton>
            </ActionForm>
          )}
        </Section>
      </div>

      <Section title={t("الوثائق", "Documents")} subtitle={t("الوثيقة الأساسية المنتهية توقف المورد آلياً حتى التجديد.", "An expired essential document auto-suspends the supplier until renewal.")}>
        <Table head={[t("النوع", "Type"), t("الرقم / الجهة", "No. / issuer"), t("الانتهاء", "Expiry"), t("الحالة", "Status"), t("الملف", "File"), t("المراجعة", "Review")]} empty={t("لا وثائق", "No documents")}>
          {s.documents.map((d) => (
            <tr key={d.id}>
              <Td>{DOC_TYPES[d.docType as keyof typeof DOC_TYPES]?.[l] ?? d.docType}{d.essential && <Badge tone="gold" className="ms-1">{t("أساسية", "Essential")}</Badge>}{d.title && <div className="text-xs text-muted">{d.title}</div>}</Td>
              <Td dir="ltr" className="text-xs">{d.number ?? "—"}<div>{d.issuer ?? ""}</div></Td>
              <Td>{fmtDate(d.expiryDate, l)}{d.expiryDate && <div className={daysUntil(d.expiryDate) < 30 ? "text-xs text-danger" : "text-xs text-muted"}>{daysUntil(d.expiryDate)} {t("يوم", "days")}</div>}</Td>
              <Td><StatusBadge status={d.status} map={DOC_STATUS} l={l} />{d.reviewNote && <div className="text-xs text-muted">{d.reviewNote}</div>}</Td>
              <Td><a href={`/api/files/${d.fileId}`} className="inline-flex items-center gap-1 text-gold-700 underline" target="_blank"><FileText className="size-3.5" />{t("فتح", "Open")}</a></Td>
              <Td className="min-w-64">
                <ActionForm action={reviewDocument} className="space-y-2">
                  <input type="hidden" name="documentId" value={d.id} />
                  <Checkbox name="essential" defaultChecked={d.essential} label={t("وثيقة أساسية", "Essential document")} />
                  <TF name="note" label={t("ملاحظة", "Note")} defaultValue={d.reviewNote ?? ""} className="text-xs" />
                  <div className="flex gap-2"><SubmitButton name="decision" value="VALID" size="sm">{t("اعتماد", "Accept")}</SubmitButton><SubmitButton name="decision" value="REJECTED" size="sm" variant="outline">{t("رفض", "Reject")}</SubmitButton></div>
                </ActionForm>
              </Td>
            </tr>
          ))}
        </Table>
      </Section>

      <Section title={t("الخدمات والتسعير", "Services & pricing")} subtitle={t("لا يظهر المورد لخدمة إلا بعد اعتماد ربطه بها. لا يظهر سعر إلا بعد اعتماده.", "A supplier only appears for a service after the link is approved. No price shows until approved.")}>
        {!canLinks && <Notice tone="neutral">{t("اعتماد الخدمات والتسعير من صلاحية المالك.", "Approving services and pricing is the owner's decision.")}</Notice>}
        <div className="space-y-4">
          {s.services.length === 0 && <p className="text-sm text-muted">{t("لم يختر المورد خدمات بعد.", "The supplier hasn't chosen services yet.")}</p>}
          {s.services.map((ss) => (
            <div key={ss.id} className="rounded-xl border border-line p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div><Link href={`/${l}/services/${ss.service.slug}`} className="font-medium hover:text-gold-600">{l === "ar" ? ss.service.nameAr : ss.service.nameEn}</Link> <StatusBadge status={ss.status} map={{ PENDING: { ar: "بانتظار الاعتماد", en: "Pending" }, APPROVED: { ar: "معتمدة", en: "Approved" }, SUSPENDED: { ar: "موقوفة", en: "Suspended" }, REJECTED: { ar: "مرفوضة", en: "Rejected" } }} l={l} />{ss.share && <div className="text-xs text-muted">{ss.share}</div>}</div>
                {canLinks && (
                  <ActionForm action={decideSupplierService} className="flex flex-wrap gap-2">
                    <input type="hidden" name="linkId" value={ss.id} />
                    {ss.status !== "APPROVED" && <SubmitButton name="decision" value="APPROVED" size="sm">{t("اعتماد الخدمة", "Approve service")}</SubmitButton>}
                    {ss.status === "APPROVED" && <SubmitButton name="decision" value="SUSPENDED" size="sm" variant="outline">{t("إيقاف", "Suspend")}</SubmitButton>}
                    {ss.status === "PENDING" && <SubmitButton name="decision" value="REJECTED" size="sm" variant="ghost">{t("رفض", "Reject")}</SubmitButton>}
                  </ActionForm>
                )}
              </div>
              {ss.pricing.length > 0 && (
                <div className="mt-3"><Table head={[t("الوحدة", "Unit"), t("السعر", "Price"), t("الحد الأدنى", "Minimum"), t("يشمل", "Includes"), t("صالح حتى", "Valid until"), t("الحالة", "Status"), ""]}>
                  {ss.pricing.map((p) => (
                    <tr key={p.id}><Td>{PRICE_UNITS[p.unit as keyof typeof PRICE_UNITS]?.[l] ?? p.unit}</Td><Td>{fmtMoney(p.price, l)} {p.vatIncluded ? t("شامل الضريبة", "incl. VAT") : t("غير شامل الضريبة", "excl. VAT")}</Td><Td>{p.minCharge ? fmtMoney(p.minCharge, l) : "—"}</Td><Td className="text-xs">{p.includes ?? "—"}</Td><Td>{fmtDate(p.validUntil, l)}</Td>
                      <Td><Badge tone={p.status === "APPROVED" ? "success" : p.status === "REJECTED" ? "danger" : "neutral"}>{statusLabel(p.status, l)}</Badge></Td>
                      <Td>{canLinks && ["PROPOSED", "PENDING"].includes(p.status) && <ActionForm action={decidePricing} className="flex gap-1"><input type="hidden" name="pricingId" value={p.id} /><SubmitButton name="decision" value="APPROVED" size="sm">{t("اعتماد", "Approve")}</SubmitButton><SubmitButton name="decision" value="REJECTED" size="sm" variant="ghost">{t("رفض", "Reject")}</SubmitButton></ActionForm>}</Td></tr>
                  ))}
                </Table></div>
              )}
            </div>
          ))}
        </div>
      </Section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title={t("الحسابات البنكية", "Bank accounts")} subtitle={t("يراجعها فريق المالية في صفحة المالية.", "Reviewed by finance on the finance page.")}>
          {s.bankAccounts.length === 0 ? <p className="text-sm text-muted">{t("لا حساب مسجل.", "No account registered.")}</p> : s.bankAccounts.map((b) => (
            <div key={b.id} className="flex items-center justify-between border-b border-line py-2 text-sm last:border-0"><span dir="ltr">{b.bankName} ****{b.ibanLast4}</span><StatusBadge status={b.status} map={BANK_STATUS} l={l} /></div>
          ))}
          {can(user, "admin.finance") && <Link href={`/${l}/app/admin/finance?tab=bank`} className="mt-2 inline-block text-xs text-gold-700 underline">{t("فتح مراجعة الحسابات", "Open account review")}</Link>}
        </Section>
        <Section title={t("مستخدمو المورد", "Supplier users")}>
          {s.users.map((u) => <div key={u.id} className="flex items-center justify-between border-b border-line py-2 text-sm last:border-0"><span>{u.name}<span className="block text-xs text-muted" dir="ltr">{u.email}</span></span><span className="text-xs text-muted">{u.roles.join(", ")} · {statusLabel(u.status, l)}</span></div>)}
          <div className="mt-3 text-xs text-muted">{s.acceptances[0] ? t(`قبِل الاتفاقية ${s.acceptances[0].agreement.version} في ${fmtDate(s.acceptances[0].acceptedAt, l)}`, `Accepted agreement ${s.acceptances[0].agreement.version} on ${fmtDate(s.acceptances[0].acceptedAt, l)}`) : t("لم يقبل الاتفاقية بعد", "Has not accepted the agreement yet")}</div>
        </Section>
      </div>

      {s.offers.length > 0 && <Section title={t("آخر الطلبات", "Recent requests")}>
        <Table head={[t("الطلب", "Request"), t("حالة الطلب", "Request status"), t("حالة الدعوة", "Invitation")]}>
          {s.offers.map((o) => <tr key={o.id}><Td><Link href={`/${l}/app/requests/${o.request.id}`} dir="ltr" className="hover:text-gold-600">{o.request.number}</Link></Td><Td><StatusBadge status={o.request.status} map={REQUEST_STATUS} l={l} /></Td><Td>{OFFER_STATUS[o.status]?.[l] ?? o.status}</Td></tr>)}
        </Table>
      </Section>}
    </div>
  );
}
