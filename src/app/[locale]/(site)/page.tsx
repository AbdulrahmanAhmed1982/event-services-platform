import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Search, ShieldCheck, Percent, Lock, Eye, ClipboardCheck, Sparkles, Handshake, FileSearch, Building2, Truck, MessageSquareWarning, ScrollText } from "lucide-react";
import { ctx } from "@/lib/page";
import { db } from "@/lib/db";
import { pick } from "@/lib/i18n";
import { getSettings } from "@/lib/settings";
import { feeLabel } from "@/lib/money";
import { GROUP_IMAGE, img } from "@/lib/visuals";
import { FIXED } from "@/lib/constants";
import { ButtonLink, StarMark } from "@/components/ui";
import { CountUp } from "@/components/client";

export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const { l, t, ar } = await ctx(params);
  const Arrow = ar ? ArrowLeft : ArrowRight;
  const [s, nodes, cardCount, openCount, supplierCount, kindCounts] = await Promise.all([
    getSettings(),
    db.taxonomyNode.findMany({ where: { status: "APPROVED" }, orderBy: { order: "asc" }, include: { _count: { select: { services: true } } } }),
    db.serviceCard.count({ where: { status: { not: "SUSPENDED" } } }),
    db.serviceCard.count({ where: { status: "OPEN", suppliers: { some: { status: "APPROVED", supplier: { status: "APPROVED" } } } } }),
    db.supplier.count({ where: { status: "APPROVED" } }),
    db.serviceCard.groupBy({ by: ["kind"], _count: true, where: { status: { not: "SUSPENDED" } } }),
  ]);
  const kc = (k: string) => kindCounts.find((x) => x.kind === k)?._count ?? 0;

  const kinds = [
    { k: "CONSULTING", image: "panel-stage", ar: "الخدمات الاستشارية", en: "Consulting services", dAr: "خطط السلامة والجاهزية وإدارة الحشود والمخاطر والتدريب والحوكمة — من الفكرة إلى ما بعد الفعالية.", dEn: "Safety and readiness plans, crowd and risk management, training and governance — from concept to post-event." },
    { k: "EXECUTIVE", image: "banquet-hall", ar: "الخدمات التنفيذية", en: "Execution services", dAr: "التجهيزات والإنتاج والصوت والإضاءة والضيافة والتنظيم الميداني بموردين موثقين.", dEn: "Build, production, audio-visual, hospitality and field operations by verified suppliers." },
    { k: "MARKETING", image: "filming-crowd", ar: "الخدمات التسويقية", en: "Marketing services", dAr: "الاستراتيجية والهوية والتسويق الرقمي والإعلام والتصوير وبناء الحضور.", dEn: "Strategy, identity, digital marketing, media, filming and audience building." },
    { k: "ADDITIONAL", image: "gala-hall", ar: "خدمات مقترحة", en: "Proposed services", dAr: "خدمات قيد الاعتماد تُفتح بعد اكتمال الحصر واعتماد المالك.", dEn: "Services under approval, opened once the survey and owner approval are complete." },
  ];

  const steps = [
    { icon: FileSearch, ar: "اختر الخدمة أو صف حاجتك", en: "Choose a service or describe your need", dAr: "ابحث في الدليل، أو اسأل المساعد الذكي، أو اطلب خدمة غير موجودة.", dEn: "Search the catalogue, ask the AI assistant, or request a missing service." },
    { icon: ClipboardCheck, ar: "تدقيق الطلب", en: "Request audit", dAr: "يراجع فريق المنصة اكتمال الطلب وحساسيته قبل وصوله لأي مورد.", dEn: "The platform team checks completeness and sensitivity before any supplier sees it." },
    { icon: Handshake, ar: "عرض من مورد معتمد", en: "Offer from an approved supplier", dAr: "يصلك العرض مع رسم المنصة معلناً قبل الموافقة — لا رسوم مخفية.", dEn: "You receive the offer with the platform fee disclosed before approval — no hidden fees." },
    { icon: ShieldCheck, ar: "تنفيذ بنقاط تحقق", en: "Delivery by checkpoints", dAr: "مخرجات مرحلية تعتمدها جهتك، والدفعات مرتبطة بالاعتماد.", dEn: "Staged deliverables approved by your team; payments tied to approvals." },
    { icon: ScrollText, ar: "إغلاق وتقييم موثق", en: "Closure and verified rating", dAr: "اعتماد نهائي وتقييم مرتبط بطلب منفذ فعلاً عبر المنصة.", dEn: "Final approval and a rating tied to a request actually completed on the platform." },
  ];

  const pillars = [
    { icon: ShieldCheck, ar: "موردون معتمدون فقط", en: "Approved suppliers only", dAr: "لا يظهر للطلب ولا يُرشّح إلا مورد اكتملت وثائقه واعتمده مالك المنصة.", dEn: "Only suppliers with complete documents and owner approval are shown, orderable or recommended." },
    { icon: Percent, ar: "رسم منصة معلن", en: "Disclosed platform fee", dAr: s.fee.approved ? feeLabel(s.fee, true) : "يُعلن الرسم قبل أي موافقة، ولا تُقبل موافقة قبل اعتماده.", dEn: s.fee.approved ? feeLabel(s.fee, false) : "The fee is disclosed before any approval; no approval is accepted before it is set." },
    { icon: Lock, ar: "مناقصات مغلقة", en: "Sealed tenders", dAr: "عروض مختومة لا تُرى قبل الإغلاق، وتوضيحات تُنشر للجميع دون كشف السائل.", dEn: "Sealed bids hidden until close; clarifications published to all without revealing who asked." },
    { icon: Eye, ar: "سجل تدقيق غير قابل للتعديل", en: "Tamper-evident audit log", dAr: "كل إجراء حساس يُسجل في سجل متسلسل التجزئة يكشف أي تعديل.", dEn: "Every sensitive action is written to a hash-chained log that reveals any alteration." },
  ];

  return (
    <>
      {/* ── Hero ── */}
      <section className="grain relative isolate overflow-hidden bg-ink-950 text-ivory">
        <Image src={img("hero-stage")} alt="" fill priority sizes="100vw" className="-z-20 object-cover opacity-45" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-b from-ink-950/60 via-ink-950/70 to-ink-950" />
        <div className="absolute inset-0 -z-10 bg-lattice-dark opacity-70" />
        <StarMark animated className="pointer-events-none absolute -top-40 -end-40 -z-10 size-[34rem] text-gold-400/20 animate-spin-slow" />
        <div className="mx-auto max-w-7xl px-5 pt-20 pb-16 sm:px-8 lg:pt-28 lg:pb-24">
          <div className="max-w-3xl">
            <div className="animate-rise inline-flex items-center gap-2 rounded-full border border-gold-400/30 bg-ink-900/60 px-3.5 py-1.5 text-xs text-gold-200 backdrop-blur">
              <Sparkles className="size-3.5" /> {t("سوق خدمات الفعاليات في دولة الإمارات", "The event services marketplace for the UAE")}
            </div>
            <h1 className="animate-rise mt-6 font-display text-4xl leading-[1.15] sm:text-6xl" style={{ animationDelay: "120ms" }}>
              {t("كل خدمات فعاليتك،", "Every service your event needs,")}
              <br />
              <span className="text-gold-gradient">{t("من موردين موثقين وبمسار واضح.", "from verified suppliers, on a clear path.")}</span>
            </h1>
            <p className="animate-rise mt-6 max-w-2xl text-lg leading-relaxed text-ivory/75" style={{ animationDelay: "240ms" }}>
              {t("منصة واحدة تربط الجهات التي تقيم الفعاليات بموردي الخدمات الاستشارية والتنفيذية والتسويقية: طلب مدقق، عرض شفاف برسم معلن، تنفيذ بنقاط تحقق، ودفعات مرتبطة بالاعتماد.",
                "One platform linking event organisers with consulting, execution and marketing suppliers: audited requests, transparent offers with a disclosed fee, checkpoint-based delivery and approval-linked payments.")}
            </p>
            <form action={`/${l}/services`} className="animate-rise mt-9 flex max-w-2xl items-center gap-2 rounded-full border border-gold-400/25 bg-white/95 p-1.5 shadow-lift" style={{ animationDelay: "360ms" }} role="search">
              <Search className="ms-4 size-5 shrink-0 text-gold-500" aria-hidden />
              <label htmlFor="hero-q" className="sr-only">{t("ابحث عن خدمة", "Search for a service")}</label>
              <input id="hero-q" name="q" placeholder={t("مثال: خطة إدارة حشود لمهرجان خارجي", "e.g. crowd management plan for an outdoor festival")} className="h-12 min-w-0 flex-1 bg-transparent text-ink-900 placeholder:text-muted/80 focus:outline-none" />
              <button className="h-12 rounded-full bg-gradient-to-b from-gold-300 to-gold-500 px-6 font-medium text-ink-950 transition hover:brightness-105">{t("ابحث", "Search")}</button>
            </form>
            <div className="animate-rise mt-5 flex flex-wrap gap-3 text-sm" style={{ animationDelay: "480ms" }}>
              <ButtonLink href={`/${l}/register/entity`} variant="gold">{t("سجّل جهتك واطلب خدمة", "Register your organisation")}<Arrow className="size-4" /></ButtonLink>
              <ButtonLink href={`/${l}/register/supplier`} variant="outline" className="border-ivory/25 bg-transparent text-ivory hover:bg-white/5 hover:text-gold-200">{t("انضم كمورد", "Join as a supplier")}</ButtonLink>
              <ButtonLink href={`/${l}/assistant`} variant="ghost" className="text-ivory/80 hover:bg-white/5 hover:text-gold-200"><Sparkles className="size-4" />{t("اسأل المساعد الذكي", "Ask the AI assistant")}</ButtonLink>
            </div>
          </div>

          <dl className="animate-fade mt-16 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-gold-400/15 bg-gold-400/15 sm:grid-cols-4" style={{ animationDelay: "600ms" }}>
            {[
              [t("بطاقة خدمة في الدليل", "Service cards in the catalogue"), cardCount],
              [t("مجموعة خدمات", "Service groups"), nodes.length],
              [t("خدمة مفتوحة للطلب", "Services open to order"), openCount],
              [t("مورد معتمد", "Approved suppliers"), supplierCount],
            ].map(([k, v]) => (
              <div key={String(k)} className="bg-ink-950/80 px-5 py-6 backdrop-blur">
                <dd className="font-display text-4xl text-gold-200 tabular-nums"><CountUp to={Number(v)} /></dd>
                <dt className="mt-1 text-xs text-ivory/60">{k}</dt>
              </div>
            ))}
          </dl>
          {supplierCount === 0 && (
            <p className="mt-4 max-w-2xl text-xs leading-relaxed text-ivory/55">
              {t("المنصة في مرحلة الإطلاق: الدليل منشور بالكامل، وتُفتح الخدمات للطلب تباعاً بعد اكتمال حصر الموردين واعتمادهم. ", "The platform is launching: the full catalogue is published and services open for ordering as suppliers are surveyed and approved. ")}
              {FIXED.noSupplier[l]}.
            </p>
          )}
        </div>
      </section>

      {/* ── Service kinds ── */}
      <section className="mx-auto max-w-7xl px-5 py-20 sm:px-8">
        <div className="reveal flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-2xl">
            <div className="text-xs font-semibold tracking-[0.2em] text-gold-600 uppercase">{t("الدليل", "The catalogue")}</div>
            <h2 className="mt-3 font-display text-3xl text-ink-900 sm:text-4xl">{t("أربعة مسارات، دليل واحد موحّد", "Four tracks, one unified catalogue")}</h2>
            <p className="mt-3 text-muted">{t("كل بطاقة خدمة تحدد ما يشمله النطاق وما لا يشمله، والمتطلبات والوثائق، ونقاط التحقق — حتى تطلب بثقة.", "Every service card defines what is in and out of scope, the requirements and documents, and the checkpoints — so you can order with confidence.")}</p>
          </div>
          <ButtonLink href={`/${l}/services`} variant="outline">{t("تصفح كل الخدمات", "Browse all services")}<Arrow className="size-4" /></ButtonLink>
        </div>
        <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
          {kinds.map((k, i) => (
            <Link key={k.k} href={`/${l}/services?kind=${k.k}`} className="group reveal relative isolate flex min-h-[23rem] flex-col justify-end overflow-hidden rounded-3xl bg-ink-900 p-6 text-ivory shadow-lift" style={{ transitionDelay: `${i * 90}ms` }}>
              <Image src={img(k.image)} alt="" fill sizes="(min-width:1024px) 25vw, 50vw" className="-z-20 object-cover opacity-60 transition duration-1000 group-hover:scale-110" />
              <div className="absolute inset-0 -z-10 bg-gradient-to-t from-ink-950 via-ink-950/60 to-ink-950/10" />
              <div className="font-display text-5xl text-gold-300/90 tabular-nums">{String(kc(k.k)).padStart(2, "0")}</div>
              <h3 className="mt-2 font-display text-2xl">{ar ? k.ar : k.en}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ivory/70">{ar ? k.dAr : k.dEn}</p>
              <div className="mt-5 h-px w-12 bg-gold-400 transition-all duration-500 group-hover:w-24" />
            </Link>
          ))}
        </div>
      </section>

      {/* ── How it works ── */}
      <section className="relative overflow-hidden bg-ivory py-20">
        <div className="absolute inset-0 bg-lattice opacity-60" />
        <div className="relative mx-auto max-w-7xl px-5 sm:px-8">
          <div className="reveal mx-auto max-w-2xl text-center">
            <StarMark className="mx-auto size-10 text-gold-400" />
            <h2 className="mt-4 font-display text-3xl text-ink-900 sm:text-4xl">{t("مسار واحد واضح من الطلب إلى الإغلاق", "One clear path from request to closure")}</h2>
            <p className="mt-3 text-muted">{t("تعرف دائماً أين طلبك، ومن ينتظر ماذا، وما الذي اعتمدته.", "Always know where your request stands, who is waiting on what, and what you have approved.")}</p>
          </div>
          <ol className="mt-14 grid gap-6 md:grid-cols-5">
            {steps.map((st, i) => (
              <li key={i} className="reveal relative rounded-2xl border border-line bg-white/80 p-6 backdrop-blur" style={{ transitionDelay: `${i * 80}ms` }}>
                <div className="flex items-center justify-between">
                  <div className="grid size-11 place-items-center rounded-xl bg-ink-900 text-gold-300"><st.icon className="size-5" /></div>
                  <span className="font-display text-3xl text-gold-300">{i + 1}</span>
                </div>
                <h3 className="mt-5 font-display text-lg text-ink-900">{ar ? st.ar : st.en}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{ar ? st.dAr : st.dEn}</p>
              </li>
            ))}
          </ol>
          <div className="reveal mt-10 text-center"><ButtonLink href={`/${l}/how-it-works`} variant="ink">{t("التفاصيل الكاملة للمسار", "See the full journey")}<Arrow className="size-4" /></ButtonLink></div>
        </div>
      </section>

      {/* ── Groups ── */}
      <section className="mx-auto max-w-7xl px-5 py-20 sm:px-8">
        <div className="reveal max-w-2xl">
          <div className="text-xs font-semibold tracking-[0.2em] text-gold-600 uppercase">{t("مجموعات الخدمات", "Service groups")}</div>
          <h2 className="mt-3 font-display text-3xl text-ink-900 sm:text-4xl">{t("ابدأ من المجموعة الأقرب لحاجتك", "Start from the group closest to your need")}</h2>
        </div>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {nodes.map((n, i) => (
            <Link key={n.id} href={`/${l}/services?node=${n.slug}`} className="group reveal flex items-center gap-4 rounded-2xl border border-line bg-white p-3 pe-5 transition hover:border-gold-300 hover:shadow-soft" style={{ transitionDelay: `${(i % 6) * 50}ms` }}>
              <div className="relative size-20 shrink-0 overflow-hidden rounded-xl bg-ink-900">
                <Image src={img(GROUP_IMAGE[n.slug] ?? "event-hall")} alt="" fill sizes="80px" className="object-cover opacity-80 transition duration-700 group-hover:scale-110" />
              </div>
              <div className="min-w-0">
                <div className="font-medium text-ink-900">{pick(l, n, "name")}</div>
                <div className="mt-1 text-xs text-muted">{t(`${n._count.services} خدمة`, `${n._count.services} services`)}</div>
              </div>
              <Arrow className="ms-auto size-4 shrink-0 text-gold-500 opacity-0 transition group-hover:opacity-100" />
            </Link>
          ))}
        </div>
      </section>

      {/* ── Trust ── */}
      <section className="grain relative isolate overflow-hidden bg-ink-900 py-20 text-ivory">
        <Image src={img("dubai-skyline")} alt="" fill sizes="100vw" className="-z-20 object-cover opacity-15" />
        <div className="absolute inset-0 -z-10 bg-lattice-dark" />
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <div className="reveal max-w-2xl">
            <div className="text-xs font-semibold tracking-[0.2em] text-gold-300 uppercase">{t("ضمانات المنصة", "Platform safeguards")}</div>
            <h2 className="mt-3 font-display text-3xl sm:text-4xl">{t("ثقة مبنية في النظام، لا في الوعود", "Trust built into the system, not promises")}</h2>
          </div>
          <div className="mt-12 grid gap-px overflow-hidden rounded-3xl border border-gold-400/15 bg-gold-400/15 md:grid-cols-2 lg:grid-cols-4">
            {pillars.map((p, i) => (
              <div key={i} className="reveal bg-ink-900/90 p-7" style={{ transitionDelay: `${i * 80}ms` }}>
                <p.icon className="size-7 text-gold-300" />
                <h3 className="mt-5 font-display text-xl">{ar ? p.ar : p.en}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ivory/65">{ar ? p.dAr : p.dEn}</p>
              </div>
            ))}
          </div>
          <p className="mt-8 max-w-3xl text-xs text-ivory/50">{FIXED.noPromise[l]}</p>
        </div>
      </section>

      {/* ── Two audiences ── */}
      <section className="mx-auto grid max-w-7xl gap-6 px-5 py-20 sm:px-8 lg:grid-cols-2">
        {[
          { icon: Building2, image: "conference-setup", ar: "للجهات التي تقيم الفعاليات", en: "For event organisers", dAr: "جهات حكومية وشبه حكومية، منظمون، فنادق وأماكن، جامعات وأندية. أنشئ طلبات، قارن العروض، اعتمد المراحل، وادفع بثقة.", dEn: "Government and semi-government bodies, organisers, hotels and venues, universities and clubs. Create requests, compare offers, approve stages and pay with confidence.", href: "/register/entity", cta: t("سجّل جهتك", "Register your organisation") },
          { icon: Truck, image: "festival-lights", ar: "لموردي خدمات الفعاليات", en: "For event service suppliers", dAr: "استقبل طلبات مدققة جاهزة للتسعير، شارك في المناقصات، اقترح خدمات جديدة، وتابع مستحقاتك بوضوح.", dEn: "Receive audited, ready-to-price requests, bid in tenders, propose new services and track your payouts clearly.", href: "/register/supplier", cta: t("قدّم طلب انضمام", "Apply to join") },
        ].map((a) => (
          <div key={a.href} className="reveal group relative isolate overflow-hidden rounded-3xl bg-ink-950 p-8 text-ivory sm:p-10">
            <Image src={img(a.image)} alt="" fill sizes="50vw" className="-z-20 object-cover opacity-35 transition duration-1000 group-hover:scale-105" />
            <div className="absolute inset-0 -z-10 bg-gradient-to-tr from-ink-950 via-ink-950/80 to-transparent" />
            <a.icon className="size-8 text-gold-300" />
            <h3 className="mt-6 font-display text-3xl">{ar ? a.ar : a.en}</h3>
            <p className="mt-3 max-w-md leading-relaxed text-ivory/70">{ar ? a.dAr : a.dEn}</p>
            <ButtonLink href={`/${l}${a.href}`} className="mt-8">{a.cta}<Arrow className="size-4" /></ButtonLink>
          </div>
        ))}
      </section>

      {/* ── Missing service ── */}
      <section className="mx-auto max-w-7xl px-5 pb-24 sm:px-8">
        <div className="reveal flex flex-col items-start gap-6 rounded-3xl border border-gold-300/60 bg-gold-50/60 p-8 sm:flex-row sm:items-center sm:p-10">
          <div className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white text-gold-600 shadow-soft"><MessageSquareWarning className="size-7" /></div>
          <div className="flex-1">
            <h2 className="font-display text-2xl text-ink-900">{t("لم تجد الخدمة التي تحتاجها؟", "Can't find the service you need?")}</h2>
            <p className="mt-2 text-muted">{t("صف حاجتك وسنراجعها ونبحث عن مورد مناسب، ونبلغك بالنتيجة. لن نعدك بتوفرها قبل التحقق.", "Describe your need and we will review it, search for a suitable supplier and tell you the outcome. We won't promise availability before verifying it.")}</p>
          </div>
          <ButtonLink href={`/${l}/missing-service`} variant="ink">{t("اطلب خدمة غير موجودة", "Request a missing service")}</ButtonLink>
        </div>
      </section>
    </>
  );
}
