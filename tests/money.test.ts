import { describe, expect, it } from "vitest";
import { breakdown, feeFor } from "@/lib/money";

describe("platform fee breakdown (report §12)", () => {
  it("adds a percentage fee and VAT on the fee to the client total", () => {
    const b = breakdown(20000, { mode: "PERCENT", value: 5, whoPays: "ADDED_TO_CLIENT", vatPercent: 5 });
    expect(b).toEqual({ amount: 20000, fee: 1000, feeVat: 50, clientTotal: 21050, supplierNet: 20000 });
  });
  it("deducts the fee and its VAT from the supplier when configured", () => {
    const b = breakdown(10000, { mode: "PERCENT", value: 10, whoPays: "DEDUCTED_FROM_SUPPLIER", vatPercent: 5 });
    expect(b.clientTotal).toBe(10000);
    expect(b.supplierNet).toBe(8950);
  });
  it("caps a fixed fee at the amount", () => {
    expect(feeFor(300, "FIXED", 500)).toBe(300);
    expect(feeFor(3000, "FIXED", 500)).toBe(500);
  });
  it("charges nothing when no fee is set", () => {
    expect(feeFor(1000, null, null)).toBe(0);
  });
  it("rounds to fils", () => {
    expect(breakdown(333.33, { mode: "PERCENT", value: 3, whoPays: "ADDED_TO_CLIENT", vatPercent: 5 }).fee).toBe(10);
  });
});
