/**
 * Early-launch defaults: applies clearly-marked TEMPORARY values (brand name, platform fee) so the platform can run
 * before the owner's final business decisions. Runs once: if platform settings already exist, nothing is changed,
 * so values the owner sets in Admin → Settings are never overwritten. Every value set here is flagged as provisional
 * and shown as temporary in the UI until the owner unticks it. Bank details are never set here.
 * Run: npm run db:seed:launch
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });

const LAUNCH = {
  brandNameAr: "منصة الفعاليات",
  brandNameEn: "Events Platform",
  brandProvisional: true,
  // Temporary launch fee: 10% of the request value, deducted from the supplier's payout, VAT 5% on the fee.
  fee: { mode: "PERCENT", value: 10, vatPercent: 5, whoPays: "DEDUCTED_FROM_SUPPLIER", approved: true, provisional: true },
  // Serverless hosts cap request bodies at about 4.5 MB.
  ...(process.env.STORAGE_DRIVER === "db" ? { attachments: { maxMb: 4 } } : {}),
};

async function main() {
  const existing = await db.setting.findUnique({ where: { key: "platform" } });
  if (existing) {
    console.log("Platform settings already exist; launch defaults not applied.");
    return;
  }
  const { DEFAULT_SETTINGS } = await import("../src/lib/settings-defaults");
  const value = { ...DEFAULT_SETTINGS, ...LAUNCH, fee: LAUNCH.fee, attachments: { ...DEFAULT_SETTINGS.attachments, ...(LAUNCH as { attachments?: object }).attachments } };
  await db.setting.create({ data: { key: "platform", value: value as object } });
  console.log("Applied temporary launch settings (brand name and 10% fee, both marked temporary).");
}

main().finally(() => db.$disconnect());
