import "server-only";
import { z } from "zod";
import { headers } from "next/headers";
import type { ActionState } from "@/components/forms";
import { getSessionUser, type SessionUser } from "./session";
import { can, type Perm } from "./permissions";

export async function actionLocale(): Promise<"ar" | "en"> {
  const h = await headers();
  const ref = h.get("referer") ?? "";
  return /\/en(\/|$|\?)/.test(new URL(ref, "http://x").pathname) ? "en" : "ar";
}

export class ActionError extends Error {
  constructor(public ar: string, public en: string, public fieldErrors?: Record<string, string>) { super(en); }
}
export const fail = (ar: string, en: string, fieldErrors?: Record<string, string>): never => { throw new ActionError(ar, en, fieldErrors); };

/** Wraps a server action: auth, permission, zod parsing, bilingual error mapping. */
export function act<S extends z.ZodTypeAny>(
  opts: { schema?: S; perm?: Perm; kind?: SessionUser["kind"]; public?: boolean },
  fn: (input: z.infer<S>, ctx: { user: SessionUser; ar: boolean; fd: FormData }) => Promise<ActionState | void>,
) {
  return async (_prev: ActionState, fd: FormData): Promise<ActionState> => {
    const ar = (await actionLocale()) === "ar";
    const user = await getSessionUser();
    if (!opts.public) {
      if (!user) return { error: ar ? "انتهت الجلسة. سجّل الدخول من جديد." : "Your session has ended. Please sign in again." };
      if (opts.kind && user.kind !== opts.kind) return { error: ar ? "لا تملك صلاحية هذا الإجراء." : "You are not allowed to do this." };
      if (opts.perm && !can(user, opts.perm)) return { error: ar ? "لا تملك صلاحية هذا الإجراء." : "You are not allowed to do this." };
    }
    let input: unknown = Object.fromEntries([...fd.keys()].map((k) => {
      const all = fd.getAll(k);
      return [k, all.length > 1 ? all : all[0]];
    }));
    if (opts.schema) {
      const parsed = opts.schema.safeParse(input);
      if (!parsed.success) {
        const fieldErrors: Record<string, string> = {};
        for (const issue of parsed.error.issues) {
          const key = String(issue.path[0] ?? "");
          fieldErrors[key] ??= ar ? (issue.message.startsWith("ar:") ? issue.message.split("|")[0].slice(3) : "قيمة غير صالحة") : (issue.message.includes("|en:") ? issue.message.split("|en:")[1] : "Invalid value");
        }
        return { error: ar ? "يرجى تصحيح الحقول المشار إليها." : "Please correct the highlighted fields.", fieldErrors };
      }
      input = parsed.data;
    }
    try {
      const res = await fn(input as z.infer<S>, { user: user as SessionUser, ar, fd });
      return res ?? { ok: true, message: ar ? "تم الحفظ." : "Saved." };
    } catch (e) {
      if (e instanceof ActionError) return { error: ar ? e.ar : e.en, fieldErrors: e.fieldErrors };
      // Let Next.js redirect()/notFound() propagate
      if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_")) throw e;
      console.error("[action]", e);
      return { error: ar ? "حدث خطأ غير متوقع. لم يحفظ أي تغيير." : "Something went wrong. No change was saved." };
    }
  };
}

/** Zod helpers with bilingual messages: msg("مطلوب","Required") */
export const msg = (ar: string, en: string) => `ar:${ar}|en:${en}`;
export const req = (min = 1) => z.string().trim().min(min, msg("هذا الحقل مطلوب", "This field is required"));
export const opt = () => z.string().trim().optional().transform((v) => (v ? v : undefined));
export const email = () => z.string().trim().toLowerCase().email(msg("بريد إلكتروني غير صالح", "Invalid email address"));
export const strongPassword = () =>
  z.string().min(10, msg("كلمة المرور 10 أحرف على الأقل", "Password must be at least 10 characters"))
    .regex(/[A-Za-z]/, msg("يجب أن تحتوي حرفاً", "Must contain a letter")).regex(/\d/, msg("يجب أن تحتوي رقماً", "Must contain a number"));
export const optInt = () => z.preprocess((v) => (v === "" || v == null ? undefined : Number(v)), z.number().int().nonnegative().optional());
export const optNum = () => z.preprocess((v) => (v === "" || v == null ? undefined : Number(v)), z.number().nonnegative().optional());
export const optDate = () => z.preprocess((v) => (v ? new Date(String(v)) : undefined), z.date().optional());
export const checkbox = () => z.preprocess((v) => v === "on" || v === "true" || v === "1", z.boolean());
export const list = () => z.preprocess((v) => (v == null ? [] : (Array.isArray(v) ? v : [v]).filter((x) => typeof x === "string" && x !== "")), z.array(z.string()));
