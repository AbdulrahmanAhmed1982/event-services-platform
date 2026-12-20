import Link from "next/link";
import { notFound } from "next/navigation";
import { MessagesSquare, Pencil, Wallet } from "lucide-react";
import { guard } from "@/lib/page";
import { pick } from "@/lib/i18n";
import { getRequestFor, eligibleSuppliers } from "@/lib/requests";
import { getSettings } from "@/lib/settings";
import { REQUEST_STATUS } from "@/lib/constants";
import { fmtMoney } from "@/lib/money";
import { ButtonLink, Notice, PageHeader } from "@/components/ui";
import { StatusBadge } from "@/components/app/bits";
import { AuditPanel, Cancel, Checkpoints, Clarifications, Comments, Details, Offers, Ratings, Stepper, SupplierResponse, Timeline } from "@/components/app/request-panels";

export default async function RequestPage({ params, searchParams }: { params: Promise<{ locale: string; id: string }>; searchParams: Promise<{ saved?: string }> }) {
  const c = await guard(params);
  const { l, t, user } = c;
  const { id } = await params;
  const sp = await searchParams;
  const [r, s] = await Promise.all([getRequestFor(user, id), getSettings()]);
  if (!r) notFound();
  const eligible = user.kind === "PLATFORM" && ["SUBMITTED", "NO_SUPPLIER"].includes(r.status)
    ? (await eligibleSuppliers(r.serviceId, r.emirate)).map((e) => ({ id: e.id, tradeName: e.tradeName, legalName: e.legalName, coversEmirate: e.coversEmirate, hasPricing: e.services.some((x) => x.pricing.length > 0), level: e.level }))
    : [];
  const p = { r, user, l, t, s };
  const chatAllowed = r.supplierId && (user.kind !== "SUPPLIER" || r.supplierId === user.supplierId);
  const invTotal = r.invoices.reduce((a, v) => a + Number(v.total), 0);
  const paid = r.invoices.filter((v) => v.status === "PAID").reduce((a, v) => a + Number(v.total), 0);
  return (
    <div className="max-w-6xl space-y-6">
      <PageHeader eyebrow={<span dir="ltr">{r.number ?? t("مسودة", "Draft")}</span>} title={r.eventName} description={pick(l, r.service, "name")}
        actions={<>
          <StatusBadge status={r.status} map={REQUEST_STATUS} l={l} />
          {user.kind === "ENTITY" && ["DRAFT", "NEEDS_COMPLETION"].includes(r.status) && <ButtonLink href={`/${l}/app/requests/new?edit=${r.id}`} size="sm"><Pencil className="size-4" />{t("تعديل وإرسال", "Edit & submit")}</ButtonLink>}
          {chatAllowed && <ButtonLink href={`/${l}/app/requests/${r.id}/chat`} size="sm" variant="ink"><MessagesSquare className="size-4" />{t("المحادثة", "Chat")}</ButtonLink>}
        </>} />
      {sp.saved === "draft" && <Notice tone="success">{t("حُفظت المسودة.", "Draft saved.")}</Notice>}
      {sp.saved === "submit" && <Notice tone="success">{t(`أُرسل الطلب ${r.number} للتدقيق. سنبلغك بكل تحديث.`, `Request ${r.number} was submitted for audit. We'll notify you of every update.`)}</Notice>}
      {r.status === "NEEDS_COMPLETION" && user.kind === "ENTITY" && <Notice tone="warning" title={t("مطلوب استكمال", "Completion needed")}>{r.auditNotes}</Notice>}
      {r.status === "NO_SUPPLIER" && user.kind === "ENTITY" && <Notice tone="gold" title={t("لا مورد معتمد متاح حالياً", "No approved supplier available yet")}>{t("فتحنا حالة بحث عن مورد مناسب وسنبلغك بالنتيجة. ", "We opened a search for a suitable supplier and will tell you the outcome. ")}{r.searchCases[0]?.publicNote}</Notice>}
      <div className="rounded-2xl border border-line bg-white p-4"><Stepper r={r} l={l} /></div>
      {r.invoices.length > 0 && user.kind !== "SUPPLIER" && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white p-4 text-sm">
          <span className="flex items-center gap-2"><Wallet className="size-4 text-gold-500" />{t("المدفوع", "Paid")}: <b>{fmtMoney(paid, l)}</b> / {fmtMoney(invTotal, l)}</span>
          <Link href={`/${l}/app/${user.kind === "PLATFORM" ? "admin/finance" : "payments"}?request=${r.id}`} className="text-gold-700 underline">{t("الفواتير والدفعات", "Invoices & payments")}</Link>
        </div>
      )}
      <AuditPanel {...p} eligible={eligible} />
      <SupplierResponse {...p} />
      <Offers {...p} />
      <Clarifications {...p} />
      <Checkpoints {...p} />
      <Ratings {...p} />
      <div className="grid gap-6 xl:grid-cols-[1fr_22rem]">
        <div className="space-y-6"><Details {...p} /><Comments {...p} /></div>
        <div className="space-y-6"><Timeline {...p} /><Cancel {...p} /></div>
      </div>
    </div>
  );
}
