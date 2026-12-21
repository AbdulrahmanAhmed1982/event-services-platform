import { statusLabel } from "@/lib/constants";
import { guard } from "@/lib/page";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { emailConfigured } from "@/lib/email";
import { Badge, Notice, PageHeader, Section, Table, Td } from "@/components/ui";
import { Pager } from "@/components/app/bits";

const SIZE = 50;
export default async function Outbox({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ page?: string }> }) {
  const { l, t } = await guard(params, { kind: "PLATFORM", perm: "admin.settings" });
  const page = Math.max(1, Number((await searchParams).page) || 1);
  const [rows, total] = await Promise.all([db.emailOutbox.findMany({ orderBy: { createdAt: "desc" }, skip: (page - 1) * SIZE, take: SIZE, select: { id: true, to: true, subject: true, status: true, error: true, createdAt: true, sentAt: true } }), db.emailOutbox.count()]);
  return (
    <div className="max-w-6xl space-y-6">
      <PageHeader title={t("صندوق البريد الصادر", "Email outbox")} description={t("كل رسالة بريد ترسلها المنصة تُسجل هنا مع حالتها.", "Every email the platform sends is recorded here with its status.")} />
      {!emailConfigured() && <Notice tone="warning" title={t("خادم البريد غير مضبوط", "Mail server not configured")}>{t("لم تُضبط متغيرات SMTP_*؛ الرسائل تُسجل بحالة «مسجلة» ولا تُرسل فعلياً. اضبطها قبل الإطلاق.", "SMTP_* variables aren't set; messages are recorded as LOGGED and not actually sent. Configure them before launch.")}</Notice>}
      <Section>
        <Table head={[t("الوقت", "Time"), t("إلى", "To"), t("الموضوع", "Subject"), t("الحالة", "Status")]} empty={t("لا رسائل", "No emails")}>
          {rows.map((m) => <tr key={m.id}><Td className="whitespace-nowrap text-xs">{fmtDate(m.createdAt, l, true)}</Td><Td dir="ltr" className="text-xs">{m.to}</Td><Td>{m.subject}</Td><Td><Badge tone={m.status === "SENT" ? "success" : m.status === "FAILED" ? "danger" : "neutral"}>{statusLabel(m.status, l)}</Badge>{m.error && <div className="text-xs text-danger">{m.error}</div>}</Td></tr>)}
        </Table>
        <Pager page={page} total={total} size={SIZE} base={`/${l}/app/admin/outbox`} l={l} />
      </Section>
    </div>
  );
}
