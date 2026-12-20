import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { headers } from "next/headers";
import { db } from "./db";
import { expandQuery, supplierRating } from "./catalog";
import { eligibleSuppliers } from "./requests";
import { getSettings } from "./settings";
import { sha256 } from "./crypto";
import { EMIRATES, EVENT_SIZES, SETTINGS_TYPES } from "./constants";

/**
 * AI assistant (report §8.4 / §8.5, screen S-04).
 *
 * Hard rules enforced in code, not only in the prompt:
 *  - Suggestions can only reference services that exist in the catalogue (unknown slugs are dropped).
 *  - Suppliers are never chosen by the model: they are looked up from the database and only APPROVED
 *    suppliers with an APPROVED link to the service and valid essential documents are listed.
 *  - Prices and ratings come only from approved records; otherwise the fixed "not yet" wording is used.
 *  - The assistant never sends, contracts or pays: it only produces links the user can follow.
 *  - Every run is logged to AiDecision (input, output, sources, model/rules version).
 *
 * Provider: Claude via the Anthropic API, enabled only when ANTHROPIC_API_KEY is set. Without it, a
 * deterministic keyword/synonym matcher ("rules-v1") is used and the UI says so.
 */

export const RULES_VERSION = "rules-v1";
export const aiModel = () => process.env.AI_MODEL || "claude-opus-5-5";
export const aiConfigured = () => !!process.env.ANTHROPIC_API_KEY && process.env.AI_ENABLED !== "false";

export type AssistInput = {
  description: string; emirate?: string; size?: string; setting?: string; date?: string; audience?: number; budgetNote?: string; serviceSlug?: string;
};
export type AssistSupplier = {
  id: string; name: string; code: string | null; emirate: string; coversEmirate: boolean; hasApprovedPricing: boolean;
  rating: { avg: number; count: number } | null; minLeadDays: number | null; urgentReadiness: string | null;
};
export type AssistSuggestion = {
  slug: string; nameAr: string; nameEn: string; kind: string; status: string; orderable: boolean; priority: "ESSENTIAL" | "RECOMMENDED";
  reasonAr: string; reasonEn: string; documentsAr: string | null; documentsEn: string | null; durationDays: number | null;
  checkpoints: { ar: string; en: string }[]; suppliers: AssistSupplier[];
};
export type AssistOutput = {
  engine: "claude" | "rules"; model: string; fallbackReason?: string;
  needsClarification: boolean; questionsAr: string[]; questionsEn: string[];
  summaryAr: string; summaryEn: string; risksAr: string[]; risksEn: string[];
  suggestions: AssistSuggestion[]; noMatch: boolean;
};

const STRIP_CONTACTS = (s: string) =>
  s.replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[email]").replace(/\+?\d[\d\s-]{7,}\d/g, "[phone]").replace(/https?:\/\/\S+/g, "[link]");

async function loadCatalogue() {
  return db.serviceCard.findMany({
    where: { status: { not: "SUSPENDED" } },
    select: {
      id: true, slug: true, nameAr: true, nameEn: true, summaryAr: true, summaryEn: true, kind: true, status: true, eventSizes: true, emirates: true,
      documentsAr: true, documentsEn: true, requirementsAr: true, requirementsEn: true, durationDays: true,
      node: { select: { nameAr: true, nameEn: true } },
      checkpoints: { select: { titleAr: true, titleEn: true }, orderBy: { order: "asc" }, take: 6 },
    },
    orderBy: [{ node: { order: "asc" } }, { order: "asc" }],
  });
}
type Card = Awaited<ReturnType<typeof loadCatalogue>>[number];

