import Link from "next/link";
import { BookmarkCheck } from "lucide-react";
import { guard } from "@/lib/page";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, EmptyState, PageHeader, Section, Table, Td } from "@/components/ui";
import { toggleSavedSearch } from "@/server/portal-actions";

export default async function SavedSearches({ params }: { params: Promise<{ locale: string }> }) {
  const { l, t, user } = await guard(params);
  const rows = await db.savedSearch.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" } });
  return (
    <div className="max-w-4xl">
      <PageHeader title={t("عمليات البحث المحفوظة", "Saved searches")} description={t("يصلك تنبيه عند ظهور خدمة أو مورد معتمد جديد يطابق بحثك.", "You're alerted when a new approved service or supplier matches your search.")} />
      <Section>
        {rows.length === 0 ? <EmptyState icon={<BookmarkCheck className="size-6" />} title={t("لا عمليات محفوظة", "No saved searches")} description={t("احفظ بحثاً من صفحة الخدمات.", "Save a search from the services page.")} /> : (
          <Table head={[t("الاسم", "Name"), t("آخر تطابق", "Last match"), t("التنبيه", "Alert"), ""]}>
            {rows.map((s) => {
              const f = (s.filters ?? {}) as Record<string, string>;
              const qs = new URLSearchParams(Object.fromEntries(Object.entries({ q: s.query ?? "", ...f }).filter(([, v]) => v)));
              return (
                <tr key={s.id}><Td><Link href={`/${l}/services?${qs}`} className="font-medium hover:text-gold-600">{s.name}</Link></Td><Td>{fmtDate(s.lastMatchAt, l)}</Td><Td><Badge tone={s.active ? "success" : "neutral"}>{s.active ? t("مفعل", "On") : t("موقوف", "Off")}</Badge></Td>
                  <Td><ActionForm action={toggleSavedSearch} className="flex gap-1"><input type="hidden" name="id" value={s.id} /><SubmitButton name="op" value="toggle" size="sm" variant="outline">{s.active ? t("إيقاف", "Pause") : t("تفعيل", "Resume")}</SubmitButton><SubmitButton name="op" value="delete" size="sm" variant="ghost">{t("حذف", "Delete")}</SubmitButton></ActionForm></Td></tr>
              );
            })}
          </Table>
        )}
      </Section>
    </div>
  );
}
