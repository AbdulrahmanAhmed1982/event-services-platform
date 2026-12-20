import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ShieldCheck, Hourglass, Star, CheckCircle2, XCircle, FileText, ListChecks, Info, Sparkles, Gavel, Building2, ArrowLeft, ArrowRight } from "lucide-react";
import { ctx } from "@/lib/page";
import { db } from "@/lib/db";
import { pick } from "@/lib/i18n";
import { approvedLinkWhere } from "@/lib/catalog";
import { getSettings } from "@/lib/settings";
import { fmtMoney, feeLabel } from "@/lib/money";
import { CARD_STATUS, EMIRATES, EVENT_SIZES, FIXED, KINDS, PRICE_UNITS, REQUEST_TYPES, LEVELS } from "@/lib/constants";
import { GROUP_IMAGE, KIND_IMAGE, img } from "@/lib/visuals";
import { Badge, ButtonLink, Card, Notice } from "@/components/ui";

type P = { params: Promise<{ locale: string; slug: string }> };

async function load(slug: string) {
  return db.serviceCard.findUnique({
    where: { slug },
    include: {
      node: true,
      checkpoints: { orderBy: { order: "asc" } },
      suppliers: { where: approvedLinkWhere, include: { supplier: true, pricing: { where: { status: "APPROVED", OR: [{ validUntil: null }, { validUntil: { gte: new Date() } }] } } } },
      ratings: { where: { kind: "SERVICE", status: "PUBLISHED" }, orderBy: { createdAt: "desc" }, take: 10 },
    },
  });
}

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { locale, slug } = await params;
  const c = await db.serviceCard.findUnique({ where: { slug }, select: { nameAr: true, nameEn: true, summaryAr: true, summaryEn: true } });
  if (!c) return {};
  const ar = locale === "ar";
  return { title: ar ? c.nameAr : c.nameEn, description: ar ? c.summaryAr : c.summaryEn, alternates: { languages: { ar: `/ar/services/${slug}`, en: `/en/services/${slug}` } } };
}

