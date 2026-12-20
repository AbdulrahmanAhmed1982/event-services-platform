import Link from "next/link";
import type { Locale } from "@/lib/i18n";
import { makeT } from "@/lib/i18n";
import { getSettings } from "@/lib/settings";
import { StarMark } from "@/components/ui";
import { FIXED } from "@/lib/constants";

export async function SiteFooter({ l }: { l: Locale }) {
  const t = makeT(l);
  const s = await getSettings();
  const cols = [
    { title: t("المنصة", "Platform"), links: [[`/services`, t("كتالوج الخدمات", "Service catalog")], [`/suppliers`, t("الموردون المعتمدون", "Approved suppliers")], [`/assistant`, t("المساعد الذكي", "AI assistant")], [`/how-it-works`, t("كيف تعمل المنصة", "How it works")]] },
    { title: t("للجهات", "For organisers"), links: [[`/register/entity`, t("تسجيل جهة", "Register an entity")], [`/missing-service`, t("اطلب خدمة غير موجودة", "Request a missing service")], [`/fees`, t("رسم المنصة والشفافية", "Fees & transparency")], [`/login`, t("دخول الجهة", "Entity sign-in")]] },
    { title: t("للموردين", "For suppliers"), links: [[`/register/supplier`, t("تسجيل مورد", "Register as supplier")], [`/how-it-works#suppliers`, t("شروط الإدراج", "Listing conditions")], [`/login`, t("دخول المورد", "Supplier sign-in")]] },
    { title: t("الدعم", "Support"), links: [[`/contact`, t("شكوى أو استفسار أو مقترح", "Complaint, inquiry or suggestion")], [`/contact/track`, t("متابعة رقم مرجعي", "Track a reference")], [`/privacy`, t("الخصوصية", "Privacy")], [`/terms`, t("الشروط والوثائق", "Terms & documents")]] },
  ];
  return (
    <footer className="relative overflow-hidden bg-ink-950 text-ivory/80 grain">
      <div className="absolute inset-0 bg-lattice-dark opacity-70" aria-hidden />
      <div className="relative mx-auto max-w-7xl px-5 pt-16 pb-10 sm:px-8">
        <div className="grid gap-12 lg:grid-cols-[1.3fr_2fr]">
          <div>
            <div className="flex items-center gap-3">
              <StarMark className="size-10 text-gold-300" />
              <div className="font-display text-2xl text-ivory">{t(s.brandNameAr, s.brandNameEn)}</div>
            </div>
            <p className="mt-5 max-w-sm text-sm leading-relaxed text-ivory/60">
              {t("سوق إلكتروني متخصص يربط الجهات المنظمة للفعاليات بموردين موثقين متفق معهم، بطلبات مدققة ونقاط تحقق واعتمادات مربوطة بالدفع ورسم منصة معلن دون عمولات خفية.",
                "A specialised marketplace linking event organisers with verified, contracted suppliers — audited requests, checkpoints, payment-linked approvals and a disclosed platform fee with no hidden commissions.")}
            </p>
            <p className="mt-4 max-w-sm text-xs leading-relaxed text-ivory/40">{FIXED.noPromise[l]}</p>
          </div>
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-4">
            {cols.map((c) => (
              <div key={c.title}>
                <div className="mb-4 text-xs font-semibold tracking-[0.18em] text-gold-300 uppercase">{c.title}</div>
                <ul className="space-y-2.5 text-sm">
                  {c.links.map(([h, label]) => <li key={h + label}><Link className="text-ivory/65 transition hover:text-gold-200" href={`/${l}${h}`}>{label}</Link></li>)}
                </ul>
              </div>
            ))}
          </div>
        </div>
        <div className="rule-gold mt-14 opacity-40" />
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 text-xs text-ivory/45">
          <span>© {new Date().getFullYear()} {s.legalEntity}. {t("جميع الحقوق محفوظة.", "All rights reserved.")}</span>
          <span>{t("الإمارات العربية المتحدة · العربية / English", "United Arab Emirates · العربية / English")}</span>
        </div>
      </div>
    </footer>
  );
}
