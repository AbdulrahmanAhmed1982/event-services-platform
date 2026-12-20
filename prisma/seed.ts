/**
 * Base seed: real catalog from the technical report (§2.9), taxonomy, agreement drafts, platform staff accounts.
 * No prices, ratings or suppliers are invented. Run: npm run db:seed
 */
import "dotenv/config";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type ServiceKind, type CardStatus } from "../src/generated/prisma/client";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
const dir = path.join(__dirname, "seed-data");
const catalog = JSON.parse(readFileSync(path.join(dir, "catalog.json"), "utf8")) as {
  kind: ServiceKind; nameAr: string; group: string; summaryAr: string; requirements: string[]; documentsAr: string; statusAr: string;
}[];
const en = JSON.parse(readFileSync(path.join(dir, "catalog-en.json"), "utf8")) as { groups: Record<string, [string, string]>; services: [string, string][] };
const gaps = JSON.parse(readFileSync(path.join(dir, "gaps.json"), "utf8"));

const ICONS: Record<string, string> = {
  "on-demand": "MessagesSquare", "safety-plans": "ShieldCheck", readiness: "ClipboardCheck", "event-day": "Radio", "crowds-vip": "Users",
  risk: "TriangleAlert", emergency: "Siren", governance: "Scale", retainers: "Handshake", training: "GraduationCap", standards: "BookOpen",
  "post-event": "LineChart", proposed: "Lightbulb", "venue-build": "Building2", production: "Clapperboard", "guest-ops": "ConciergeBell",
  "safety-support": "HeartPulse", sectors: "Trophy", "marketing-umbrella": "Megaphone", strategy: "Compass", digital: "MonitorSmartphone",
  media: "Newspaper", attendance: "Ticket",
};

// Event-size suitability per kind is a structural default for filters; final limits are an owner decision (§2.6).
const REQUEST_TYPES_BY_KIND: Record<ServiceKind, string[]> = {
  CONSULTING: ["CONSULTATION", "STUDY"], ADDITIONAL: ["CONSULTATION", "STUDY"], EXECUTIVE: ["EXECUTION", "SUPPLY", "RENTAL", "OPERATION"], MARKETING: ["EXECUTION", "SUPPORT"],
};

// Marketing nature (§2.5): A consulting, M supplier category, K both.
const MARKETING_NATURE: Record<string, string> = {
  "استراتيجية تسويق فعاليات وهوية وبراندنغ": "K", "محتوى وكتابة وتصميم إبداعي": "M", "تسويق رقمي وسوشيال ميديا وإدارة حسابات": "M",
  "إعلانات ممولة وشراء وسائط": "M", "مواقع وتطبيقات وحجز وتذاكر — تسويق وتحويل": "K", "بريد ورسائل وواتساب و CRM": "M",
  "تحسين محركات بحث SEO وبحث مدفوع": "M", "علاقات عامة وإعلام": "K", "مؤثرون ومشاهير وسفراء فعالية": "M",
  "تسويق رعايات وشراكات وحقوق تسمية": "K", "تسويق تجريبي وتفعيل علامات": "M", "إنتاج فيديو وبث وتصوير تسويقي": "M",
  "تحليلات وقياس حملات وأثر تسويقي": "K", "مبيعات تذاكر وحضور وتسويق جماهيري": "K", "تسويق داخلي للجهة وموظفيها": "K", "تسويق ما بعد الحدث": "K",
};

// Fixed scope notes required on specific cards (§2.2).
const SCOPE_NOTES: Record<string, [string, string]> = {
  "دعم ملف التصاريح والامتثال": ["دعم فني فقط، بلا وساطة أو وعد بصدور تصريح.", "Technical support only — no mediation and no promise that a permit will be issued."],
  "دورة متخصصة في التخطيط الأمني للفعاليات — خمسة أيام": ["نطاق تقديمها مقيد، وقرار عرضها خارج ذلك النطاق لمالك المنصة مع الموافقات النظامية المطبقة.", "Delivery scope is restricted; offering it outside that scope is an owner decision subject to applicable approvals."],
  "وضع معايير سلامة فعاليات لجهة منظمة/مشرفة": ["تستلزم فحص تعارض مصالح قبل القبول.", "Requires a conflict-of-interest check before acceptance."],
  "تحقيق/مراجعة فنية لحادث أثناء فعالية": ["ليست خبرة محكمة إلا بقرار منفصل.", "Not court-appointed expertise unless separately decided."],
  "ترشيح الموردين الموثوقين والإشراف الكامل عليهم": ["بتعاقد شفاف ودون عمولات خفية وبإفصاح تضارب المصالح، وتبقى مسؤولية المورد التعاقدية قائمة.", "Transparent contracting, no hidden commissions, conflict-of-interest disclosure; the supplier's contractual responsibility remains."],
  "تسويق وإعلام ومؤثرون": ["فئة مظلة تشير إلى الفئات التسويقية المفصلة ولا تطلب مكررة معها.", "An umbrella category pointing to the detailed marketing categories; not requested in duplicate."],
};

