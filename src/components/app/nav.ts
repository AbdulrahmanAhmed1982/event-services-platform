import type { SessionUser } from "@/lib/session";
import { can, type Perm } from "@/lib/permissions";

export type NavItem = { href: string; ar: string; en: string; icon: string; perm?: Perm; group?: string };

const ENTITY: NavItem[] = [
  { href: "/app", ar: "لوحة الجهة", en: "Overview", icon: "LayoutDashboard" },
  { href: "/app/requests", ar: "الطلبات", en: "Requests", icon: "ClipboardList" },
  { href: "/app/requests/new", ar: "طلب جديد", en: "New request", icon: "FilePlus2", perm: "request.create" },
  { href: "/app/tenders", ar: "المناقصات", en: "Tenders", icon: "Gavel" },
  { href: "/app/payments", ar: "المدفوعات والفواتير", en: "Payments & invoices", icon: "Wallet" },
  { href: "/app/missing", ar: "خدمات غير موجودة", en: "Missing services", icon: "MessageSquareWarning" },
  { href: "/app/saved-searches", ar: "عمليات البحث المحفوظة", en: "Saved searches", icon: "BookmarkCheck" },
  { href: "/app/cases", ar: "بلاغاتي", en: "My cases", icon: "Headset" },
  { href: "/app/team", ar: "المستخدمون والتفويض", en: "Users & delegation", icon: "UsersRound", perm: "entity.manageUsers" },
  { href: "/app/agreement", ar: "الاتفاقية", en: "Agreement", icon: "ScrollText" },
  { href: "/app/notifications", ar: "الإشعارات", en: "Notifications", icon: "Bell" },
  { href: "/app/account", ar: "حسابي", en: "My account", icon: "UserRound" },
];
const SUPPLIER: NavItem[] = [
  { href: "/app", ar: "لوحة المورد", en: "Overview", icon: "LayoutDashboard" },
  { href: "/app/requests", ar: "الطلبات الواردة", en: "Incoming requests", icon: "Inbox", perm: "supplier.viewRequests" },
  { href: "/app/tenders", ar: "المناقصات", en: "Tenders", icon: "Gavel", perm: "supplier.respond" },
  { href: "/app/services", ar: "الخدمات والتسعير", en: "Services & pricing", icon: "Tags", perm: "supplier.profile" },
  { href: "/app/proposals", ar: "اقتراح خدمة", en: "Propose a service", icon: "Lightbulb", perm: "supplier.profile" },
  { href: "/app/documents", ar: "الوثائق", en: "Documents", icon: "FileBadge", perm: "supplier.documents" },
  { href: "/app/company", ar: "ملف المنشأة", en: "Company profile", icon: "Building2", perm: "supplier.profile" },
  { href: "/app/finance", ar: "المستحقات", en: "Payouts", icon: "Wallet", perm: "supplier.finance" },
  { href: "/app/bank", ar: "الحساب البنكي", en: "Bank account", icon: "Landmark", perm: "supplier.bank" },
  { href: "/app/ratings", ar: "التقييمات", en: "Ratings", icon: "Star" },
  { href: "/app/cases", ar: "بلاغاتي", en: "My cases", icon: "Headset" },
  { href: "/app/team", ar: "المستخدمون", en: "Users", icon: "UsersRound", perm: "supplier.manageUsers" },
  { href: "/app/agreement", ar: "الاتفاقية", en: "Agreement", icon: "ScrollText" },
  { href: "/app/notifications", ar: "الإشعارات", en: "Notifications", icon: "Bell" },
  { href: "/app/account", ar: "حسابي", en: "My account", icon: "UserRound" },
];
const PLATFORM: NavItem[] = [
  { href: "/app", ar: "لوحة المالك", en: "Owner overview", icon: "LayoutDashboard", group: "main" },
  { href: "/app/admin/requests", ar: "تدقيق الطلبات", en: "Request audit", icon: "ClipboardCheck", perm: "admin.audit", group: "ops" },
  { href: "/app/admin/suppliers", ar: "الموردون", en: "Suppliers", icon: "Truck", perm: "admin.suppliersReview", group: "ops" },
  { href: "/app/admin/entities", ar: "الجهات", en: "Entities", icon: "Building2", perm: "admin.entities", group: "ops" },
  { href: "/app/admin/search", ar: "البحث عن موردين", en: "Supplier search", icon: "Radar", perm: "admin.search", group: "ops" },
  { href: "/app/admin/core", ar: "القائمة الأساسية", en: "Core list", icon: "ListTree", perm: "admin.core", group: "ops" },
  { href: "/app/admin/tenders", ar: "المناقصات", en: "Tenders", icon: "Gavel", perm: "admin.audit", group: "ops" },
  { href: "/app/admin/catalog", ar: "دليل الخدمات", en: "Catalogue", icon: "BookOpen", perm: "admin.catalogEdit", group: "catalog" },
  { href: "/app/admin/proposals", ar: "مقترحات الخدمات", en: "Service proposals", icon: "Lightbulb", perm: "admin.catalogEdit", group: "catalog" },
  { href: "/app/admin/missing", ar: "الخدمات غير الموجودة", en: "Missing services", icon: "MessageSquareWarning", perm: "admin.audit", group: "catalog" },
  { href: "/app/admin/finance", ar: "المالية والمطابقة", en: "Finance & reconciliation", icon: "Wallet", perm: "admin.finance", group: "money" },
  { href: "/app/admin/care", ar: "خدمة المتعاملين", en: "Customer care", icon: "Headset", perm: "admin.care", group: "people" },
  { href: "/app/admin/chat", ar: "مراقبة المحادثات", en: "Chat monitoring", icon: "MessagesSquare", perm: "admin.audit", group: "people" },
  { href: "/app/admin/ratings", ar: "مراجعة التقييمات", en: "Rating review", icon: "Star", perm: "admin.audit", group: "people" },
  { href: "/app/admin/users", ar: "المستخدمون والأدوار", en: "Users & roles", icon: "UserCog", perm: "admin.users", group: "system" },
  { href: "/app/admin/settings", ar: "الإعدادات", en: "Settings", icon: "Settings", perm: "admin.settings", group: "system" },
  { href: "/app/admin/ai", ar: "سجل المساعد الذكي", en: "AI decision log", icon: "Sparkles", perm: "admin.auditLog", group: "system" },
  { href: "/app/admin/audit-log", ar: "سجل التدقيق", en: "Audit log", icon: "ShieldCheck", perm: "admin.auditLog", group: "system" },
  { href: "/app/admin/outbox", ar: "صندوق البريد الصادر", en: "Email outbox", icon: "Mail", perm: "admin.settings", group: "system" },
  { href: "/app/notifications", ar: "الإشعارات", en: "Notifications", icon: "Bell", group: "system" },
  { href: "/app/account", ar: "حسابي", en: "My account", icon: "UserRound", group: "system" },
];

export function navFor(user: SessionUser) {
  const list = user.kind === "ENTITY" ? ENTITY : user.kind === "SUPPLIER" ? SUPPLIER : PLATFORM;
  return list.filter((n) => !n.perm || can(user, n.perm));
}
