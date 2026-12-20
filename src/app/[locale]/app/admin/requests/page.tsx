import Link from "next/link";
import { ClipboardCheck, ShieldAlert } from "lucide-react";
import { guard } from "@/lib/page";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { EMIRATES, REQUEST_STATUS } from "@/lib/constants";
import { Badge, EmptyState, PageHeader, Section, Table, Td, Tabs } from "@/components/ui";
import { StatusBadge } from "@/components/app/bits";

const QUEUES = {
  audit: { ar: "بانتظار التدقيق", en: "Awaiting audit", statuses: ["SUBMITTED"] },
  owner: { ar: "بانتظار اعتماد المالك", en: "Awaiting owner", statuses: ["PENDING_OWNER_APPROVAL"] },
  nosupplier: { ar: "لا مورد", en: "No supplier", statuses: ["NO_SUPPLIER"] },
  completion: { ar: "عند الجهة للاستكمال", en: "With entity to complete", statuses: ["NEEDS_COMPLETION"] },
  waiting: { ar: "بانتظار المورد", en: "Waiting on supplier", statuses: ["SENT_TO_SUPPLIER"] },
  active: { ar: "قيد التنفيذ", en: "In progress", statuses: ["SUPPLIER_RESPONDED", "AWAITING_INITIAL_APPROVAL", "IN_PROGRESS", "FINAL_APPROVED"] },
} as const;

export default async function AuditQueue({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ q?: string }> }) {
  const { l, t } = await guard(params, { kind: "PLATFORM", perm: "admin.audit" });
  const q = ((await searchParams).q ?? "audit") as keyof typeof QUEUES;
  const queue = QUEUES[q] ?? QUEUES.audit;
  const [rows, counts, overdue] = await Promise.all([
    db.serviceRequest.findMany({ where: { status: { in: [...queue.statuses] } }, orderBy: { submittedAt: "asc" }, take: 100, include: { entity: { select: { legalName: true } }, service: { select: { nameAr: true, nameEn: true } }, offers: { select: { status: true, responseType: true } } } }),
    db.serviceRequest.groupBy({ by: ["status"], _count: true }),
    db.serviceRequest.count({ where: { status: "SENT_TO_SUPPLIER", responseDueAt: { lt: new Date() } } }),
  ]);
  const c = Object.fromEntries(counts.map((x) => [x.status, x._count]));
  const base = `/${l}/app/admin/requests`;
  return (
    <div className="max-w-6xl">
      <PageHeader title={t("تدقيق الطلبات", "Request audit")} description={t("الأقدم أولاً. افتح الطلب للتدقيق واختيار الموردين المؤهلين أو فتح حالة بحث.", "Oldest first. Open a request to audit it, choose eligible suppliers or open a search case.")} />
      {overdue > 0 && <div className="mb-4 text-sm text-danger">{t(`${overdue} طلب تجاوز مهلة رد المورد.`, `${overdue} request(s) past the supplier response deadline.`)}</div>}
      <Tabs active={q in QUEUES ? q : "audit"} items={Object.entries(QUEUES).map(([k, v]) => ({ key: k, href: `${base}?q=${k}`, label: v[l], count: v.statuses.reduce((a, s) => a + (c[s] ?? 0), 0) }))} />
      <Section>
        {rows.length === 0 ? <EmptyState icon={<ClipboardCheck className="size-6" />} title={t("الطابور فارغ", "Queue is empty")} /> : (
          <Table head={[t("الطلب", "Request"), t("الجهة", "Entity"), t("الخدمة", "Service"), t("الفعالية", "Event"), t("الحالة", "Status"), t("الردود", "Responses"), t("التقديم", "Submitted")]}>
            {rows.map((r) => {
              const responded = r.offers.filter((o) => o.responseType !== "PENDING").length;
              const late = r.status === "SENT_TO_SUPPLIER" && r.responseDueAt && r.responseDueAt < new Date();
              return (
                <tr key={r.id}>
                  <Td><Link href={`/${l}/app/requests/${r.id}`} className="font-medium hover:text-gold-600" dir="ltr">{r.number}</Link>{r.sensitive && <Badge tone="warning" className="ms-1"><ShieldAlert className="size-3" />{t("حساس", "Sensitive")}</Badge>}</Td>
                  <Td>{r.entity.legalName}</Td><Td>{l === "ar" ? r.service.nameAr : r.service.nameEn}</Td>
                  <Td>{r.eventName}<div className="text-xs text-muted">{EMIRATES[r.emirate as keyof typeof EMIRATES]?.[l]} · {fmtDate(r.eventDate, l)}{r.audienceSize ? ` · ${r.audienceSize}` : ""}</div></Td>
                  <Td><StatusBadge status={r.status} map={REQUEST_STATUS} l={l} />{late && <div className="text-xs text-danger">{t("تجاوز المهلة", "Past deadline")}</div>}</Td>
                  <Td>{r.offers.length ? `${responded}/${r.offers.length}` : "—"}</Td><Td>{fmtDate(r.submittedAt, l, true)}</Td>
                </tr>
              );
            })}
          </Table>
        )}
      </Section>
    </div>
  );
}