const STAGES: [string, string, string, string][] = [
  ["اكتمال مستندات الجهة واعتماد خطة العمل", "Entity documents complete & work plan approved", "خطة عمل ومحضر بدء معتمد", "Approved work plan and kick-off minutes"],
  ["التنفيذ المرحلي وتقديم المخرجات الأولية", "Staged delivery & initial outputs", "مخرجات مرحلية بنسخ مرقمة", "Versioned interim outputs"],
  ["التسليم النهائي ومطابقة النطاق ونقاط القبول", "Final delivery & acceptance against scope", "تقرير تسليم نهائي ومحضر قبول", "Final delivery report and acceptance record"],
];

const slugify = (s: string, i: number) => `${s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 60)}-${i + 1}`;

async function seedCatalog() {
  const nodeIds: Record<string, string> = {};
  let order = 0;
  for (const c of catalog) {
    if (nodeIds[c.group]) continue;
    const [nameEn, slug] = en.groups[c.group];
    const node = await db.taxonomyNode.upsert({
      where: { slug },
      create: { slug, kind: c.kind, nameAr: c.group, nameEn, icon: ICONS[slug], order: order++, status: c.kind === "ADDITIONAL" ? "PROPOSED" : "APPROVED" },
      update: { nameAr: c.group, nameEn, icon: ICONS[slug] },
    });
    nodeIds[c.group] = node.id;
  }

  const prefix: Record<ServiceKind, string> = { CONSULTING: "C", ADDITIONAL: "X", EXECUTIVE: "E", MARKETING: "M" };
  const counters: Record<string, number> = {};
  for (const [i, c] of catalog.entries()) {
    counters[c.kind] = (counters[c.kind] ?? 0) + 1;
    const code = `${prefix[c.kind]}-${String(counters[c.kind]).padStart(3, "0")}`;
    const [nameEn, summaryEn] = en.services[i];
    const status: CardStatus = c.kind === "ADDITIONAL" ? "DRAFT" : "INCOMPLETE";
    const reqs = c.requirements.filter((r) => !/^جودة الناتج|^نجاح الخدمة|^دقة الخطة|^صدق|^سرية المدخلات|^خصوصية المناسبة|^جودة المراجعة|^نجاح التأهيل|^نجاح المشورة/.test(r));
    const preface = c.requirements.length !== reqs.length ? c.requirements.find((r) => !reqs.includes(r)) : undefined;
    const data = {
      nodeId: nodeIds[c.group], kind: c.kind, nameAr: c.nameAr, nameEn, summaryAr: c.summaryAr, summaryEn,
      descriptionAr: preface ?? null,
      requirementsAr: reqs.join("\n"), documentsAr: c.documentsAr || null,
      scopeNoteAr: SCOPE_NOTES[c.nameAr]?.[0] ?? null, scopeNoteEn: SCOPE_NOTES[c.nameAr]?.[1] ?? null,
      conflictCheck: /معايير سلامة|ترشيح الموردين/.test(c.nameAr),
      marketingNature: c.kind === "MARKETING" ? MARKETING_NATURE[c.nameAr] ?? null : null,
      requestTypes: c.nameAr.includes("دورة") || c.nameAr.includes("ورش") || c.nameAr.includes("تدريب") || c.nameAr.includes("تأهيل مشرفي") ? ["TRAINING"] : REQUEST_TYPES_BY_KIND[c.kind],
      order: i,
    };
    const card = await db.serviceCard.upsert({
      where: { code },
      create: { code, slug: slugify(nameEn, i), status, emirates: [], eventSizes: [], ...data },
      update: data,
    });
    const has = await db.checkpointTemplate.count({ where: { serviceId: card.id } });
    if (!has) {
      await db.checkpointTemplate.createMany({
        data: STAGES.map(([tAr, tEn, eAr, eEn], k) => ({ serviceId: card.id, order: k + 1, titleAr: tAr, titleEn: tEn, evidenceAr: eAr, evidenceEn: eEn, responsible: k === 0 ? "ENTITY" : "SUPPLIER" })),
      });
    }
  }
  await db.setting.upsert({ where: { key: "catalogGaps" }, create: { key: "catalogGaps", value: gaps }, update: { value: gaps } });
  console.log(`catalog: ${Object.keys(nodeIds).length} groups, ${catalog.length} service cards, ${gaps.length} gaps`);
}

