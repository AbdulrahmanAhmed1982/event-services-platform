import Link from "next/link";
import { BookOpen, Plus } from "lucide-react";
import type { Prisma } from "@/generated/prisma/client";
import { guard } from "@/lib/page";
import { db } from "@/lib/db";
import { can } from "@/lib/permissions";
import { CARD_STATUS, KINDS, optionsOf, statusLabel } from "@/lib/constants";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, ButtonLink, EmptyState, Input, PageHeader, Section, SF, TF, Table, Td, Tabs, btnClass } from "@/components/ui";
import { StatusBadge } from "@/components/app/bits";
import { saveNode } from "@/server/admin-actions";

export default async function AdminCatalog({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ kind?: string; status?: string; q?: string; tab?: string }> }) {
  const { l, t, user } = await guard(params, { kind: "PLATFORM", perm: "admin.catalogEdit" });
  const sp = await searchParams;
  const base = `/${l}/app/admin/catalog`;
  const tab = sp.tab === "groups" ? "groups" : "cards";
  const owner = can(user, "admin.catalog");
  const nodes = await db.taxonomyNode.findMany({ orderBy: [{ kind: "asc" }, { order: "asc" }], include: { _count: { select: { services: true } } } });
  if (tab === "groups") {
    return (
      <div className="max-w-6xl">
        <PageHeader title={t("دليل الخدمات", "Service catalogue")} actions={<ButtonLink href={`${base}/new`}><Plus className="size-4" />{t("بطاقة جديدة", "New card")}</ButtonLink>} />
        <Tabs active="groups" items={[{ key: "cards", href: base, label: t("البطاقات", "Cards") }, { key: "groups", href: `${base}?tab=groups`, label: t("المجموعات", "Groups"), count: nodes.length }]} />
        {!owner && <p className="mb-4 text-sm text-muted">{t("تعديل المجموعات من صلاحية المالك.", "Editing groups is the owner's decision.")}</p>}
        <Section>
          <Table head={[t("المجموعة", "Group"), t("النوع", "Kind"), t("الترتيب", "Order"), t("البطاقات", "Cards"), t("الحالة", "Status"), ""]}>
            {nodes.map((n) => (
              <tr key={n.id}>
                {owner ? (
                  <td colSpan={6} className="px-3 py-2">
                    <ActionForm action={saveNode} className="grid items-end gap-2 sm:grid-cols-[2fr_2fr_1.4fr_.6fr_1fr_auto]">
                      <input type="hidden" name="nodeId" value={n.id} />
                      <Input name="nameAr" defaultValue={n.nameAr} aria-label="nameAr" /><Input name="nameEn" defaultValue={n.nameEn} dir="ltr" aria-label="nameEn" />
                      <select name="kind" aria-label={t("النوع", "Kind")} defaultValue={n.kind} className="field-input">{optionsOf(KINDS, l).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
                      <Input name="order" type="number" defaultValue={n.order} dir="ltr" aria-label="order" />
                      <select name="status" aria-label={t("الحالة", "Status")} defaultValue={n.status} className="field-input"><option value="APPROVED">{t("معتمدة", "Approved")}</option><option value="PROPOSED">{t("مقترحة", "Proposed")}</option><option value="SUSPENDED">{t("موقوفة", "Suspended")}</option></select>
                      <SubmitButton size="sm" variant="outline">{t("حفظ", "Save")} ({n._count.services})</SubmitButton>
                    </ActionForm>
                  </td>
                ) : (<><Td>{l === "ar" ? n.nameAr : n.nameEn}</Td><Td>{KINDS[n.kind][l]}</Td><Td>{n.order}</Td><Td>{n._count.services}</Td><Td>{statusLabel(n.status, l)}</Td><Td /></>)}
              </tr>
            ))}
          </Table>
        </Section>
        {owner && <Section title={t("مجموعة جديدة", "New group")} className="mt-6">
          <ActionForm action={saveNode} className="grid items-end gap-3 sm:grid-cols-5" resetOnSuccess>
            <TF name="nameAr" label={t("الاسم (عربي)", "Name (Arabic)")} required /><TF name="nameEn" label={t("الاسم (إنجليزي)", "Name (English)")} required dir="ltr" />
            <SF name="kind" label={t("النوع", "Kind")} required options={optionsOf(KINDS, l)} />
            <SF name="status" label={t("الحالة", "Status")} defaultValue="PROPOSED" options={[{ value: "PROPOSED", label: t("مقترحة", "Proposed") }, { value: "APPROVED", label: t("معتمدة", "Approved") }]} />
            <SubmitButton>{t("إضافة", "Add")}</SubmitButton>
          </ActionForm>
        </Section>}
      </div>
    );
  }
  const where: Prisma.ServiceCardWhereInput = {
    ...(sp.kind && sp.kind in KINDS ? { kind: sp.kind as never } : {}), ...(sp.status && sp.status in CARD_STATUS ? { status: sp.status as never } : {}),
    ...(sp.q ? { OR: [{ nameAr: { contains: sp.q, mode: "insensitive" } }, { nameEn: { contains: sp.q, mode: "insensitive" } }, { code: { contains: sp.q, mode: "insensitive" } }] } : {}),
  };
  const [cards, counts] = await Promise.all([
    db.serviceCard.findMany({ where, orderBy: [{ kind: "asc" }, { code: "asc" }], include: { node: true, _count: { select: { checkpoints: true } }, suppliers: { where: { status: "APPROVED", supplier: { status: "APPROVED" } }, select: { id: true } } } }),
    db.serviceCard.groupBy({ by: ["status"], _count: true }),
  ]);
  const c = Object.fromEntries(counts.map((x) => [x.status, x._count]));
  return (
    <div className="max-w-6xl">
      <PageHeader title={t("دليل الخدمات", "Service catalogue")} description={t("لا تُفتح بطاقة للطلب قبل اكتمال نطاقها ونقاط التحقق، ولا يظهر سعر قبل اعتماده.", "No card opens for requests before its scope and checkpoints are complete, and no price shows before approval.")} actions={<ButtonLink href={`${base}/new`}><Plus className="size-4" />{t("بطاقة جديدة", "New card")}</ButtonLink>} />
      <Tabs active="cards" items={[{ key: "cards", href: base, label: t("البطاقات", "Cards") }, { key: "groups", href: `${base}?tab=groups`, label: t("المجموعات", "Groups"), count: nodes.length }]} />
      <form className="mb-4 flex flex-wrap gap-2">
        <Input name="q" defaultValue={sp.q} placeholder={t("ابحث بالاسم أو الرمز", "Search name or code")} className="max-w-xs" />
        <select name="kind" aria-label={t("النوع", "Kind")} defaultValue={sp.kind ?? ""} className="field-input max-w-48"><option value="">{t("كل الأنواع", "All kinds")}</option>{optionsOf(KINDS, l).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
        <select name="status" aria-label={t("الحالة", "Status")} defaultValue={sp.status ?? ""} className="field-input max-w-48"><option value="">{t("كل الحالات", "All statuses")}</option>{optionsOf(CARD_STATUS, l).map((o) => <option key={o.value} value={o.value}>{o.label} ({c[o.value] ?? 0})</option>)}</select>
        <button className={btnClass("outline", "md")}>{t("تصفية", "Filter")}</button>
      </form>
      <Section>
        {cards.length === 0 ? <EmptyState icon={<BookOpen className="size-6" />} title={t("لا بطاقات مطابقة", "No matching cards")} /> : (
          <Table head={[t("الرمز", "Code"), t("الخدمة", "Service"), t("المجموعة", "Group"), t("نقاط التحقق", "Checkpoints"), t("موردون معتمدون", "Approved suppliers"), t("النسخة", "Version"), t("الحالة", "Status")]}>
            {cards.map((x) => (
              <tr key={x.id}>
                <Td dir="ltr" className="text-xs">{x.code}</Td>
                <Td><Link href={`${base}/${x.id}`} className="font-medium hover:text-gold-600">{l === "ar" ? x.nameAr : x.nameEn}</Link>{x.conflictCheck && <Badge tone="warning" className="ms-1">{t("فحص تعارض", "Conflict check")}</Badge>}</Td>
                <Td className="text-xs">{l === "ar" ? x.node.nameAr : x.node.nameEn}</Td><Td>{x._count.checkpoints}</Td><Td>{x.suppliers.length}</Td><Td>{x.version}</Td>
                <Td><StatusBadge status={x.status} map={CARD_STATUS} l={l} /></Td>
              </tr>
            ))}
          </Table>
        )}
      </Section>
    </div>
  );
}
