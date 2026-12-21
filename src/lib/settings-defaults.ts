/**
 * Platform settings (S-44). Values marked "pending decision" in the report default to null/conservative values
 * and are set by the platform owner in the admin console — nothing is invented.
 */
export type PlatformSettings = {
  brandNameAr: string;
  brandNameEn: string;
  legalEntity: string;
  commercialPermitIssued: boolean;
  fee: { mode: "PERCENT" | "FIXED"; value: number; vatPercent: number; whoPays: "ADDED_TO_CLIENT" | "DEDUCTED_FROM_SUPPLIER"; approved: boolean; provisional?: boolean };
  /** True while the brand name is a placeholder set for the initial launch; shown as temporary across the site. */
  brandProvisional?: boolean;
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
  fee: { mode: "PERCENT", value: 0, vatPercent: 5, whoPays: "DEDUCTED_FROM_SUPPLIER", approved: false, provisional: false },
  brandProvisional: false,
  visibility: { pricesToVisitors: false, ratingsToVisitors: true, supplierCodeToVisitors: false, visitorMissingServiceForm: true, visitorAi: true },
  deadlines: { supplierResponseHours: 72, reviewObjectionDays: 5, ratingEditDays: 7, supplierReplyDays: 7, caseResponseHours: { NORMAL: 72, URGENT: 24, SAFETY: 4 }, bankSafetyHours: 72 },
  documentAlertsDays: [60, 30, 7],
  sensitiveThresholdAudience: 10000,
  attachments: { maxMb: 10, mimes: ["application/pdf", "image/png", "image/jpeg", "image/webp", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"] },
  paymentModel: "CLIENT_PAYS_PLATFORM",
};

