import Link from "next/link";
import { Bell, UserPlus, AlarmClockOff, CalendarClock, Handshake, Megaphone, Shuffle, Banknote, Plane } from "lucide-react";
import { requireUser, can } from "@/lib/auth";
import { db } from "@/lib/db";
import { getLookups } from "@/lib/lookups";
import { PageHeader, Pagination, Tabs } from "@/components/server";
import { Announce, MarkAllRead } from "@/components/client/notifications";
import { EmptyState } from "@/components/empty";
import { fmtDate, fmtRelative, cn } from "@/lib/utils";
import { paging, qs, str, type SP } from "@/lib/qs";

export const metadata = { title: "Notifications" };
const ICON: Record<string, any> = { lead_assigned: UserPlus, lead_reassigned: Shuffle, followup_due: CalendarClock, followup_overdue: AlarmClockOff, followup_assigned: CalendarClock, meeting_upcoming: Handshake, meeting_scheduled: Handshake, meeting_changed: Handshake, announcement: Megaphone, sale: Banknote, leave_request: Plane, leave_reviewed: Plane };
export default async function Notifications({ searchParams }: { searchParams: Promise<SP> }) {
  const me = await requireUser();
  const sp = await searchParams;
  const lk = await getLookups();
  const tab = str(sp, "tab") ?? "all";
  const { page, pageSize, offset } = paging(sp, 30);
  const d = await db(me, async (tx) => {
    const W = tx`employee_id = ${me.employeeId} ${tab === "unread" ? tx`and read_at is null` : tab === "announcements" ? tx`and type = 'announcement'` : tx``}`;
    const rows = await tx`select id, type, title, body, link, read_at, created_at from notifications where ${W} order by created_at desc limit ${pageSize} offset ${offset}`;
    const [c] = await tx`select count(*) \`all\`, count(case when read_at is null then 1 end) unread, count(case when type = 'announcement' then 1 end) announcements from notifications where employee_id = ${me.employeeId}`;
    await tx`update notifications set read_at = now() where id in ${tx(rows.filter((r) => !r.read_at && !r.link).map((r) => r.id).concat(["0"]))}`;
    return { rows, c };
  });
  return (
    <>
      <PageHeader title="Notifications" subtitle="Assignments, reminders, meeting changes and announcements" crumbs={[{ label: "Administration" }, { label: "Notifications" }]} actions={<><MarkAllRead />{can(me, "announcements.send") && <Announce />}</>} />
      <Tabs active={tab} tabs={[["all", "All"], ["unread", "Unread"], ["announcements", "Announcements"]].map(([k, l]) => ({ key: k, label: l, count: d.c[k], href: `/notifications${qs({}, { tab: k })}` }))} />
      <div className="card overflow-hidden">
        {d.rows.length === 0 ? <EmptyState icon={Bell} title="No notifications" message="You're all caught up." /> :
          <ul className="divide-y divide-slate-100">{d.rows.map((n: any) => { const I = ICON[n.type] ?? Bell; const inner = (
            <div className={cn("flex gap-4 px-5 py-4 transition hover:bg-slate-50", !n.read_at && "bg-brand-50/40")}>
              <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", n.type.includes("overdue") ? "bg-red-50 text-red-600" : n.type === "announcement" ? "bg-violet-50 text-violet-600" : "bg-brand-50 text-brand-600")}><I className="h-5 w-5" /></span>
              <div className="min-w-0 flex-1"><p className="text-sm font-semibold">{n.title}{!n.read_at && <span className="ml-2 inline-block h-2 w-2 rounded-full bg-brand-600" />}</p>{n.body && <p className="mt-0.5 whitespace-pre-wrap text-sm text-slate-600">{n.body}</p>}<p className="mt-1 text-xs text-slate-400">{fmtDate(n.created_at, lk.tz, true)} · {fmtRelative(n.created_at)}</p></div>
            </div>); return <li key={n.id}>{n.link ? <Link href={n.link}>{inner}</Link> : inner}</li>; })}</ul>}
        <Pagination sp={sp} page={page} pageSize={pageSize} total={d.c[tab] ?? 0} />
      </div>
    </>
  );
}
