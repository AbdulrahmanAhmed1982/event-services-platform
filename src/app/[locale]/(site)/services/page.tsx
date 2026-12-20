import type { Metadata } from "next";
import Link from "next/link";
import { SearchX, Sparkles, MessageSquareWarning, Headset, SlidersHorizontal, BookmarkPlus } from "lucide-react";
import { ctx } from "@/lib/page";
import { db } from "@/lib/db";
import { pick } from "@/lib/i18n";
import { searchServices, type CatalogFilters } from "@/lib/catalog";
import { getSettings } from "@/lib/settings";
import { EMIRATES, EVENT_SIZES, KINDS, REQUEST_TYPES, optionsOf } from "@/lib/constants";
import { ButtonLink, Checkbox, Input, Select, btnClass, cx } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/forms";
import { ServiceTile } from "@/components/site/service-tile";
import { saveSearch } from "@/server/public-actions";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: locale === "ar" ? "دليل الخدمات" : "Service catalogue", alternates: { languages: { ar: "/ar/services", en: "/en/services" } } };
}

const KEYS = ["q", "kind", "node", "type", "size", "emirate", "open", "priced", "rated", "maxDays"] as const;

export default async function Services({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { l, t, user } = await ctx(params);
  const sp = await searchParams;
  const f: CatalogFilters = Object.fromEntries(KEYS.map((k) => [k, sp[k] || undefined]));
  const [cards, nodes, s] = await Promise.all([
    searchServices(f),
    db.taxonomyNode.findMany({ orderBy: { order: "asc" } }),
    getSettings(),
  ]);
  const active = KEYS.filter((k) => f[k]);
  if (active.length) await db.searchLog.create({ data: { query: f.q, filters: f as object, resultCount: cards.length } }).catch(() => {});
  const filters = Object.fromEntries(active.filter((k) => k !== "q").map((k) => [k, f[k]]));

  return (
    <div className="mx-auto max-w-7xl px-5 py-12 sm:px-8">
      <div className="animate-rise max-w-3xl">
        <div className="text-xs font-semibold tracking-[0.2em] text-gold-600 uppercase">{t("دليل الخدمات", "Service catalogue")}</div>
        <h1 className="mt-3 font-display text-4xl text-ink-900">{f.kind ? KINDS[f.kind]?.[l] : t("كل خدمات الفعاليات في دليل واحد", "Every event service in one catalogue")}</h1>
        <p className="mt-3 text-muted">{t("ابحث بالكلمات أو بالمرادفات، وصفِّ حسب نوع الخدمة والإمارة وحجم الفعالية. تظهر الخدمة قابلة للطلب فقط عند وجود مورد معتمد لها.", "Search by words or synonyms and filter by type, emirate and event size. A service is orderable only when an approved supplier exists for it.")}</p>
      </div>

      <div className="mt-10 grid gap-8 lg:grid-cols-[18rem_1fr]">
        {/* Filters */}
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <form className="space-y-4 rounded-2xl border border-line bg-white p-5 shadow-soft" role="search">
            <div className="flex items-center gap-2 font-display text-ink-900"><SlidersHorizontal className="size-4 text-gold-500" />{t("التصفية", "Filters")}</div>
            <div><label className="mb-1 block text-xs text-muted" htmlFor="q">{t("كلمات البحث", "Keywords")}</label><Input id="q" name="q" defaultValue={f.q} placeholder={t("مثال: حشود، إسعاف، صوت", "e.g. crowd, medical, audio")} /></div>
            <div><label className="mb-1 block text-xs text-muted" htmlFor="kind">{t("نوع الخدمة", "Service type")}</label><Select id="kind" name="kind" defaultValue={f.kind ?? ""} placeholder={t("الكل", "All")} options={optionsOf(KINDS, l)} /></div>
            <div><label className="mb-1 block text-xs text-muted" htmlFor="node">{t("المجموعة", "Group")}</label><Select id="node" name="node" defaultValue={f.node ?? ""} placeholder={t("الكل", "All")} options={nodes.map((n) => ({ value: n.slug, label: pick(l, n, "name") }))} /></div>
            <div><label className="mb-1 block text-xs text-muted" htmlFor="type">{t("نوع الطلب", "Request type")}</label><Select id="type" name="type" defaultValue={f.type ?? ""} placeholder={t("الكل", "All")} options={optionsOf(REQUEST_TYPES, l)} /></div>
            <div><label className="mb-1 block text-xs text-muted" htmlFor="emirate">{t("الإمارة", "Emirate")}</label><Select id="emirate" name="emirate" defaultValue={f.emirate ?? ""} placeholder={t("كل الإمارات", "All emirates")} options={optionsOf(EMIRATES, l)} /></div>
            <div><label className="mb-1 block text-xs text-muted" htmlFor="size">{t("حجم الفعالية", "Event size")}</label><Select id="size" name="size" defaultValue={f.size ?? ""} placeholder={t("أي حجم", "Any size")} options={optionsOf(EVENT_SIZES, l)} /></div>
            <div><label className="mb-1 block text-xs text-muted" htmlFor="maxDays">{t("أقصى مدة تنفيذ (أيام)", "Max duration (days)")}</label><Input id="maxDays" name="maxDays" type="number" min={1} defaultValue={f.maxDays} /></div>
            <div className="space-y-2 border-t border-line pt-4">
              <Checkbox name="open" value="1" defaultChecked={f.open === "1"} label={t("متاحة للطلب الآن فقط", "Orderable now only")} />
              <Checkbox name="priced" value="1" defaultChecked={f.priced === "1"} label={t("لها تسعير معتمد", "Has approved pricing")} />
              {s.visibility.ratingsToVisitors || user ? <Checkbox name="rated" value="1" defaultChecked={f.rated === "1"} label={t("لها تقييمات منشورة", "Has published ratings")} /> : null}
            </div>
            <div className="flex gap-2 pt-1">
              <button className={btnClass("gold", "md", "flex-1")}>{t("تطبيق", "Apply")}</button>
              {active.length > 0 && <Link href={`/${l}/services`} className={btnClass("ghost", "md")}>{t("مسح", "Clear")}</Link>}
            </div>
          </form>

          {user && active.length > 0 && (
            <ActionForm action={saveSearch} className="mt-4 space-y-3 rounded-2xl border border-gold-300/60 bg-gold-50/60 p-5" resetOnSuccess>
              <div className="flex items-center gap-2 text-sm font-medium text-ink-900"><BookmarkPlus className="size-4 text-gold-600" />{t("احفظ هذا البحث", "Save this search")}</div>
              <p className="text-xs text-muted">{t("نبلغك عند ظهور خدمة أو مورد معتمد جديد يطابقه.", "We'll notify you when a new matching service or approved supplier appears.")}</p>
              <Input name="name" placeholder={t("اسم البحث", "Search name")} defaultValue={f.q ?? ""} required />
              <input type="hidden" name="q" value={f.q ?? ""} />
              <input type="hidden" name="filters" value={JSON.stringify(filters)} />
              <SubmitButton size="sm" variant="ink">{t("حفظ", "Save")}</SubmitButton>
            </ActionForm>
          )}
        </aside>

        {/* Results */}
        <section aria-live="polite">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
            <span>{t(`${cards.length} خدمة`, `${cards.length} service(s)`)}{f.q ? t(` لـ «${f.q}»`, ` for “${f.q}”`) : ""}</span>
            <div className="flex flex-wrap gap-2">
              {Object.entries(KINDS).map(([k, v]) => (
                <Link key={k} href={`/${l}/services?kind=${k}`} className={cx("rounded-full border px-3 py-1 text-xs transition", f.kind === k ? "border-gold-400 bg-gold-50 text-gold-700" : "border-line bg-white hover:border-gold-300")}>{v[l]}</Link>
              ))}
            </div>
          </div>
          {cards.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-gold-300 bg-gold-50/40 p-10 text-center">
              <SearchX className="mx-auto size-10 text-gold-500" />
              <h2 className="mt-4 font-display text-2xl text-ink-900">{t("لا توجد نتائج مطابقة", "No matching results")}</h2>
              <p className="mx-auto mt-2 max-w-lg text-sm text-muted">{t("جرّب كلمات أقرب أو خفف التصفية، أو اختر أحد المسارات التالية ولن نتركك دون إجابة.", "Try closer words or fewer filters, or pick one of these routes — we won't leave you without an answer.")}</p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <ButtonLink href={`/${l}/assistant?q=${encodeURIComponent(f.q ?? "")}`}><Sparkles className="size-4" />{t("صف حاجتك للمساعد الذكي", "Describe it to the AI assistant")}</ButtonLink>
                <ButtonLink href={`/${l}/missing-service`} variant="ink"><MessageSquareWarning className="size-4" />{t("اطلب خدمة غير موجودة", "Request a missing service")}</ButtonLink>
                <ButtonLink href={`/${l}/contact`} variant="outline"><Headset className="size-4" />{t("تواصل مع خدمة المتعاملين", "Contact customer care")}</ButtonLink>
              </div>
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {cards.map((c) => <ServiceTile key={c.id} c={c} l={l} showRatings={s.visibility.ratingsToVisitors || !!user} />)}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
