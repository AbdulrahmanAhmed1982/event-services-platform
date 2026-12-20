import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { Cormorant_Garamond, IBM_Plex_Sans_Arabic, Reem_Kufi } from "next/font/google";
import { dirOf, isLocale, locales, type Locale } from "@/lib/i18n";
import { getSettings } from "@/lib/settings";
import { DraftKeeper, RevealInit } from "@/components/client";
import "../globals.css";

const display = Reem_Kufi({ subsets: ["arabic", "latin"], weight: ["400", "500", "600", "700"], variable: "--font-display-ar", display: "swap" });
const latin = Cormorant_Garamond({ subsets: ["latin"], weight: ["500", "600", "700"], variable: "--font-display-en", display: "swap" });
const body = IBM_Plex_Sans_Arabic({ subsets: ["arabic", "latin"], weight: ["300", "400", "500", "600", "700"], variable: "--font-body", display: "swap" });

export function generateStaticParams() { return locales.map((locale) => ({ locale })); }

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const s = await getSettings();
  const ar = locale === "ar";
  const name = ar ? s.brandNameAr : s.brandNameEn;
  return {
    metadataBase: new URL(process.env.APP_URL ?? "http://localhost:3000"),
    title: { default: ar ? `${name} — سوق خدمات الفعاليات الموثق` : `${name} — The verified event services marketplace`, template: `%s · ${name}` },
    description: ar
      ? "سوق إلكتروني متخصص يجمع الجهات التي تقيم الفعاليات بموردي خدمات الفعاليات الموثقين: استشارية وتنفيذية وتسويقية، بطلبات مدققة ونقاط تحقق ورسم منصة معلن."
      : "A specialised marketplace connecting event organisers with verified event service suppliers — consulting, execution and marketing — with audited requests, checkpoints and a disclosed platform fee.",
    alternates: { languages: { ar: "/ar", en: "/en" } },
    openGraph: { type: "website", locale: ar ? "ar_AE" : "en_AE", siteName: name },
  };
}

export const viewport: Viewport = { themeColor: "#0a1530", width: "device-width", initialScale: 1 };

export default async function RootLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return (
    <html lang={locale} dir={dirOf(locale as Locale)} className={`${display.variable} ${latin.variable} ${body.variable}`}>
      <body className="min-h-dvh">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:start-3 focus:z-[100] focus:rounded-full focus:bg-gold-300 focus:px-4 focus:py-2 focus:text-ink-950">
          {locale === "ar" ? "تخطي إلى المحتوى" : "Skip to content"}
        </a>
        {children}
        <RevealInit />
        <DraftKeeper />
      </body>
    </html>
  );
}
