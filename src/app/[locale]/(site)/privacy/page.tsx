import type { Metadata } from "next";
import { ctx } from "@/lib/page";
import { getSettings } from "@/lib/settings";
import { Notice } from "@/components/ui";

export const metadata: Metadata = { title: "Privacy · الخصوصية" };

export default async function Privacy({ params }: { params: Promise<{ locale: string }> }) {
  const { t } = await ctx(params);
  const s = await getSettings();
  const sections: [string, string, string, string][] = [
    ["البيانات التي نجمعها", "Data we collect", "بيانات الجهة أو المنشأة، وبيانات المستخدمين الوظيفية (الاسم، البريد، الهاتف، المسمى)، وبيانات الطلبات والمرفقات والمحادثات والمدفوعات وسجلات التدقيق.", "Organisation or company data, users' work details (name, email, phone, title), and request, attachment, conversation, payment and audit-log data."],
    ["لماذا نستخدمها", "Why we use it", "لتشغيل الطلبات والمطابقة مع الموردين المعتمدين، والفوترة، وخدمة المتعاملين، والأمن ومنع الاحتيال، والالتزام النظامي.", "To run requests and matching with approved suppliers, billing, customer care, security and fraud prevention, and legal compliance."],
    ["العزل والصلاحيات", "Isolation and access", "لا ترى أي جهة بيانات جهة أخرى، ولا يرى المورد إلا الطلبات المرسلة إليه. الوصول داخل كل جهة حسب الدور.", "No organisation sees another's data; a supplier sees only requests sent to it. Access within each organisation is role-based."],
    ["الحماية", "Protection", "كلمات مرور مشفرة باتجاه واحد، تحقق ثنائي برمز، تشفير أرقام الحسابات البنكية، تخزين الملفات خارج المجال العام مع بصمة رقمية، وسجل تدقيق متسلسل.", "One-way hashed passwords, two-step code verification, encrypted bank account numbers, files stored outside public web space with fingerprints, and a chained audit log."],
    ["المساعد الذكي", "AI assistant", "يعالج المساعد ما تكتبه له لاقتراح خدمات من الدليل فقط، ولا يتخذ قراراً أو إجراءً نيابة عنك، وتُحفظ اقتراحاته للمراجعة.", "The assistant processes what you type only to suggest catalogue services; it takes no decision or action for you, and its suggestions are logged for review."],
    ["حقوقك", "Your rights", "طلب الاطلاع على بياناتك أو تصحيحها أو حذف ما لا يلزم الاحتفاظ به نظاماً، عبر خدمة المتعاملين (تصنيف: خصوصية).", "Request access to, correction of, or deletion of data not legally required to be kept, via customer care (category: Privacy)."],
  ];
  return (
    <div className="mx-auto max-w-3xl px-5 py-14 sm:px-8">
      <h1 className="font-display text-4xl text-ink-900">{t("سياسة الخصوصية", "Privacy policy")}</h1>
      <div className="mt-5"><Notice tone="warning">{t(`نص تشغيلي يصف ما تطبقه المنصة فعلياً، بانتظار الصياغة القانونية النهائية من ${s.legalEntity}. مدد الاحتفاظ التفصيلية قرار معلق.`, `An operational text describing what the platform actually does, pending final legal drafting by ${s.legalEntity}. Detailed retention periods are a pending decision.`)}</Notice></div>
      <div className="mt-8 space-y-8">
        {sections.map(([a, e, da, de]) => <section key={a}><h2 className="font-display text-xl text-ink-900">{t(a, e)}</h2><p className="mt-2 leading-relaxed text-ink-800">{t(da, de)}</p></section>)}
      </div>
    </div>
  );
}
