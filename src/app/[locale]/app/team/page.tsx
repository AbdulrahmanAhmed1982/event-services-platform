import { guard } from "@/lib/page";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { fmtMoney } from "@/lib/money";
import { ENTITY_ROLES, SUPPLIER_ROLES, optionsOf } from "@/lib/constants";
import { ActionForm, ConfirmSubmit, SubmitButton } from "@/components/forms";
import { Badge, CheckGroup, Input, Notice, PageHeader, Section, TF, Table, Td } from "@/components/ui";
import { inviteMember, updateMember } from "@/server/portal-actions";

export default async function Team({ params }: { params: Promise<{ locale: string }> }) {
  const { l, t, user } = await guard(params, { kind: ["ENTITY", "SUPPLIER"] });
  const isEntity = user.kind === "ENTITY";
  const admin = user.roles.includes(isEntity ? "ENTITY_ADMIN" : "SUPPLIER_ADMIN");
  const members = await db.user.findMany({ where: isEntity ? { entityId: user.entityId } : { supplierId: user.supplierId }, orderBy: { createdAt: "asc" } });
  const roleOpts = optionsOf(isEntity ? ENTITY_ROLES : SUPPLIER_ROLES, l);
  return (
    <div className="max-w-6xl space-y-6">
      <PageHeader title={isEntity ? t("المستخدمون والتفويض", "Users & delegation") : t("مستخدمو المنشأة", "Company users")}
        description={isEntity ? t("كل إجراء يحتاج دوراً مفوضاً، والموافقات المالية محكومة بالحد المالي لكل مفوض.", "Every action needs a delegated role, and financial approvals are capped by each user's financial limit.") : t("وزّع الصلاحيات على فريقك؛ الحساب البنكي من صلاحية المدير فقط.", "Split permissions across your team; the bank account is admin-only.")} />
      {!admin && <Notice tone="neutral">{t("إدارة المستخدمين من صلاحية مدير الحساب.", "Only the account admin can manage users.")}</Notice>}
      <Section>
        <Table head={[t("المستخدم", "User"), t("الأدوار", "Roles"), ...(isEntity ? [t("الحد المالي", "Financial limit")] : []), t("الحالة", "Status"), t("آخر دخول", "Last sign-in"), ""]}>
          {members.map((m) => (
            <tr key={m.id} className="align-top">
              <Td>{m.name}{m.id === user.id && <Badge tone="gold" className="ms-1">{t("أنت", "You")}</Badge>}<div className="text-xs text-muted" dir="ltr">{m.email}</div>{m.title && <div className="text-xs text-muted">{m.title}</div>}</Td>
              <Td className="min-w-72">{admin ? (
                <ActionForm action={updateMember} className="space-y-2">
                  <input type="hidden" name="userId" value={m.id} /><input type="hidden" name="mode" value="roles" />
                  <CheckGroup name="roles" label="" options={roleOpts} defaults={m.roles} />
                  {isEntity && <Input name="financialLimit" type="number" min="0" step="1" defaultValue={m.financialLimit?.toString() ?? ""} placeholder={t("حد مالي (فارغ = بلا حد)", "Financial limit (empty = none)")} className="py-1.5 text-xs" dir="ltr" />}
                  <SubmitButton size="sm" variant="outline">{t("حفظ", "Save")}</SubmitButton>
                </ActionForm>
              ) : m.roles.map((r) => roleOpts.find((o) => o.value === r)?.label ?? r).join("، ")}</Td>
              {isEntity && <Td>{m.financialLimit != null ? fmtMoney(m.financialLimit, l) : t("بلا حد", "No limit")}</Td>}
              <Td><Badge tone={m.status === "ACTIVE" ? "success" : "danger"}>{m.status === "ACTIVE" ? t("فعال", "Active") : t("موقوف", "Suspended")}</Badge></Td>
              <Td>{fmtDate(m.lastLoginAt, l, true)}</Td>
              <Td>{admin && m.id !== user.id && <ActionForm action={updateMember}><input type="hidden" name="userId" value={m.id} /><input type="hidden" name="mode" value="status" />
                {m.status === "ACTIVE" ? <ConfirmSubmit name="status" value="SUSPENDED" size="sm" variant="ghost" label={t("إيقاف", "Suspend")} confirmLabel={t("تأكيد", "Confirm")} effect={t("تُنهى جلساته فوراً.", "Their sessions end immediately.")} /> : <SubmitButton name="status" value="ACTIVE" size="sm" variant="outline">{t("تفعيل", "Activate")}</SubmitButton>}
              </ActionForm>}</Td>
            </tr>
          ))}
        </Table>
      </Section>
      {admin && (
        <Section title={t("إضافة مستخدم", "Add a user")} subtitle={t("يصل المستخدم دعوة لتعيين كلمة مروره بنفسه.", "The user receives an invitation to set their own password.")}>
          <ActionForm action={inviteMember} className="space-y-4" resetOnSuccess>
            <div className="grid gap-4 sm:grid-cols-3"><TF name="name" label={t("الاسم", "Name")} required /><TF name="email" type="email" label={t("البريد", "Email")} required dir="ltr" /><TF name="title" label={t("المسمى", "Job title")} /></div>
            <CheckGroup name="roles" label={t("الأدوار", "Roles")} options={roleOpts} cols={3} />
            {isEntity && <TF name="financialLimit" type="number" min="0" label={t("الحد المالي للموافقة (درهم، فارغ = بلا حد)", "Approval financial limit (AED, empty = none)")} dir="ltr" className="max-w-xs" />}
            <SubmitButton>{t("إضافة وإرسال الدعوة", "Add & invite")}</SubmitButton>
          </ActionForm>
        </Section>
      )}
    </div>
  );
}