/** Deterministic matcher: synonyms-expanded keyword overlap on name, summary and taxonomy node. */
function ruleMatch(cards: Card[], input: AssistInput) {
  const terms = expandQuery(input.description).map((w) => w.toLowerCase());
  const scored = cards.map((c) => {
    const hay = [c.nameAr, c.nameEn, c.summaryAr, c.summaryEn, c.node.nameAr, c.node.nameEn].join(" ").toLowerCase();
    const name = `${c.nameAr} ${c.nameEn}`.toLowerCase();
    const hits = terms.filter((t) => hay.includes(t));
    let score = hits.length + terms.filter((t) => name.includes(t)).length;
    if (input.serviceSlug === c.slug) score += 10;
    if (input.size && c.eventSizes.length && !c.eventSizes.includes(input.size)) score -= 1;
    if (input.emirate && c.emirates.length && !c.emirates.includes(input.emirate)) score -= 1;
    return { c, score, hits };
  }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score).slice(0, 6);
  return scored.map(({ c, hits }, i) => ({
    slug: c.slug,
    priority: (i < 2 ? "ESSENTIAL" : "RECOMMENDED") as "ESSENTIAL" | "RECOMMENDED",
    reasonAr: input.serviceSlug === c.slug ? "الخدمة التي فتحت المساعد منها." : `تطابق كلمات وصفك: ${[...new Set(hits)].slice(0, 5).join("، ")}`,
    reasonEn: input.serviceSlug === c.slug ? "The service you opened the assistant from." : `Matches words in your description: ${[...new Set(hits)].slice(0, 5).join(", ")}`,
  }));
}

const OUTPUT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["needsClarification", "questionsAr", "questionsEn", "summaryAr", "summaryEn", "suggestions", "risksAr", "risksEn"],
  properties: {
    needsClarification: { type: "boolean" },
    questionsAr: { type: "array", items: { type: "string" } },
    questionsEn: { type: "array", items: { type: "string" } },
    summaryAr: { type: "string" },
    summaryEn: { type: "string" },
    risksAr: { type: "array", items: { type: "string" } },
    risksEn: { type: "array", items: { type: "string" } },
    suggestions: {
      type: "array",
      items: {
        type: "object", additionalProperties: false, required: ["slug", "priority", "reasonAr", "reasonEn"],
        properties: { slug: { type: "string" }, priority: { type: "string", enum: ["ESSENTIAL", "RECOMMENDED"] }, reasonAr: { type: "string" }, reasonEn: { type: "string" } },
      },
    },
  },
} as const;

const SYSTEM_RULES = `You are the guidance assistant of a UAE marketplace for event services. You help an organisation that is planning an event understand which catalogue services it needs.

Fixed rules, which you must never break:
- Suggest ONLY services from the catalogue below, by their exact "slug". Never describe a service that is not in it.
- Never mention, invent or guess prices, budgets, ratings, supplier names, availability, licences, certificates or past work. Suppliers are matched by the platform afterwards from verified records, not by you.
- Never promise a permit, an approval by any authority, or an event outcome. Official decisions belong to the authorities.
- You do not send requests, accept offers, contract or pay. You only suggest; the organisation decides.
- If essential information is missing (for example the type of event, its size, place or date), set needsClarification to true and ask short questions instead of assuming.
- If nothing in the catalogue fits, return an empty suggestions list and say so in the summary; the user will be offered the "request a missing service" channel.
- For each suggestion give a short concrete reason tied to what the user wrote. Mark a service ESSENTIAL only when the event plainly cannot run safely or lawfully without it.
- risks: short, practical warnings drawn only from what the user wrote (tight timing, outdoor heat, crowd size, missing documents listed on the card). No legal advice.
- Write every text twice: Arabic in the *Ar fields (Modern Standard Arabic), English in the *En fields. Keep each item to one or two sentences. Do not use people's names.`;

function catalogueText(cards: Card[]) {
  return cards.map((c) => [
    `slug: ${c.slug}`, `kind: ${c.kind}`, `status: ${c.status}`, `group: ${c.node.nameEn} / ${c.node.nameAr}`,
    `name: ${c.nameEn} / ${c.nameAr}`, `summary: ${c.summaryEn}`,
    c.eventSizes.length ? `sizes: ${c.eventSizes.join(",")}` : "", c.documentsEn ? `documents needed: ${c.documentsEn.slice(0, 240)}` : "",
  ].filter(Boolean).join(" | ")).join("\n");
}

function describeInput(i: AssistInput) {
  const lines = [`Event description: ${STRIP_CONTACTS(i.description)}`];
  if (i.emirate) lines.push(`Emirate: ${EMIRATES[i.emirate]?.en ?? i.emirate}`);
  if (i.size) lines.push(`Event size: ${EVENT_SIZES[i.size]?.en ?? i.size}`);
  if (i.setting) lines.push(`Setting: ${SETTINGS_TYPES[i.setting]?.en ?? i.setting}`);
  if (i.date) lines.push(`Date: ${i.date}`);
  if (i.audience) lines.push(`Expected audience: ${i.audience}`);
  if (i.budgetNote) lines.push(`Budget note from the user (guidance only, never treat as a price): ${STRIP_CONTACTS(i.budgetNote)}`);
  if (i.serviceSlug) lines.push(`The user opened the assistant from the service with slug: ${i.serviceSlug}`);
  return lines.join("\n");
}

