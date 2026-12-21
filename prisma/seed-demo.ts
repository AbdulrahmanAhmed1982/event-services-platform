/**
 * DEMO / TEST data — never run against production.
 *
 * Every record created here is visibly labelled "[اختبار]" (organisation names, notes) and every account uses the
 * reserved domain @demo.test, so demo data can never be mistaken for real suppliers, prices or ratings.
 * It creates: two approved entities, three approved suppliers with valid essential documents, approved service
 * links and approved test pricing on a handful of catalogue cards, and opens those cards for ordering.
 * It does NOT approve the platform fee: that stays an owner decision in Settings.
 *
 * Run (after `npm run db:seed`):  ALLOW_DEMO_SEED=true npm run db:seed:demo
 * Password for every demo account: Demo#Test2026
 */
import "dotenv/config";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

if (process.env.NODE_ENV === "production" && process.env.ALLOW_DEMO_SEED !== "true") {
  console.error("Refusing to seed demo data in production. Set ALLOW_DEMO_SEED=true only on a demo database.");
  process.exit(1);
}

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
const TAG = "[اختبار]";
const PASSWORD = "Demo#Test2026";
const YEAR = new Date().getFullYear();
const STORAGE = path.resolve(process.env.STORAGE_DIR ?? "./storage");

async function code(prefix: "ENT" | "SUP") {
  const rows = await db.$queryRaw<{ value: number }[]>`
    INSERT INTO "Sequence" ("name", "year", "value") VALUES (${prefix}, ${YEAR}, 1)
    ON CONFLICT ("name", "year") DO UPDATE SET "value" = "Sequence"."value" + 1 RETURNING "value"`;
  return `${prefix}-${YEAR}-${String(rows[0].value).padStart(5, "0")}`;
}

/** Minimal valid PDF so the authorised file route can serve the demo documents. */
function demoPdf(title: string) {
  const text = `${title} - DEMO DOCUMENT - NOT VALID`;
  const body = `%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj\n4 0 obj<</Length ${text.length + 40}>>stream\nBT /F1 14 Tf 60 780 Td (${text}) Tj ET\nendstream endobj\n5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n`;
  return Buffer.from(body);
}
async function storeDemoFile(name: string) {
  const buf = demoPdf(name);
  const key = `demo/${name.replace(/[^\w.-]/g, "_")}.pdf`;
  mkdirSync(path.join(STORAGE, "demo"), { recursive: true });
  writeFileSync(path.join(STORAGE, key), buf);
  const sha = createHash("sha256").update(buf).digest("hex");
  return db.storedFile.upsert({ where: { storageKey: key }, create: { storageKey: key, originalName: `${name}.pdf`, mime: "application/pdf", size: buf.length, sha256: sha, scanStatus: "TYPE_CHECKED" }, update: {} });
}

async function accept(type: "ENTITY" | "SUPPLIER", userId: string, org: { entityId?: string; supplierId?: string }, role: string) {
  const ag = await db.agreement.findFirst({ where: { type, isCurrent: true } });
  if (!ag) return;
  const exists = await db.agreementAcceptance.findFirst({ where: { agreementId: ag.id, userId } });
  if (!exists) await db.agreementAcceptance.create({ data: { agreementId: ag.id, userId, ...org, role, hash: ag.hash, ip: "seed-demo" } });
}