const SUPPLIER_ARTICLES: [string, string][] = [
  ["التعريفات ونطاق الاتفاقية", "Definitions and scope"], ["التصنيف والخدمات والحصة", "Classification, services and share"],
  ["التسجيل ورقم المورد واللوحة والمفوضون", "Registration, supplier number, dashboard and delegates"],
  ["المستندات والرخص والتصاريح والتأمين والتجديد", "Documents, licences, permits, insurance and renewal"],
  ["التنبيهات والإيقاف التلقائي وإعادة التفعيل", "Alerts, automatic suspension and reactivation"],
  ["دقة البيانات والتسعير ومدة الإنجاز والجاهزية", "Accuracy of data, pricing, delivery time and readiness"],
  ["الطلب المدقق المكيف والرد والمهل", "Audited requests, responses and deadlines"],
  ["التنفيذ ونقاط التحقق والتعليقات والتعديلات", "Delivery, checkpoints, comments and changes"],
  ["الاعتماد المبدئي والمرحلي والنهائي والإغلاق", "Initial, milestone and final approval and closure"],
  ["الدفع وربط الحساب البنكي وتغييره", "Payment and linking/changing the bank account"],
  ["رسم المنصة المعلن وخصمه وتحويل الصافي", "Disclosed platform fee, deduction and net transfer"],
  ["الفواتير والضريبة والاسترداد والاحتجاز", "Invoices, VAT, refunds and holds"], ["التقييم والمستويات", "Ratings and levels"],
  ["الإشعارات والشكاوى", "Notifications and complaints"], ["حقوق المنصة والملكية الفكرية والبيانات", "Platform rights, IP and data"],
  ["منع الالتفاف والتعاقد الجانبي", "Non-circumvention"], ["عدم استخدام بيانات الجهات والمشاركين للتسويق", "No use of entity or participant data for marketing"],
  ["السرية وتضارب المصالح", "Confidentiality and conflicts of interest"], ["عدم الوساطة أو الوعد بالتصاريح", "No mediation or promise of permits"],
  ["مسؤولية المورد والتأمين والتعويض", "Supplier liability, insurance and indemnity"], ["حدود مسؤولية المنصة", "Limits of platform liability"],
  ["المدة والإنهاء والإيقاف والطلبات الجارية", "Term, termination, suspension and ongoing requests"], ["القوة القاهرة", "Force majeure"],
  ["القانون الواجب التطبيق وحل النزاعات (خيارات للدراسة)", "Governing law and disputes (options under study)"],
  ["التعديلات وإعادة الاعتماد والاعتماد الإلكتروني الموثق", "Amendments, re-acceptance and documented e-acceptance"],
];
const ENTITY_ARTICLES: [string, string][] = [
  ["التعريفات ونطاق الاتفاقية", "Definitions and scope"], ["رمز الجهة واللوحة والمفوضون والأدوار", "Entity code, dashboard, delegates and roles"],
  ["تصنيف الخدمات وشرحها ومتطلباتها ومستنداتها ومواعيدها", "Service catalog, descriptions, requirements, documents and timing"],
  ["الطلب وتدقيقه وتكييفه واختيار المورد المعتمد", "Requests, audit, adaptation and choosing an approved supplier"],
  ["النطاق والسعر ورسم المنصة المعلن", "Scope, price and disclosed platform fee"], ["مدة الإنجاز ونقاط التحقق", "Delivery time and checkpoints"],
  ["التعليقات والتعديلات", "Comments and changes"], ["الموافقة المبدئية والمرحلية والنهائية واعتماد الإغلاق", "Initial, milestone, final approval and closure"],
  ["مهل المراجعة والاعتراض وحكم السكوت (للدراسة)", "Review and objection periods; effect of silence (under study)"],
  ["الدفعات والفواتير والضريبة", "Payments, invoices and VAT"], ["الإلغاء والاسترداد والاحتجاز", "Cancellation, refunds and holds"],
  ["المسؤوليات وحدودها", "Responsibilities and limits"], ["عدم الوعد بتصريح أو نتيجة وعدم الوساطة", "No promise of permits or outcomes; no mediation"],
  ["السرية والبيانات وملكية المخرجات", "Confidentiality, data and ownership of outputs"], ["الإشعارات وقناة الشكوى والاستفسار والمقترح", "Notifications and the complaints/inquiries/suggestions channel"],
  ["تقييم المورد والمنصة والخدمة", "Rating the supplier, platform and service"], ["منع الالتفاف", "Non-circumvention"],
  ["المدة والإنهاء والطلبات الجارية", "Term, termination and ongoing requests"], ["القوة القاهرة", "Force majeure"],
  ["القانون الواجب التطبيق وحل النزاعات (خيارات للدراسة)", "Governing law and disputes (options under study)"],
  ["التعديلات وإعادة الاعتماد والاعتماد الإلكتروني الموثق", "Amendments, re-acceptance and documented e-acceptance"],
];