export default async function ServicePage({ params }: P) {
  const { l, t, user, ar } = await ctx(params);
  const { slug } = await params;
  const [c, s] = await Promise.all([load(slug), getSettings()]);
  if (!c || c.status === "SUSPENDED") notFound();
  const Arrow = ar ? ArrowLeft : ArrowRight;
  const orderable = c.status === "OPEN" && c.suppliers.length > 0;
  const showPrices = s.visibility.pricesToVisitors || !!user;
  const showRatings = s.visibility.ratingsToVisitors || !!user;
  const priced = c.suppliers.flatMap((x) => x.pricing.map((p) => ({ ...p, supplier: x.supplier })));
  const avg = c.ratings.length ? c.ratings.reduce((a, r) => a + Number(r.overall), 0) / c.ratings.length : null;
  const image = c.image ?? GROUP_IMAGE[c.node.slug] ?? KIND_IMAGE[c.kind];
  const canOrder = user?.kind === "ENTITY";

  const lines = (v?: string | null) => (v ?? "").split(/\n|؛|;/).map((x) => x.trim()).filter(Boolean);
  const block = (title: string, icon: React.ReactNode, body: string | null | undefined, empty: string) => (
    <Card className="p-6">
      <h2 className="flex items-center gap-2 font-display text-lg text-ink-900">{icon}{title}</h2>
      {lines(body).length ? (
        <ul className="mt-4 space-y-2 text-sm leading-relaxed text-ink-800">{lines(body).map((x, i) => <li key={i} className="flex gap-2"><span className="mt-2 size-1.5 shrink-0 rotate-45 bg-gold-400" />{x}</li>)}</ul>
      ) : <p className="mt-3 text-sm text-muted">{empty}</p>}
    </Card>
  );
  const pendingCard = t("يُستكمل عند اعتماد البطاقة من مالك المنصة.", "To be completed when the platform owner approves the card.");

  return (
    <>
      <section className="grain relative isolate overflow-hidden bg-ink-950 text-ivory">
        <Image src={img(image)} alt="" fill priority sizes="100vw" className="-z-20 object-cover opacity-35" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-ink-950 via-ink-950/80 to-ink-950/40" />
        <div className="mx-auto max-w-7xl px-5 pt-10 pb-14 sm:px-8">
          <nav className="text-xs text-ivory/60" aria-label={t("مسار التنقل", "Breadcrumb")}>
            <Link href={`/${l}/services`} className="hover:text-gold-200">{t("الخدمات", "Services")}</Link>
            <span className="mx-2">/</span>
            <Link href={`/${l}/services?kind=${c.kind}`} className="hover:text-gold-200">{KINDS[c.kind][l]}</Link>
            <span className="mx-2">/</span>
            <Link href={`/${l}/services?node=${c.node.slug}`} className="hover:text-gold-200">{pick(l, c.node, "name")}</Link>
          </nav>
          <div className="animate-rise mt-6 flex flex-wrap gap-2">
            {orderable ? <Badge tone="success">{t("متاحة للطلب", "Orderable")}</Badge> : <Badge tone="gold">{CARD_STATUS[c.status][l]}</Badge>}
            {c.conflictCheck && <Badge tone="warning">{t("تستلزم فحص تعارض مصالح", "Conflict check required")}</Badge>}
          </div>
          <h1 className="animate-rise mt-4 max-w-4xl font-display text-3xl leading-tight sm:text-5xl">{pick(l, c, "name")}</h1>
          <p className="animate-rise mt-5 max-w-3xl text-lg leading-relaxed text-ivory/75">{pick(l, c, "summary")}</p>
        </div>
      </section>

      <div className="mx-auto grid max-w-7xl gap-8 px-5 py-12 sm:px-8 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-6">
          {pick(l, c, "scopeNote") && <Notice tone="warning" icon={<Info className="size-4" />} title={t("ملاحظة نطاق", "Scope note")}>{pick(l, c, "scopeNote")}</Notice>}
          {pick(l, c, "description") && <Card className="p-6"><p className="leading-relaxed whitespace-pre-line text-ink-800">{pick(l, c, "description")}</p></Card>}
          <div className="grid gap-6 md:grid-cols-2">
            {block(t("ما يشمله النطاق", "What's included"), <CheckCircle2 className="size-5 text-success" />, pick(l, c, "includes"), pendingCard)}
            {block(t("ما لا يشمله", "What's not included"), <XCircle className="size-5 text-danger" />, pick(l, c, "excludes"), pendingCard)}
          </div>
          {block(t("متطلبات الطلب من الجهة", "What the requesting entity must provide"), <ListChecks className="size-5 text-gold-500" />, pick(l, c, "requirements"), pendingCard)}
          <div className="grid gap-6 md:grid-cols-2">
            {block(t("المستندات المطلوبة", "Required documents"), <FileText className="size-5 text-gold-500" />, pick(l, c, "documents"), pendingCard)}
            {block(t("حدود المسؤولية", "Responsibility limits"), <ShieldCheck className="size-5 text-gold-500" />, pick(l, c, "responsibility"), FIXED.noPromise[l])}
          </div>

          <Card className="p-6">
            <h2 className="font-display text-lg text-ink-900">{t("نقاط التحقق والقبول", "Checkpoints & acceptance")}</h2>
            <p className="mt-1 text-sm text-muted">{t("تُنفذ الخدمة على مراحل، وتعتمد جهتك كل مرحلة قبل الانتقال والدفع المرتبط بها.", "The service is delivered in stages; your team approves each stage before moving on and releasing the linked payment.")}</p>
            <ol className="mt-5 space-y-4">
              {c.checkpoints.map((cp, i) => (
                <li key={cp.id} className="flex gap-4">
                  <div className="grid size-9 shrink-0 place-items-center rounded-full border border-gold-300 bg-gold-50 font-display text-gold-700">{i + 1}</div>
                  <div><div className="font-medium text-ink-900">{pick(l, cp, "title")}</div>{pick(l, cp, "evidence") && <div className="mt-0.5 text-sm text-muted">{t("دليل الإنجاز: ", "Evidence: ")}{pick(l, cp, "evidence")}</div>}</div>
                </li>
              ))}
            </ol>
          </Card>

          <Card className="p-6">
            <h2 className="flex items-center gap-2 font-display text-lg text-ink-900"><Building2 className="size-5 text-gold-500" />{t("الموردون المعتمدون لهذه الخدمة", "Approved suppliers for this service")}</h2>
            {c.suppliers.length === 0 ? (
              <p className="mt-3 text-sm text-muted">{FIXED.noSupplier[l]}</p>
            ) : (
              <ul className="mt-4 divide-y divide-line">
                {c.suppliers.map((x) => (
                  <li key={x.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div>
                      <Link href={`/${l}/suppliers/${x.supplier.id}`} className="font-medium text-ink-900 hover:text-gold-600">{(ar ? x.supplier.tradeName : x.supplier.tradeNameEn ?? x.supplier.tradeName) ?? x.supplier.legalName}</Link>
                      <div className="text-xs text-muted">{EMIRATES[x.supplier.emirate]?.[l]}{x.share ? ` · ${x.share}` : ""}</div>
                    </div>
                    {x.supplier.level !== "NONE" && <Badge tone="gold">{LEVELS[x.supplier.level][l]}</Badge>}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {showRatings && (
            <Card className="p-6">
              <h2 className="flex items-center gap-2 font-display text-lg text-ink-900"><Star className="size-5 text-gold-500" />{t("التقييمات", "Ratings")}</h2>
              {avg === null ? <p className="mt-3 text-sm text-muted">{FIXED.noRating[l]}</p> : (
                <>
                  <div className="mt-3 font-display text-3xl text-ink-900">{avg.toFixed(1)} <span className="text-base text-muted">/ 5 · {t(`${c.ratings.length} تقييم موثق`, `${c.ratings.length} verified rating(s)`)}</span></div>
                  <ul className="mt-4 space-y-3">{c.ratings.filter((r) => r.comment).map((r) => <li key={r.id} className="rounded-xl bg-ivory p-4 text-sm text-ink-800">“{r.comment}”<div className="mt-1 text-xs text-muted">{t("جهة منفذة عبر المنصة", "Verified entity")} · {Number(r.overall).toFixed(1)}/5</div></li>)}</ul>
                </>
              )}
            </Card>
          )}
        </div>

        {/* Sidebar */}
        <aside className="space-y-5 lg:sticky lg:top-24 lg:self-start">
          <Card className="overflow-hidden">
            <div className="bg-ink-900 p-5 text-ivory">
              <div className="text-xs text-gold-200">{t("السعر", "Price")}</div>
              {priced.length && showPrices ? (
                <ul className="mt-2 space-y-1.5 text-sm">
                  {priced.slice(0, 4).map((p) => <li key={p.id} className="flex justify-between gap-2"><span className="text-ivory/70">{(ar ? p.supplier.tradeName : p.supplier.tradeNameEn) ?? p.supplier.legalName}</span><span className="font-medium text-gold-200">{fmtMoney(p.price, l)} / {PRICE_UNITS[p.unit]?.[l]}</span></li>)}
                </ul>
              ) : priced.length ? (
                <p className="mt-2 text-sm text-ivory/80">{t("الأسعار المعتمدة تظهر بعد تسجيل الدخول.", "Approved prices are shown after signing in.")}</p>
              ) : (
                <p className="mt-2 font-display text-lg leading-snug">{FIXED.pricePending[l]}</p>
              )}
              <p className="mt-3 text-xs text-ivory/55">{t("رسم المنصة: ", "Platform fee: ")}{feeLabel(s.fee, ar)}</p>
            </div>
            <div className="space-y-3 p-5 text-sm">
              <div className="flex items-start gap-2"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-gold-500" />{c.suppliers.length ? t(`${c.suppliers.length} مورد معتمد`, `${c.suppliers.length} approved supplier(s)`) : FIXED.noSupplier[l]}</div>
              {c.durationNote || c.durationDays ? <div className="flex items-start gap-2"><Hourglass className="mt-0.5 size-4 shrink-0 text-gold-500" />{c.durationDays ? t(`مدة تقديرية ${c.durationDays} يوم`, `Approx. ${c.durationDays} days`) : c.durationNote}</div> : null}
              <div className="flex flex-wrap gap-1.5 pt-1">{c.requestTypes.map((rt) => <Badge key={rt} dot={false}>{REQUEST_TYPES[rt]?.[l]}</Badge>)}</div>
              {c.eventSizes.length > 0 && <div className="text-xs text-muted">{t("أحجام الفعاليات: ", "Event sizes: ")}{c.eventSizes.map((x) => EVENT_SIZES[x]?.[l]).join("، ")}</div>}
              {c.emirates.length > 0 && <div className="text-xs text-muted">{t("الإمارات: ", "Emirates: ")}{c.emirates.map((x) => EMIRATES[x]?.[l]).join("، ")}</div>}
            </div>
            <div className="space-y-2 border-t border-line p-5">
              {orderable ? (
                canOrder ? <ButtonLink href={`/${l}/app/requests/new?service=${c.slug}`} className="w-full">{t("اطلب هذه الخدمة", "Request this service")}<Arrow className="size-4" /></ButtonLink>
                  : user ? <Notice tone="neutral">{t("الطلب متاح لحسابات الجهات فقط.", "Ordering is available to entity accounts only.")}</Notice>
                  : <ButtonLink href={`/${l}/login?next=/${l}/app/requests/new?service=${c.slug}`} className="w-full">{t("سجّل الدخول لطلب الخدمة", "Sign in to request")}</ButtonLink>
              ) : (
                <>
                  <Notice tone="gold">{t("الخدمة غير مفتوحة للطلب بعد. يمكنك تسجيل اهتمامك وسنبلغك عند توفر مورد معتمد.", "This service isn't open for orders yet. Register your interest and we'll notify you when an approved supplier is available.")}</Notice>
                  <ButtonLink href={`/${l}/missing-service?service=${encodeURIComponent(pick(l, c, "name"))}`} variant="ink" className="w-full">{t("سجّل اهتمامك بالخدمة", "Register interest")}</ButtonLink>
                </>
              )}
              {canOrder && c.status === "OPEN" && <ButtonLink href={`/${l}/app/tenders/new?service=${c.slug}`} variant="outline" className="w-full"><Gavel className="size-4" />{t("اطرح مناقصة مغلقة", "Run a sealed tender")}</ButtonLink>}
              <ButtonLink href={`/${l}/assistant?service=${c.slug}`} variant="ghost" className="w-full"><Sparkles className="size-4" />{t("اسأل المساعد عن هذه الخدمة", "Ask the assistant about it")}</ButtonLink>
            </div>
          </Card>
          <p className="px-1 text-xs leading-relaxed text-muted">{FIXED.noPromise[l]}</p>
        </aside>
      </div>
    </>
  );
}
