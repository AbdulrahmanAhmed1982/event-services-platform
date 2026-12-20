import Link from "next/link";
import { redirect } from "next/navigation";
import { Gavel, Plus } from "lucide-react";
import { guard } from "@/lib/page";
import { db } from "@/lib/db";
import { can } from "@/lib/permissions";
import { fmtDate } from "@/lib/format";
import { syncDueTenders } from "@/lib/tenders";
import { TENDER_STATUS } from "@/lib/constants";
import { Badge, ButtonLink, EmptyState, PageHeader, Section, Table, Td } from "@/components/ui";
import { StatusBadge } from "@/components/app/bits";

export default async function Tenders({ params }: { params: Promise<{ locale: string }> }) {
  const { l, t, user } = await guard(params);
  if (user.kind === "PLATFORM") redirect(`/${l}/app/admin/tenders`);
  await syncDueTenders();
  if (user.kind === "ENTITY") {
    const rows = await db.tender.findMany({ where: { entityId: user.entityId! }, orderBy: { createdAt: "desc" }, include: { service: { select: { nameAr: true, nameEn: true } }, _count: { select: { bids: { where: { status: { in: ["SUBMITTED", "AWARDED", "NOT_AWARDED"] } } } } } } });
    return (
      <div className="max-w-6xl">
        <PageHeader title={t("المناقصات", "Tenders")} description={t("ضع الخدمة في مناقصة مدققة فيسعّرها الموردون المعتمدون بعروض سرية، وتختار بحريتك دون إلزام بأقل سعر.", "Put a service out to an audited tender; approved suppliers send sealed bids and you choose freely — no obligation to take the lowest price.")}
          actions={can(user, "tender.manage") && <ButtonLink href={`/${l}/app/tenders/new`}><Plus className="size-4" />{t("مناقصة جديدة", "New tender")}</ButtonLink>} />
        <Section>
          {rows.length === 0 ? <EmptyState icon={<Gavel className="size-6" />} title={t("لا مناقصات بعد", "No tenders yet")} /> : (
            <Table head={[t("المرجع", "Ref"), t("العنوان", "Title"), t("الخدمة", "Service"), t("إغلاق العروض", "Bid deadline"), t("العروض", "Bids"), t("الحالة", "Status")]}>
              {rows.map((x) => <tr key={x.id}><Td><Link href={`/${l}/app/tenders/${x.id}`} dir="ltr" className="font-medium hover:text-gold-600">{x.ref}</Link></Td><Td>{x.title}</Td><Td className="text-xs">{l === "ar" ? x.service.nameAr : x.service.nameEn}</Td><Td>{fmtDate(x.bidDeadline, l, true)}</Td><Td>{x.status === "OPEN" ? t("مختومة", "Sealed") : x._count.bids}</Td><Td><StatusBadge status={x.status} map={TENDER_STATUS} l={l} /></Td></tr>)}
            </Table>
          )}
        </Section>
      </div>
    );
  }
  // Supplier: open tenders in approved categories (or invited), plus tenders it bid on.
  const links = await db.supplierService.findMany({ where: { supplierId: user.supplierId!, status: "APPROVED" }, select: { serviceId: true } });
  const rows = await db.tender.findMany({
    where: { OR: [
      { status: "OPEN", visibility: "CATEGORY", serviceId: { in: links.map((x) => x.serviceId) } },
      { status: "OPEN", visibility: "INVITE", invites: { some: { supplierId: user.supplierId! } } },
      { bids: { some: { supplierId: user.supplierId! } } },
    ] },
    orderBy: { bidDeadline: "asc" }, include: { service: { select: { nameAr: true, nameEn: true } }, entity: { select: { legalName: true } }, bids: { where: { supplierId: user.supplierId! }, select: { status: true } } },
  });
  const BID = { SUBMITTED: [t("عرض مقدم سري", "Sealed bid submitted"), "info"], WITHDRAWN: [t("مسحوب", "Withdrawn"), "neutral"], AWARDED: [t("رُسيت عليك", "Awarded to you"), "success"], NOT_AWARDED: [t("لم تُرسَ عليك", "Not awarded"), "neutral"] } as const;
  return (
    <div className="max-w-6xl">
      <PageHeader title={t("المناقصات", "Tenders")} description={t("مناقصات مدققة في تصنيفاتك المعتمدة أو مدعو إليها. عرضك سري ولا ترى عروض غيرك.", "Audited tenders in your approved categories or that you're invited to. Your bid is sealed and you can't see others'.")} />
      <Section>
        {rows.length === 0 ? <EmptyState icon={<Gavel className="size-6" />} title={t("لا مناقصات متاحة لك حالياً", "No tenders available to you right now")} /> : (
          <Table head={[t("المرجع", "Ref"), t("العنوان", "Title"), t("الخدمة", "Service"), t("الجهة", "Entity"), t("إغلاق العروض", "Deadline"), t("الحالة", "Status"), t("عرضك", "Your bid")]}>
            {rows.map((x) => { const b = x.bids[0] && BID[x.bids[0].status as keyof typeof BID]; return (
              <tr key={x.id}><Td><Link href={`/${l}/app/tenders/${x.id}`} dir="ltr" className="font-medium hover:text-gold-600">{x.ref}</Link></Td><Td>{x.title}</Td><Td className="text-xs">{l === "ar" ? x.service.nameAr : x.service.nameEn}</Td>
                <Td className="text-xs">{x.anonymousEntity ? t("جهة غير معلنة", "Undisclosed entity") : x.entity.legalName}</Td><Td>{fmtDate(x.bidDeadline, l, true)}</Td><Td><StatusBadge status={x.status} map={TENDER_STATUS} l={l} /></Td><Td>{b ? <Badge tone={b[1]}>{b[0]}</Badge> : "—"}</Td></tr>
            ); })}
          </Table>
        )}
      </Section>
    </div>
  );
}