function agreementBody(articles: [string, string][], ar: boolean) {
  const head = ar
    ? "مسودة للدراسة القانونية — ليست عقداً نهائياً. يستبدل مالك المنصة هذا النص بالنص المعتمد بعد مراجعة المحامي المختص وصدور التصريح التجاري، ويعاد الاعتماد عند كل تعديل جوهري.\n\n"
    : "Draft for legal review — not a final contract. The platform owner replaces this text with the approved version after legal review and issuance of the commercial permit; re-acceptance is required after any material change.\n\n";
  return head + articles.map(([a, e], i) => (ar ? `المادة ${i + 1}: ${a}\n[يُستكمل النص المعتمد لهذه المادة]` : `Article ${i + 1}: ${e}\n[Approved wording for this article to be inserted]`)).join("\n\n");
}

async function seedAgreements() {
  for (const [type, arts, tAr, tEn] of [
    ["SUPPLIER", SUPPLIER_ARTICLES, "اتفاقية المنصة والمورد", "Platform–Supplier Agreement"],
    ["ENTITY", ENTITY_ARTICLES, "اتفاقية المنصة وطالب الخدمة", "Platform–Service Requester Agreement"],
  ] as const) {
    if (await db.agreement.findFirst({ where: { type } })) continue;
    const bodyAr = agreementBody(arts as [string, string][], true), bodyEn = agreementBody(arts as [string, string][], false);
    await db.agreement.create({
      data: {
        type, version: "0.1-draft", titleAr: tAr, titleEn: tEn, bodyAr, bodyEn, isCurrent: true,
        summaryAr: type === "SUPPLIER"
          ? "أهم البنود: الالتزام بالتراخيص والتأمين وتجديدها، الإيقاف التلقائي عند انتهاء مستند جوهري، التسعير المدرج المعتمد، رسم منصة معلن يخصم من المستحقات، منع الالتفاف والتعاقد الجانبي، السرية، مسؤولية المورد الكاملة عن التنفيذ والجودة والسلامة."
          : "أهم البنود: لا يفتح طلب قبل اعتماد هذه الوثيقة، تدقيق الطلب قبل وصوله للمورد، رسم منصة معلن قبل القبول، موافقات مربوطة بالدفع ومهل اعتراض، منع الالتفاف، السرية، لا وعد بتصريح أو نتيجة.",
        summaryEn: type === "SUPPLIER"
          ? "Key terms: keep licences and insurance valid, automatic suspension on expiry of an essential document, approved listed pricing, a disclosed platform fee deducted from payouts, non-circumvention, confidentiality, and full supplier responsibility for delivery, quality and safety."
          : "Key terms: no request opens before accepting this document, requests are audited before reaching suppliers, the platform fee is disclosed before acceptance, approvals are linked to payments with objection periods, non-circumvention, confidentiality, and no promise of permits or outcomes.",
        hash: createHash("sha256").update(bodyAr + bodyEn).digest("hex"),
      },
    });
  }
  console.log("agreements: drafts ready");
}

async function seedStaff() {
  const staff: [string, string, string[]][] = [
    ["owner@platform.local", "مالك المنصة", ["OWNER"]],
    ["auditor@platform.local", "مدقق الطلبات", ["AUDITOR"]],
    ["care@platform.local", "خدمة المتعاملين", ["CARE"]],
    ["finance@platform.local", "المالية", ["FINANCE"]],
    ["growth@platform.local", "نمو الموردين", ["GROWTH"]],
  ];
  const lines: string[] = [];
  for (const [email, name, roles] of staff) {
    const exists = await db.user.findUnique({ where: { email } });
    if (exists) continue;
    const password = process.env.SEED_STAFF_PASSWORD ?? randomBytes(9).toString("base64url");
    await db.user.create({ data: { email, name, roles, kind: "PLATFORM", passwordHash: await bcrypt.hash(password, 12), emailVerified: true } });
    lines.push(`  ${email}  ${password}`);
  }
  if (lines.length) console.log("platform staff accounts created (change these passwords after first login):\n" + lines.join("\n"));
}

async function main() {
  await seedCatalog();
  await seedAgreements();
  await seedStaff();
}

main().finally(() => db.$disconnect());
