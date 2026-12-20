import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MapPin, ShieldCheck, Star, CalendarCheck, Users, Truck, FileCheck2 } from "lucide-react";
import { ctx } from "@/lib/page";
import { db } from "@/lib/db";
import { pick } from "@/lib/i18n";
import { getSettings } from "@/lib/settings";
import { fmtDate } from "@/lib/format";
import { fmtMoney } from "@/lib/money";
import { DOC_TYPES, EMIRATES, EVENT_SIZES, FIXED, KINDS, LEVELS, PRICE_UNITS } from "@/lib/constants";
import { Badge, ButtonLink, Card, KV } from "@/components/ui";

type P = { params: Promise<{ locale: string; id: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { locale, id } = await params;
  const x = await db.supplier.findFirst({ where: { id, status: "APPROVED" }, select: { tradeName: true, tradeNameEn: true, legalName: true } });
  if (!x) return {};
  return { title: (locale === "ar" ? x.tradeName : x.tradeNameEn) ?? x.legalName };
}

export default async function SupplierCard({ params }: P) {
  const { l, t, user, ar } = await ctx(params);
  const { id } = await params;
  const s = await getSettings();
  // Only approved suppliers are visible (report §3.4). Staff can open any supplier from the console.
  const x = await db.supplier.findFirst({
    where: { id, status: "APPROVED" },
    include: {
      services: { where: { status: "APPROVED" }, include: { service: { include: { node: true } }, pricing: { where: { status: "APPROVED" } } } },
      documents: { where: { status: { in: ["VALID", "EXPIRING"] } }, select: { docType: true, expiryDate: true, status: true } },
      ratings: { where: { kind: "SUPPLIER", status: "PUBLISHED" }, orderBy: { createdAt: "desc" }, take: 20 },
    },
  });
  if (!x) notFound();
  const name = (ar ? x.tradeName : x.tradeNameEn ?? x.tradeName) ?? x.legalName;
  const showRatings = s.visibility.ratingsToVisitors || !!user;
  const showPrices = s.visibility.pricesToVisitors || !!user;
  const avg = x.ratings.length ? x.ratings.reduce((a, r) => a + Number(r.overall), 0) / x.ratings.length : null;
  const docTypes = [...new Set(x.documents.map((d) => d.docType))];

  return (
    <div className="mx-auto max-w-6xl px-5 py-12 sm:px-8">
      <div className="animate-rise flex flex-wrap items-start gap-6">
        <div className="grid size-20 place-items-center rounded-2xl bg-ink-900 font-display text-4xl text-gold-300 shadow-lift">{name.slice(0, 1)}</div>
        <div className="flex-1">
          <div className="flex flex-wrap gap-2">
            <Badge tone="success">{t("مورد معتمد", "Approved supplier")}</Badge>
            {x.level !== "NONE" && <Badge tone="gold">{LEVELS[x.level][l]}</Badge>}
          </div>
          <h1 className="mt-3 font-display text-4xl text-ink-900">{name}</h1>
          <div className="mt-2 flex flex-wrap gap-4 text-sm text-muted">
            <span className="flex items-center gap-1.5"><MapPin className="size-4" />{EMIRATES[x.emirate]?.[l]}{x.city ? `، ${x.city}` : ""}</span>
            {s.visibility.supplierCodeToVisitors && x.code && <span>{x.code}</span>}
            {x.lastVerifiedAt && <span className="flex items-center gap-1.5"><ShieldCheck className="size-4 text-gold-500" />{t("آخر تحقق: ", "Last verified: ")}{fmtDate(x.lastVerifiedAt, l)}</span>}
          </div>
        </div>
      </div>

      <div className="mt-10 grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-6">
          {pick(l, x, "bio") && <Card className="p-6"><h2 className="font-display text-lg">{t("نبذة", "About")}</h2><p className="mt-3 leading-relaxed whitespace-pre-line text-ink-800">{pick(l, x, "bio")}</p></Card>}
          <Card className="p-6">
            <h2 className="font-display text-lg">{t("الخدمات المعتمدة", "Approved services")}</h2>
            <ul className="mt-4 divide-y divide-line">
              {x.services.map((ss) => (
                <li key={ss.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                  <div>
                    <Link href={`/${l}/services/${ss.service.slug}`} className="font-medium text-ink-900 hover:text-gold-600">{pick(l, ss.service, "name")}</Link>
                    <div className="text-xs text-muted">{KINDS[ss.service.kind][l]} · {pick(l, ss.service.node, "name")}{ss.share ? ` · ${ss.share}` : ""}</div>
                  </div>
                  <div className="text-end text-sm">
                    {ss.pricing.length && showPrices ? ss.pricing.map((p) => <div key={p.id} className="text-gold-700">{fmtMoney(p.price, l)} / {PRICE_UNITS[p.unit]?.[l]}</div>)
                      : <span className="text-xs text-muted">{ss.pricing.length ? t("السعر بعد الدخول", "Price after sign-in") : FIXED.pricePending[l]}</span>}
                  </div>
                </li>
              ))}
            </ul>
          </Card>
          <Card className="p-6">
            <h2 className="font-display text-lg">{t("القدرات والجاهزية", "Capabilities & readiness")}</h2>
            <div className="mt-4">
              <KV items={[
                [t("التغطية الجغرافية", "Coverage"), x.coverage.map((e) => EMIRATES[e]?.[l]).join("، ")],
                [t("السفر خارج التغطية", "Travel beyond coverage"), x.canTravel ? t("متاح", "Available") + (x.travelNote ? ` — ${x.travelNote}` : "") : t("غير متاح", "Not available")],
                [t("حجم الفريق", "Team size"), x.teamSize?.toString()],
                [t("أقصى عدد طلبات متزامنة", "Max concurrent requests"), x.maxConcurrent?.toString()],
                [t("أقل مدة إشعار (أيام)", "Minimum notice (days)"), x.minLeadDays?.toString()],
                [t("أحجام الفعاليات", "Event sizes"), x.eventSizes.map((e) => EVENT_SIZES[e]?.[l]).join("، ")],
                [t("الجاهزية للطلبات العاجلة", "Urgent readiness"), x.urgentReadiness],
                [t("ساعات العمل", "Working hours"), x.workingHours],
                [t("المعدات", "Equipment"), x.equipment],
                [t("ما لا يقدمه", "Not offered"), x.notOffered],
              ]} />
            </div>
          </Card>
          {showRatings && (
            <Card className="p-6">
              <h2 className="flex items-center gap-2 font-display text-lg"><Star className="size-5 text-gold-500" />{t("التقييمات الموثقة", "Verified ratings")}</h2>
              {avg === null ? <p className="mt-3 text-sm text-muted">{FIXED.noRating[l]}</p> : (
                <>
                  <div className="mt-3 font-display text-3xl">{avg.toFixed(1)} <span className="text-base text-muted">/ 5 · {x.ratings.length}</span></div>
                  <ul className="mt-4 space-y-3">
                    {x.ratings.map((r) => (
                      <li key={r.id} className="rounded-xl bg-ivory p-4 text-sm">
                        <div className="flex justify-between text-xs text-muted"><span>{t("جهة نفذت طلباً عبر المنصة", "Entity with a completed request")}</span><span>{Number(r.overall).toFixed(1)}/5 · {fmtDate(r.createdAt, l)}</span></div>
                        {r.comment && <p className="mt-2 text-ink-800">{r.comment}</p>}
                        {r.reply && <p className="mt-2 border-s-2 border-gold-300 ps-3 text-ink-700"><span className="text-xs text-gold-700">{t("رد المورد: ", "Supplier reply: ")}</span>{r.reply}</p>}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </Card>
          )}
        </div>
        <aside className="space-y-4">
          <Card className="space-y-3 p-5 text-sm">
            <div className="flex items-center gap-2"><FileCheck2 className="size-4 text-gold-500" />{t("وثائق سارية تم التحقق منها:", "Verified valid documents:")}</div>
            <div className="flex flex-wrap gap-1.5">{docTypes.length ? docTypes.map((d) => <Badge key={d} tone="success">{DOC_TYPES[d]?.[l]}</Badge>) : <span className="text-muted">—</span>}</div>
            <p className="text-xs text-muted">{t("لا تُعرض ملفات الوثائق للعامة؛ يراجعها فريق المنصة.", "Document files are not public; the platform team reviews them.")}</p>
          </Card>
          <Card className="space-y-2 p-5 text-sm">
            <div className="flex items-center gap-2"><CalendarCheck className="size-4 text-gold-500" />{t("معتمد منذ ", "Approved since ")}{fmtDate(x.approvedAt, l)}</div>
            {x.teamSize && <div className="flex items-center gap-2"><Users className="size-4 text-gold-500" />{t(`فريق من ${x.teamSize}`, `Team of ${x.teamSize}`)}</div>}
            {x.canTravel && <div className="flex items-center gap-2"><Truck className="size-4 text-gold-500" />{t("يقدم خارج نطاقه بالترتيب المسبق", "Serves beyond coverage by arrangement")}</div>}
          </Card>
          <p className="text-xs leading-relaxed text-muted">{t("لحماية الطرفين، يتم التواصل والتعاقد والدفع عبر المنصة فقط. لا تُعرض بيانات التواصل المباشر.", "To protect both sides, contact, contracting and payment happen only through the platform. Direct contact details are not shown.")}</p>
          {user?.kind === "ENTITY" && x.services[0] && <ButtonLink href={`/${l}/app/requests/new?service=${x.services[0].service.slug}&supplier=${x.id}`} className="w-full">{t("اطلب من هذا المورد", "Request from this supplier")}</ButtonLink>}
        </aside>
      </div>
    </div>
  );
}
