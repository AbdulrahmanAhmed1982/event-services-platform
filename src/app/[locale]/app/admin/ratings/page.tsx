import Link from "next/link";
import { Star } from "lucide-react";
import { guard } from "@/lib/page";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, EmptyState, Input, PageHeader, Section, Table, Td, Tabs } from "@/components/ui";
import { moderateRating } from "@/server/request-actions";

export default async function RatingReview({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ status?: string }> }) {
  const { l, t } = await guard(params, { kind: "PLATFORM", perm: "admin.audit" });
  const status = (await searchParams).status ?? "UNDER_REVIEW";
  const rows = await db.rating.findMany({ where: { status }, orderBy: { createdAt: "desc" }, take: 100, include: { request: { select: { id: true, number: true } }, entity: { select: { legalName: true } }, supplier: { select: { legalName: true, tradeName: true } }, service: { select: { nameAr: true, nameEn: true } } } });
  const base = `/${l}/app/admin/ratings`;
  const kind = { SUPPLIER: t("المورد", "Supplier"), PLATFORM: t("المنصة", "Platform"), SERVICE: t("الخدمة", "Service") };
  return (
    <div className="max-w-6xl">
      <PageHeader title={t("مراجعة التقييمات", "Rating review")} description={t("التقييم يصدر فقط عن طلب منفذ عبر المنصة، ويُراجع قبل النشر لإزالة البيانات الشخصية والإساءة.", "Ratings only come from requests completed on the platform and are reviewed before publishing to remove personal data and abuse.")} />
      <Tabs active={status} items={[{ key: "UNDER_REVIEW", href: base, label: t("بانتظار المراجعة", "Under review") }, { key: "PUBLISHED", href: `${base}?status=PUBLISHED`, label: t("منشورة", "Published") }, { key: "REJECTED", href: `${base}?status=REJECTED`, label: t("مرفوضة", "Rejected") }]} />
      <Section>
        {rows.length === 0 ? <EmptyState icon={<Star className="size-6" />} title={t("لا تقييمات", "No ratings")} /> : (
          <Table head={[t("الطلب", "Request"), t("النوع / الهدف", "Kind / subject"), t("التقييم", "Score"), t("التعليق", "Comment"), t("الجهة", "Entity"), ""]}>
            {rows.map((r) => (
              <tr key={r.id}>
                <Td><Link href={`/${l}/app/requests/${r.request.id}`} dir="ltr" className="hover:text-gold-600">{r.request.number}</Link><div className="text-xs text-muted">{fmtDate(r.createdAt, l)}</div></Td>
                <Td>{kind[r.kind as keyof typeof kind]}<div className="text-xs text-muted">{r.supplier ? r.supplier.tradeName ?? r.supplier.legalName : r.service ? (l === "ar" ? r.service.nameAr : r.service.nameEn) : ""}</div></Td>
                <Td className="font-semibold">{Number(r.overall).toFixed(1)} / 5</Td>
                <Td className="max-w-sm text-sm">{r.comment ?? "—"}{r.suggestion && <div className="text-xs text-muted">{t("مقترح: ", "Suggestion: ")}{r.suggestion}</div>}{r.reply && <div className="mt-1 text-xs text-info">{t("رد المورد: ", "Supplier reply: ")}{r.reply}</div>}</Td>
                <Td className="text-xs">{r.entity.legalName}{r.hideEntityName && <Badge tone="neutral" className="ms-1">{t("مخفي عند النشر", "Hidden when published")}</Badge>}</Td>
                <Td>{r.status === "UNDER_REVIEW" && <ActionForm action={moderateRating} className="space-y-2"><input type="hidden" name="ratingId" value={r.id} /><Input name="note" placeholder={t("ملاحظة", "Note")} className="py-1.5 text-xs" /><div className="flex gap-1"><SubmitButton name="decision" value="PUBLISH" size="sm">{t("نشر", "Publish")}</SubmitButton><SubmitButton name="decision" value="REJECT" size="sm" variant="ghost">{t("رفض", "Reject")}</SubmitButton></div></ActionForm>}</Td>
              </tr>
            ))}
          </Table>
        )}
      </Section>
    </div>
  );
}
