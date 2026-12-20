import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { readStored } from "@/lib/storage";
import { requestScope } from "@/lib/requests";
import { can } from "@/lib/permissions";
import { audit } from "@/lib/audit";

/**
 * Authorised file download. A file is served only if the user can see an object that references it:
 * a request document / deliverable (request isolation), their own supplier's documents or bank proof,
 * a message in a conversation they take part in, or a tender bid/document they may see. Staff with the
 * relevant permission can open supplier and entity documents.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return new NextResponse("Unauthorized", { status: 401 });
  const { id } = await params;
  const file = await db.storedFile.findUnique({ where: { id } });
  if (!file) return new NextResponse("Not found", { status: 404 });

  const scope = requestScope(user);
  const staffDocs = user.kind === "PLATFORM" && (can(user, "admin.suppliersReview") || can(user, "admin.entities") || can(user, "admin.finance"));
  const checks = await Promise.all([
    db.document.count({ where: { fileId: id, OR: [
      { request: scope },
      ...(user.supplierId ? [{ supplierId: user.supplierId }] : []),
      ...(user.entityId ? [{ entityId: user.entityId, requestId: null }] : []),
      ...(staffDocs ? [{ supplierId: { not: null } }, { entityId: { not: null } }] : []),
    ] } }),
    db.deliverableVersion.count({ where: { fileId: id, deliverable: { request: scope } } }),
    db.message.count({ where: { fileId: id, conversation: { request: scope } } }),
    db.supplierBankAccount.count({ where: { proofFileId: id, OR: [...(user.supplierId && can(user, "supplier.bank") ? [{ supplierId: user.supplierId }] : []), ...(user.kind === "PLATFORM" && can(user, "admin.finance") ? [{}] : [])] } }),
    db.caseMessage.count({ where: { fileId: id, case: user.kind === "PLATFORM" && can(user, "admin.care") ? {} : { createdById: user.id } } }),
    file.uploadedById === user.id ? 1 : 0,
  ]);
  if (!checks.some((n) => n > 0)) {
    await audit({ actorId: user.id, action: "file.download", targetType: "StoredFile", targetId: id, result: "DENIED" });
    return new NextResponse("Forbidden", { status: 403 });
  }
  const buf = await readStored(file.storageKey);
  await audit({ actorId: user.id, action: "file.download", targetType: "StoredFile", targetId: id });
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type": file.mime,
      "Content-Length": String(buf.length),
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(file.originalName)}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
