import { MessageSquareWarning, Plus } from "lucide-react";
import { guard } from "@/lib/page";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { MISSING_STATUS } from "@/lib/constants";
import { ActionForm, ConfirmSubmit, SubmitButton } from "@/components/forms";
import { ButtonLink, EmptyState, Notice, PageHeader, Section, TF } from "@/components/ui";
import { StatusBadge } from "@/components/app/bits";
import { answerMissing } from "@/server/ops-actions";
import { cancelMissing } from "@/server/portal-actions";

export default async function MyMissing({ params }: { params: Promise<{ locale: string }> }) {
  const { l, t, user } = await guard(params, { kind: "ENTITY" });
  const rows = await db.missingServiceRequest.findMany({ where: { entityId: user.entityId! }, orderBy: { createdAt: "desc" } });
  const cards = await db.serviceCard.findMany({ where: { id: { in: rows.map((r) => r.convertedServiceId).filter(Boolean) as string[] } }, select: { id: true, slug: true, nameAr: true, nameEn: true } });
  return (
    <div className="max-w-4xl">
      <PageHeader title={t("خدمات غير موجودة", "Missing services")} description={t("لا وعد بتوفير الخدمة أو سعر أو موعد قبل اتفاق مورد معتمد وتسعير معتمد.", "No promise of availability, price or timing before an approved supplier and approved pricing.")} actions={<ButtonLink href={`/${l}/missing-service`}><Plus className="size-4" />{t("طلب خدمة غير موجودة", "Request a missing service")}</ButtonLink>} />
      {rows.length === 0 ? <Section><EmptyState icon={<MessageSquareWarning className="size-6" />} title={t("لا طلبات", "No requests")} /></Section> : (
        <div className="space-y-4">
          {rows.map((m) => {
            const card = cards.find((c) => c.id === m.convertedServiceId);
            return (
              <Section key={m.id} title={<span className="flex flex-wrap items-center gap-2"><span dir="ltr">{m.ref}</span><StatusBadge status={m.status} map={MISSING_STATUS} l={l} /></span>} subtitle={fmtDate(m.createdAt, l)}>
                <p className="whitespace-pre-wrap text-sm">{m.description}</p>
                {m.publicNote && <Notice tone="neutral">{m.publicNote}</Notice>}
                {card && ["CONVERTED", "AVAILABLE"].includes(m.status) && <div className="mt-3"><ButtonLink href={`/${l}/app/requests/new?service=${card.slug}`} size="sm">{t(`اطلب «${card.nameAr}»`, `Request “${card.nameEn}”`)}</ButtonLink></div>}
                {m.status === "AWAITING_CLARIFICATION" && (
                  <ActionForm action={answerMissing} className="mt-3 space-y-2"><input type="hidden" name="id" value={m.id} /><Notice tone="warning" title={t("سؤال من المنصة", "Question from the platform")}>{m.clarification}</Notice><TF name="reply" label={t("توضيحك", "Your clarification")} multiline={3} required /><SubmitButton size="sm">{t("إرسال التوضيح", "Send clarification")}</SubmitButton></ActionForm>
                )}
                {!["AVAILABLE", "UNAVAILABLE", "CANCELLED", "CONVERTED"].includes(m.status) && <ActionForm action={cancelMissing} className="mt-3"><input type="hidden" name="id" value={m.id} /><ConfirmSubmit size="sm" variant="ghost" label={t("إلغاء الطلب", "Cancel request")} confirmLabel={t("تأكيد", "Confirm")} effect={t("يتوقف البحث عن هذه الخدمة.", "The search for this service stops.")} /></ActionForm>}
              </Section>
            );
          })}
        </div>
      )}
    </div>
  );
}
