import Link from "next/link";
import { Gavel } from "lucide-react";
import { guard } from "@/lib/page";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { TENDER_STATUS } from "@/lib/constants";
import { EmptyState, PageHeader, Section, Table, Td, Tabs } from "@/components/ui";
import { StatusBadge } from "@/components/app/bits";

export default async function AdminTenders({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ status?: string }> }) {
  const { l, t } = await guard(params, { kind: "PLATFORM", perm: "admin.audit" });
  const status = (await searchParams).status ?? "UNDER_AUDIT";
  const [rows, counts] = await Promise.all([
    db.tender.findMany({ where: { status }, orderBy: { createdAt: "asc" }, include: { entity: { select: { legalName: true } }, service: { select: { nameAr: true, nameEn: true } }, _count: { select: { bids: true } } } }),
    db.tender.groupBy({ by: ["status"], _count: true }),
  ]);
  const c = Object.fromEntries(counts.map((x) => [x.status, x._count]));
  const base = `/${l}/app/admin/tenders`;
  return (
    <div className="max-w-6xl">
      <PageHeader title={t("المناقصات", "Tenders")} description={t("تُدقق المناقصة قبل فتحها. العروض مختومة: لا يُكشف مبلغ أي عرض لأحد قبل إغلاق الموعد.", "Tenders are audited before opening. Bids are sealed: no amount is revealed to anyone before the deadline.")} />
      <Tabs active={status} items={(["UNDER_AUDIT", "NEEDS_COMPLETION", "OPEN", "EVALUATING", "AWARDED", "CANCELLED", "CLOSED_NO_BIDS"] as const).map((k) => ({ key: k, href: `${base}?status=${k}`, label: TENDER_STATUS[k][l], count: c[k] }))} />
      <Section>
        {rows.length === 0 ? <EmptyState icon={<Gavel className="size-6" />} title={t("لا مناقصات", "No tenders")} /> : (
          <Table head={[t("المرجع", "Ref"), t("العنوان", "Title"), t("الجهة", "Entity"), t("الخدمة", "Service"), t("إغلاق العروض", "Bid deadline"), t("العروض", "Bids"), t("الحالة", "Status")]}>
            {rows.map((x) => <tr key={x.id}><Td><Link href={`/${l}/app/tenders/${x.id}`} dir="ltr" className="font-medium hover:text-gold-600">{x.ref}</Link></Td><Td>{x.title}</Td><Td className="text-xs">{x.entity.legalName}</Td><Td className="text-xs">{l === "ar" ? x.service.nameAr : x.service.nameEn}</Td><Td>{fmtDate(x.bidDeadline, l, true)}</Td><Td>{x._count.bids}</Td><Td><StatusBadge status={x.status} map={TENDER_STATUS} l={l} /></Td></tr>)}
          </Table>
        )}
      </Section>
    </div>
  );
}
