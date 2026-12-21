import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { canonical, stable } from "@/lib/audit-hash";

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const row = { actorId: "u1", actorRole: "OWNER", orgRef: null, action: "settings.save", targetType: "Settings", targetId: null, result: "OK", ip: "1.2.3.4", meta: { b: 2, a: 1 }, createdAt: new Date("2026-12-20T10:00:00Z"), prevHash: "abc" };

describe("audit log hash chain (report §13)", () => {
  it("serialises independently of key order (jsonb reorders keys)", () => {
    expect(stable({ b: 2, a: 1 })).toBe(stable({ a: 1, b: 2 }));
  });
  it("changes the hash when any field is altered", () => {
    const h = sha(canonical(row));
    expect(sha(canonical({ ...row, action: "settings.delete" }))).not.toBe(h);
    expect(sha(canonical({ ...row, meta: { a: 1, b: 3 } }))).not.toBe(h);
    expect(sha(canonical({ ...row, prevHash: "abd" }))).not.toBe(h);
  });
  it("ignores undefined values like the database does", () => {
    expect(stable({ a: 1, x: undefined })).toBe(stable({ a: 1 }));
  });
});
