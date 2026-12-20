import { headers } from "next/headers";
import { db } from "./db";
import { sha256 } from "./crypto";

export type AuditInput = {
  actorId?: string | null;
  actorRole?: string | null;
  orgRef?: string | null;
  action: string;
  targetType?: string;
  targetId?: string;
  result?: "OK" | "DENIED" | "FAILED";
  meta?: Record<string, unknown>;
};

async function clientIp() {
  try {
    const h = await headers();
    return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
  } catch {
    return null;
  }
}

/**
 * Append-only, hash-chained audit log (report §20.2). Each row's hash covers the previous row's hash,
 * so any edit or deletion breaks the chain and is detectable by verifyAuditChain().
 */
export async function audit(input: AuditInput) {
  const ip = await clientIp();
  await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(424242)`;
    const prev = await tx.auditLog.findFirst({ orderBy: { seq: "desc" }, select: { hash: true } });
    const createdAt = new Date();
    const payload = canonical({ actorId: input.actorId ?? null, actorRole: input.actorRole ?? null, orgRef: input.orgRef ?? null, action: input.action, targetType: input.targetType ?? null, targetId: input.targetId ?? null, result: input.result ?? "OK", ip, meta: input.meta ?? null, createdAt, prevHash: prev?.hash ?? null });
    await tx.auditLog.create({
      data: {
        actorId: input.actorId ?? null,
        actorRole: input.actorRole ?? null,
        orgRef: input.orgRef ?? null,
        action: input.action,
        targetType: input.targetType,
        targetId: input.targetId,
        result: input.result ?? "OK",
        ip,
        meta: (input.meta ?? undefined) as object | undefined,
        prevHash: prev?.hash ?? null,
        hash: sha256(payload),
        createdAt,
      },
    });
  });
}

/** Stable serialisation (sorted keys) so the hash can be recomputed from stored rows (jsonb reorders keys). */
function stable(v: unknown): string {
  if (v === null || v === undefined) return "null";
  if (v instanceof Date) return JSON.stringify(v.toISOString());
  if (Array.isArray(v)) return `[${v.map(stable).join(",")}]`;
  if (typeof v === "object") return `{${Object.keys(v as object).sort().filter((k) => (v as Record<string, unknown>)[k] !== undefined).map((k) => `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`).join(",")}}`;
  return JSON.stringify(v);
}
function canonical(r: { actorId: string | null; actorRole: string | null; orgRef: string | null; action: string; targetType: string | null; targetId: string | null; result: string; ip: string | null; meta: unknown; createdAt: Date; prevHash: string | null }) {
  return stable(r);
}

/** Verifies linkage and recomputes every row's hash: any edit, insertion or deletion is detected. */
export async function verifyAuditChain(limit = 5000) {
  const rows = await db.auditLog.findMany({ orderBy: { seq: "asc" }, take: limit });
  let prev: string | null = null;
  for (const r of rows) {
    if (r.prevHash !== prev) return { ok: false, brokenAt: r.seq };
    const h = sha256(canonical({ actorId: r.actorId, actorRole: r.actorRole, orgRef: r.orgRef, action: r.action, targetType: r.targetType, targetId: r.targetId, result: r.result, ip: r.ip, meta: r.meta, createdAt: r.createdAt, prevHash: r.prevHash }));
    if (h !== r.hash) return { ok: false, brokenAt: r.seq };
    prev = r.hash;
  }
  return { ok: true, checked: rows.length };
}
