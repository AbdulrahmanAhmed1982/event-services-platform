import type { MetadataRoute } from "next";
import { db } from "@/lib/db";

// Built per request from the live catalogue, so builds don't need a database and new cards appear at once.
export const dynamic = "force-dynamic";

const STATIC = ["", "/services", "/suppliers", "/assistant", "/how-it-works", "/fees", "/contact", "/missing-service", "/register", "/privacy", "/terms"];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  // Only what a visitor may open: non-suspended service cards and approved suppliers.
  const [cards, suppliers] = await Promise.all([
    db.serviceCard.findMany({ where: { status: { not: "SUSPENDED" } }, select: { slug: true, updatedAt: true } }),
    db.supplier.findMany({ where: { status: "APPROVED" }, select: { id: true, updatedAt: true } }),
  ]);
  const entry = (path: string, lastModified?: Date): MetadataRoute.Sitemap[number] => ({
    url: `${base}/ar${path}`,
    lastModified,
    alternates: { languages: { ar: `${base}/ar${path}`, en: `${base}/en${path}` } },
  });
  return [
    ...STATIC.map((p) => entry(p)),
    ...cards.map((c) => entry(`/services/${c.slug}`, c.updatedAt)),
    ...suppliers.map((s) => entry(`/suppliers/${s.id}`, s.updatedAt)),
  ];
}
