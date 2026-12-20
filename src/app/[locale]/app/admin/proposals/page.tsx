import Link from "next/link";
import { Lightbulb } from "lucide-react";
import { guard } from "@/lib/page";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { KINDS, PROPOSAL_STATUS } from "@/lib/constants";
import { EmptyState, PageHeader, Section, Table, Td, Tabs } from "@/components/ui";
import { StatusBadge } from "@/components/app/bits";

export default async function Proposals({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ done?: string }> }) {
  const { l, t } = await guard(params, { kind: "PLATFORM", perm: "admin.catalogEdit" });
  const done = !!(await searchParams).done;
  const rows = await db.serviceProposal.findMany({ where: { status: done ? { in: ["APPROVED", "MERGED", "REJECTED"] } : { in: ["SUBMITTED", "UNDER_AUDIT", "INCOMPLETE", "PENDING_AGREEMENT"] } }, orderBy: { createdAt: "asc" }, include: { supplier: { select: { legalName: true, tradeName: true } } } });
  const base = `/${l}/app/admin/proposals`;
  return (
    <div className="max-w-6xl">
      <PageHeader title={t("مقترحات الخدمات من الموردين", "Service proposals from suppliers")} />
      <Tabs active={done ? "done" : "open"} items={[{ key: "open", href: base, label: t("قيد المعالجة", "In progress") }, { key: "done", href: `${base}?done=1`, label: t("محسومة", "Decided") }]} />
      <Section>
        {rows.length === 0 ? <EmptyState icon={<Lightbulb className="size-6" />} title={t("لا مقترحات", "No proposals")} /> : (
          <Table head={[t("المرجع", "Ref"), t("الخدمة المقترحة", "Proposed service"), t("النوع", "Kind"), t("المورد", "Supplier"), t("التاريخ", "Date"), t("الحالة", "Status")]}>
            {rows.map((p) => <tr key={p.id}><Td><Link href={`${base}/${p.id}`} dir="ltr" className="font-medium hover:text-gold-600">{p.ref}</Link></Td><Td>{l === "ar" ? p.nameAr : p.nameEn}</Td><Td>{KINDS[p.kind][l]}</Td><Td>{p.supplier.tradeName ?? p.supplier.legalName}</Td><Td>{fmtDate(p.createdAt, l)}</Td><Td><StatusBadge status={p.status} map={PROPOSAL_STATUS} l={l} /></Td></tr>)}
          </Table>
        )}
      </Section>
    </div>
  );
}
