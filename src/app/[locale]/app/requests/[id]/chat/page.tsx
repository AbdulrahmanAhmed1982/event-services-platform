import Link from "next/link";
import { notFound } from "next/navigation";
import { Paperclip, ShieldAlert, Pin } from "lucide-react";
import { guard } from "@/lib/page";
import { db } from "@/lib/db";
import { getRequestFor } from "@/lib/requests";
import { fmtDate } from "@/lib/format";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Notice, PageHeader, Tabs, Textarea, cx } from "@/components/ui";
import { AutoRefresh } from "@/components/app/auto-refresh";
import { sendMessage } from "@/server/chat-actions";
import { CHANNELS_FOR } from "@/lib/requests";

const LABEL: Record<string, [string, string]> = { ENTITY_SUPPLIER: ["الجهة ↔ المورد", "Entity ↔ Supplier"], ENTITY_PLATFORM: ["الجهة ↔ المنصة", "Entity ↔ Platform"], SUPPLIER_PLATFORM: ["المورد ↔ المنصة", "Supplier ↔ Platform"] };

export default async function Chat({ params, searchParams }: { params: Promise<{ locale: string; id: string }>; searchParams: Promise<{ ch?: string }> }) {
  const { l, t, user } = await guard(params);
  const { id } = await params;
  const sp = await searchParams;
  const r = await getRequestFor(user, id);
  if (!r) notFound();
  if (user.kind === "SUPPLIER" && r.supplierId !== user.supplierId) notFound();
  const channels = CHANNELS_FOR(user).filter((c) => c !== "ENTITY_SUPPLIER" || r.supplierId);
  const ch = channels.includes(sp.ch ?? "") ? sp.ch! : channels[0];
  const conv = await db.conversation.findUnique({ where: { requestId_channel: { requestId: r.id, channel: ch } }, include: { messages: { orderBy: { createdAt: "asc" }, include: { sender: { select: { name: true, id: true } }, reads: true } } } });
  const msgs = conv?.messages ?? [];
  const unread = msgs.filter((m) => !m.reads.some((x) => x.userId === user.id)).map((m) => ({ messageId: m.id, userId: user.id }));
  if (unread.length) await db.messageRead.createMany({ data: unread, skipDuplicates: true });
  const mySide = user.kind === "ENTITY" ? "ENTITY" : user.kind === "SUPPLIER" ? "SUPPLIER" : "PLATFORM";
  const sideName = (s: string) => s === "ENTITY" ? t("الجهة", "Entity") : s === "SUPPLIER" ? t("المورد", "Supplier") : t("فريق المنصة", "Platform team");
  const closed = ["CLOSED", "CANCELLED"].includes(r.status);
  return (
    <div className="max-w-4xl">
      <AutoRefresh ms={8000} />
      <PageHeader eyebrow={<Link href={`/${l}/app/requests/${r.id}`} className="hover:underline" dir="ltr">{r.number}</Link>} title={t("المحادثة", "Conversation")} description={r.eventName} />
      <Tabs active={ch} items={channels.map((c) => ({ key: c, href: `/${l}/app/requests/${r.id}/chat?ch=${c}`, label: t(...LABEL[c]) }))} />
      <Notice tone="neutral" icon={<ShieldAlert className="size-4" />}>{t("لحماية الطرفين: لا تشارك أرقام هواتف أو بريداً أو حسابات خارجية. الرسائل التي تحتوي ذلك تُحجب للمراجعة. المحادثات محفوظة ضمن سجل الطلب.", "To protect both sides: don't share phone numbers, emails or external accounts. Messages containing them are held for review. Chats are kept in the request record.")}</Notice>
      <div className="mt-5 space-y-3 rounded-2xl border border-line bg-white p-4 sm:p-6" aria-live="polite">
        {msgs.length === 0 && <p className="py-10 text-center text-sm text-muted">{t("لا رسائل بعد.", "No messages yet.")}</p>}
        {msgs.map((m) => {
          const mine = m.senderId === user.id;
          const hidden = m.flagged && user.kind !== "PLATFORM" && !mine;
          return (
            <div key={m.id} className={cx("flex", mine ? "justify-end" : "justify-start")}>
              <div className={cx("max-w-[80%] rounded-2xl px-4 py-3 text-sm", mine ? "bg-ink-900 text-ivory" : m.senderSide === "PLATFORM" ? "bg-gold-50 text-ink-900 ring-1 ring-gold-200" : "bg-ivory text-ink-900")}>
                <div className={cx("mb-1 flex items-center gap-2 text-[0.7rem]", mine ? "text-ivory/60" : "text-muted")}>
                  {m.pinned && <Pin className="size-3" />}{sideName(m.senderSide)} · {m.sender.name} · {fmtDate(m.createdAt, l, true)}
                </div>
                {hidden ? <em className="text-muted">{t("رسالة محجوبة بانتظار مراجعة المنصة.", "Message held for platform review.")}</em> : <p className="whitespace-pre-line">{m.body}</p>}
                {m.flagged && (mine || user.kind === "PLATFORM") && <div className="mt-1 text-[0.7rem] text-warning">{t("محجوبة عن الطرف الآخر للمراجعة", "Hidden from the other side pending review")} ({m.flagReason})</div>}
                {m.fileId && !hidden && <a href={`/api/files/${m.fileId}`} className={cx("mt-2 inline-flex items-center gap-1 text-xs underline", mine ? "text-gold-200" : "text-gold-700")}><Paperclip className="size-3" />{t("مرفق", "Attachment")}</a>}
              </div>
            </div>
          );
        })}
      </div>
      {closed ? <p className="mt-4 text-sm text-muted">{t("الطلب مغلق؛ المحادثة للقراءة فقط.", "The request is closed; the chat is read-only.")}</p> : (
        <ActionForm action={sendMessage} className="mt-4 space-y-2" resetOnSuccess>
          <input type="hidden" name="requestId" value={r.id} /><input type="hidden" name="channel" value={ch} />
          <Textarea name="body" rows={3} placeholder={t("اكتب رسالتك…", "Write your message…")} aria-label={t("الرسالة", "Message")} />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <input type="file" name="file" className="text-xs" aria-label={t("مرفق", "Attachment")} />
            <SubmitButton size="sm">{t("إرسال", "Send")}</SubmitButton>
          </div>
        </ActionForm>
      )}
      <p className="mt-3 text-xs text-muted">{t(`أنت تراسل بصفتك: ${sideName(mySide)}`, `You are writing as: ${sideName(mySide)}`)}</p>
    </div>
  );
}
