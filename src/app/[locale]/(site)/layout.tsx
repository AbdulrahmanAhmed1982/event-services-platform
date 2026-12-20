import { SiteHeader } from "@/components/site/header";
import { SiteFooter } from "@/components/site/footer";
import { isLocale, type Locale } from "@/lib/i18n";
import { notFound } from "next/navigation";

export default async function SiteLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return (
    <>
      <SiteHeader l={locale as Locale} />
      <main id="main">{children}</main>
      <SiteFooter l={locale as Locale} />
    </>
  );
}
