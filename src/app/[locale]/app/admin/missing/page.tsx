import Link from "next/link";
import { MessageSquareWarning } from "lucide-react";
import { guard } from "@/lib/page";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { MISSING_STATUS } from "@/lib/constants";
import { EmptyState, PageHeader, Section, Table, Td, Tabs } from "@/components/ui";
import { StatusBadge } from "@/components/app/bits";

export default async function Missing({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ status?: string }> }) {
  const { l, t } = await guard(params, { kind: "PLATFORM", perm: "admin.audit" });
  const status = (await searchParams).status;
  const where = status && status in MISSING_STATUS ? { status } : { status: { in: ["RECEIVED", "UNDER_AUDIT", "AWAITING_CLARIFICATION", "SEARCHING"] } };
  const [rows, counts] = await Promise.all([db.missingServiceRequest.findMany({ where, orderBy: { createdAt: "asc" }, take: 200, include: { entity: { select: { legalName: true } } } }), db.missingServiceRequest.groupBy({ by: ["status"], _count: true })]);
  const c = Object.fromEntries(counts.map((x) => [x.status, x._count]));
  const base = `/${l}/app/admin/missing`;
  return (
    <div className="max-w-6xl">
      <PageHeader title={t("الخدمات غير الموجودة", "Missing services")} description={t("حوّل الطلب لخدمة قائمة، أو افتح بحثاً عن مورد، أو أبلغ بالتعذر مع البدائل. لا يُوعد بتوفر الخدمة.", "Match to an existing service, open a supplier search, or report it unavailable with alternatives. Availability is never promised.")} />
      <Tabs active={status ?? "open"} items={[{ key: "open", href: base, label: t("المفتوحة", "Open") }, ...Object.keys(MISSING_STATUS).map((k) => ({ key: k, href: `${base}?status=${k}`, label: MISSING_STATUS[k as keyof typeof MISSING_STATUS][l], count: c[k] }))]} />
      <Section>
        {rows.length === 0 ? <EmptyState icon={<MessageSquareWarning className="size-6" />} title={t("لا طلبات", "No requests")} /> : (
          <Table head={[t("المرجع", "Ref"), t("الوصف", "Description"), t("المقدم", "From"), t("التاريخ", "Date"), t("الحالة", "Status")]}>
            {rows.map((m) => <tr key={m.id}><Td><Link href={`${base}/${m.id}`} dir="ltr" className="font-medium hover:text-gold-600">{m.ref}</Link></Td><Td className="max-w-md text-sm">{m.description.slice(0, 160)}</Td><Td className="text-xs">{m.entity?.legalName ?? `${m.guestName ?? ""} (${t("زائر", "guest")})`}</Td><Td>{fmtDate(m.createdAt, l)}</Td><Td><StatusBadge status={m.status} map={MISSING_STATUS} l={l} /></Td></tr>)}
          </Table>
        )}
      </Section>
    </div>
  );
}
