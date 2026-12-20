import { guard } from "@/lib/page";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Checkbox, Notice, PageHeader, Section } from "@/components/ui";
import { acceptAgreement } from "@/server/auth-actions";

export default async function AgreementPage({ params }: { params: Promise<{ locale: string }> }) {
  const { l, t, user } = await guard(params, { kind: ["ENTITY", "SUPPLIER"] });
  const type = user.kind === "ENTITY" ? "ENTITY" : "SUPPLIER";
  const current = await db.agreement.findFirst({ where: { type, isCurrent: true } });
  const accepted = current ? await db.agreementAcceptance.findFirst({ where: { agreementId: current.id, ...(user.entityId ? { entityId: user.entityId } : { supplierId: user.supplierId }) }, orderBy: { acceptedAt: "desc" } }) : null;
  const history = await db.agreementAcceptance.findMany({ where: user.entityId ? { entityId: user.entityId } : { supplierId: user.supplierId }, include: { agreement: true }, orderBy: { acceptedAt: "desc" } });
  const admin = user.roles.includes(type === "ENTITY" ? "ENTITY_ADMIN" : "SUPPLIER_ADMIN");
  if (!current) return <div className="max-w-3xl"><PageHeader title={t("الاتفاقية", "Agreement")} /><Notice tone="warning">{t("لا توجد نسخة منشورة حالياً.", "No version is published right now.")}</Notice></div>;
  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader title={l === "ar" ? current.titleAr : current.titleEn} description={t(`النسخة ${current.version} — نُشرت ${fmtDate(current.publishedAt, l)}`, `Version ${current.version} — published ${fmtDate(current.publishedAt, l)}`)} />
      {accepted ? <Notice tone="success">{t(`قبلت جهتك هذه النسخة في ${fmtDate(accepted.acceptedAt, l, true)}.`, `Your organisation accepted this version on ${fmtDate(accepted.acceptedAt, l, true)}.`)}</Notice>
        : <Notice tone="warning" title={t("نسخة جديدة تحتاج قبولك", "A new version needs your acceptance")}>{current.changeNote ?? t("راجع النص ثم اقبله.", "Review the text, then accept it.")}</Notice>}
      <Section title={t("الملخص", "Summary")}><p className="whitespace-pre-wrap text-sm">{l === "ar" ? current.summaryAr : current.summaryEn}</p></Section>
      <Section title={t("النص الكامل", "Full text")}><div className="max-h-[32rem] overflow-y-auto whitespace-pre-wrap text-sm leading-relaxed">{l === "ar" ? current.bodyAr : current.bodyEn}</div></Section>
      {!accepted && (admin ? (
        <ActionForm action={acceptAgreement} className="space-y-3">
          <input type="hidden" name="agreementId" value={current.id} />
          <Checkbox name="agree" label={t("قرأت الاتفاقية وأقبلها نيابة عن منشأتي", "I have read the agreement and accept it on behalf of my organisation")} />
          <SubmitButton>{t("قبول النسخة", "Accept this version")}</SubmitButton>
        </ActionForm>
      ) : <Notice tone="neutral">{t("القبول من صلاحية مدير الحساب.", "Only the account admin can accept.")}</Notice>)}
      {history.length > 0 && <Section title={t("سجل القبول", "Acceptance history")}>{history.map((h) => <div key={h.id} className="flex justify-between border-b border-line py-2 text-sm last:border-0"><span>{t("النسخة", "Version")} {h.agreement.version}</span><span className="text-muted">{fmtDate(h.acceptedAt, l, true)}</span></div>)}</Section>}
    </div>
  );
}
