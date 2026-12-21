import Link from "next/link";
import { Bell, LayoutDashboard } from "lucide-react";
import type { Locale } from "@/lib/i18n";
import { makeT } from "@/lib/i18n";
import { getSessionUser } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { db } from "@/lib/db";
import { LocaleSwitch } from "@/components/client";
import { ButtonLink, StarMark } from "@/components/ui";
import { MobileNav } from "./mobile-nav";
import { LaunchBanner } from "./launch-banner";

export async function SiteHeader({ l }: { l: Locale }) {
  const t = makeT(l);
  const [user, s] = await Promise.all([getSessionUser(), getSettings()]);
  const unread = user ? await db.notification.count({ where: { userId: user.id, readAt: null } }) : 0;
  const nav = [
    { href: `/${l}/services`, label: t("الخدمات", "Services") },
    { href: `/${l}/suppliers`, label: t("الموردون المعتمدون", "Approved suppliers") },
    { href: `/${l}/assistant`, label: t("المساعد الذكي", "AI assistant") },
    { href: `/${l}/how-it-works`, label: t("كيف تعمل المنصة", "How it works") },
    { href: `/${l}/contact`, label: t("خدمة المتعاملين", "Customer care") },
  ];
  return (
    <>
    <LaunchBanner l={l} s={s} />
    <header className="sticky top-0 z-50 border-b border-gold-400/15 bg-ink-950/95 text-ivory backdrop-blur-xl">
      <div className="mx-auto flex h-18 max-w-7xl items-center gap-3 px-4 sm:gap-6 sm:px-8">
        <Link href={`/${l}`} className="group flex min-w-0 items-center gap-3" aria-label={t(s.brandNameAr, s.brandNameEn)}>
          <StarMark className="size-9 shrink-0 text-gold-300 transition-transform duration-700 group-hover:rotate-45" />
          <div className="min-w-0 leading-tight">
            <div className="truncate font-display text-lg text-ivory">{t(s.brandNameAr, s.brandNameEn)}</div>
            <div className="hidden text-[0.68rem] tracking-[0.2em] text-gold-300/80 uppercase sm:block">{t("سوق خدمات الفعاليات", "Event services marketplace")}</div>
          </div>
        </Link>
        <nav className="ms-6 hidden items-center gap-1 lg:flex" aria-label={t("التنقل الرئيسي", "Main navigation")}>
          {nav.map((n) => (
            <Link key={n.href} href={n.href} className="rounded-full px-3.5 py-2 text-sm text-ivory/80 transition hover:bg-white/5 hover:text-gold-200">{n.label}</Link>
          ))}
        </nav>
        <div className="ms-auto flex shrink-0 items-center gap-1 sm:gap-2">
          <LocaleSwitch locale={l} label={l === "ar" ? "EN" : "ع"} />
          {user ? (
            <>
              <Link href={`/${l}/app/notifications`} className="relative grid size-10 place-items-center rounded-full text-ivory/80 hover:bg-white/5 hover:text-gold-200" aria-label={t("الإشعارات", "Notifications")}>
                <Bell className="size-5" />
                {unread > 0 && <span className="absolute -top-0.5 -end-0.5 min-w-5 rounded-full bg-gold-400 px-1 text-center text-[0.65rem] font-bold text-ink-950">{unread > 99 ? "99+" : unread}</span>}
              </Link>
              <span className="hidden sm:inline-flex"><ButtonLink href={`/${l}/app`} size="sm"><LayoutDashboard className="size-4" />{t("لوحتي", "My dashboard")}</ButtonLink></span>
            </>
          ) : (
            <>
              <Link href={`/${l}/login`} className="hidden rounded-full px-4 py-2 text-sm text-ivory/85 hover:text-gold-200 sm:block">{t("دخول", "Sign in")}</Link>
              <span className="hidden sm:inline-flex"><ButtonLink href={`/${l}/register`} size="sm">{t("انضم إلى المنصة", "Join the platform")}</ButtonLink></span>
            </>
          )}
          <MobileNav items={nav} extra={user ? [{ href: `/${l}/app`, label: t("لوحتي", "My dashboard") }] : [{ href: `/${l}/login`, label: t("دخول", "Sign in") }, { href: `/${l}/register`, label: t("انضم إلى المنصة", "Join the platform") }]} label={t("القائمة", "Menu")} />
        </div>
      </div>
    </header>
    </>
  );
}
