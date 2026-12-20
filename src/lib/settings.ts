import { db } from "./db";

/**
 * Platform settings (S-44). Values marked "pending decision" in the report default to null/conservative values
 * and are set by the platform owner in the admin console — nothing is invented.
 */
export type PlatformSettings = {
  brandNameAr: string;
  brandNameEn: string;
  legalEntity: string;
  commercialPermitIssued: boolean;
  fee: { mode: "PERCENT" | "FIXED"; value: number; vatPercent: number; whoPays: "ADDED_TO_CLIENT" | "DEDUCTED_FROM_SUPPLIER"; approved: boolean };
  visibility: { pricesToVisitors: boolean; ratingsToVisitors: boolean; supplierCodeToVisitors: boolean; visitorMissingServiceForm: boolean; visitorAi: boolean };
  deadlines: { supplierResponseHours: number; reviewObjectionDays: number; ratingEditDays: number; supplierReplyDays: number; caseResponseHours: Record<string, number>; bankSafetyHours: number };
  documentAlertsDays: number[];
  sensitiveThresholdAudience: number;
  attachments: { maxMb: number; mimes: string[] };
  paymentModel: "CLIENT_PAYS_PLATFORM" | "CLIENT_PAYS_SUPPLIER" | "SPLIT_GATEWAY";
};

export const DEFAULT_SETTINGS: PlatformSettings = {
  brandNameAr: "منصة الفعاليات",
  brandNameEn: "Events Platform",
  legalEntity: "[الكيان المرخص]",
  commercialPermitIssued: false,
  fee: { mode: "PERCENT", value: 0, vatPercent: 5, whoPays: "DEDUCTED_FROM_SUPPLIER", approved: false },
  visibility: { pricesToVisitors: false, ratingsToVisitors: true, supplierCodeToVisitors: false, visitorMissingServiceForm: true, visitorAi: true },
  deadlines: { supplierResponseHours: 72, reviewObjectionDays: 5, ratingEditDays: 7, supplierReplyDays: 7, caseResponseHours: { NORMAL: 72, URGENT: 24, SAFETY: 4 }, bankSafetyHours: 72 },
  documentAlertsDays: [60, 30, 7],
  sensitiveThresholdAudience: 10000,
  attachments: { maxMb: 10, mimes: ["application/pdf", "image/png", "image/jpeg", "image/webp", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"] },
  paymentModel: "CLIENT_PAYS_PLATFORM",
};

export async function getSettings(): Promise<PlatformSettings> {
  const row = await db.setting.findUnique({ where: { key: "platform" } });
  return deepMerge(DEFAULT_SETTINGS, (row?.value ?? {}) as Partial<PlatformSettings>);
}

export async function saveSettings(value: PlatformSettings, actorId: string) {
  await db.setting.upsert({ where: { key: "platform" }, create: { key: "platform", value, updatedBy: actorId }, update: { value, updatedBy: actorId } });
}

function deepMerge<T>(base: T, over: Partial<T>): T {
  if (typeof base !== "object" || base === null || Array.isArray(base)) return (over ?? base) as T;
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const [k, v] of Object.entries(over ?? {})) {
    const b = (base as Record<string, unknown>)[k];
    out[k] = b && typeof b === "object" && !Array.isArray(b) && v && typeof v === "object" ? deepMerge(b, v as never) : v;
  }
  return out as T;
}
