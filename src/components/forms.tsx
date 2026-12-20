"use client";
import { useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { CheckCircle2, AlertCircle, Loader2 } from "lucide-react";
import { btnClass, cx } from "./ui";

export type ActionState = { ok?: boolean; message?: string; error?: string; fieldErrors?: Record<string, string>; values?: Record<string, string> } | null;
export type FormAction = (prev: ActionState, fd: FormData) => Promise<ActionState>;

export function SubmitButton({ children, variant = "gold", size = "md", className, pendingText, name, value }: {
  children: ReactNode; variant?: Parameters<typeof btnClass>[0]; size?: Parameters<typeof btnClass>[1]; className?: string; pendingText?: string; name?: string; value?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" name={name} value={value} disabled={pending} aria-busy={pending} className={btnClass(variant, size, className)}>
      {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {pending && pendingText ? pendingText : children}
    </button>
  );
}

/**
 * Wraps a server action with useActionState. Field errors are exposed to children through
 * data attributes: inputs whose name matches get aria-invalid and an error message rendered below the form.
 */
export function ActionForm({ action, children, className, resetOnSuccess, encType }: {
  action: FormAction; children: ReactNode; className?: string; resetOnSuccess?: boolean; encType?: string;
}) {
  const [state, formAction] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    const form = ref.current;
    if (!form) return;
    form.querySelectorAll("[aria-invalid]").forEach((el) => el.removeAttribute("aria-invalid"));
    form.querySelectorAll("[data-field-error]").forEach((el) => el.remove());
    if (state?.fieldErrors) {
      let first: HTMLElement | null = null;
      for (const [name, msg] of Object.entries(state.fieldErrors)) {
        const el = form.querySelector<HTMLElement>(`[name="${CSS.escape(name)}"]`);
        if (!el) continue;
        el.setAttribute("aria-invalid", "true");
        const p = document.createElement("p");
        p.dataset.fieldError = "1";
        p.className = "mt-1 text-xs text-danger";
        p.setAttribute("role", "alert");
        p.textContent = msg;
        el.insertAdjacentElement("afterend", p);
        first ??= el;
      }
      first?.focus();
    }
    if (state?.ok && resetOnSuccess) form.reset();
  }, [state, resetOnSuccess]);
  return (
    <form ref={ref} action={formAction} className={className} encType={encType} noValidate>
      {children}
      <FormMessage state={state} />
    </form>
  );
}

export function FormMessage({ state }: { state: ActionState }) {
  if (!state || (!state.error && !state.message)) return null;
  const ok = state.ok && !state.error;
  return (
    <div role={ok ? "status" : "alert"} className={cx("mt-4 flex items-start gap-2 rounded-xl border px-4 py-3 text-sm animate-rise",
      ok ? "border-emerald-200 bg-emerald-50 text-success" : "border-red-200 bg-red-50 text-danger")}>
      {ok ? <CheckCircle2 className="mt-0.5 size-4 shrink-0" /> : <AlertCircle className="mt-0.5 size-4 shrink-0" />}
      <span>{state.error ?? state.message}</span>
    </div>
  );
}

/** Two-step confirmation for binding / irreversible actions, showing their effect (report §21). */
export function ConfirmSubmit({ label, confirmLabel, effect, variant = "gold", size = "md", name, value }: {
  label: ReactNode; confirmLabel: ReactNode; effect: ReactNode; variant?: Parameters<typeof btnClass>[0]; size?: Parameters<typeof btnClass>[1]; name?: string; value?: string;
}) {
  const [armed, setArmed] = useState(false);
  if (!armed) return <button type="button" className={btnClass(variant, size)} onClick={() => setArmed(true)}>{label}</button>;
  return (
    <div className="w-full rounded-xl border border-gold-300 bg-gold-50/70 p-4 animate-rise">
      <p className="mb-3 text-sm text-ink-800">{effect}</p>
      <div className="flex flex-wrap gap-2">
        <SubmitButton variant={variant} size="sm" name={name} value={value}>{confirmLabel}</SubmitButton>
        <button type="button" className={btnClass("ghost", "sm")} onClick={() => setArmed(false)}>✕</button>
      </div>
    </div>
  );
}
