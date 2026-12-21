import "server-only";
import { db } from "./db";
import type { Prisma } from "@/generated/prisma/client";

/** A supplier is orderable only if approved, not suspended, and its service link is approved (report §3.4 / §16.1). */
export const orderableSupplierWhere: Prisma.SupplierWhereInput = { status: "APPROVED" };
export const approvedLinkWhere: Prisma.SupplierServiceWhereInput = { status: "APPROVED", supplier: orderableSupplierWhere };

export type CatalogFilters = {
  q?: string; kind?: string; node?: string; type?: string; size?: string; emirate?: string; open?: string; priced?: string; rated?: string; maxDays?: string;
};

// Arabic/English synonyms for search (report §8.6 "مرادفات")
const SYNONYMS: [string, string[]][] = [
  ["أمن", ["حراسة", "حماية", "security", "guard", "أمني"]], ["حشود", ["جمهور", "crowd", "ازدحام"]], ["إسعاف", ["طبية", "medical", "ambulance", "طبي"]],
  ["صوت", ["إضاءة", "audio", "sound", "lighting", "AV"]], ["تموين", ["ضيافة", "catering", "طعام", "hospitality"]], ["قاعة", ["مكان", "venue", "hall", "قاعات", "أماكن"]],
  ["تسويق", ["marketing", "إعلان", "ترويج", "advertising"]], ["تدريب", ["دورة", "ورشة", "training", "course", "workshop"]], ["طوارئ", ["إخلاء", "emergency", "evacuation"]],
  ["تذاكر", ["ticketing", "تسجيل", "registration"]], ["نقل", ["مواقف", "transport", "parking", "حافلات"]], ["تصوير", ["بث", "فيديو", "filming", "video", "broadcast"]],
  ["مؤتمر", ["معرض", "conference", "exhibition", "منتدى"]], ["عرس", ["زفاف", "wedding", "مناسبة"]], ["ترجمة", ["interpretation", "translation"]],
];
const STOPWORDS = new Set(["في", "من", "على", "إلى", "الى", "عن", "مع", "لـ", "أو", "او", "التي", "الذي", "هذا", "هذه", "يحتاج", "نحتاج", "أحتاج", "شخص", "for", "the", "and", "with", "need", "needs", "our", "from", "into", "about", "people"]);
export function expandQuery(q: string) {
  const words = q.trim().split(/[\s،,.؛;:!?()]+/).map((w) => w.replace(/^(و|ال|بال|وال|لل)(?=\S{3,})/, "")).filter((w) => w.length > 2 && !STOPWORDS.has(w.toLowerCase()));
  const out = new Set(words);
  for (const w of words) for (const [k, syn] of SYNONYMS) if ([k, ...syn].some((s) => s.toLowerCase().includes(w.toLowerCase()) || w.toLowerCase().includes(s.toLowerCase()))) { out.add(k); syn.forEach((s) => out.add(s)); }
  return [...out];
}

export async function searchServices(f: CatalogFilters, opts: { includeDraft?: boolean } = {}) {
  const and: Prisma.ServiceCardWhereInput[] = [];
  if (!opts.includeDraft) and.push({ status: { not: "SUSPENDED" } });
  if (f.kind) and.push({ kind: f.kind as never });
  if (f.node) and.push({ node: { slug: f.node } });
  if (f.type) and.push({ requestTypes: { has: f.type } });
  if (f.size) and.push({ OR: [{ eventSizes: { has: f.size } }, { eventSizes: { isEmpty: true } }] });
  if (f.emirate) and.push({ OR: [{ emirates: { has: f.emirate } }, { emirates: { isEmpty: true } }, { suppliers: { some: { ...approvedLinkWhere, supplier: { ...orderableSupplierWhere, coverage: { has: f.emirate } } } } }] });
  if (f.open === "1") and.push({ status: "OPEN", suppliers: { some: approvedLinkWhere } });
  if (f.priced === "1") and.push({ suppliers: { some: { ...approvedLinkWhere, pricing: { some: { status: "APPROVED" } } } } });
  if (f.rated === "1") and.push({ ratings: { some: { kind: "SERVICE", status: "PUBLISHED" } } });
  if (f.maxDays) and.push({ durationDays: { lte: Number(f.maxDays) } });
  if (f.q) {
    const terms = expandQuery(f.q);
    and.push({ OR: terms.flatMap((w) => [
      { nameAr: { contains: w, mode: "insensitive" as const } }, { nameEn: { contains: w, mode: "insensitive" as const } },
      { summaryAr: { contains: w, mode: "insensitive" as const } }, { summaryEn: { contains: w, mode: "insensitive" as const } },
      { node: { nameAr: { contains: w, mode: "insensitive" as const } } }, { node: { nameEn: { contains: w, mode: "insensitive" as const } } },
    ]) });
  }
  const cards = await db.serviceCard.findMany({
    where: { AND: and },
    include: {
      node: true,
      suppliers: { where: approvedLinkWhere, select: { id: true, pricing: { where: { status: "APPROVED" }, select: { id: true } } } },
      ratings: { where: { kind: "SERVICE", status: "PUBLISHED" }, select: { overall: true } },
    },
    orderBy: [{ node: { order: "asc" } }, { order: "asc" }],
  });
  return cards.map((c) => ({
    ...c,
    approvedSuppliers: c.suppliers.length,
    hasApprovedPricing: c.suppliers.some((s) => s.pricing.length > 0),
    orderable: c.status === "OPEN" && c.suppliers.length > 0,
    rating: c.ratings.length ? { avg: c.ratings.reduce((a, r) => a + Number(r.overall), 0) / c.ratings.length, count: c.ratings.length } : null,
  }));
}
export type CatalogCard = Awaited<ReturnType<typeof searchServices>>[number];

export async function supplierRating(supplierId: string) {
  const r = await db.rating.aggregate({ where: { supplierId, kind: "SUPPLIER", status: "PUBLISHED" }, _avg: { overall: true }, _count: true });
  return r._count ? { avg: Number(r._avg.overall), count: r._count } : null;
}
