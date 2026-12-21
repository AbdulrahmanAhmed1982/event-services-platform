/** Stable serialisation (sorted keys) so the hash can be recomputed from stored rows (jsonb reorders keys). */
export function stable(v: unknown): string {
  if (v === null || v === undefined) return "null";
  if (v instanceof Date) return JSON.stringify(v.toISOString());
  if (Array.isArray(v)) return `[${v.map(stable).join(",")}]`;
  if (typeof v === "object") return `{${Object.keys(v as object).sort().filter((k) => (v as Record<string, unknown>)[k] !== undefined).map((k) => `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`).join(",")}}`;
  return JSON.stringify(v);
}
export function canonical(r: { actorId: string | null; actorRole: string | null; orgRef: string | null; action: string; targetType: string | null; targetId: string | null; result: string; ip: string | null; meta: unknown; createdAt: Date; prevHash: string | null }) {
  return stable(r);
}

