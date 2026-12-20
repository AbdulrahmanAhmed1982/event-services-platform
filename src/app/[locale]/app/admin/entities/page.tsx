import Link from "next/link";
import { Building2 } from "lucide-react";
import type { Prisma } from "@/generated/prisma/client";
import { guard } from "@/lib/page";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { EMIRATES, ENTITY_STATUS, ORG_TYPES } from "@/lib/constants";
import { EmptyState, Input, PageHeader, Section, Table, Td, Tabs, btnClass } from "@/components/ui";
import { Pager, StatusBadge } from "@/components/app/bits";

const SIZE = 25;
export default async function AdminEntities({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ status?: string; q?: string; page?: string }> }) {
  const { l, t } = await guard(params, { kind: "PLATFORM", perm: "admin.entities" });
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const status = sp.status && sp.status in ENTITY_STATUS ? sp.status : undefined;
  const where: Prisma.EntityWhereInput = {
    ...(status ? { status: status as never } : {}),
    ...(sp.q ? { OR: [{ legalName: { contains: sp.q, mode: "insensitive" } }, { nameEn: { contains: sp.q, mode: "insensitive" } }, { code: { contains: sp.q, mode: "insensitive" } }] } : {}),
  };
  const [rows, total, counts] = await Promise.all([
    db.entity.findMany({ where, orderBy: { updatedAt: "desc" }, skip: (page - 1) * SIZE, take: SIZE, include: { _count: { select: { requests: true, users: true } } } }),
    db.entity.count({ where }), db.entity.groupBy({ by: ["status"], _count: true }),
  ]);
  const c = Object.fromEntries(counts.map((x) => [x.status, x._count]));
  const base = `/${l}/app/admin/entities`;
  return (
    <div className="max-w-6xl">
      <PageHeader title={t("الجهات", "Entities")} description={t("اعتماد الجهات طالبة الخدمة وإصدار رموزها.", "Approve requesting organisations and issue their codes.")} />
      <Tabs active={status ?? "all"} items={[{ key: "all", href: base, label: t("الكل", "All") }, ...Object.keys(ENTITY_STATUS).map((k) => ({ key: k, href: `${base}?status=${k}`, label: ENTITY_STATUS[k as keyof typeof ENTITY_STATUS][l], count: c[k] }))]} />
      <form className="mb-4 flex gap-2">{status && <input type="hidden" name="status" value={status} />}<Input name="q" defaultValue={sp.q} placeholder={t("ابحث بالاسم أو الرمز", "Search by name or code")} className="max-w-sm" /><button className={btnClass("outline", "md")}>{t("بحث", "Search")}</button></form>
      <Section>
        {rows.length === 0 ? <EmptyState icon={<Building2 className="size-6" />} title={t("لا جهات", "No entities")} /> : (
          <Table head={[t("الجهة", "Entity"), t("الرمز", "Code"), t("النوع", "Type"), t("الإمارة", "Emirate"), t("المستخدمون", "Users"), t("الطلبات", "Requests"), t("الحالة", "Status"), t("التسجيل", "Registered")]}>
            {rows.map((e) => (
              <tr key={e.id}><Td><Link href={`${base}/${e.id}`} className="font-medium hover:text-gold-600">{e.legalName}</Link>{e.nameEn && <div className="text-xs text-muted" dir="ltr">{e.nameEn}</div>}</Td>
                <Td dir="ltr" className="text-xs">{e.code ?? "—"}</Td><Td>{ORG_TYPES[e.orgType as keyof typeof ORG_TYPES]?.[l] ?? e.orgType}</Td><Td>{EMIRATES[e.emirate as keyof typeof EMIRATES]?.[l] ?? e.emirate}</Td>
                <Td>{e._count.users}</Td><Td>{e._count.requests}</Td><Td><StatusBadge status={e.status} map={ENTITY_STATUS} l={l} /></Td><Td>{fmtDate(e.createdAt, l)}</Td></tr>
            ))}
          </Table>
        )}
        <Pager page={page} total={total} size={SIZE} base={`${base}?${new URLSearchParams({ ...(status ? { status } : {}), ...(sp.q ? { q: sp.q } : {}) })}`} l={l} />
      </Section>
    </div>
  );
}
