import Image from "next/image";
import Link from "next/link";
import { Building2, Truck, ArrowLeft, ArrowRight } from "lucide-react";
import { ctx } from "@/lib/page";
import { img } from "@/lib/visuals";

export default async function RegisterChoice({ params }: { params: Promise<{ locale: string }> }) {
  const { l, t, ar } = await ctx(params);
  const Arrow = ar ? ArrowLeft : ArrowRight;
  const items = [
    { href: "/register/entity", icon: Building2, image: "conference-setup", title: t("جهة تقيم فعاليات", "An organisation that runs events"), body: t("جهة حكومية أو شبه حكومية، منظم فعاليات، فندق أو مكان، نادٍ أو اتحاد، جامعة، أو جهة خاصة. تطلب الخدمات وتعتمد المراحل وتدفع عبر المنصة.", "Government or semi-government body, organiser, hotel or venue, club or federation, university, or private company. You request services, approve stages and pay through the platform.") },
    { href: "/register/supplier", icon: Truck, image: "festival-lights", title: t("مورد خدمات فعاليات", "An event services supplier"), body: t("شركة تقدم خدمات استشارية أو تنفيذية أو تسويقية للفعاليات. يراجع فريق المنصة وثائقك قبل الاعتماد وظهورك للجهات.", "A company providing consulting, execution or marketing services for events. The platform team reviews your documents before approval and visibility.") },
  ];
  return (
    <div className="mx-auto max-w-6xl px-5 py-14 sm:px-8">
      <h1 className="animate-rise font-display text-4xl text-ink-900">{t("انضم إلى المنصة", "Join the platform")}</h1>
      <p className="animate-rise mt-3 max-w-2xl text-muted">{t("اختر نوع الحساب. يُراجع كل تسجيل قبل التفعيل الكامل، ويصدر رمز الجهة (ENT) أو المورد (SUP) عند الاعتماد.", "Choose your account type. Every registration is reviewed before full activation; the organisation code (ENT) or supplier code (SUP) is issued on approval.")}</p>
      <div className="mt-10 grid gap-6 md:grid-cols-2">
        {items.map((it) => (
          <Link key={it.href} href={`/${l}${it.href}`} className="group relative isolate flex min-h-80 flex-col justify-end overflow-hidden rounded-3xl bg-ink-950 p-8 text-ivory shadow-lift">
            <Image src={img(it.image)} alt="" fill sizes="50vw" className="-z-20 object-cover opacity-45 transition duration-1000 group-hover:scale-105" />
            <div className="absolute inset-0 -z-10 bg-gradient-to-t from-ink-950 via-ink-950/70 to-transparent" />
            <it.icon className="size-8 text-gold-300" />
            <h2 className="mt-4 font-display text-2xl">{it.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-ivory/70">{it.body}</p>
            <span className="mt-6 inline-flex items-center gap-2 text-gold-200">{t("ابدأ التسجيل", "Start registration")}<Arrow className="size-4 transition group-hover:translate-x-1 rtl:group-hover:-translate-x-1" /></span>
          </Link>
        ))}
      </div>
      <p className="mt-8 text-sm text-muted">{t("لديك حساب؟ ", "Already registered? ")}<Link href={`/${l}/login`} className="text-gold-700 hover:underline">{t("سجّل الدخول", "Sign in")}</Link></p>
    </div>
  );
}
