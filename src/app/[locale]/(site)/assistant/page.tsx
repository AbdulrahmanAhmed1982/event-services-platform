import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ArrowUpRight, Bot, CircleHelp, FileText, Headset, ListChecks, MessageSquarePlus, ShieldCheck, Sparkles, Star, Truck } from "lucide-react";
import { ctx } from "@/lib/page";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { aiConfigured, type AssistInput, type AssistOutput } from "@/lib/ai";
import { EMIRATES, EVENT_SIZES, FIXED, KINDS, SETTINGS_TYPES, optionsOf } from "@/lib/constants";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, ButtonLink, Card, Checkbox, Notice, SF, TF } from "@/components/ui";
import { assistAction } from "@/server/ai-actions";

export const metadata: Metadata = { title: "AI assistant · المساعد الذكي" };

export default async function Assistant({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ d?: string; q?: string; service?: string }> }) {
  const { l, t, user } = await ctx(params);
  const sp = await searchParams;
  const s = await getSettings();
  const providerOn = aiConfigured();

  // A saved decision is shown only to the user who created it (visitors: decisions without a user).
  let decision: { id: string; input: AssistInput; output: AssistOutput } | null = null;
  if (sp.d) {
    const d = await db.aiDecision.findUnique({ where: { id: sp.d } });
    if (!d || d.kind !== "ASSIST" || (d.userId && d.userId !== user?.id)) notFound();
    decision = { id: d.id, input: d.input as unknown as AssistInput, output: d.output as unknown as AssistOutput };
  }
  const prev = decision?.input;
  const service = sp.service ? await db.serviceCard.findUnique({ where: { slug: sp.service }, select: { slug: true, nameAr: true, nameEn: true } }) : null;
  const blocked = !user && !s.visibility.visitorAi;
  const isEntity = user?.kind === "ENTITY";

  return (
    <div className="bg-paper">
      <section className="relative overflow-hidden bg-ink-950 text-ivory">
        <div className="pointer-events-none absolute inset-0 opacity-40 [background:radial-gradient(60%_80%_at_85%_0%,rgba(201,162,77,.35),transparent_60%),radial-gradient(50%_60%_at_0%_100%,rgba(201,162,77,.18),transparent_60%)]" />
        <div className="relative mx-auto max-w-6xl px-5 py-14 sm:py-16">
          <p className="mb-3 inline-flex items-center gap-2 rounded-full border border-gold-400/30 bg-white/5 px-3 py-1 text-xs text-gold-200"><Bot className="size-3.5" />{t("مساعد إرشادي", "Guidance assistant")}</p>
          <h1 className="font-display text-3xl leading-tight sm:text-5xl">{t("صف فعاليتك، ونقترح الخدمات التي تحتاجها", "Describe your event, and we'll suggest the services you need")}</h1>
          <p className="mt-4 max-w-2xl text-ivory/70">{t("يقترح المساعد خدمات من الدليل فقط، ويعرض الموردين المعتمدين لكل خدمة من سجلات المنصة، ولا يخترع أسعاراً أو تقييمات.", "The assistant suggests catalogue services only, lists each service's approved suppliers from platform records, and never invents prices or ratings.")}</p>
        </div>
      </section>

      <div className="mx-auto grid max-w-6xl gap-8 px-5 py-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <aside className="space-y-4">
          <Notice tone="info" icon={<ShieldCheck className="size-4" />} title={t("إفصاح", "Disclosure")}>{FIXED.aiDisclosure[l]}</Notice>
          {blocked ? (
            <Card className="p-6">
              <p className="text-sm text-ink-800">{t("المساعد الذكي متاح حالياً للمستخدمين المسجلين فقط.", "The AI assistant is currently available to signed-in users only.")}</p>
              <ButtonLink className="mt-4" href={`/${l}/login?next=/${l}/assistant`}>{t("سجّل الدخول", "Sign in")}</ButtonLink>
            </Card>
          ) : (
            <Card className="p-6">
              <h2 className="mb-4 font-display text-xl text-ink-950">{decision ? t("عدّل الوصف وأعد الاقتراح", "Adjust and suggest again") : t("وصف الفعالية", "Your event")}</h2>
              <ActionForm action={assistAction} className="space-y-4">
                {(service || prev?.serviceSlug) && <input type="hidden" name="serviceSlug" value={service?.slug ?? prev?.serviceSlug} />}
                {service && <p className="rounded-lg bg-ivory px-3 py-2 text-xs text-ink-700">{t("تسأل عن خدمة: ", "Asking about: ")}<b>{l === "ar" ? service.nameAr : service.nameEn}</b></p>}
                <TF name="description" multiline={5} required label={t("ما الفعالية وما الذي تحتاجه؟", "What is the event and what do you need?")}
                  hint={t("نوع الفعالية وهدفها، المكان، الجمهور وفئاته، أي قيود. لا تكتب بيانات شخصية.", "Type and goal, place, audience, any constraints. Don't include personal data.")}
                  defaultValue={prev?.description ?? sp.q ?? ""} maxLength={2000} />
                <div className="grid gap-4 sm:grid-cols-2">
                  <SF name="emirate" label={t("الإمارة", "Emirate")} options={optionsOf(EMIRATES, l)} placeholder={t("غير محدد", "Not set")} defaultValue={prev?.emirate} />
                  <SF name="setting" label={t("داخلي / خارجي", "Indoor / outdoor")} options={optionsOf(SETTINGS_TYPES, l)} placeholder={t("غير محدد", "Not set")} defaultValue={prev?.setting} />
                  <SF name="size" label={t("حجم الفعالية", "Event size")} options={optionsOf(EVENT_SIZES, l)} placeholder={t("غير محدد", "Not set")} defaultValue={prev?.size} />
                  <TF name="audience" type="number" min={0} label={t("عدد الحضور المتوقع", "Expected audience")} defaultValue={prev?.audience ?? ""} />
                  <TF name="date" type="date" label={t("تاريخ الفعالية", "Event date")} defaultValue={prev?.date ?? ""} />
                  <TF name="budgetNote" label={t("ملاحظة ميزانية (اختياري)", "Budget note (optional)")} hint={t("إرشادية فقط ولا تعرض كسعر.", "Guidance only, never shown as a price.")} defaultValue={prev?.budgetNote ?? ""} />
                </div>
                {providerOn ? (
                  <Checkbox name="consent" defaultChecked label={<>{t("أوافق على إرسال وصفي (بعد حذف وسائل التواصل منه) إلى مزود الذكاء الاصطناعي لمعالجته وفق ", "I agree that my description (with contact details removed) is sent to the AI provider for processing under the ")}<Link href={`/${l}/privacy`} className="text-gold-700 underline">{t("سياسة الخصوصية", "privacy policy")}</Link>{t(". بدون الموافقة يعمل المساعد بالمطابقة المحلية فقط.", ". Without consent the assistant uses local matching only.")}</>} />
                ) : (
                  <p className="text-xs text-muted">{t("نموذج الذكاء الاصطناعي غير مفعّل في هذه البيئة؛ يعمل المساعد بمطابقة الكلمات والمرادفات في الدليل.", "The AI model isn't enabled in this environment; the assistant matches words and synonyms against the catalogue.")}</p>
                )}
                <SubmitButton className="w-full" pendingText={t("جارٍ التحليل…", "Analysing…")}><Sparkles className="size-4" />{decision ? t("عدّل الاقتراح", "Update suggestions") : t("اقترح", "Suggest")}</SubmitButton>
              </ActionForm>
            </Card>
          )}
          <Card className="p-5 text-sm">
            <p className="mb-3 font-medium text-ink-900">{t("تحتاج إنساناً؟", "Need a person?")}</p>
            <div className="flex flex-wrap gap-2">
              <ButtonLink size="sm" variant="outline" href={`/${l}/contact?kind=INQUIRY${decision ? `&ref=AI-${decision.id.slice(-8)}` : ""}`}><Headset className="size-4" />{t("صعّد لفريق المنصة", "Escalate to the platform team")}</ButtonLink>
              <ButtonLink size="sm" variant="ghost" href={`/${l}/missing-service${prev?.description ? `?q=${encodeURIComponent(prev.description.slice(0, 200))}` : ""}`}><MessageSquarePlus className="size-4" />{t("اطلب خدمة غير موجودة", "Request a missing service")}</ButtonLink>
            </div>
          </Card>
        </aside>

        <section className="min-w-0 space-y-6" aria-live="polite" aria-label="results">
          {!decision && (
            <div className="grid gap-4 sm:grid-cols-3">
              {[
                [ListChecks, t("خدمات من الدليل فقط", "Catalogue services only"), t("كل اقتراح يرتبط ببطاقة خدمة حقيقية مع سبب واضح.", "Every suggestion links to a real service card with a clear reason.")],
                [Truck, t("موردون معتمدون فقط", "Approved suppliers only"), t("تُجلب أسماء الموردين من سجلات الاعتماد، لا من النموذج.", "Supplier names come from approval records, not from the model.")],
                [ShieldCheck, t("أنت من يقرر", "You decide"), t("لا يرسل المساعد طلباً ولا يقبل عرضاً ولا يدفع.", "The assistant never sends a request, accepts an offer or pays.")],
              ].map(([Icon, h, d], i) => {
                const I = Icon as typeof Bot;
                return (
                  <Card key={i} className="p-5">
                    <I className="mb-3 size-5 text-gold-600" />
                    <p className="font-medium text-ink-900">{h as string}</p>
                    <p className="mt-1 text-sm text-muted">{d as string}</p>
                  </Card>
                );
              })}
            </div>
          )}

          {decision && <Result l={l} t={t} d={decision} isEntity={isEntity} signedIn={!!user} />}
        </section>
      </div>
    </div>
  );
}

