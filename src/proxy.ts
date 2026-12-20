import { NextResponse, type NextRequest } from "next/server";

const LOCALES = ["ar", "en"];

/** Locale routing: every page lives under /ar or /en. Picks cookie, then Accept-Language, else Arabic. */
export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (LOCALES.some((l) => pathname === `/${l}` || pathname.startsWith(`/${l}/`))) return NextResponse.next();
  const cookie = req.cookies.get("locale")?.value;
  const accept = req.headers.get("accept-language") ?? "";
  const locale = cookie && LOCALES.includes(cookie) ? cookie : /^en/i.test(accept) && !/ar/i.test(accept.split(",")[0]) ? "en" : "ar";
  const url = req.nextUrl.clone();
  url.pathname = `/${locale}${pathname === "/" ? "" : pathname}`;
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!api|_next|images|favicon.ico|robots.txt|sitemap.xml|icon|.*\\..*).*)"],
};
