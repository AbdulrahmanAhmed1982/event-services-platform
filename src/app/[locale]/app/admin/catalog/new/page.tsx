import Link from "next/link";
import { guard } from "@/lib/page";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { CardForm } from "@/components/admin/card-form";

export default async function NewCard({ params }: { params: Promise<{ locale: string }> }) {
  const { l, t } = await guard(params, { kind: "PLATFORM", perm: "admin.catalogEdit" });
  const nodes = await db.taxonomyNode.findMany({ where: { status: { not: "SUSPENDED" } }, orderBy: [{ kind: "asc" }, { order: "asc" }] });
  return (
    <div className="max-w-5xl">
      <PageHeader eyebrow={<Link href={`/${l}/app/admin/catalog`} className="hover:text-gold-600">{t("دليل الخدمات", "Catalogue")}</Link>} title={t("بطاقة خدمة جديدة", "New service card")} description={t("تُنشأ البطاقة كمسودة مع ثلاث نقاط تحقق افتراضية تعدّلها بعد الإنشاء.", "The card is created as a draft with three default checkpoints you can edit afterwards.")} />
      <CardForm card={{}} nodes={nodes} l={l} t={t} />
    </div>
  );
}
