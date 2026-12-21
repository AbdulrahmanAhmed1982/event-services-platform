import { statusLabel } from "@/lib/constants";
import { guard } from "@/lib/page";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { aiConfigured, aiModel } from "@/lib/ai";
import { Badge, Notice, PageHeader, Section, Stat, Table, Td } from "@/components/ui";
import { Pager } from "@/components/app/bits";

const SIZE = 40;
/** AI decision log (report §8.5): inputs, suggestions, sources, model/rules version and the user's final choice. */
export default async function AiLog({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ page?: string; kind?: string }> }) {
  const { l, t } = await guard(params, { kind: "PLATFORM", perm: "admin.auditLog" });
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const where = sp.kind ? { kind: sp.kind } : {};
  const since = new Date(Date.now() - 30 * 86400_000);
  const [rows, total, month, acted, noMatch] = await Promise.all([
    db.aiDecision.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * SIZE, take: SIZE }),
    db.aiDecision.count({ where }),
    db.aiDecision.count({ where: { createdAt: { gte: since } } }),
    db.aiDecision.count({ where: { createdAt: { gte: since }, status: "ACTED_ON" } }),
    db.aiDecision.count({ where: { createdAt: { gte: since }, kind: "ASSIST", output: { path: ["noMatch"], equals: true } } }),
  ]);
  return (
    <div className="max-w-6xl space-y-6">
      <PageHeader title={t("سجل قرارات المساعد الذكي", "AI decision log")} description={t("كل اقتراح ومقارنة مع مدخلاتها ومصادرها ونسخة النموذج أو القواعد واختيار المستخدم النهائي، للمراجعة والتصحيح.", "Every suggestion and comparison with its inputs, sources, model or rules version and the user's final choice, for review and correction.")} />
      {!aiConfigured() && <Notice tone="warning" title={t("نموذج الذكاء الاصطناعي غير مفعّل", "AI model not enabled")}>{t("لم يُضبط ANTHROPIC_API_KEY؛ يعمل المساعد بالمطابقة المحلية (rules-v1). يلزم قبل التفعيل اتفاق معالجة بيانات مع المزود ودراسة قانونية (القسم 8.5).", "ANTHROPIC_API_KEY isn't set; the assistant uses local matching (rules-v1). Before enabling, a data processing agreement with the provider and a legal review are required (report §8.5).")}</Notice>}
      {aiConfigured() && <Notice tone="info">{t(`النموذج المفعّل: ${aiModel()}`, `Active model: ${aiModel()}`)}</Notice>}
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label={t("تشغيلات آخر 30 يوماً", "Runs, last 30 days")} value={month} />
        <Stat label={t("تحولت إلى طلب", "Turned into a request")} value={acted} />
        <Stat label={t("بلا خدمة مطابقة (فجوات محتملة)", "No matching service (possible gaps)")} value={noMatch} />
      </div>
      <Section>
        <Table head={[t("الوقت", "Time"), t("النوع", "Kind"), t("المدخل", "Input"), t("المقترح", "Suggested"), t("المحرك", "Engine"), t("الاختيار النهائي", "Final choice")]} empty={t("لا سجلات", "No records")}>
          {rows.map((r) => {
            const inp = r.input as { description?: string; ref?: string; emirate?: string };
            const out = r.output as { suggestions?: { slug: string }[]; noMatch?: boolean; engine?: string };
            return (
              <tr key={r.id}>
                <Td className="whitespace-nowrap text-xs">{fmtDate(r.createdAt, l, true)}<div className="font-mono text-[10px] text-muted">AI-{r.id.slice(-8)}</div></Td>
                <Td><Badge tone="neutral" dot={false}>{statusLabel(r.kind, l)}</Badge>{!r.userId && <div className="mt-1 text-[11px] text-muted">{t("زائر", "Visitor")}</div>}</Td>
                <Td className="max-w-xs text-xs">{inp.description ? inp.description.slice(0, 180) : inp.ref ?? "-"}</Td>
                <Td className="text-xs">{out.noMatch ? <Badge tone="warning">{t("لا تطابق", "No match")}</Badge> : (out.suggestions ?? []).map((s) => s.slug).join(", ") || "-"}</Td>
                <Td className="text-xs" dir="ltr">{r.model}</Td>
                <Td className="text-xs">{r.finalChoice ?? <span className="text-muted">{t("لم يُتخذ إجراء", "No action taken")}</span>}</Td>
              </tr>
            );
          })}
        </Table>
        <Pager page={page} total={total} size={SIZE} base={`/${l}/app/admin/ai`} l={l} />
      </Section>
    </div>
  );
}
