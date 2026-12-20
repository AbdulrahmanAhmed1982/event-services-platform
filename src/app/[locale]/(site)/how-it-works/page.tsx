import type { Metadata } from "next";
import Image from "next/image";
import { ctx } from "@/lib/page";
import { img } from "@/lib/visuals";
import { FIXED } from "@/lib/constants";
import { ButtonLink, StarMark } from "@/components/ui";

export const metadata: Metadata = { title: "How it works · كيف تعمل المنصة" };

export default async function How({ params }: { params: Promise<{ locale: string }> }) {
  const { l, t } = await ctx(params);
  const entity: [string, string, string, string][] = [
    ["تسجيل الجهة واعتمادها", "Register and get approved", "يُنشأ حساب مدير الجهة فوراً، ويصدر رمز الجهة ENT بعد مراجعة البيانات.", "The admin account is created immediately; the ENT code is issued after review."],
    ["إنشاء طلب خدمة", "Create a service request", "تختار بطاقة خدمة وتكمل بيانات الفعالية والنطاق والمرفقات. يمكنك الحفظ كمسودة.", "Choose a service card and complete event, scope and attachments. You can save as a draft."],
    ["تدقيق الطلب", "Request audit", "يراجع المدقق الاكتمال والحساسية، وقد يطلب استكمالاً. الطلبات الحساسة تحتاج اعتماد المالك.", "The auditor checks completeness and sensitivity and may ask for more. Sensitive requests need owner approval."],
    ["الإرسال لمورد معتمد", "Sent to an approved supplier", "لا يُرسل الطلب إلا لمورد معتمد غير موقوف ووثائقه سارية، وله مهلة رد محددة.", "Only to an approved, active supplier with valid documents, within a set response deadline."],
    ["العرض والمقارنة والموافقة المبدئية", "Offer, compare, initial approval", "تقارن العروض ويظهر رسم المنصة والضريبة قبل الموافقة. لا تُقبل موافقة قبل اعتماد الرسم.", "Compare offers; the platform fee and VAT are shown before approval. No approval is accepted before the fee is set."],
    ["التنفيذ بنقاط تحقق", "Delivery by checkpoints", "كل مرحلة لها مخرجات ونسخ مرقمة وتعليقات، وتعتمدها جهتك أو تطلب تعديلاً أو تعترض.", "Each stage has versioned deliverables and comments; your team approves, requests changes or objects."],
    ["الدفع المرتبط بالاعتماد", "Approval-linked payment", "تصدر الفواتير حسب الجدول، وتُحتجز الدفعة عند الاعتراض حتى الحسم.", "Invoices follow the schedule; payment is held on objection until resolved."],
    ["الاعتماد النهائي والتقييم", "Final approval and rating", "يُغلق الطلب ويُفتح التقييم، ولا يُنشر إلا بعد المراجعة ولطلب منفذ فعلاً.", "The request closes and rating opens; published only after review and only for a completed request."],
  ];
  const supplier: [string, string, string, string][] = [
    ["طلب الانضمام والوثائق", "Apply with documents", "بيانات المنشأة والتغطية والخدمات والرخصة والوثائق القطاعية.", "Company, coverage, services, licence and sector documents."],
    ["المراجعة والاعتماد", "Review and approval", "يصدر رمز المورد SUP عند الاعتماد. انتهاء وثيقة أساسية يوقف الظهور تلقائياً.", "The SUP code is issued on approval. An expired essential document auto-suspends visibility."],
    ["استقبال الطلبات المدققة", "Receive audited requests", "قبول أو اعتذار أو طلب توضيح أو تقديم عرض خلال المهلة.", "Accept, decline, ask for clarification or submit an offer within the deadline."],
    ["التنفيذ ورفع المخرجات", "Deliver and upload outputs", "نسخ مرقمة لكل نقطة تحقق، ومحادثة مرتبطة بالطلب.", "Versioned outputs per checkpoint, and a request-linked conversation."],
    ["المستحقات", "Payouts", "صافي المستحق بعد رسم المنصة يُحوّل إلى حساب بنكي معتمد بعد فترة أمان عند تغييره.", "Net payout after the platform fee goes to an approved bank account, with a safety window after any change."],
  ];
  const Flow = ({ items, title }: { items: typeof entity; title: string }) => (
    <section className="reveal">
      <h2 className="font-display text-2xl text-ink-900">{title}</h2>
      <ol className="relative mt-8 space-y-8 border-s border-gold-300/70 ps-8">
        {items.map(([a, e, da, de], i) => (
          <li key={i} className="relative">
            <span className="absolute -start-[2.65rem] grid size-8 place-items-center rounded-full border border-gold-300 bg-paper font-display text-sm text-gold-700">{i + 1}</span>
            <h3 className="font-display text-lg text-ink-900">{t(a, e)}</h3>
            <p className="mt-1 text-sm leading-relaxed text-muted">{t(da, de)}</p>
          </li>
        ))}
      </ol>
    </section>
  );
  return (
    <>
      <section className="grain relative isolate overflow-hidden bg-ink-950 py-20 text-ivory">
        <Image src={img("keynote")} alt="" fill sizes="100vw" className="-z-20 object-cover opacity-30" priority />
        <div className="absolute inset-0 -z-10 bg-lattice-dark" />
        <div className="mx-auto max-w-5xl px-5 sm:px-8">
          <StarMark animated className="size-12 text-gold-300" />
          <h1 className="animate-rise mt-6 font-display text-4xl sm:text-5xl">{t("كيف تعمل المنصة", "How the platform works")}</h1>
          <p className="animate-rise mt-4 max-w-2xl text-lg text-ivory/70">{t("مسار موثق لكل طرف، بمهل واضحة وقرارات مسجلة.", "A documented path for each side, with clear deadlines and recorded decisions.")}</p>
        </div>
      </section>
      <div className="mx-auto grid max-w-5xl gap-16 px-5 py-16 sm:px-8 lg:grid-cols-2">
        <Flow items={entity} title={t("للجهات", "For organisations")} />
        <Flow items={supplier} title={t("للموردين", "For suppliers")} />
      </div>
      <div className="mx-auto max-w-5xl px-5 pb-20 sm:px-8">
        <p className="text-sm text-muted">{FIXED.noPromise[l]}</p>
        <div className="mt-6 flex flex-wrap gap-3"><ButtonLink href={`/${l}/register/entity`}>{t("سجّل جهتك", "Register your organisation")}</ButtonLink><ButtonLink href={`/${l}/register/supplier`} variant="outline">{t("انضم كمورد", "Join as a supplier")}</ButtonLink></div>
      </div>
    </>
  );
}
