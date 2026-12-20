"use client";
import { useActionState } from "react";
import { Sparkles, ShieldCheck } from "lucide-react";
import { SubmitButton } from "@/components/forms";
import { compareOffersAction } from "@/server/ai-actions";
import type { CompareOutput } from "@/lib/ai";

/** "Compare with AI" (S-25): guidance only — it lists differences and questions and never picks an offer. */
export function AiCompare({ requestId, l, disclosure }: { requestId: string; l: "ar" | "en"; disclosure: string }) {
  const [state, action] = useActionState(compareOffersAction, null);
  const t = (ar: string, en: string) => (l === "ar" ? ar : en);
  let out: CompareOutput | null = null;
  if (state?.ok && state.message) { try { out = JSON.parse(state.message) as CompareOutput; } catch { out = null; } }
  const diffs = out ? (l === "ar" ? out.differencesAr : out.differencesEn) : [];
  const qs = out ? (l === "ar" ? out.questionsAr : out.questionsEn) : [];
  return (
    <div className="mt-5 rounded-2xl border border-gold-300/50 bg-gold-50/40 p-5">
      <form action={action} className="flex flex-wrap items-center justify-between gap-3">
        <input type="hidden" name="requestId" value={requestId} />
        <p className="flex items-start gap-2 text-xs text-ink-700"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-gold-600" />{disclosure} {t("المقارنة إرشادية ولا تحسم الاختيار عنك.", "The comparison is guidance only and doesn't choose for you.")}</p>
        <SubmitButton size="sm" variant="outline" pendingText={t("جارٍ المقارنة…", "Comparing…")}><Sparkles className="size-4" />{t("قارن بمساعدة AI", "Compare with AI")}</SubmitButton>
      </form>
      {state?.error && <p role="alert" className="mt-3 text-sm text-danger">{state.error}</p>}
      {out && (
        <div className="mt-4 grid gap-4 text-sm md:grid-cols-2" aria-live="polite">
          <div>
            <p className="mb-1 font-medium text-ink-900">{t("الفروق", "Differences")}</p>
            {diffs.length ? <ul className="list-disc space-y-1 ps-5 text-ink-700">{diffs.map((d, i) => <li key={i}>{d}</li>)}</ul> : <p className="text-muted">{t("لا فروق جوهرية ظاهرة في البيانات المتاحة.", "No material differences visible in the available data.")}</p>}
          </div>
          <div>
            <p className="mb-1 font-medium text-ink-900">{t("أسئلة توضيح مقترحة", "Suggested clarification questions")}</p>
            <ul className="list-disc space-y-1 ps-5 text-ink-700">{qs.map((d, i) => <li key={i}>{d}</li>)}</ul>
          </div>
          <p className="text-xs text-muted md:col-span-2">{out.engine === "claude" ? t("بواسطة نموذج ذكاء اصطناعي", "By an AI model") : t("بقواعد مقارنة محلية (النموذج غير مفعّل)", "By local comparison rules (model not enabled)")} · {t("لك الحرية الكاملة في الاختيار دون إلزام بأقل سعر.", "You are free to choose; the lowest price is not required.")}</p>
        </div>
      )}
    </div>
  );
}
