import { describe, expect, it } from "vitest";
import { ibanValid } from "@/lib/iban";

describe("UAE IBAN validation", () => {
  it("accepts a valid IBAN and normalises spaces and case", () => {
    expect(ibanValid("ae07 0331 2345 6789 0123 456")).toBe("AE070331234567890123456");
  });
  it("rejects a wrong checksum", () => {
    expect(ibanValid("AE080331234567890123456")).toBeNull();
  });
  it("rejects non-UAE or wrong-length IBANs", () => {
    expect(ibanValid("GB82WEST12345698765432")).toBeNull();
    expect(ibanValid("AE07033123456789012345")).toBeNull();
  });
});
