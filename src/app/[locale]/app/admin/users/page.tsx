import { guard } from "@/lib/page";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { PLATFORM_ROLES, optionsOf, statusLabel } from "@/lib/constants";
import { ActionForm, ConfirmSubmit, SubmitButton } from "@/components/forms";
import { Badge, CheckGroup, Notice, PageHeader, Section, TF, Table, Td } from "@/components/ui";
import { createStaff, setUserStatus } from "@/server/admin-actions";

export default async function Users({ params }: { params: Promise<{ locale: string }> }) {
  const { l, t, user } = await guard(params, { kind: "PLATFORM", perm: "admin.users" });
  const staff = await db.user.findMany({ where: { kind: "PLATFORM" }, orderBy: { createdAt: "asc" } });
  const roleOpts = optionsOf(PLATFORM_ROLES, l);
  return (
    <div className="max-w-6xl space-y-6">
      <PageHeader title={t("مستخدمو المنصة والأدوار", "Platform users & roles")} description={t("كل مستخدم يرى ما يسمح به دوره فقط. لا يمكن إزالة آخر مالك ولا إيقاف حسابك.", "Each user sees only what their role allows. The last owner can't be removed and you can't suspend yourself.")} />
      <Notice tone="neutral">{t("لا تُعرض أسماء الموظفين للجهات أو الموردين؛ تظهر الردود باسم الدور («خدمة المتعاملين»، «المالية»).", "Staff names are never shown to entities or suppliers; replies appear under the role (“Customer care”, “Finance”).")}</Notice>
      <Section>
        <Table head={[t("المستخدم", "User"), t("الأدوار", "Roles"), t("الحالة", "Status"), t("آخر دخول", "Last sign-in"), ""]}>
          {staff.map((u) => (
            <tr key={u.id} className="align-top">
              <Td>{u.name}{u.id === user.id && <Badge tone="gold" className="ms-1">{t("أنت", "You")}</Badge>}<div className="text-xs text-muted" dir="ltr">{u.email}</div></Td>
              <Td className="min-w-80">
                <ActionForm action={setUserStatus} className="space-y-2">
                  <input type="hidden" name="userId" value={u.id} /><input type="hidden" name="mode" value="roles" /><input type="hidden" name="status" value={u.status} />
                  <CheckGroup name="roles" label="" options={roleOpts} defaults={u.roles} />
                  <SubmitButton size="sm" variant="outline">{t("حفظ الأدوار", "Save roles")}</SubmitButton>
                </ActionForm>
              </Td>
              <Td><Badge tone={u.status === "ACTIVE" ? "success" : "danger"}>{statusLabel(u.status, l)}</Badge></Td>
              <Td>{fmtDate(u.lastLoginAt, l, true)}</Td>
              <Td>{u.id !== user.id && (
                <ActionForm action={setUserStatus}>
                  <input type="hidden" name="userId" value={u.id} /><input type="hidden" name="mode" value="status" />
                  {u.status === "ACTIVE" ? <ConfirmSubmit name="status" value="SUSPENDED" size="sm" variant="ghost" label={t("إيقاف", "Suspend")} confirmLabel={t("تأكيد", "Confirm")} effect={t("تُنهى جلساته فوراً.", "Their sessions end immediately.")} />
                    : <SubmitButton name="status" value="ACTIVE" size="sm" variant="outline">{t("تفعيل", "Activate")}</SubmitButton>}
                </ActionForm>
              )}</Td>
            </tr>
          ))}
        </Table>
      </Section>
      <Section title={t("إضافة موظف", "Add a staff member")} subtitle={t("تُرسل دعوة لتعيين كلمة المرور عبر «استعادة الوصول». لا تُنشأ كلمات مرور مؤقتة.", "An invitation is sent to set a password via “Recover access”. No temporary passwords are created.")}>
        <ActionForm action={createStaff} className="space-y-4" resetOnSuccess>
          <div className="grid gap-4 sm:grid-cols-2"><TF name="name" label={t("الاسم", "Name")} required /><TF name="email" type="email" label={t("البريد", "Email")} required dir="ltr" /></div>
          <CheckGroup name="roles" label={t("الأدوار", "Roles")} options={roleOpts} />
          <SubmitButton>{t("إنشاء وإرسال الدعوة", "Create & send invitation")}</SubmitButton>
        </ActionForm>
      </Section>
    </div>
  );
}
