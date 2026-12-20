import { redirect } from "next/navigation";
import { LogOut, UserCircle2 } from "lucide-react";
import Link from "next/link";
import { ctx } from "@/lib/page";
import { SiteHeader } from "@/components/site/header";
import { Sidebar } from "@/components/app/sidebar";
import { navFor } from "@/components/app/nav";
import { logout } from "@/server/auth-actions";
import { ENTITY_ROLES, PLATFORM_ROLES, SUPPLIER_ROLES } from "@/lib/constants";

export const metadata = { robots: { index: false } };

export default async function AppLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { l, t, user } = await ctx(params);
  if (!user) redirect(`/${l}/login`);
  const roleMap = user.kind === "ENTITY" ? ENTITY_ROLES : user.kind === "SUPPLIER" ? SUPPLIER_ROLES : PLATFORM_ROLES;
  const org = user.kind === "ENTITY" ? user.entity?.legalName : user.kind === "SUPPLIER" ? (user.supplier?.tradeName ?? user.supplier?.legalName) : t("فريق المنصة", "Platform team");
  const title = user.kind === "ENTITY" ? t("بوابة الجهة", "Organisation portal") : user.kind === "SUPPLIER" ? t("بوابة المورد", "Supplier portal") : t("لوحة إدارة المنصة", "Platform console");
  return (
    <>
      <SiteHeader l={l} />
      <div className="flex">
        <Sidebar l={l} items={navFor(user)} title={title} footer={
          <div className="space-y-2 rounded-2xl border border-white/10 bg-white/5 p-3 text-xs">
            <Link href={`/${l}/app/account`} className="flex items-center gap-2 text-ivory hover:text-gold-200"><UserCircle2 className="size-8 text-gold-300" /><span className="min-w-0"><span className="block truncate font-medium">{user.name}</span><span className="block truncate text-ivory/50">{org}</span></span></Link>
            <div className="text-ivory/50">{user.roles.map((r) => roleMap[r]?.[l] ?? r).join("، ")}</div>
            <form action={logout}><button className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-ivory/70 hover:bg-white/5 hover:text-gold-200"><LogOut className="size-4" />{t("تسجيل الخروج", "Sign out")}</button></form>
          </div>
        } />
        <main id="main" className="min-w-0 flex-1 px-5 py-8 sm:px-8 lg:px-10">{children}</main>
      </div>
    </>
  );
}
