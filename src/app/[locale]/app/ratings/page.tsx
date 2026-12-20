import Link from "next/link";
import { Star } from "lucide-react";
import { guard } from "@/lib/page";
import { db } from "@/lib/db";
import { can } from "@/lib/permissions";
import { fmtDate } from "@/lib/format";
import { getSettings } from "@/lib/settings";
import { FIXED } from "@/lib/constants";
import { ActionForm, SubmitButton } from "@/components/forms";
import { EmptyState, PageHeader, Section, TF } from "@/components/ui";
import { replyRating } from "@/server/request-actions";

export default async function SupplierRatings({ params }: { params: Promise<{ locale: string }> }) {
  const { l, t, user } = await guard(params, { kind: "SUPPLIER" });
  const [rows, s] = await Promise.all([db.rating.findMany({ where: { supplierId: user.supplierId!, kind: "SUPPLIER", status: "PUBLISHED" }, orderBy: { createdAt: "desc" }, include: { request: { select: { id: true, number: true } } } }), getSettings()]);
  const avg = rows.length ? rows.reduce((a, r) => a + Number(r.overall), 0) / rows.length : null;
  return (
    <div className="max-w-4xl">
      <PageHeader title={t("التقييمات", "Ratings")} description={avg ? t(`المتوسط ${avg.toFixed(1)} من 5 عن ${rows.length} طلب منفذ`, `Average ${avg.toFixed(1)} / 5 from ${rows.length} completed request(s)`) : FIXED.noRating[l]} />
      <Section>
        {rows.length === 0 ? <EmptyState icon={<Star className="size-6" />} title={FIXED.noRating[l]} /> : (
          <div className="space-y-4">
            {rows.map((r) => {
              const canReply = !r.reply && can(user, "supplier.ratingReply") && Date.now() - r.createdAt.getTime() < s.deadlines.supplierReplyDays * 86_400_000;
              return (
                <div key={r.id} className="rounded-xl border border-line p-4">
                  <div className="flex justify-between text-sm"><b>{Number(r.overall).toFixed(1)} / 5</b><span className="text-muted"><Link href={`/${l}/app/requests/${r.request.id}`} dir="ltr" className="underline">{r.request.number}</Link> · {fmtDate(r.createdAt, l)}</span></div>
                  {r.comment && <p className="mt-2 text-sm">{r.comment}</p>}
                  {r.reply && <p className="mt-2 rounded-lg bg-gold-50 p-2 text-sm"><b>{t("ردك: ", "Your reply: ")}</b>{r.reply}</p>}
                  {canReply && <ActionForm action={replyRating} className="mt-3 space-y-2"><input type="hidden" name="ratingId" value={r.id} /><TF name="reply" label={t(`رد مهني (خلال ${s.deadlines.supplierReplyDays} أيام)`, `Professional reply (within ${s.deadlines.supplierReplyDays} days)`)} multiline={2} required /><SubmitButton size="sm" variant="outline">{t("نشر الرد", "Post reply")}</SubmitButton></ActionForm>}
                </div>
              );
            })}
          </div>
        )}
      </Section>
    </div>
  );
}
