import Link from "next/link";
import { Headset, Plus } from "lucide-react";
import { guard } from "@/lib/page";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { CASE_KIND, CASE_STATUS } from "@/lib/constants";
import { ButtonLink, EmptyState, PageHeader, Section, Table, Td } from "@/components/ui";
import { StatusBadge } from "@/components/app/bits";

export default async function MyCases({ params }: { params: Promise<{ locale: string }> }) {
  const { l, t, user } = await guard(params, { kind: ["ENTITY", "SUPPLIER"] });
  const rows = await db.customerCase.findMany({ where: { OR: [{ createdById: user.id }, ...(user.entityId ? [{ entityId: user.entityId }] : [])] }, orderBy: { createdAt: "desc" } });
  return (
    <div className="max-w-5xl">
      <PageHeader title={t("بلاغاتي", "My cases")} description={t("الشكاوى والاستفسارات والمقترحات وردود خدمة المتعاملين.", "Complaints, inquiries, suggestions and care replies.")} actions={<ButtonLink href={`/${l}/contact`}><Plus className="size-4" />{t("بلاغ جديد", "New case")}</ButtonLink>} />
      <Section>
        {rows.length === 0 ? <EmptyState icon={<Headset className="size-6" />} title={t("لا بلاغات", "No cases")} /> : (
          <Table head={[t("الرقم", "Ref"), t("الموضوع", "Subject"), t("النوع", "Type"), t("التاريخ", "Date"), t("الحالة", "Status")]}>
            {rows.map((c) => <tr key={c.id}><Td><Link href={`/${l}/contact/track?ref=${c.ref}`} dir="ltr" className="font-medium hover:text-gold-600">{c.ref}</Link></Td><Td>{c.subject}</Td><Td>{CASE_KIND[c.kind as keyof typeof CASE_KIND]?.[l]}</Td><Td>{fmtDate(c.createdAt, l)}</Td><Td><StatusBadge status={c.status} map={CASE_STATUS} l={l} /></Td></tr>)}
          </Table>
        )}
      </Section>
    </div>
  );
}