type ModelOut = { needsClarification: boolean; questionsAr: string[]; questionsEn: string[]; summaryAr: string; summaryEn: string; risksAr: string[]; risksEn: string[]; suggestions: { slug: string; priority: "ESSENTIAL" | "RECOMMENDED"; reasonAr: string; reasonEn: string }[] };

async function callClaude(cards: Card[], input: AssistInput): Promise<ModelOut> {
  const client = new Anthropic({ timeout: 90_000, maxRetries: 1 });
  // Server-side fallback ("default") re-runs a declined request on a suitable model inside the same call.
  const res = await client.beta.messages.create({
    model: aiModel(),
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: { type: "json_schema", schema: OUTPUT_SCHEMA as unknown as Record<string, unknown> } },
    system: [{ type: "text", text: `${SYSTEM_RULES}\n\nCatalogue:\n${catalogueText(cards)}`, cache_control: { type: "ephemeral" } }],
    messages: [{ role: "user", content: describeInput(input) }],
  });
  if (res.stop_reason === "refusal") throw new Error("refusal");
  if (res.stop_reason === "max_tokens") throw new Error("max_tokens");
  const text = res.content.map((b) => (b.type === "text" ? b.text : "")).join("");
  return JSON.parse(text) as ModelOut;
}

function deterministicRisks(input: AssistInput, cards: Card[]) {
  const ar: string[] = [], en: string[] = [];
  if (input.date) {
    const days = Math.ceil((new Date(input.date).getTime() - Date.now()) / 86_400_000);
    if (days >= 0 && days < 21) { ar.push(`موعد الفعالية بعد ${days} يوماً فقط؛ قد لا تكفي المهلة لبعض الخدمات أو الموافقات الرسمية.`); en.push(`The event is only ${days} days away; that may be too little time for some services or official approvals.`); }
    if (days < 0) { ar.push("التاريخ المدخل في الماضي."); en.push("The date you entered is in the past."); }
  }
  if (input.setting === "OUTDOOR" || input.setting === "MIXED") { ar.push("الفعاليات الخارجية تحتاج خطة للحرارة والظل والإسعاف بحسب الموسم."); en.push("Outdoor events need a plan for heat, shade and first aid depending on the season."); }
  if ((input.audience ?? 0) >= 1000 || input.size === "LARGE" || input.size === "MEGA") { ar.push("حجم الجمهور كبير؛ إدارة الحشود وخطط الطوارئ والإخلاء عادةً ما تكون مطلوبة."); en.push("The audience is large; crowd management and emergency/evacuation plans are usually required."); }
  const docCards = cards.filter((c) => c.documentsAr).slice(0, 3);
  if (docCards.length) { ar.push(`راجع المستندات المطلوبة في بطاقات: ${docCards.map((c) => c.nameAr).join("، ")}.`); en.push(`Check the documents required on: ${docCards.map((c) => c.nameEn).join(", ")}.`); }
  ar.push("لا وعد بتصريح أو موافقة رسمية؛ قرارات الجهات الرسمية لها."); en.push("No permit or official approval is promised; official decisions belong to the authorities.");
  return { ar, en };
}

async function suppliersFor(cardId: string, emirate: string | undefined, showCode: boolean): Promise<AssistSupplier[]> {
  const list = await eligibleSuppliers(cardId, emirate);
  const sorted = list.sort((a, b) => Number(b.coversEmirate) - Number(a.coversEmirate)).slice(0, 5);
  return Promise.all(sorted.map(async (s) => ({
    id: s.id, name: s.tradeName || s.legalName, code: showCode ? s.code : null, emirate: s.emirate, coversEmirate: s.coversEmirate,
    hasApprovedPricing: s.services.some((x) => x.pricing.length > 0), rating: await supplierRating(s.id),
    minLeadDays: s.minLeadDays, urgentReadiness: s.urgentReadiness,
  })));
}

