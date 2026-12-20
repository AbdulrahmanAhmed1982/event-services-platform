"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Circle, Menu, X, type LucideIcon, Sparkles, Bell, UserRound, BookOpen, BookmarkCheck, Building2, ClipboardCheck, ClipboardList, FileBadge, FilePlus2, Gavel, Headset, Inbox, Landmark, LayoutDashboard, Lightbulb, ListTree, Mail, MessageSquareWarning, MessagesSquare, Radar, ScrollText, Settings, ShieldCheck, Star, Tags, Truck, UserCog, UsersRound, Wallet } from "lucide-react";
const ICONS: Record<string, LucideIcon> = { Sparkles, Bell, UserRound, BookOpen, BookmarkCheck, Building2, ClipboardCheck, ClipboardList, FileBadge, FilePlus2, Gavel, Headset, Inbox, Landmark, LayoutDashboard, Lightbulb, ListTree, Mail, MessageSquareWarning, MessagesSquare, Radar, ScrollText, Settings, ShieldCheck, Star, Tags, Truck, UserCog, UsersRound, Wallet };
import type { NavItem } from "./nav";
import { cx } from "@/components/ui";

export function Sidebar({ items, l, title, footer }: { items: NavItem[]; l: "ar" | "en"; title: string; footer: React.ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const active = (href: string) => {
    const full = `/${l}${href}`;
    if (href === "/app") return path === full;
    // pick the longest matching item so /app/requests/new doesn't also light /app/requests
    const best = items.map((i) => `/${l}${i.href}`).filter((h) => path === h || path.startsWith(h + "/")).sort((a, b) => b.length - a.length)[0];
    return best === full;
  };
  const nav = (
    <nav className="space-y-0.5" aria-label={title}>
      {items.map((it) => {
        const Icon = ICONS[it.icon] ?? Circle;
        const on = active(it.href);
        return (
          <Link key={it.href} href={`/${l}${it.href}`} onClick={() => setOpen(false)} aria-current={on ? "page" : undefined}
            className={cx("group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition", on ? "bg-gold-400/15 text-gold-200" : "text-ivory/70 hover:bg-white/5 hover:text-ivory")}>
            <Icon className={cx("size-4.5 shrink-0", on ? "text-gold-300" : "text-ivory/45 group-hover:text-gold-300")} />
            <span className="truncate">{l === "ar" ? it.ar : it.en}</span>
            {on && <span className="ms-auto size-1.5 rotate-45 bg-gold-300" />}
          </Link>
        );
      })}
    </nav>
  );
  return (
    <>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="fixed bottom-5 end-5 z-40 grid size-12 place-items-center rounded-full bg-ink-900 text-gold-300 shadow-lift lg:hidden" aria-label={title}>
        {open ? <X className="size-5" /> : <Menu className="size-5" />}
      </button>
      <aside className={cx("grain fixed inset-y-0 start-0 z-30 flex w-72 flex-col overflow-y-auto bg-ink-950 px-4 pt-22 pb-6 text-ivory transition-transform duration-300 lg:sticky lg:top-18 lg:h-[calc(100dvh-4.5rem)] lg:pt-6",
        open ? "translate-x-0" : "max-lg:ltr:-translate-x-full max-lg:rtl:translate-x-full")}>
        <div className="mb-4 px-3 text-[0.68rem] tracking-[0.2em] text-gold-300/70 uppercase">{title}</div>
        {nav}
        <div className="mt-auto pt-6">{footer}</div>
      </aside>
      {open && <div className="fixed inset-0 z-20 bg-ink-950/50 lg:hidden" onClick={() => setOpen(false)} aria-hidden />}
    </>
  );
}
