import { describe, expect, it } from "vitest";
import { detectExternalContact } from "@/lib/contact-filter";

describe("anti-circumvention chat filter (report §3.5)", () => {
  it("flags emails", () => expect(detectExternalContact("راسلني على sales@example.com")).toBe("email"));
  it("flags UAE mobile numbers", () => expect(detectExternalContact("اتصل 050 123 4567")).toBe("phone"));
  it("flags messaging apps in Arabic and English", () => {
    expect(detectExternalContact("كلمني واتساب")).toBe("external-app");
    expect(detectExternalContact("ping me on wa.me/123")).not.toBeNull();
  });
  it("lets normal messages through", () => expect(detectExternalContact("سنسلم المرحلة الأولى يوم الخميس الساعة 10")).toBeNull());
});
