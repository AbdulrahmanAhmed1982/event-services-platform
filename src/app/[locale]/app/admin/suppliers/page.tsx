import Link from "next/link";
import { Truck } from "lucide-react";
import type { Prisma } from "@/generated/prisma/client";
import { guard } from "@/lib/page";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { EMIRATES, LEVELS, SUPPLIER_STATUS } from "@/lib/constants";
import { EmptyState, Input, PageHeader, Section, Table, Td, Tabs, btnClass } from "@/components/ui";
import { Pager, StatusBadge } from "@/components/app/bits";

const SIZE = 25;
export default async function AdminSuppliers({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ status?: string; q?: string; page?: string }> }) {
  const { l, t } = await guard(params, { kind: "PLATFORM", perm: "admin.suppliersReview" });
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const status = sp.status && sp.status in SUPPLIER_STATUS ? sp.status : undefined;
  const where: Prisma.SupplierWhereInput = {
    ...(status ? { status: status as never } : {}),
    ...(sp.q ? { OR: [{ legalName: { contains: sp.q, mode: "insensitive" } }, { tradeName: { contains: sp.q, mode: "insensitive" } }, { code: { contains: sp.q, mode: "insensitive" } }] } : {}),
  };
  const [rows, total, counts, pendingDocs] = await Promise.all([
    db.supplier.findMany({ where, orderBy: [{ updatedAt: "desc" }], skip: (page - 1) * SIZE, take: SIZE, include: { _count: { select: { services: true } }, documents: { where: { status: "UNDER_REVIEW" }, select: { id: true } } } }),
    db.supplier.count({ where }),
    db.supplier.groupBy({ by: ["status"], _count: true }),
    db.document.count({ where: { supplierId: { not: null }, status: "UNDER_REVIEW" } }),
  ]);
  const c = Object.fromEntries(counts.map((x) => [x.status, x._count]));
  const base = `/${l}/app/admin/suppliers`;
  const tabs = [{ key: "all", href: base, label: t("الكل", "All") }, ...(["UNDER_REVIEW", "INCOMPLETE_DOCS", "APPROVED", "SUSPENDED", "EXCLUDED", "REJECTED"] as const).map((k) => ({ key: k, href: `${base}?status=${k}`, label: SUPPLIER_STATUS[k][l], count: c[k] }))];
  return (
    <div className="max-w-6xl">
      <PageHeader title={t("الموردون", "Suppliers")} description={t(`مراجعة التسجيل والوثائق والخدمات والتسعير. وثائق بانتظار التحقق: ${pendingDocs}`, `Review registration, documents, services and pricing. Documents awaiting verification: ${pendingDocs}`)} />
      <Tabs active={status ?? "all"} items={tabs} />
      <form className="mb-4 flex gap-2">{status && <input type="hidden" name="status" value={status} />}<Input name="q" defaultValue={sp.q} placeholder={t("ابحث بالاسم أو الرمز", "Search by name or code")} className="max-w-sm" /><button className={btnClass("outline", "md")}>{t("بحث", "Search")}</button></form>
      <Section>
        {rows.length === 0 ? <EmptyState icon={<Truck className="size-6" />} title={t("لا موردين", "No suppliers")} /> : (
          <Table head={[t("المنشأة", "Company"), t("الرمز", "Code"), t("الإمارة", "Emirate"), t("الخدمات", "Services"), t("المستوى", "Level"), t("الحالة", "Status"), t("آخر تحديث", "Updated")]}>
            {rows.map((s) => (
              <tr key={s.id}>
                <Td><Link href={`${base}/${s.id}`} className="font-medium hover:text-gold-600">{s.tradeName ?? s.legalName}</Link><div className="text-xs text-muted">{s.legalName}</div>{s.documents.length > 0 && <div className="text-xs text-info">{t(`${s.documents.length} وثيقة للتحقق`, `${s.documents.length} doc(s) to verify`)}</div>}</Td>
                <Td dir="ltr" className="text-xs">{s.code ?? "—"}</Td><Td>{EMIRATES[s.emirate as keyof typeof EMIRATES]?.[l] ?? s.emirate}</Td><Td>{s._count.services}</Td>
                <Td>{LEVELS[s.level][l]}</Td><Td><StatusBadge status={s.status} map={SUPPLIER_STATUS} l={l} />{s.suspendedAuto && <div className="text-xs text-danger">{t("إيقاف آلي (وثيقة)", "Auto-suspended (document)")}</div>}</Td><Td>{fmtDate(s.updatedAt, l)}</Td>
              </tr>
            ))}
          </Table>
        )}
        <Pager page={page} total={total} size={SIZE} base={`${base}?${new URLSearchParams({ ...(status ? { status } : {}), ...(sp.q ? { q: sp.q } : {}) })}`} l={l} />
      </Section>
    </div>
  );
}
