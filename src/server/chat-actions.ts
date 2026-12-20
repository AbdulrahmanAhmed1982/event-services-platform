"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { act, fail, opt, req } from "@/lib/actions";
import { getRequestFor } from "@/lib/requests";
import { detectExternalContact } from "@/lib/contact-filter";
import { notifyUsers, platformUsers, usersOfEntity, usersOfSupplier } from "@/lib/notify";
import { audit } from "@/lib/audit";
import { storeUpload, UploadError, uploadErrorText } from "@/lib/storage";
import { CHANNELS_FOR } from "@/lib/requests";


export const sendMessage = act({ schema: z.object({ requestId: req(), channel: req(), body: z.string().trim().max(4000).default(""), checkpointId: opt() }) }, async (i, { user, ar, fd }) => {
  const r = await getRequestFor(user, i.requestId);
  if (!r) fail("الطلب غير موجود.", "Request not found.");
  if (!CHANNELS_FOR(user).includes(i.channel)) fail("لا يمكنك المراسلة في هذه القناة.", "You can't post in this channel.");
  if (user.kind === "SUPPLIER" && r!.supplierId !== user.supplierId) fail("المحادثة متاحة للمورد المنفذ فقط.", "Chat is available to the delivering supplier only.");
  if (["CLOSED", "CANCELLED"].includes(r!.status)) fail("الطلب مغلق؛ المحادثة للقراءة فقط.", "The request is closed; the chat is read-only.");
  let fileId: string | undefined;
  const f = fd.get("file");
  if (f instanceof File && f.size > 0) {
    try { fileId = (await storeUpload(f, user.id)).id; } catch (e) { if (e instanceof UploadError) fail(uploadErrorText(e, true), uploadErrorText(e, false)); throw e; }
  }
  if (!i.body && !fileId) fail("اكتب رسالة أو أرفق ملفاً.", "Write a message or attach a file.");
  const conv = await db.conversation.upsert({ where: { requestId_channel: { requestId: r!.id, channel: i.channel } }, create: { requestId: r!.id, channel: i.channel }, update: {} });
  const flag = user.kind !== "PLATFORM" && i.channel === "ENTITY_SUPPLIER" ? detectExternalContact(i.body) : null;
  const side = user.kind === "ENTITY" ? "ENTITY" : user.kind === "SUPPLIER" ? "SUPPLIER" : "PLATFORM";
  const m = await db.message.create({ data: { conversationId: conv.id, senderId: user.id, senderSide: side, body: i.body, fileId, checkpointId: i.checkpointId, flagged: !!flag, flagReason: flag } });
  await db.messageRead.create({ data: { messageId: m.id, userId: user.id } });
  if (flag) {
    await audit({ actorId: user.id, action: "chat.flagged", targetType: "Message", targetId: m.id, meta: { reason: flag } });
    await notifyUsers(await platformUsers(["OWNER", "AUDITOR"]), { type: "chat.flagged", titleAr: `رسالة مُعلّمة على ${r!.number}`, titleEn: `Flagged message on ${r!.number}`, link: `/app/admin/chat?flagged=1` });
  }
  const targets = i.channel === "ENTITY_SUPPLIER" ? (side === "ENTITY" ? await usersOfSupplier(r!.supplierId!) : await usersOfEntity(r!.entityId))
    : i.channel === "ENTITY_PLATFORM" ? (side === "PLATFORM" ? await usersOfEntity(r!.entityId) : await platformUsers(["OWNER", "AUDITOR", "CARE"]))
    : side === "PLATFORM" ? await usersOfSupplier(r!.supplierId!) : await platformUsers(["OWNER", "AUDITOR", "CARE"]);
  if (!flag) await notifyUsers(targets, { type: "chat.message", titleAr: `رسالة جديدة على ${r!.number}`, titleEn: `New message on ${r!.number}`, link: `/app/requests/${r!.id}/chat?ch=${i.channel}`, essential: false });
  revalidatePath(`/${ar ? "ar" : "en"}/app/requests/${r!.id}/chat`);
  return flag
    ? { ok: true, message: ar ? "أُرسلت الرسالة لكنها محجوبة للمراجعة لاحتوائها على بيانات تواصل خارجية. التواصل والتعاقد والدفع عبر المنصة فقط." : "Sent, but held for review because it contains external contact details. Contact, contracting and payment happen only through the platform." }
    : { ok: true };
});

export const moderateMessage = act({ schema: z.object({ messageId: req(), decision: z.enum(["RELEASE", "KEEP_HIDDEN", "PIN", "UNPIN"]) }), kind: "PLATFORM", perm: "admin.audit" }, async (i, { user, ar }) => {
  const m = await db.message.findUnique({ where: { id: i.messageId } });
  if (!m) fail("غير موجود.", "Not found.");
  const data = i.decision === "RELEASE" ? { flagged: false, flagReason: `released:${m!.flagReason ?? ""}` } : i.decision === "KEEP_HIDDEN" ? { flagReason: `hidden:${m!.flagReason ?? ""}` } : { pinned: i.decision === "PIN" };
  await db.message.update({ where: { id: m!.id }, data });
  await audit({ actorId: user.id, action: `chat.${i.decision.toLowerCase()}`, targetType: "Message", targetId: m!.id });
  revalidatePath(`/${ar ? "ar" : "en"}/app/admin/chat`);
  return { ok: true, message: ar ? "تم." : "Done." };
});
