import Link from "next/link";
import { Bell } from "lucide-react";
import { guard } from "@/lib/page";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { ActionForm, SubmitButton } from "@/components/forms";
import { EmptyState, PageHeader, Section, cx } from "@/components/ui";
import { Pager } from "@/components/app/bits";
import { markNotificationsRead } from "@/server/portal-actions";

const SIZE = 30;
export default async function Notifications({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ page?: string }> }) {
  const { l, t, user } = await guard(params);
  const page = Math.max(1, Number((await searchParams).page) || 1);
  const [rows, total, unread] = await Promise.all([
    db.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, skip: (page - 1) * SIZE, take: SIZE }),
    db.notification.count({ where: { userId: user.id } }), db.notification.count({ where: { userId: user.id, readAt: null } }),
  ]);
  return (
    <div className="max-w-3xl">
      <PageHeader title={t("الإشعارات", "Notifications")} actions={unread > 0 && <ActionForm action={markNotificationsRead}><SubmitButton size="sm" variant="outline">{t(`تعليم الكل كمقروء (${unread})`, `Mark all read (${unread})`)}</SubmitButton></ActionForm>} />
      <Section>
        {rows.length === 0 ? <EmptyState icon={<Bell className="size-6" />} title={t("لا إشعارات", "No notifications")} /> : (
          <ul className="divide-y divide-line">
            {rows.map((n) => (
              <li key={n.id} className={cx("flex items-start gap-3 py-3", !n.readAt && "font-medium")}>
                <span className={cx("mt-2 size-2 shrink-0 rounded-full", n.readAt ? "bg-line" : "bg-gold-400")} />
                <div className="flex-1">
                  {n.link ? <Link href={`/${l}${n.link}`} className="hover:text-gold-600">{l === "ar" ? n.titleAr : n.titleEn}</Link> : <span>{l === "ar" ? n.titleAr : n.titleEn}</span>}
                  {(l === "ar" ? n.bodyAr : n.bodyEn) && <p className="text-sm font-normal text-muted">{l === "ar" ? n.bodyAr : n.bodyEn}</p>}
                  <div className="text-xs font-normal text-muted">{fmtDate(n.createdAt, l, true)}</div>
                </div>
                {!n.readAt && <ActionForm action={markNotificationsRead}><input type="hidden" name="id" value={n.id} /><SubmitButton size="sm" variant="ghost">{t("مقروء", "Read")}</SubmitButton></ActionForm>}
              </li>
            ))}
          </ul>
        )}
        <Pager page={page} total={total} size={SIZE} base={`/${l}/app/notifications`} l={l} />
      </Section>
    </div>
  );
}