/** Simple abuse guard: at most N assistant runs per hour per user (or per IP hash for visitors). */
export async function assistRateLimited(userId: string | null) {
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || "local";
  const ipHash = sha256(`ai:${ip}`).slice(0, 24);
  const since = new Date(Date.now() - 3600_000);
  const limit = userId ? 30 : 10;
  const count = await db.aiDecision.count({ where: userId ? { userId, createdAt: { gte: since } } : { userId: null, createdAt: { gte: since }, input: { path: ["ipHash"], equals: ipHash } } });
  return { limited: count >= limit, ipHash };
}

export async function runAssistant(input: AssistInput, opts: { userId: string | null; ipHash: string; allowProvider: boolean }) {
  const cards = await loadCatalogue();
  const bySlug = new Map(cards.map((c) => [c.slug, c]));
  const settings = await getSettings();
  let out: ModelOut | null = null;
  let engine: "claude" | "rules" = "rules";
  let fallbackReason: string | undefined;
  if (aiConfigured() && opts.allowProvider) {
    try { out = await callClaude(cards, input); engine = "claude"; }
    catch (e) {
      fallbackReason = e instanceof Anthropic.APIError ? `api_${e.status ?? "error"}` : e instanceof Error ? e.message.slice(0, 60) : "error";
      console.error("[ai] falling back to rules:", e);
    }
  } else fallbackReason = !aiConfigured() ? "not_configured" : "no_consent";

  const rules = ruleMatch(cards, input);
  const picked = engine === "claude" && out ? out.suggestions.filter((s) => bySlug.has(s.slug)) : rules;
  // de-duplicate, cap at 8
  const seen = new Set<string>();
  const final = picked.filter((s) => (seen.has(s.slug) ? false : (seen.add(s.slug), true))).slice(0, 8);

  const suggestions: AssistSuggestion[] = [];
  for (const s of final) {
    const c = bySlug.get(s.slug)!;
    const suppliers = await suppliersFor(c.id, input.emirate, settings.visibility.supplierCodeToVisitors || !!opts.userId);
    suggestions.push({
      slug: c.slug, nameAr: c.nameAr, nameEn: c.nameEn, kind: c.kind, status: c.status, orderable: c.status === "OPEN" && suppliers.length > 0,
      priority: s.priority, reasonAr: s.reasonAr, reasonEn: s.reasonEn, documentsAr: c.documentsAr, documentsEn: c.documentsEn, durationDays: c.durationDays,
      checkpoints: c.checkpoints.map((k) => ({ ar: k.titleAr, en: k.titleEn })), suppliers,
    });
  }
  const det = deterministicRisks(input, final.map((s) => bySlug.get(s.slug)!));
  const needsClarification = engine === "claude" ? !!out?.needsClarification : input.description.trim().split(/\s+/).length < 4 && !input.serviceSlug;
  const output: AssistOutput = {
    engine, model: engine === "claude" ? aiModel() : RULES_VERSION, fallbackReason,
    needsClarification,
    questionsAr: engine === "claude" ? (out?.questionsAr ?? []).slice(0, 5) : needsClarification ? ["ما نوع الفعالية وهدفها؟", "كم عدد الحضور المتوقع وأين ستقام؟", "ما التاريخ أو الإطار الزمني؟"] : [],
    questionsEn: engine === "claude" ? (out?.questionsEn ?? []).slice(0, 5) : needsClarification ? ["What type of event is it, and what is its goal?", "How many people do you expect, and where will it be held?", "What is the date or time frame?"] : [],
    summaryAr: engine === "claude" ? out!.summaryAr : suggestions.length ? "هذه خدمات من الدليل تطابق كلمات وصفك. راجعها وعدّلها قبل أي طلب." : "لم نجد خدمة في الدليل تطابق وصفك.",
    summaryEn: engine === "claude" ? out!.summaryEn : suggestions.length ? "These catalogue services match the words in your description. Review and adjust them before any request." : "We found no catalogue service that matches your description.",
    risksAr: [...(engine === "claude" ? (out?.risksAr ?? []).slice(0, 5) : []), ...det.ar],
    risksEn: [...(engine === "claude" ? (out?.risksEn ?? []).slice(0, 5) : []), ...det.en],
    suggestions, noMatch: suggestions.length === 0,
  };
  const decision = await db.aiDecision.create({
    data: {
      userId: opts.userId, kind: "ASSIST",
      input: { ...input, description: STRIP_CONTACTS(input.description), budgetNote: input.budgetNote ? STRIP_CONTACTS(input.budgetNote) : undefined, ipHash: opts.ipHash },
      output: output as unknown as object,
      sources: { services: suggestions.map((s) => s.slug), suppliers: suggestions.flatMap((s) => s.suppliers.map((x) => x.id)), catalogueSize: cards.length },
      model: output.model,
    },
  });
  return decision.id;
}

