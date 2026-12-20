import "server-only";
import { notFound, redirect } from "next/navigation";
import { isLocale, makeT, type Locale } from "./i18n";
import { getSessionUser, type SessionUser } from "./session";
import { can, type Perm } from "./permissions";

export async function ctx(params: Promise<{ locale: string }>) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const l = locale as Locale;
  const user = await getSessionUser();
  return { l, t: makeT(l), user, ar: l === "ar", href: (p: string) => `/${l}${p}` };
}

/** Page guard: requires a signed-in user, optionally of a kind and/or holding a permission. */
export async function guard(params: Promise<{ locale: string }>, opts: { kind?: SessionUser["kind"] | SessionUser["kind"][]; perm?: Perm } = {}) {
  const c = await ctx(params);
  if (!c.user) redirect(`/${c.l}/login`);
  const kinds = opts.kind ? (Array.isArray(opts.kind) ? opts.kind : [opts.kind]) : null;
  if (kinds && !kinds.includes(c.user.kind)) redirect(`/${c.l}/app`);
  if (opts.perm && !can(c.user, opts.perm)) redirect(`/${c.l}/app?denied=1`);
  return { ...c, user: c.user };
}