function Result({ l, t, d, isEntity, signedIn }: { l: "ar" | "en"; t: (a: string, b: string) => string; d: { id: string; output: AssistOutput }; isEntity: boolean; signedIn: boolean }) {
  const o = d.output;
  const ar = l === "ar";
  const questions = ar ? o.questionsAr : o.questionsEn;
  const risks = ar ? o.risksAr : o.risksEn;
  return (
    <>
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
        <Badge tone={o.engine === "claude" ? "gold" : "neutral"}>{o.engine === "claude" ? t("اقتراح بالذكاء الاصطناعي", "AI suggestion") : t("مطابقة محلية", "Local matching")}</Badge>
        <span>{t("مرجع", "Ref")} AI-{d.id.slice(-8)}</span>
        {o.engine === "rules" && o.fallbackReason && o.fallbackReason !== "not_configured" && o.fallbackReason !== "no_consent" && <span>{t("تعذر الوصول للنموذج فاستخدمت المطابقة المحلية.", "The model was unavailable, so local matching was used.")}</span>}
      </div>
      <Card className="p-6">
        <p className="text-ink-900">{ar ? o.summaryAr : o.summaryEn}</p>
      </Card>

      {o.needsClarification && questions.length > 0 && (
        <Notice tone="warning" icon={<CircleHelp className="size-4" />} title={t("أسئلة توضيحية قبل الاقتراح النهائي", "Questions before a final suggestion")}>
          <ul className="list-disc space-y-1 ps-5">{questions.map((q, i) => <li key={i}>{q}</li>)}</ul>
          <p className="mt-2 text-xs">{t("أضف الإجابات إلى الوصف ثم اضغط «عدّل الاقتراح».", "Add the answers to your description, then press “Update suggestions”.")}</p>
        </Notice>
      )}

      {o.noMatch && (
        <Notice tone="info" title={t("لا نتيجة مطابقة في الدليل", "No matching catalogue service")}>
          <p>{t("لم نجد خدمة تطابق وصفك. يمكنك طلب خدمة غير موجودة لنبحث عن مورد مناسب، أو تصفح الدليل.", "We found no service matching your description. You can request a missing service so we look for a suitable supplier, or browse the catalogue.")}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <ButtonLink size="sm" href={`/${l}/missing-service`}>{t("اطلب خدمة غير موجودة", "Request a missing service")}</ButtonLink>
            <ButtonLink size="sm" variant="outline" href={`/${l}/services`}>{t("تصفح الدليل", "Browse the catalogue")}</ButtonLink>
          </div>
        </Notice>
      )}

      <ol className="space-y-4">
        {o.suggestions.map((s) => {
          const reqHref = `/${l}/app/requests/new?service=${s.slug}&ai=${d.id}`;
          return (
            <li key={s.slug}>
              <Card className="overflow-hidden">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line p-5">
                  <div className="min-w-0">
                    <div className="mb-1 flex flex-wrap gap-2">
                      <Badge tone={s.priority === "ESSENTIAL" ? "danger" : "info"}>{s.priority === "ESSENTIAL" ? t("أساسية", "Essential") : t("مقترحة", "Recommended")}</Badge>
                      <Badge tone="neutral" dot={false}>{KINDS[s.kind]?.[l] ?? s.kind}</Badge>
                      {!s.orderable && <Badge tone="warning">{t("غير مفتوحة للطلب بعد", "Not open for orders yet")}</Badge>}
                    </div>
                    <Link href={`/${l}/services/${s.slug}`} className="font-display text-lg text-ink-950 hover:text-gold-700">{ar ? s.nameAr : s.nameEn}</Link>
                    <p className="mt-1 text-sm text-ink-700"><span className="text-muted">{t("السبب: ", "Why: ")}</span>{ar ? s.reasonAr : s.reasonEn}</p>
                  </div>
                  <div className="flex shrink-0 flex-col gap-2">
                    {s.orderable ? (
                      signedIn ? (isEntity && <ButtonLink size="sm" href={reqHref}>{t("حوّل إلى طلب", "Turn into a request")}<ArrowUpRight className="size-4" /></ButtonLink>)
                        : <ButtonLink size="sm" href={`/${l}/login?next=${encodeURIComponent(reqHref)}`}>{t("سجّل الدخول للطلب", "Sign in to request")}</ButtonLink>
                    ) : <ButtonLink size="sm" variant="outline" href={`/${l}/missing-service?service=${encodeURIComponent(ar ? s.nameAr : s.nameEn)}`}>{t("اطلب توفيرها", "Ask for it")}</ButtonLink>}
                    <ButtonLink size="sm" variant="ghost" href={`/${l}/services/${s.slug}`}>{t("البطاقة", "Service card")}</ButtonLink>
                  </div>
                </div>
                <div className="grid gap-5 p-5 md:grid-cols-2">
                  <div className="space-y-3 text-sm">
                    {s.checkpoints.length > 0 && (
                      <div>
                        <p className="mb-1 flex items-center gap-1.5 font-medium text-ink-900"><ListChecks className="size-4 text-gold-600" />{t("نقاط التحقق", "Checkpoints")}</p>
                        <ul className="list-disc space-y-0.5 ps-5 text-ink-700">{s.checkpoints.map((c, i) => <li key={i}>{c[l]}</li>)}</ul>
                      </div>
                    )}
                    {(ar ? s.documentsAr : s.documentsEn) && (
                      <div>
                        <p className="mb-1 flex items-center gap-1.5 font-medium text-ink-900"><FileText className="size-4 text-gold-600" />{t("المستندات المطلوبة", "Documents required")}</p>
                        <p className="whitespace-pre-line text-ink-700">{ar ? s.documentsAr : s.documentsEn}</p>
                      </div>
                    )}
                    {s.durationDays != null && <p className="text-ink-700"><span className="text-muted">{t("مدة الإنجاز التقريبية: ", "Typical lead time: ")}</span>{s.durationDays} {t("يوم", "days")}</p>}
                  </div>
                  <div>
                    <p className="mb-2 flex items-center gap-1.5 text-sm font-medium text-ink-900"><Truck className="size-4 text-gold-600" />{t("الموردون المعتمدون", "Approved suppliers")}</p>
                    {s.suppliers.length === 0 ? <p className="rounded-lg bg-ivory px-3 py-2 text-sm text-ink-700">{FIXED.noSupplier[l]}</p> : (
                      <ul className="space-y-2">
                        {s.suppliers.map((x) => (
                          <li key={x.id} className="rounded-lg border border-line p-3 text-sm">
                            <div className="flex items-center justify-between gap-2">
                              <Link href={`/${l}/suppliers/${x.id}`} className="font-medium text-ink-900 hover:text-gold-700">{x.name}</Link>
                              {x.code && <span className="font-mono text-[11px] text-muted" dir="ltr">{x.code}</span>}
                            </div>
                            <ul className="mt-1 space-y-0.5 text-xs text-ink-700">
                              <li>{x.coversEmirate ? t("✓ يغطي الإمارة المختارة", "✓ Covers the selected emirate") : t("لا يغطي الإمارة المختارة حسب ملفه", "Doesn't cover the selected emirate per its profile")} · {EMIRATES[x.emirate]?.[l] ?? x.emirate}</li>
                              <li>{x.hasApprovedPricing ? t("✓ لديه تسعير معتمد لهذه الخدمة", "✓ Has approved pricing for this service") : FIXED.pricePending[l]}</li>
                              <li className="flex items-center gap-1"><Star className="size-3 text-gold-600" />{x.rating ? `${x.rating.avg.toFixed(1)} / 5 · ${x.rating.count} ${t("طلب مقيم", "rated requests")}` : FIXED.noRating[l]}</li>
                              {x.minLeadDays != null && <li>{t("أقل مهلة: ", "Minimum lead time: ")}{x.minLeadDays} {t("يوم", "days")}</li>}
                            </ul>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </Card>
            </li>
          );
        })}
      </ol>

      {risks.length > 0 && (
        <Notice tone="warning" icon={<AlertTriangle className="size-4" />} title={t("تنبيهات إرشادية", "Guidance alerts")}>
          <ul className="list-disc space-y-1 ps-5">{risks.map((r, i) => <li key={i}>{r}</li>)}</ul>
        </Notice>
      )}
      <p className="text-xs text-muted">{FIXED.noPromise[l]} {t("الاقتراحات محفوظة للمراجعة والتصحيح.", "Suggestions are logged for review and correction.")}</p>
    </>
  );
}
