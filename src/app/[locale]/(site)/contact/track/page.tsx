import { ctx } from "@/lib/page";
import { db } from "@/lib/db";
import { sha256 } from "@/lib/crypto";
import { fmtDate } from "@/lib/format";
import { CASE_CATEGORY, CASE_KIND, CASE_PRIORITY, CASE_STATUS } from "@/lib/constants";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, Card, Input, KV, Notice, TF, btnClass } from "@/components/ui";
import { replyCase } from "@/server/public-actions";

export default async function Track({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ ref?: string; token?: string; new?: string }> }) {
  const { l, t, user } = await ctx(params);
  const sp = await searchParams;
  const c = sp.ref ? await db.customerCase.findUnique({ where: { ref: sp.ref.trim().toUpperCase() }, include: { messages: { where: { side: { not: "INTERNAL" } }, orderBy: { createdAt: "asc" } } } }) : null;
  const allowed = c && ((user && (c.createdById === user.id || (user.entityId && c.entityId === user.entityId))) || (sp.token && c.guestTokenHash === sha256(sp.token)));
  return (
    <div className="mx-auto max-w-3xl px-5 py-12 sm:px-8">
      <h1 className="font-display text-3xl text-ink-900">{t("متابعة بلاغ", "Track a case")}</h1>
      {sp.new && allowed && <div className="mt-5"><Notice tone="success" title={t(`تم استلام بلاغك برقم ${c!.ref}`, `Case ${c!.ref} received`)}>{sp.token ? t(`احتفظ برمز المتابعة: ${sp.token} — أرسلناه أيضاً إلى بريدك.`, `Keep your tracking code: ${sp.token} — we also emailed it to you.`) : t("يمكنك متابعته من لوحتك أيضاً.", "You can also follow it from your dashboard.")}</Notice></div>}
      {!allowed && (
        <form className="mt-6 grid gap-3 rounded-2xl border border-line bg-white p-5 shadow-soft sm:grid-cols-[1fr_1fr_auto]">
          <Input name="ref" defaultValue={sp.ref} placeholder="CASE-2026-00001" aria-label={t("رقم البلاغ", "Case reference")} dir="ltr" required />
          {!user && <Input name="token" defaultValue={sp.token} placeholder={t("رمز المتابعة", "Tracking code")} aria-label={t("رمز المتابعة", "Tracking code")} dir="ltr" />}
          <button className={btnClass("gold")}>{t("عرض", "Show")}</button>
          {sp.ref && <p className="text-sm text-danger sm:col-span-3">{t("لم نجد بلاغاً بهذه البيانات.", "No case matches these details.")}</p>}
        </form>
      )}
      {allowed && c && (
        <div className="mt-6 space-y-5">
          <Card className="p-6">
            <div className="flex flex-wrap items-center justify-between gap-2"><div className="font-display text-xl">{c.subject}</div><Badge tone={c.status === "RESOLVED" ? "success" : "gold"}>{CASE_STATUS[c.status]?.[l]}</Badge></div>
            <div className="mt-4"><KV cols={3} items={[[t("الرقم", "Ref"), c.ref], [t("النوع", "Type"), CASE_KIND[c.kind]?.[l]], [t("التصنيف", "Category"), CASE_CATEGORY[c.category]?.[l]], [t("الأولوية", "Priority"), CASE_PRIORITY[c.priority]?.[l]], [t("تاريخ الإنشاء", "Opened"), fmtDate(c.createdAt, l, true)], [t("موعد الاستجابة", "Response due"), fmtDate(c.dueAt, l, true)]]} /></div>
            {c.decision && <div className="mt-4"><Notice tone="success" title={t("القرار", "Decision")}>{c.decision}</Notice></div>}
          </Card>
          <Card className="divide-y divide-line">
            {c.messages.map((m) => (
              <div key={m.id} className={`p-5 ${m.side === "CUSTOMER" ? "" : "bg-gold-50/40"}`}>
                <div className="text-xs text-muted">{m.side === "CUSTOMER" ? t("أنت", "You") : t("خدمة المتعاملين", "Customer care")} · {fmtDate(m.createdAt, l, true)}</div>
                <p className="mt-1.5 whitespace-pre-line text-sm text-ink-800">{m.body}</p>
              </div>
            ))}
          </Card>
          {c.status !== "RESOLVED" && (
            <ActionForm action={replyCase} className="space-y-3" resetOnSuccess>
              <input type="hidden" name="ref" value={c.ref} /><input type="hidden" name="token" value={sp.token ?? ""} />
              <TF name="body" label={t("إضافة رد أو معلومة", "Add a reply or information")} multiline={3} required />
              <SubmitButton variant="ink">{t("إرسال", "Send")}</SubmitButton>
            </ActionForm>
          )}
        </div>
      )}
    </div>
  );
}
