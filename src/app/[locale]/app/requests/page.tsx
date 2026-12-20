import Link from "next/link";
import { ClipboardList, FilePlus2 } from "lucide-react";
import { guard } from "@/lib/page";
import { db } from "@/lib/db";
import { pick } from "@/lib/i18n";
import { requestScope } from "@/lib/requests";
import { fmtDate } from "@/lib/format";
import { can } from "@/lib/permissions";
import { REQUEST_STATUS, EMIRATES, optionsOf } from "@/lib/constants";
import type { Prisma } from "@/generated/prisma/client";
import { ButtonLink, EmptyState, Input, PageHeader, Section, Select, Table, Td, btnClass } from "@/components/ui";
import { Pager, StatusBadge } from "@/components/app/bits";

const SIZE = 25;

export default async function Requests({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { l, t, user } = await guard(params);
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page ?? 1));
  const where: Prisma.ServiceRequestWhereInput = { AND: [requestScope(user)] };
  const and = where.AND as Prisma.ServiceRequestWhereInput[];
  if (sp.status) and.push({ status: sp.status as never });
  if (sp.emirate) and.push({ emirate: sp.emirate });
  if (sp.q) and.push({ OR: [{ number: { contains: sp.q, mode: "insensitive" } }, { eventName: { contains: sp.q, mode: "insensitive" } }] });
  const [rows, total] = await Promise.all([
    db.serviceRequest.findMany({ where, orderBy: { updatedAt: "desc" }, skip: (page - 1) * SIZE, take: SIZE, include: { service: true, entity: true, offers: user.kind === "SUPPLIER" ? { where: { supplierId: user.supplierId! } } : false } }),
    db.serviceRequest.count({ where }),
  ]);
  const qs = new URLSearchParams(Object.entries(sp).filter(([k, v]) => v && k !== "page") as [string, string][]).toString();
  return (
    <div>
      <PageHeader title={user.kind === "SUPPLIER" ? t("الطلبات الواردة", "Incoming requests") : t("الطلبات", "Requests")}
        description={user.kind === "SUPPLIER" ? t("لا ترى إلا الطلبات التي أُرسلت إليك بعد تدقيقها. بيانات الجهة تظهر بالقدر اللازم للتنفيذ.", "You only see requests sent to you after audit. Organisation details are shown only as needed for delivery.") : undefined}
        actions={user.kind === "ENTITY" && can(user, "request.create") ? <ButtonLink href={`/${l}/app/requests/new`}><FilePlus2 className="size-4" />{t("طلب جديد", "New request")}</ButtonLink> : undefined} />
      <form className="mb-5 grid gap-3 sm:grid-cols-[1fr_14rem_12rem_auto]">
        <Input name="q" defaultValue={sp.q} placeholder={t("رقم الطلب أو اسم الفعالية", "Request no. or event name")} aria-label={t("بحث", "Search")} />
        <Select name="status" defaultValue={sp.status ?? ""} placeholder={t("كل الحالات", "All statuses")} options={optionsOf(REQUEST_STATUS, l)} aria-label={t("الحالة", "Status")} />
        <Select name="emirate" defaultValue={sp.emirate ?? ""} placeholder={t("كل الإمارات", "All emirates")} options={optionsOf(EMIRATES, l)} aria-label={t("الإمارة", "Emirate")} />
        <button className={btnClass("ink")}>{t("تصفية", "Filter")}</button>
      </form>
      <Section>
        {rows.length === 0 ? <EmptyState icon={<ClipboardList className="size-6" />} title={t("لا توجد طلبات", "No requests")} description={user.kind === "ENTITY" ? t("ابدأ من دليل الخدمات أو أنشئ طلباً جديداً.", "Start from the catalogue or create a new request.") : undefined} /> : (
          <Table head={[t("الرقم", "No."), t("الخدمة", "Service"), t("الفعالية", "Event"), user.kind !== "ENTITY" ? t("الجهة", "Entity") : t("التاريخ", "Date"), t("الإمارة", "Emirate"), t("الحالة", "Status"), t("آخر تحديث", "Updated")]}>
            {rows.map((r) => (
              <tr key={r.id} className="hover:bg-ivory/60">
                <Td><Link href={`/${l}/app/requests/${r.id}`} className="font-medium hover:text-gold-600" dir="ltr">{r.number ?? t("مسودة", "Draft")}</Link>{r.sensitive && <span className="ms-1 text-xs text-warning">●</span>}</Td>
                <Td>{pick(l, r.service, "name")}</Td>
                <Td>{r.eventName}</Td>
                <Td>{user.kind === "PLATFORM" ? r.entity.legalName : user.kind === "SUPPLIER" ? t("جهة معتمدة", "Approved entity") : fmtDate(r.eventDate, l)}</Td>
                <Td>{EMIRATES[r.emirate]?.[l]}</Td>
                <Td><StatusBadge status={r.status} map={REQUEST_STATUS} l={l} /></Td>
                <Td className="text-muted">{fmtDate(r.updatedAt, l)}</Td>
              </tr>
            ))}
          </Table>
        )}
        <Pager page={page} total={total} size={SIZE} base={`/${l}/app/requests${qs ? `?${qs}` : ""}`} l={l} />
      </Section>
    </div>
  );
}