/* ═════════════ Offer comparison (S-25 / S-53, guidance only) ═════════════ */

export type CompareRow = { label: string; price: string; fee: string; total: string; duration: string; validUntil: string; docs: string; rating: string; notes: string };
const COMPARE_SCHEMA = {
  type: "object", additionalProperties: false, required: ["differencesAr", "differencesEn", "questionsAr", "questionsEn"],
  properties: {
    differencesAr: { type: "array", items: { type: "string" } }, differencesEn: { type: "array", items: { type: "string" } },
    questionsAr: { type: "array", items: { type: "string" } }, questionsEn: { type: "array", items: { type: "string" } },
  },
} as const;
export type CompareOutput = { engine: "claude" | "rules"; model: string; differencesAr: string[]; differencesEn: string[]; questionsAr: string[]; questionsEn: string[] };

/** Compares offers that are already visible to the user. Never ranks or picks: it highlights differences and questions. */
export async function compareOffers(rows: CompareRow[], userId: string, contextRef: string): Promise<CompareOutput> {
  let result: CompareOutput | null = null;
  if (aiConfigured() && rows.length >= 2) {
    try {
      const client = new Anthropic({ timeout: 90_000, maxRetries: 1 });
      const res = await client.beta.messages.create({
        model: aiModel(), max_tokens: 16000, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default",
        output_config: { effort: "low", format: { type: "json_schema", schema: COMPARE_SCHEMA as unknown as Record<string, unknown> } },
        system: "You help an organisation compare supplier offers on an event marketplace. Use only the data given. Do not rank the offers, do not recommend one, and do not decide for the user: the choice is theirs and the lowest price is not required. List concrete differences (price, platform fee, duration, validity, documents, rating, exclusions), point out items that can't be compared directly, and suggest clarification questions. Write Arabic in *Ar fields and English in *En fields, one sentence each, at most 6 items per list.",
        messages: [{ role: "user", content: JSON.stringify(rows.map((r) => ({ ...r, notes: STRIP_CONTACTS(r.notes) }))) }],
      });
      if (res.stop_reason === "end_turn") {
        const o = JSON.parse(res.content.map((b) => (b.type === "text" ? b.text : "")).join(""));
        result = { engine: "claude", model: aiModel(), ...o };
      }
    } catch (e) { console.error("[ai] compare fallback:", e); }
  }
  if (!result) {
    const dAr: string[] = [], dEn: string[] = [];
    const nums = rows.map((r) => Number(r.total.replace(/[^\d.]/g, "")) || 0);
    if (nums.some(Boolean)) {
      const min = Math.min(...nums.filter(Boolean)), max = Math.max(...nums);
      if (max > min) { dAr.push(`فرق الكلفة الإجمالية بين أدنى وأعلى عرض ${(max - min).toLocaleString("en")} درهم.`); dEn.push(`The total cost differs by AED ${(max - min).toLocaleString("en")} between the lowest and highest offer.`); }
    }
    const durs = new Set(rows.map((r) => r.duration)); if (durs.size > 1) { dAr.push("مدد الإنجاز مختلفة بين العروض."); dEn.push("Delivery durations differ between the offers."); }
    const docs = rows.filter((r) => r.docs && r.docs !== "-"); if (docs.length && docs.length < rows.length) { dAr.push("بعض العروض لا تذكر مستندات مقدمة."); dEn.push("Some offers list no submitted documents."); }
    result = {
      engine: "rules", model: RULES_VERSION, differencesAr: dAr, differencesEn: dEn,
      questionsAr: ["ما الذي يشمله السعر وما المستثنى منه؟", "هل العرض ساري حتى موعد قرارك؟"], questionsEn: ["What exactly is included in, and excluded from, the price?", "Is the offer still valid by the time you decide?"],
    };
  }
  await db.aiDecision.create({ data: { userId, kind: "COMPARE", input: { ref: contextRef, offers: rows.length }, output: result as unknown as object, sources: { ref: contextRef }, model: result.model } });
  return result;
}
