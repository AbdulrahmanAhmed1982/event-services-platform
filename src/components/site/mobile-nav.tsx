"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";

export function MobileNav({ items, extra, label }: { items: { href: string; label: string }[]; extra: { href: string; label: string }[]; label: string }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => { document.body.style.overflow = open ? "hidden" : ""; }, [open]);
  return (
    <div className="lg:hidden">
      <button type="button" aria-expanded={open} aria-label={label} onClick={() => setOpen((v) => !v)} className="grid size-10 place-items-center rounded-full text-ivory hover:bg-white/5">
        {open ? <X className="size-5" /> : <Menu className="size-5" />}
      </button>
      {open && (
        <div className="fixed inset-x-0 top-18 bottom-0 z-40 overflow-y-auto bg-ink-950/98 px-6 py-8 animate-fade">
          <nav className="flex flex-col gap-1">
            {[...items, ...extra].map((n, i) => (
              <Link key={n.href} href={n.href} style={{ animationDelay: `${i * 50}ms` }} className="animate-rise rounded-xl px-4 py-4 font-display text-xl text-ivory hover:bg-white/5 hover:text-gold-200">{n.label}</Link>
            ))}
          </nav>
        </div>
      )}
    </div>
  );
}
