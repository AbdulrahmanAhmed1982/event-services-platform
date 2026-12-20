import "server-only";
import { db } from "./db";
import type { SessionUser } from "./session";
import type { Prisma } from "@/generated/prisma/client";
import { can } from "./permissions";

/**
 * Data isolation (report §20.1): an entity user sees only its own entity's requests; a supplier sees only requests
 * that were sent to it (it holds an offer row); platform staff with audit rights see all.
 */
export function requestScope(user: SessionUser): Prisma.ServiceRequestWhereInput {
  if (user.kind === "ENTITY") return { entityId: user.entityId ?? "__none__" };
  if (user.kind === "SUPPLIER") return { offers: { some: { supplierId: user.supplierId ?? "__none__" } }, status: { notIn: ["DRAFT"] } };
  if (can(user, "admin.audit") || can(user, "admin.finance") || can(user, "admin.care")) return {};
  return { id: "__none__" };
}

export async function getRequestFor(user: SessionUser, id: string) {
  return db.serviceRequest.findFirst({
    where: { id, ...requestScope(user) },
    include: {
      entity: true,
      service: { include: { node: true, checkpoints: { orderBy: { order: "asc" } } } },
      supplier: true,
      documents: true,
      clarifications: { orderBy: { createdAt: "asc" } },
      offers: { include: { supplier: true }, orderBy: { createdAt: "asc" } },
      checkpoints: { orderBy: { order: "asc" }, include: { deliverables: { include: { versions: { orderBy: { versionNo: "desc" } } } } } },
      comments: { orderBy: { createdAt: "asc" } },
      approvals: { orderBy: { createdAt: "asc" } },
      objections: { orderBy: { createdAt: "desc" } },
      invoices: { orderBy: { createdAt: "asc" }, include: { payments: true } },
      payouts: true,
      ratings: true,
      events: { orderBy: { createdAt: "desc" }, take: 60 },
      searchCases: true,
    },
  });
}
export type FullRequest = NonNullable<Awaited<ReturnType<typeof getRequestFor>>>;

export async function logEvent(requestId: string, type: string, actorId?: string | null, note?: string | null, data?: Prisma.InputJsonValue) {
  await db.requestEvent.create({ data: { requestId, type, actorId: actorId ?? null, note: note ?? null, data } });
}

/** Statuses where the entity can still edit and (re)submit. */
export const EDITABLE = ["DRAFT", "NEEDS_COMPLETION"] as const;
/** Statuses where the request can be cancelled by the entity without platform intervention. */
export const ENTITY_CANCELLABLE = ["DRAFT", "SUBMITTED", "NEEDS_COMPLETION", "PENDING_OWNER_APPROVAL", "NO_SUPPLIER", "SENT_TO_SUPPLIER", "SUPPLIER_RESPONDED", "AWAITING_INITIAL_APPROVAL"] as const;

/** Approved suppliers that may receive a request for a service: approved status, approved link, valid essential documents. */
export async function eligibleSuppliers(serviceId: string, emirate?: string) {
  const sups = await db.supplier.findMany({
    where: { status: "APPROVED", services: { some: { serviceId, status: "APPROVED" } } },
    include: {
      services: { where: { serviceId, status: "APPROVED" }, include: { pricing: { where: { status: "APPROVED" } } } },
      documents: { where: { essential: true } },
    },
  });
  const now = new Date();
  return sups
    .filter((s) => s.documents.every((d) => d.status !== "EXPIRED" && d.status !== "REJECTED" && (!d.expiryDate || d.expiryDate > now)))
    .map((s) => ({ ...s, coversEmirate: !emirate || s.emirate === emirate || s.coverage.includes(emirate) }));
}

export const CHANNELS_FOR = (user: SessionUser) =>
  user.kind === "ENTITY" ? ["ENTITY_SUPPLIER", "ENTITY_PLATFORM"] : user.kind === "SUPPLIER" ? ["ENTITY_SUPPLIER", "SUPPLIER_PLATFORM"] : ["ENTITY_SUPPLIER", "ENTITY_PLATFORM", "SUPPLIER_PLATFORM"];
