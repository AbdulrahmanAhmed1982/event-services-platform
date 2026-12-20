import Link from "next/link";
import Image from "next/image";
import { ArrowUpLeft, ShieldCheck, Star, Hourglass } from "lucide-react";
import type { Locale } from "@/lib/i18n";
import { makeT, pick } from "@/lib/i18n";
import type { CatalogCard } from "@/lib/catalog";
import { KINDS, CARD_STATUS, FIXED } from "@/lib/constants";
import { GROUP_IMAGE, KIND_IMAGE, img } from "@/lib/visuals";
import { Badge } from "@/components/ui";

export function ServiceTile({ c, l, showRatings = true }: { c: CatalogCard; l: Locale; showRatings?: boolean }) {
  const t = makeT(l);
  const image = c.image ?? GROUP_IMAGE[c.node.slug] ?? KIND_IMAGE[c.kind];
  return (
    <Link href={`/${l}/services/${c.slug}`} className="group reveal flex flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-soft transition duration-500 hover:-translate-y-1 hover:border-gold-300 hover:shadow-lift">
      <div className="relative h-36 overflow-hidden bg-ink-900">
        <Image src={img(image)} alt="" fill sizes="(min-width:1024px) 33vw, 100vw" className="object-cover opacity-70 transition duration-700 group-hover:scale-105 group-hover:opacity-85" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink-950/90 via-ink-950/30 to-transparent" />
        <div className="absolute inset-x-4 bottom-3 flex items-end justify-between gap-2">
          <span className="text-[0.7rem] tracking-[0.14em] text-gold-200 uppercase">{KINDS[c.kind]?.[l]}</span>
          {c.orderable ? <Badge tone="success" className="bg-emerald-50/95">{t("متاحة للطلب", "Orderable")}</Badge> : <Badge tone="gold" className="bg-gold-50/95">{CARD_STATUS[c.status]?.[l]}</Badge>}
        </div>
      </div>
      <div className="flex flex-1 flex-col p-5">
        <div className="text-xs text-gold-600">{pick(l, c.node, "name")}</div>
        <h3 className="mt-1 font-display text-lg leading-snug text-ink-900">{pick(l, c, "name")}</h3>
        <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-muted">{pick(l, c, "summary")}</p>
        <div className="mt-auto space-y-1.5 pt-4 text-xs">
          <div className="flex items-center gap-1.5 text-ink-700">
            <ShieldCheck className="size-3.5 text-gold-500" />
            {c.approvedSuppliers > 0 ? t(`${c.approvedSuppliers} مورد معتمد`, `${c.approvedSuppliers} approved supplier(s)`) : FIXED.noSupplier[l]}
          </div>
          <div className="flex items-center gap-1.5 text-ink-700">
            <Hourglass className="size-3.5 text-gold-500" />
            {c.hasApprovedPricing ? t("تسعير معتمد — يظهر في العرض", "Approved pricing — shown in the offer") : FIXED.pricePending[l]}
          </div>
          {showRatings && (
            <div className="flex items-center gap-1.5 text-ink-700">
              <Star className="size-3.5 text-gold-500" />
              {c.rating ? `${c.rating.avg.toFixed(1)} / 5 · ${t(`${c.rating.count} تقييم`, `${c.rating.count} rating(s)`)}` : FIXED.noRating[l]}
            </div>
          )}
        </div>
        <div className="mt-4 flex items-center gap-1 text-sm font-medium text-gold-600">
          {t("تفاصيل الخدمة", "Service details")}
          <ArrowUpLeft className="size-4 transition group-hover:-translate-x-0.5 ltr:rotate-90" />
        </div>
      </div>
    </Link>
  );
}
