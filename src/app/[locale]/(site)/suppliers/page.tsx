import type { Metadata } from "next";
import Link from "next/link";
import { Building2, MapPin, Star, SearchX } from "lucide-react";
import { ctx } from "@/lib/page";
import { db } from "@/lib/db";
import { pick } from "@/lib/i18n";
import { getSettings } from "@/lib/settings";
import { EMIRATES, FIXED, KINDS, LEVELS, optionsOf } from "@/lib/constants";
import { Badge, ButtonLink, Input, Select, btnClass, EmptyState } from "@/components/ui";
import type { Prisma } from "@/generated/prisma/client";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: locale === "ar" ? "الموردون المعتمدون" : "Approved suppliers" };
}

export default async function Suppliers({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { l, t, user, ar } = await ctx(params);
  const sp = await searchParams;
  const s = await getSettings();
  const where: Prisma.SupplierWhereInput = { status: "APPROVED" };
  const and: Prisma.SupplierWhereInput[] = [];
  if (sp.q) and.push({ OR: [{ tradeName: { contains: sp.q, mode: "insensitive" } }, { tradeNameEn: { contains: sp.q, mode: "insensitive" } }, { legalName: { contains: sp.q, mode: "insensitive" } }, { services: { some: { status: "APPROVED", service: { OR: [{ nameAr: { contains: sp.q, mode: "insensitive" } }, { nameEn: { contains: sp.q, mode: "insensitive" } }] } } } }] });
  if (sp.emirate) and.push({ OR: [{ emirate: sp.emirate }, { coverage: { has: sp.emirate } }] });
  if (sp.kind) and.push({ services: { some: { status: "APPROVED", service: { kind: sp.kind as never } } } });
  if (sp.level) and.push({ level: sp.level as never });
  if (and.length) where.AND = and;
  const suppliers = await db.supplier.findMany({
    where, orderBy: [{ level: "desc" }, { approvedAt: "asc" }],
    include: { services: { where: { status: "APPROVED" }, include: { service: { select: { nameAr: true, nameEn: true, kind: true } } } }, ratings: { where: { kind: "SUPPLIER", status: "PUBLISHED" }, select: { overall: true } } },
  });
  const showRatings = s.visibility.ratingsToVisitors || !!user;
  return (
    <div className="mx-auto max-w-7xl px-5 py-12 sm:px-8">
      <div className="animate-rise max-w-3xl">
        <div className="text-xs font-semibold tracking-[0.2em] text-gold-600 uppercase">{t("الموردون", "Suppliers")}</div>
        <h1 className="mt-3 font-display text-4xl text-ink-900">{t("موردون معتمدون فقط", "Approved suppliers only")}</h1>
        <p className="mt-3 text-muted">{t("لا يظهر هنا إلا مورد اكتملت وثائقه الأساسية واعتمده مالك المنصة. الموقوف أو منتهي الوثائق لا يظهر ولا يُطلب.", "Only suppliers with complete essential documents and owner approval appear here. Suspended suppliers or those with expired documents are hidden and cannot be ordered.")}</p>
      </div>
      <form className="mt-8 grid gap-3 rounded-2xl border border-line bg-white p-4 shadow-soft sm:grid-cols-[1fr_12rem_12rem_10rem_auto]" role="search">
        <Input name="q" defaultValue={sp.q} placeholder={t("اسم المورد أو الخدمة", "Supplier or service name")} aria-label={t("بحث", "Search")} />
        <Select name="emirate" defaultValue={sp.emirate ?? ""} placeholder={t("كل الإمارات", "All emirates")} options={optionsOf(EMIRATES, l)} aria-label={t("الإمارة", "Emirate")} />
        <Select name="kind" defaultValue={sp.kind ?? ""} placeholder={t("كل الأنواع", "All types")} options={optionsOf(KINDS, l)} aria-label={t("نوع الخدمة", "Service type")} />
        <Select name="level" defaultValue={sp.level ?? ""} placeholder={t("كل المستويات", "All levels")} options={optionsOf(LEVELS, l).filter((o) => o.value !== "NONE")} aria-label={t("المستوى", "Level")} />
        <button className={btnClass("gold")}>{t("بحث", "Search")}</button>
      </form>
      <div className="mt-8">
        {suppliers.length === 0 ? (
          <EmptyState icon={sp.q || sp.emirate || sp.kind ? <SearchX className="size-6" /> : <Building2 className="size-6" />}
            title={sp.q || sp.emirate || sp.kind ? t("لا يوجد مورد معتمد مطابق", "No matching approved supplier") : t("لا موردين معتمدين بعد", "No approved suppliers yet")}
            description={sp.q || sp.emirate || sp.kind ? t("يمكنك طلب البحث عن مورد لحاجتك، وسنبلغك بالنتيجة.", "You can ask us to search for a supplier and we'll tell you the outcome.") : `${FIXED.noSupplier[l]}. ${t("يجري حصر الموردين واعتمادهم.", "Supplier survey and approval are in progress.")}`}
            action={<div className="flex flex-wrap justify-center gap-2"><ButtonLink href={`/${l}/missing-service`}>{t("اطلب البحث عن مورد", "Ask us to find a supplier")}</ButtonLink><ButtonLink href={`/${l}/register/supplier`} variant="outline">{t("أنت مورد؟ انضم", "Are you a supplier? Join")}</ButtonLink></div>} />
        ) : (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {suppliers.map((x) => {
              const avg = x.ratings.length ? x.ratings.reduce((a, r) => a + Number(r.overall), 0) / x.ratings.length : null;
              return (
                <Link key={x.id} href={`/${l}/suppliers/${x.id}`} className="reveal group rounded-2xl border border-line bg-white p-6 shadow-soft transition hover:-translate-y-1 hover:border-gold-300 hover:shadow-lift">
                  <div className="flex items-start justify-between gap-3">
                    <div className="grid size-12 place-items-center rounded-xl bg-ink-900 font-display text-xl text-gold-300">{((ar ? x.tradeName : x.tradeNameEn) ?? x.legalName).slice(0, 1)}</div>
                    {x.level !== "NONE" && <Badge tone="gold">{LEVELS[x.level][l]}</Badge>}
                  </div>
                  <h2 className="mt-4 font-display text-xl text-ink-900">{(ar ? x.tradeName : x.tradeNameEn ?? x.tradeName) ?? x.legalName}</h2>
                  {s.visibility.supplierCodeToVisitors && x.code && <div className="text-xs text-muted">{x.code}</div>}
                  <div className="mt-2 flex items-center gap-1.5 text-xs text-muted"><MapPin className="size-3.5" />{EMIRATES[x.emirate]?.[l]}{x.coverage.length ? ` · ${t("يغطي", "covers")} ${x.coverage.length}` : ""}</div>
                  <p className="mt-3 line-clamp-2 text-sm text-muted">{pick(l, x, "bio")}</p>
                  <div className="mt-4 flex flex-wrap gap-1.5">{x.services.slice(0, 3).map((ss) => <Badge key={ss.id} dot={false}>{pick(l, ss.service, "name")}</Badge>)}{x.services.length > 3 && <Badge dot={false}>+{x.services.length - 3}</Badge>}</div>
                  {showRatings && <div className="mt-4 flex items-center gap-1.5 text-xs text-ink-700"><Star className="size-3.5 text-gold-500" />{avg !== null ? `${avg.toFixed(1)} / 5 · ${x.ratings.length}` : FIXED.noRating[l]}</div>}
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
