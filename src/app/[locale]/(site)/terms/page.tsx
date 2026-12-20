import type { Metadata } from "next";
import { ctx } from "@/lib/page";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { Card, Notice } from "@/components/ui";

export const metadata: Metadata = { title: "Terms & agreements · الشروط والاتفاقيات" };

export default async function Terms({ params }: { params: Promise<{ locale: string }> }) {
  const { l, t, ar } = await ctx(params);
  const ags = await db.agreement.findMany({ where: { isCurrent: true }, orderBy: { type: "asc" } });
  return (
    <div className="mx-auto max-w-4xl px-5 py-14 sm:px-8">
      <h1 className="font-display text-4xl text-ink-900">{t("الشروط والاتفاقيات", "Terms & agreements")}</h1>
      <p className="mt-3 text-muted">{t("النسخ السارية من اتفاقيات الاستخدام. يُسجل قبول كل نسخة مع بصمتها الرقمية، وتُطلب إعادة القبول عند أي تعديل جوهري.", "The current versions of the usage agreements. Each acceptance is recorded with the version fingerprint; material changes require re-acceptance.")}</p>
      {ags.map((a) => (
        <Card key={a.id} id={a.type.toLowerCase()} className="mt-8 scroll-mt-24 p-6 sm:p-8">
          <div className="text-xs text-muted">{t("النسخة", "Version")} {a.version} · {fmtDate(a.publishedAt, l)} · <span dir="ltr" className="font-mono">{a.hash.slice(0, 16)}…</span></div>
          <h2 className="mt-2 font-display text-2xl text-ink-900">{ar ? a.titleAr : a.titleEn}</h2>
          {a.version.includes("draft") && <div className="mt-4"><Notice tone="warning">{t("هذه مسودة للدراسة القانونية وليست النص النهائي المعتمد. يستبدلها مالك المنصة بالنص المعتمد من لوحة الإعدادات.", "This is a draft for legal review, not the final approved text. The owner replaces it with the approved text from settings.")}</Notice></div>}
          <div className="prose mt-6 max-w-none text-sm leading-loose whitespace-pre-line text-ink-800">{ar ? a.bodyAr : a.bodyEn}</div>
        </Card>
      ))}
    </div>
  );
}