async function main() {
  const hash = await bcrypt.hash(PASSWORD, 12);
  const owner = await db.user.findFirst({ where: { kind: "PLATFORM", roles: { has: "OWNER" } } });
  if (!owner) throw new Error("Run the base seed first (npm run db:seed).");
  const now = new Date();
  const inYear = new Date(now.getTime() + 365 * 86_400_000);

  /* ── Entities ── */
  const entities = [
    { email: "entity.admin@demo.test", name: "مسؤول جهة تجريبية", legalName: `${TAG} دائرة فعاليات تجريبية`, orgType: "GOVERNMENT", emirate: "AUH" },
    { email: "organizer.admin@demo.test", name: "Demo organiser admin", legalName: `${TAG} Demo Events Organiser LLC`, orgType: "ORGANIZER", emirate: "DXB" },
  ];
  for (const e of entities) {
    if (await db.user.findUnique({ where: { email: e.email } })) { console.log(`= ${e.email} exists`); continue; }
    const ent = await db.entity.create({ data: { code: await code("ENT"), legalName: e.legalName, orgType: e.orgType, emirate: e.emirate, status: "APPROVED", approvedAt: now, approvedById: owner.id } });
    const u = await db.user.create({ data: { email: e.email, name: e.name, passwordHash: hash, kind: "ENTITY", roles: ["ENTITY_ADMIN", "REQUESTER", "REVIEWER", "FIN_APPROVER", "FINAL_APPROVER"], entityId: ent.id, emailVerified: true, locale: e.email.startsWith("organizer") ? "en" : "ar" } });
    await accept("ENTITY", u.id, { entityId: ent.id }, "ENTITY_ADMIN");
    console.log(`+ entity ${ent.code} ${e.email}`);
  }

  /* ── Catalogue cards to open for the demo (first cards of each kind) ── */
  const pick = async (kind: "EXECUTIVE" | "CONSULTING" | "MARKETING", n: number) => db.serviceCard.findMany({ where: { kind, status: { not: "SUSPENDED" } }, orderBy: [{ node: { order: "asc" } }, { order: "asc" }], take: n });
  const cards = [...(await pick("EXECUTIVE", 4)), ...(await pick("CONSULTING", 2)), ...(await pick("MARKETING", 1))];

  /* ── Suppliers ── */
  const suppliers = [
    { email: "supplier.av@demo.test", tradeName: `${TAG} مورد تجهيزات تجريبي`, tradeNameEn: `${TAG} Demo Production Supplier`, emirate: "DXB", coverage: ["DXB", "SHJ", "AUH"], cards: cards.filter((c) => c.kind === "EXECUTIVE").slice(0, 3) },
    { email: "supplier.safety@demo.test", tradeName: `${TAG} مورد سلامة تجريبي`, tradeNameEn: `${TAG} Demo Safety Supplier`, emirate: "AUH", coverage: ["AUH", "DXB", "AJM", "RAK", "FUJ", "UAQ", "SHJ"], cards: [...cards.filter((c) => c.kind === "EXECUTIVE").slice(1, 4), ...cards.filter((c) => c.kind === "CONSULTING")] },
    { email: "supplier.marketing@demo.test", tradeName: `${TAG} وكالة تسويق تجريبية`, tradeNameEn: `${TAG} Demo Marketing Agency`, emirate: "SHJ", coverage: ["SHJ", "DXB"], cards: [...cards.filter((c) => c.kind === "MARKETING"), cards.find((c) => c.kind === "EXECUTIVE")!].filter(Boolean) },
  ];
  for (const s of suppliers) {
    let sup = await db.supplier.findFirst({ where: { users: { some: { email: s.email } } } });
    if (!sup) {
      sup = await db.supplier.create({
        data: {
          code: await code("SUP"), legalName: s.tradeNameEn, tradeName: s.tradeName, tradeNameEn: s.tradeNameEn, emirate: s.emirate, coverage: s.coverage,
          bioAr: `${TAG} ملف مورد لأغراض العرض والاختبار فقط.`, bioEn: `${TAG} Supplier profile for demonstration and testing only.`,
          eventSizes: ["SMALL", "MEDIUM", "LARGE"], minLeadDays: 7, teamSize: 12, status: "APPROVED", level: "NONE", approvedAt: now, approvedById: owner.id, lastVerifiedAt: now, submittedAt: now,
          contactEmail: s.email,
        },
      });
      const u = await db.user.create({ data: { email: s.email, name: "Demo supplier admin", passwordHash: hash, kind: "SUPPLIER", roles: ["SUPPLIER_ADMIN", "SUP_REQUESTS", "SUP_OFFERS", "SUP_PROFILE", "SUP_DOCUMENTS", "SUP_FINANCE"], supplierId: sup.id, emailVerified: true } });
      await accept("SUPPLIER", u.id, { supplierId: sup.id }, "SUPPLIER_ADMIN");
      for (const [docType, title] of [["TRADE_LICENSE", "رخصة تجارية تجريبية"], ["INSURANCE", "وثيقة تأمين تجريبية"]] as const) {
        const f = await storeDemoFile(`${sup.code}-${docType}`);
        await db.document.create({ data: { supplierId: sup.id, docType, title: `${TAG} ${title}`, essential: true, issuer: "DEMO", number: `DEMO-${docType}`, issueDate: now, expiryDate: inYear, fileId: f.id, status: "VALID", reviewedById: owner.id, reviewedAt: now, uploadedById: u.id } });
      }
      console.log(`+ supplier ${sup.code} ${s.email}`);
    } else console.log(`= ${s.email} exists`);

    for (const c of s.cards) {
      const link = await db.supplierService.upsert({
        where: { supplierId_serviceId: { supplierId: sup.id, serviceId: c.id } },
        create: { supplierId: sup.id, serviceId: c.id, status: "APPROVED" }, update: { status: "APPROVED" },
      });
      const hasPrice = await db.pricing.count({ where: { supplierServiceId: link.id } });
      if (!hasPrice) await db.pricing.create({ data: {
        supplierServiceId: link.id, unit: c.kind === "CONSULTING" ? "PROJECT" : "DAY", price: c.kind === "CONSULTING" ? 15000 : 4500, currency: "AED",
        includes: `${TAG} سعر تجريبي لأغراض الاختبار فقط — ليس سعراً حقيقياً`, vatIncluded: false, validUntil: inYear, status: "APPROVED", approvedById: owner.id, approvedAt: now,
      } });
    }
  }

  /* ── Open the demo cards for ordering ── */
  await db.serviceCard.updateMany({ where: { id: { in: cards.map((c) => c.id) } }, data: { status: "OPEN", approvedById: owner.id, approvedAt: now } });
  console.log(`Opened ${cards.length} catalogue cards for ordering: ${cards.map((c) => c.slug).join(", ")}`);
  console.log(`\nDemo accounts (password ${PASSWORD}):\n  ${[...entities.map((e) => e.email), ...suppliers.map((s) => s.email)].join("\n  ")}`);
  console.log("Remember: the platform fee is NOT approved by this script. Approve it in Admin → Settings before initial approvals.");
}

main().then(() => db.$disconnect()).catch(async (e) => { console.error(e); await db.$disconnect(); process.exit(1); });
