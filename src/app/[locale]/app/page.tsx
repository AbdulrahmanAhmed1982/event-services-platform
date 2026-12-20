import Link from "next/link";
import { ClipboardList, Clock, FileWarning, Wallet, Inbox, ShieldAlert, Building2, Truck, AlertTriangle, CheckCircle2, Percent, Hourglass, Scale, Headset, Link2, FilePlus2 } from "lucide-react";
import { guard } from "@/lib/page";
import { db } from "@/lib/db";
import { pick } from "@/lib/i18n";
import { requestScope } from "@/lib/requests";
import { getSettings } from "@/lib/settings";
import { verifyAuditChain } from "@/lib/audit";
import { fmtDate, daysUntil } from "@/lib/format";
import { fmtMoney } from "@/lib/money";
import { can } from "@/lib/permissions";
import { DOC_TYPES, ENTITY_STATUS, LEVELS, REQUEST_STATUS, SUPPLIER_STATUS } from "@/lib/constants";
import { ButtonLink, Card, EmptyState, Notice, PageHeader, Section, Stat, Table, Td } from "@/components/ui";
import { StatusBadge } from "@/components/app/bits";

export default async function Dashboard({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ welcome?: string; denied?: string }> }) {
  const c = await guard(params);
  const sp = await searchParams;
  const { l, t, user } = c;
  const banner = (
    <>
      {sp.denied && <div className="mb-5"><Notice tone="danger">{t("لا تملك صلاحية الوصول إلى تلك الصفحة.", "You don't have access to that page.")}</Notice></div>}
    </>
  );
  const recent = await db.serviceRequest.findMany({ where: requestScope(user), orderBy: { updatedAt: "desc" }, take: 8, include: { service: true, entity: true } });
  const recentTable = (
    <Section title={t("آخر الطلبات", "Latest requests")} actions={<ButtonLink href={`/${l}/app/${user.kind === "PLATFORM" ? "admin/" : ""}requests`} variant="outline" size="sm">{t("الكل", "All")}</ButtonLink>}>
      {recent.length === 0 ? <EmptyState icon={<ClipboardList className="size-6" />} title={t("لا طلبات بعد", "No requests yet")} /> : (
        <Table head={[t("الرقم", "No."), t("الخدمة", "Service"), t("الفعالية", "Event"), t("الحالة", "Status"), t("آخر تحديث", "Updated")]}>
          {recent.map((r) => (
            <tr key={r.id} className="hover:bg-ivory/60">
              <Td><Link href={`/${l}/app/requests/${r.id}`} className="font-medium text-ink-900 hover:text-gold-600" dir="ltr">{r.number ?? t("مسودة", "Draft")}</Link></Td>
              <Td>{pick(l, r.service, "name")}</Td><Td>{r.eventName}</Td>
              <Td><StatusBadge status={r.status} map={REQUEST_STATUS} l={l} /></Td><Td className="text-muted">{fmtDate(r.updatedAt, l)}</Td>
            </tr>
          ))}
        </Table>
      )}
    </Section>
  );

  /* ───────── Entity (S-22) ───────── */
  if (user.kind === "ENTITY") {
    const e = user.entity!;
    const where = { entityId: e.id };
    const [open, toCompare, toApprove, toReview, invoicesDue, clar] = await Promise.all([
      db.serviceRequest.count({ where: { ...where, status: { notIn: ["CLOSED", "CANCELLED", "DRAFT"] } } }),
      db.serviceRequest.count({ where: { ...where, status: "SUPPLIER_RESPONDED" } }),
      db.serviceRequest.count({ where: { ...where, status: "AWAITING_INITIAL_APPROVAL" } }),
      db.requestCheckpoint.count({ where: { request: where, status: "SUBMITTED" } }),
      db.invoice.aggregate({ where: { request: where, status: "DUE" }, _sum: { total: true }, _count: true }),
      db.clarification.count({ where: { request: where, answer: null } }),
    ]);
    return (
      <div>
        {banner}
        <PageHeader eyebrow={e.code ?? ENTITY_STATUS[e.status]?.[l]} title={t(`مرحباً، ${user.name}`, `Welcome, ${user.name}`)} description={e.legalName}
          actions={can(user, "request.create") ? <ButtonLink href={`/${l}/app/requests/new`}><FilePlus2 className="size-4" />{t("طلب خدمة جديد", "New service request")}</ButtonLink> : undefined} />
        {e.status !== "APPROVED" && <div className="mb-6"><Notice tone={e.status === "REJECTED" || e.status === "SUSPENDED" ? "danger" : "gold"} title={t(`حالة الجهة: ${ENTITY_STATUS[e.status]?.ar}`, `Organisation status: ${ENTITY_STATUS[e.status]?.en}`)}>
          {e.statusReason ?? t("يراجع فريق المنصة بيانات جهتك. يمكنك تصفح الدليل وحفظ طلبات كمسودات، ويُفعّل الإرسال بعد الاعتماد وإصدار رمز الجهة.", "The platform team is reviewing your organisation. You can browse and save drafts; submitting is enabled after approval and issue of your organisation code.")}
        </Notice></div>}
        {sp.welcome && <div className="mb-6"><Notice tone="success">{t("تم إنشاء حسابك بنجاح.", "Your account was created.")}</Notice></div>}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Stat label={t("طلبات مفتوحة", "Open requests")} value={open} icon={<ClipboardList className="size-5" />} />
          <Stat label={t("عروض بانتظار المقارنة", "Offers to compare")} value={toCompare + toApprove} hint={toApprove ? t(`${toApprove} بانتظار موافقة مبدئية`, `${toApprove} awaiting initial approval`) : undefined} icon={<Scale className="size-5" />} />
          <Stat label={t("مخرجات بانتظار مراجعتك", "Deliverables to review")} value={toReview} hint={clar ? t(`${clar} استفسار بانتظار ردك`, `${clar} question(s) awaiting you`) : undefined} icon={<Clock className="size-5" />} />
          <Stat label={t("فواتير مستحقة", "Invoices due")} value={fmtMoney(invoicesDue._sum.total ?? 0, l)} hint={t(`${invoicesDue._count} فاتورة`, `${invoicesDue._count} invoice(s)`)} icon={<Wallet className="size-5" />} />
        </div>
        <div className="mt-6">{recentTable}</div>
      </div>
    );
  }

  /* ───────── Supplier (S-08) ───────── */
  if (user.kind === "SUPPLIER") {
    const s = user.supplier!;
    const [pending, active, toFix, docs, payouts, bank] = await Promise.all([
      db.offer.findMany({ where: { supplierId: s.id, status: "INVITED", request: { status: { in: ["SENT_TO_SUPPLIER", "SUPPLIER_RESPONDED"] } } }, include: { request: { include: { service: true } } }, orderBy: { createdAt: "asc" } }),
      db.serviceRequest.count({ where: { supplierId: s.id, status: "IN_PROGRESS" } }),
      db.requestCheckpoint.count({ where: { request: { supplierId: s.id }, status: "CHANGES_REQUESTED" } }),
      db.document.findMany({ where: { supplierId: s.id, OR: [{ status: { in: ["EXPIRING", "EXPIRED", "REJECTED"] } }, { expiryDate: { lte: new Date(Date.now() + 60 * 86_400_000) } }] } }),
      db.payout.aggregate({ where: { supplierId: s.id, status: { in: ["DUE", "PENDING_VERIFICATION"] } }, _sum: { net: true } }),
      db.supplierBankAccount.findFirst({ where: { supplierId: s.id, status: "ACTIVE" } }),
    ]);
    return (
      <div>
        {banner}
        <PageHeader eyebrow={s.code ?? SUPPLIER_STATUS[s.status]?.[l]} title={t(`مرحباً، ${user.name}`, `Welcome, ${user.name}`)} description={`${s.tradeName ?? s.legalName}${s.level !== "NONE" ? ` · ${LEVELS[s.level][l]}` : ""}`} />
        {s.status !== "APPROVED" && <div className="mb-6"><Notice tone={["SUSPENDED", "REJECTED", "EXCLUDED"].includes(s.status) ? "danger" : "gold"} title={t(`حالة المنشأة: ${SUPPLIER_STATUS[s.status]?.ar}`, `Company status: ${SUPPLIER_STATUS[s.status]?.en}`)}>
          {s.statusReason ?? t("لا تظهر للجهات ولا تستقبل طلبات قبل الاعتماد. أكمل الوثائق وملف المنشأة والخدمات لتسريع المراجعة.", "You're not visible to organisations and receive no requests before approval. Complete documents, profile and services to speed up review.")}
          {s.suspendedAuto && t(" (إيقاف تلقائي بسبب انتهاء وثيقة أساسية — جدد الوثيقة لرفعه بعد التحقق.)", " (Automatic suspension due to an expired essential document — renew it to lift after verification.)")}
        </Notice></div>}
        {sp.welcome && <div className="mb-6"><Notice tone="success">{t("استلمنا طلب انضمامك. سنبلغك بنتيجة المراجعة.", "We received your application and will notify you of the review outcome.")}</Notice></div>}
        {!bank && s.status === "APPROVED" && <div className="mb-6"><Notice tone="warning">{t("لا يوجد حساب بنكي مفعل؛ ستبقى المستحقات قيد التحقق حتى تفعيله.", "No active bank account; payouts remain pending until one is activated.")} <Link href={`/${l}/app/bank`} className="underline">{t("إضافة حساب", "Add account")}</Link></Notice></div>}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Stat label={t("طلبات بانتظار ردك", "Requests awaiting you")} value={pending.length} icon={<Inbox className="size-5" />} />
          <Stat label={t("طلبات قيد التنفيذ", "In progress")} value={active} hint={toFix ? t(`${toFix} تعديل مطلوب`, `${toFix} change request(s)`) : undefined} icon={<Hourglass className="size-5" />} />
          <Stat label={t("وثائق تحتاج انتباهاً", "Documents needing attention")} value={docs.length} icon={<FileWarning className="size-5" />} />
          <Stat label={t("مستحقات قادمة (صافي)", "Upcoming payouts (net)")} value={fmtMoney(payouts._sum.net ?? 0, l)} icon={<Wallet className="size-5" />} />
        </div>
        {pending.length > 0 && (
          <Section className="mt-6" title={t("بانتظار ردك قبل انتهاء المهلة", "Awaiting your response before the deadline")}>
            <ul className="divide-y divide-line">
              {pending.map((o) => (
                <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div><Link href={`/${l}/app/requests/${o.requestId}`} className="font-medium hover:text-gold-600">{o.request.number} · {pick(l, o.request.service, "name")}</Link><div className="text-xs text-muted">{o.request.eventName}</div></div>
                  {o.request.responseDueAt && <span className={`text-xs ${daysUntil(o.request.responseDueAt) <= 1 ? "text-danger" : "text-muted"}`}>{t("المهلة: ", "Due: ")}{fmtDate(o.request.responseDueAt, l, true)}</span>}
                </li>
              ))}
            </ul>
          </Section>
        )}
        {docs.length > 0 && (
          <Section className="mt-6" title={t("تنبيهات الوثائق", "Document alerts")} actions={<ButtonLink href={`/${l}/app/documents`} size="sm" variant="outline">{t("إدارة الوثائق", "Manage documents")}</ButtonLink>}>
            <ul className="space-y-2 text-sm">{docs.map((d) => <li key={d.id} className="flex justify-between gap-3"><span>{DOC_TYPES[d.docType]?.[l]} {d.essential && <span className="text-xs text-gold-700">({t("أساسية", "essential")})</span>}</span><span className="text-muted">{d.expiryDate ? `${fmtDate(d.expiryDate, l)} (${daysUntil(d.expiryDate)} ${t("يوم", "days")})` : d.status}</span></li>)}</ul>
          </Section>
        )}
        <div className="mt-6">{recentTable}</div>
      </div>
    );
  }

  /* ───────── Platform (S-35) ───────── */
  const settings = await getSettings();
  const [byStatus, auditQ, ownerQ, supReview, entPending, cases, safety, objections, payPending, payoutsDue, expiring, cards, missing, searches, proposals, chain, flagged] = await Promise.all([
    db.serviceRequest.groupBy({ by: ["status"], _count: true }),
    db.serviceRequest.count({ where: { status: "SUBMITTED" } }),
    db.serviceRequest.count({ where: { status: "PENDING_OWNER_APPROVAL" } }),
    db.supplier.count({ where: { status: { in: ["UNDER_REVIEW", "INCOMPLETE_DOCS"] } } }),
    db.entity.count({ where: { status: "PENDING" } }),
    db.customerCase.count({ where: { status: { not: "RESOLVED" } } }),
    db.customerCase.count({ where: { status: { not: "RESOLVED" }, priority: "SAFETY" } }),
    db.objection.count({ where: { status: "OPEN" } }),
    db.payment.count({ where: { status: "PENDING" } }),
    db.payout.aggregate({ where: { status: "DUE" }, _sum: { net: true }, _count: true }),
    db.document.count({ where: { supplierId: { not: null }, expiryDate: { lte: new Date(Date.now() + 30 * 86_400_000) }, status: { not: "EXPIRED" } } }),
    db.serviceCard.groupBy({ by: ["status"], _count: true }),
    db.missingServiceRequest.count({ where: { status: { in: ["RECEIVED", "UNDER_AUDIT"] } } }),
    db.supplierSearchCase.count({ where: { status: { notIn: ["AVAILABLE", "UNAVAILABLE"] } } }),
    db.serviceProposal.count({ where: { status: { in: ["SUBMITTED", "UNDER_AUDIT"] } } }),
    can(user, "admin.auditLog") ? verifyAuditChain(2000) : Promise.resolve(null),
    db.message.count({ where: { flagged: true } }),
  ]);
  const st = (k: string) => byStatus.find((x) => x.status === k)?._count ?? 0;
  const cardCount = (k: string) => cards.find((x) => x.status === k)?._count ?? 0;
  const tiles: [string, number | string, React.ReactNode, string, boolean?][] = [
    [t("طلبات بانتظار التدقيق", "Requests awaiting audit"), auditQ, <ClipboardList key="a" className="size-5" />, "/app/admin/requests?status=SUBMITTED"],
    [t("طلبات حساسة بانتظار اعتمادك", "Sensitive requests awaiting you"), ownerQ, <ShieldAlert key="b" className="size-5" />, "/app/admin/requests?status=PENDING_OWNER_APPROVAL", ownerQ > 0],
    [t("موردون قيد المراجعة", "Suppliers under review"), supReview, <Truck key="c" className="size-5" />, "/app/admin/suppliers?status=UNDER_REVIEW"],
    [t("جهات بانتظار الاعتماد", "Entities awaiting approval"), entPending, <Building2 key="d" className="size-5" />, "/app/admin/entities?status=PENDING"],
    [t("بلاغات مفتوحة", "Open cases"), cases, <Headset key="e" className="size-5" />, "/app/admin/care", safety > 0],
    [t("اعتراضات مفتوحة", "Open objections"), objections, <AlertTriangle key="f" className="size-5" />, "/app/admin/finance?tab=objections", objections > 0],
    [t("دفعات بانتظار التأكيد", "Payments awaiting confirmation"), payPending, <Wallet key="g" className="size-5" />, "/app/admin/finance"],
    [t("مستحقات موردين جاهزة للتحويل", "Payouts ready to transfer"), fmtMoney(payoutsDue._sum.net ?? 0, l), <Wallet key="h" className="size-5" />, "/app/admin/finance?tab=payouts"],
    [t("وثائق موردين تنتهي خلال 30 يوماً", "Supplier documents expiring in 30 days"), expiring, <FileWarning key="i" className="size-5" />, "/app/admin/suppliers?docs=expiring"],
    [t("خدمات غير موجودة جديدة", "New missing-service requests"), missing, <Inbox key="j" className="size-5" />, "/app/admin/missing"],
    [t("حالات بحث عن موردين", "Open supplier searches"), searches, <Link2 key="k" className="size-5" />, "/app/admin/search"],
    [t("رسائل مُعلّمة (تواصل خارجي)", "Flagged messages (external contact)"), flagged, <ShieldAlert key="l" className="size-5" />, "/app/admin/chat?flagged=1", flagged > 0],
  ];
  return (
    <div>
      {banner}
      <PageHeader eyebrow={t("لوحة مالك المنصة", "Owner dashboard")} title={t("نظرة تشغيلية", "Operational overview")} description={t("كل ما ينتظر قراراً أو متابعة، مرتباً حسب الأهمية.", "Everything awaiting a decision or follow-up.")} />
      {!settings.fee.approved && <div className="mb-4"><Notice tone="danger" icon={<Percent className="size-4" />} title={t("رسم المنصة غير معتمد", "Platform fee not approved")}>{t("لا يمكن لأي جهة إعطاء موافقة مبدئية على عرض قبل اعتماد الرسم. ", "No organisation can give initial approval on an offer until the fee is approved. ")}<Link href={`/${l}/app/admin/settings`} className="underline">{t("اعتمد الرسم من الإعدادات", "Approve it in settings")}</Link></Notice></div>}
      {chain && !chain.ok && <div className="mb-4"><Notice tone="danger" title={t("تحذير: سلسلة سجل التدقيق مكسورة", "Warning: audit-log chain broken")}>{t(`عند السجل رقم ${chain.brokenAt}. راجع سجل التدقيق.`, `At entry #${chain.brokenAt}. Review the audit log.`)}</Notice></div>}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {tiles.map(([label, value, icon, href, alert]) => (
          <Link key={href + label} href={`/${l}${href}`} className={`block rounded-2xl transition hover:-translate-y-0.5 ${alert ? "ring-2 ring-danger/40" : ""}`}><Stat label={label} value={value} icon={icon} /></Link>
        ))}
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Section title={t("الطلبات حسب الحالة", "Requests by status")}>
          <ul className="grid gap-2 sm:grid-cols-2">
            {Object.keys(REQUEST_STATUS).map((k) => <li key={k} className="flex items-center justify-between rounded-lg bg-ivory px-3 py-2 text-sm"><StatusBadge status={k} map={REQUEST_STATUS} l={l} /><span className="font-display text-lg tabular-nums">{st(k)}</span></li>)}
          </ul>
        </Section>
        <Section title={t("جاهزية الدليل", "Catalogue readiness")} actions={<ButtonLink href={`/${l}/app/admin/catalog`} size="sm" variant="outline">{t("إدارة الدليل", "Manage")}</ButtonLink>}>
          <ul className="space-y-2 text-sm">
            <li className="flex justify-between"><span>{t("مفتوحة للطلب", "Open for requests")}</span><b>{cardCount("OPEN")}</b></li>
            <li className="flex justify-between"><span>{t("معتمدة مغلقة", "Approved — closed")}</span><b>{cardCount("APPROVED_CLOSED")}</b></li>
            <li className="flex justify-between"><span>{t("قيد الاستكمال", "Incomplete")}</span><b>{cardCount("INCOMPLETE")}</b></li>
            <li className="flex justify-between"><span>{t("مسودة", "Draft")}</span><b>{cardCount("DRAFT")}</b></li>
            <li className="flex justify-between"><span>{t("مقترحات خدمات بانتظار التدقيق", "Proposals awaiting review")}</span><b>{proposals}</b></li>
          </ul>
          {chain && <div className="mt-4 flex items-center gap-2 text-xs text-success"><CheckCircle2 className="size-4" />{chain.ok ? t(`سلسلة سجل التدقيق سليمة (${chain.checked} سجل)`, `Audit chain intact (${chain.checked} entries)`) : ""}</div>}
        </Section>
      </div>
      <div className="mt-6">{recentTable}</div>
    </div>
  );
}
