import Link from "next/link";
import { MessagesSquare } from "lucide-react";
import { guard } from "@/lib/page";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { ActionForm, SubmitButton } from "@/components/forms";
import { EmptyState, PageHeader, Section, Table, Td, Tabs } from "@/components/ui";
import { moderateMessage } from "@/server/chat-actions";

export default async function ChatMonitor({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { l, t } = await guard(params, { kind: "PLATFORM", perm: "admin.audit" });
  const tab = (await searchParams).tab === "recent" ? "recent" : "flagged";
  const rows = await db.message.findMany({
    where: tab === "flagged" ? { flagged: true } : {}, orderBy: { createdAt: "desc" }, take: 100,
    include: { conversation: { include: { request: { select: { id: true, number: true } } } } },
  });
  const side = { ENTITY: t("الجهة", "Entity"), SUPPLIER: t("المورد", "Supplier"), PLATFORM: t("المنصة", "Platform") };
  const chan = { ENTITY_SUPPLIER: t("جهة ↔ مورد", "Entity ↔ supplier"), ENTITY_PLATFORM: t("جهة ↔ منصة", "Entity ↔ platform"), SUPPLIER_PLATFORM: t("مورد ↔ منصة", "Supplier ↔ platform"), TENDER: t("مناقصة", "Tender") };
  const base = `/${l}/app/admin/chat`;
  return (
    <div className="max-w-6xl">
      <PageHeader title={t("مراقبة المحادثات", "Chat monitoring")} description={t("تُخفى آلياً الرسائل التي تحاول تبادل وسائل تواصل خارج المنصة حتى المراجعة.", "Messages attempting to exchange off-platform contact details are hidden automatically until reviewed.")} />
      <Tabs active={tab} items={[{ key: "flagged", href: base, label: t("رسائل مُعلَّمة", "Flagged") }, { key: "recent", href: `${base}?tab=recent`, label: t("الأحدث", "Recent") }]} />
      <Section>
        {rows.length === 0 ? <EmptyState icon={<MessagesSquare className="size-6" />} title={t("لا رسائل", "No messages")} /> : (
          <Table head={[t("الوقت", "Time"), t("الطلب / القناة", "Request / channel"), t("المرسل", "Sender"), t("الرسالة", "Message"), t("سبب التعليم", "Flag reason"), ""]}>
            {rows.map((m) => (
              <tr key={m.id}>
                <Td className="whitespace-nowrap text-xs">{fmtDate(m.createdAt, l, true)}</Td>
                <Td>{m.conversation.request ? <Link href={`/${l}/app/requests/${m.conversation.request.id}/chat`} dir="ltr" className="hover:text-gold-600">{m.conversation.request.number}</Link> : "—"}<div className="text-xs text-muted">{chan[m.conversation.channel as keyof typeof chan]}</div></Td>
                <Td>{side[m.senderSide as keyof typeof side]}</Td>
                <Td className="max-w-sm whitespace-pre-wrap text-sm">{m.body}</Td>
                <Td className="text-xs text-muted">{m.flagReason ?? "—"}</Td>
                <Td><ActionForm action={moderateMessage} className="flex flex-wrap gap-1"><input type="hidden" name="messageId" value={m.id} />
                  {m.flagged && <><SubmitButton name="decision" value="RELEASE" size="sm" variant="outline">{t("إظهار", "Release")}</SubmitButton><SubmitButton name="decision" value="KEEP_HIDDEN" size="sm" variant="ghost">{t("إبقاء مخفية", "Keep hidden")}</SubmitButton></>}
                  {!m.flagged && <SubmitButton name="decision" value={m.pinned ? "UNPIN" : "PIN"} size="sm" variant="ghost">{m.pinned ? t("إلغاء التثبيت", "Unpin") : t("تثبيت", "Pin")}</SubmitButton>}
                </ActionForm></Td>
              </tr>
            ))}
          </Table>
        )}
      </Section>
    </div>
  );
}
