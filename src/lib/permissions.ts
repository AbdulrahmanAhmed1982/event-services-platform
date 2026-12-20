import type { SessionUser } from "./session";

/** Permission matrix (report §1.5). Each action lists the roles that hold it. */
export const PERMS = {
  // entity side
  "request.create": ["ENTITY_ADMIN", "REQUESTER"],
  "request.comment": ["ENTITY_ADMIN", "REQUESTER", "REVIEWER", "FINAL_APPROVER", "OWNER", "AUDITOR"],
  "request.initialApprove": ["ENTITY_ADMIN", "FINAL_APPROVER", "FIN_APPROVER"],
  "request.milestoneApprove": ["ENTITY_ADMIN", "FINAL_APPROVER", "REVIEWER", "FIN_APPROVER"],
  "request.finalApprove": ["ENTITY_ADMIN", "FINAL_APPROVER"],
  "payment.approve": ["ENTITY_ADMIN", "FIN_APPROVER"],
  "rating.submit": ["ENTITY_ADMIN", "FINAL_APPROVER", "REQUESTER", "REVIEWER"],
  "entity.manageUsers": ["ENTITY_ADMIN"],
  "tender.manage": ["ENTITY_ADMIN", "REQUESTER"],
  // supplier side
  "supplier.viewRequests": ["SUPPLIER_ADMIN", "SUP_REQUESTS", "SUP_OFFERS"],
  "supplier.respond": ["SUPPLIER_ADMIN", "SUP_OFFERS"],
  "supplier.deliver": ["SUPPLIER_ADMIN", "SUP_OFFERS", "SUP_REQUESTS"],
  "supplier.profile": ["SUPPLIER_ADMIN", "SUP_PROFILE"],
  "supplier.documents": ["SUPPLIER_ADMIN", "SUP_DOCUMENTS", "SUP_PROFILE"],
  "supplier.finance": ["SUPPLIER_ADMIN", "SUP_FINANCE"],
  "supplier.bank": ["SUPPLIER_ADMIN"],
  "supplier.manageUsers": ["SUPPLIER_ADMIN"],
  "supplier.ratingReply": ["SUPPLIER_ADMIN", "SUP_OFFERS"],
  // platform side
  "admin.audit": ["OWNER", "AUDITOR"],
  "admin.approveSensitive": ["OWNER"],
  "admin.catalog": ["OWNER"],
  "admin.catalogEdit": ["OWNER", "AUDITOR"],
  "admin.suppliers": ["OWNER"],
  "admin.suppliersReview": ["OWNER", "AUDITOR", "GROWTH"],
  "admin.entities": ["OWNER", "AUDITOR"],
  "admin.users": ["OWNER"],
  "admin.finance": ["OWNER", "FINANCE"],
  "admin.care": ["OWNER", "CARE"],
  "admin.careDecide": ["OWNER"],
  "admin.core": ["OWNER", "GROWTH"],
  "admin.search": ["OWNER", "GROWTH", "AUDITOR"],
  "admin.approveContact": ["OWNER"],
  "admin.settings": ["OWNER"],
  "admin.auditLog": ["OWNER"],
  "admin.dashboard": ["OWNER"],
} as const;

export type Perm = keyof typeof PERMS;

export function can(user: Pick<SessionUser, "roles" | "status"> | null | undefined, perm: Perm) {
  if (!user || user.status !== "ACTIVE") return false;
  const allowed = PERMS[perm] as readonly string[];
  return user.roles.some((r) => allowed.includes(r));
}

export const isPlatform = (u: SessionUser | null) => u?.kind === "PLATFORM";
export const isEntity = (u: SessionUser | null) => u?.kind === "ENTITY";
export const isSupplier = (u: SessionUser | null) => u?.kind === "SUPPLIER";
export const sideOf = (u: SessionUser) => (u.kind === "ENTITY" ? "ENTITY" : u.kind === "SUPPLIER" ? "SUPPLIER" : "PLATFORM");
