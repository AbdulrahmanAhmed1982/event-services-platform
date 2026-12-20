import type { ReactNode } from "react";
import Link from "next/link";
import { Badge, type Tone } from "@/components/ui";
import type { Labeled } from "@/lib/i18n";

const TONE: Record<string, Tone> = {
  DRAFT: "neutral", SUBMITTED: "info", NEEDS_COMPLETION: "warning", PENDING_OWNER_APPROVAL: "warning", NO_SUPPLIER: "warning", SENT_TO_SUPPLIER: "info",
  SUPPLIER_RESPONDED: "gold", AWAITING_INITIAL_APPROVAL: "gold", IN_PROGRESS: "info", FINAL_APPROVED: "success", CLOSED: "success", CANCELLED: "neutral",
  APPROVED: "success", VALID: "success", ACTIVE: "success", PAID: "success", PUBLISHED: "success", TRANSFERRED: "success", RESOLVED: "success", AVAILABLE: "success", AWARDED: "success", OPEN: "success", CONFIRMED: "success",
  REJECTED: "danger", SUSPENDED: "danger", EXPIRED: "danger", EXCLUDED: "danger", DISPUTED: "danger", HELD: "danger", FAILED: "danger", UNAVAILABLE: "danger",
  EXPIRING: "warning", CHANGES_REQUESTED: "warning", DUE: "warning", INCOMPLETE: "warning", INCOMPLETE_DOCS: "warning", UNDER_REVIEW: "info", PENDING: "neutral", ESCALATED: "warning",
  SAFETY: "danger", URGENT: "warning",
};
export const toneOf = (status: string): Tone => TONE[status] ?? "neutral";

export function StatusBadge({ status, map, l }: { status: string; map: Record<string, Labeled>; l: "ar" | "en" }) {
  return <Badge tone={toneOf(status)}>{map[status]?.[l] ?? status}</Badge>;
}

export function RowLink({ href, children }: { href: string; children: ReactNode }) {
  return <Link href={href} className="font-medium text-ink-900 hover:text-gold-600">{children}</Link>;
}

/** Simple pager for list pages: ?page=N */
export function Pager({ page, total, size, base, l }: { page: number; total: number; size: number; base: string; l: "ar" | "en" }) {
  const pages = Math.max(1, Math.ceil(total / size));
  if (pages <= 1) return null;
  const sep = base.includes("?") ? "&" : "?";
  return (
    <div className="mt-4 flex items-center justify-between text-sm text-muted">
      <span>{l === "ar" ? `صفحة ${page} من ${pages}` : `Page ${page} of ${pages}`}</span>
      <div className="flex gap-2">
        {page > 1 && <Link className="rounded-full border border-line px-3 py-1 hover:border-gold-300" href={`${base}${sep}page=${page - 1}`}>{l === "ar" ? "السابق" : "Previous"}</Link>}
        {page < pages && <Link className="rounded-full border border-line px-3 py-1 hover:border-gold-300" href={`${base}${sep}page=${page + 1}`}>{l === "ar" ? "التالي" : "Next"}</Link>}
      </div>
    </div>
  );
}
