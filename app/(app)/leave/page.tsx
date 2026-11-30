import Link from "next/link";
import { Hourglass, CheckCircle2, Plane, XCircle } from "lucide-react";
import { requireUser, can } from "@/lib/auth";
import { db } from "@/lib/db";
import { getLookups } from "@/lib/lookups";
import { PageHeader, StatCard, Table, Pagination } from "@/components/server";
import { FilterBar } from "@/components/client/filters";
import { LeaveRequest, LeaveReview } from "@/components/client/leave";
import { Badge, Avatar } from "@/components/ui";
import { EmptyState } from "@/components/empty";
import { LEAVE_COLOR, LEAVE_TYPES, label } from "@/lib/constants";
import { fmtDate } from "@/lib/utils";
import { paging, str, type SP } from "@/lib/qs";

export const metadata = { title: "Leave Management" };
export default async function Leave({ searchParams }: { searchParams: Promise<SP> }) {
  const me = await requireUser();
  const sp = await searchParams;
  const lk = await getLookups();
  const manage = can(me, "leave.manage");
  const { page, pageSize, offset } = paging(sp, 20);
  const d = await db(me, async (tx) => {
    const W = tx`true ${manage ? (str(sp, "employee") ? tx`and l.employee_id = ${str(sp, "employee")!}` : tx``) : tx`and l.employee_id = ${me.employeeId}`}
      ${str(sp, "status") ? tx`and l.status = ${str(sp, "status")!}` : tx``} ${str(sp, "type") ? tx`and l.leave_type = ${str(sp, "type")!}` : tx``}`;
    const rows = await tx`select l.*, l.id id, l.start_date, l.end_date, (datediff(l.end_date, l.start_date) + 1) days, e.full_name, e.avatar_url, r.full_name reviewer
      from leave_requests l join employees e on e.id = l.employee_id left join employees r on r.id = l.reviewed_by where ${W} order by (l.status = 'pending') desc, l.start_date desc limit ${pageSize} offset ${offset}`;
    const [k] = await tx`select count(*) total, count(case when l.status = 'pending' then 1 end) pending, count(case when l.status = 'approved' then 1 end) approved, count(case when l.status = 'rejected' then 1 end) rejected,
        count(case when l.status = 'approved' and current_date between l.start_date and l.end_date then 1 end) on_leave_now from leave_requests l where ${W}`;
    const emps = manage ? await tx`select id, full_name from employees where deleted_at is null order by full_name` : [];
    return { rows, k, emps };
  });
  return (
    <>
      <PageHeader title="Leave Management" subtitle={manage ? "Review and track leave across the company" : "Your leave requests"} crumbs={[{ label: "Employees" }, { label: "Leave Management" }]} actions={<LeaveRequest employees={manage ? (d.emps as any) : undefined} />} />
      <div className="mb-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard label="Pending" value={d.k.pending} icon={Hourglass} tone="amber" href="/leave?status=pending" highlight={manage && d.k.pending > 0} />
        <StatCard label="Approved" value={d.k.approved} icon={CheckCircle2} tone="green" href="/leave?status=approved" />
        <StatCard label="On leave today" value={d.k.on_leave_now} icon={Plane} tone="purple" />
        <StatCard label="Rejected" value={d.k.rejected} icon={XCircle} tone="red" href="/leave?status=rejected" />
      </div>
      <div className="card mb-4 p-4"><FilterBar search={false} filters={[...(manage ? [{ key: "employee", label: "Employee", options: (d.emps as any[]).map((e) => ({ value: e.id, label: e.full_name })) }] : []),
        { key: "status", label: "Status", options: [{ value: "pending", label: "Pending" }, { value: "approved", label: "Approved" }, { value: "rejected", label: "Rejected" }, { value: "cancelled", label: "Cancelled" }] }, { key: "type", label: "Type", options: LEAVE_TYPES }]} /></div>
      <div className="card overflow-hidden">
        {d.rows.length === 0 ? <EmptyState icon={Plane} title="No leave requests" /> :
        <Table cols={[{ key: "e", label: "Employee" }, { key: "t", label: "Type" }, { key: "p", label: "Period" }, { key: "d", label: "Days", align: "right" }, { key: "r", label: "Reason" }, { key: "s", label: "Status" }, { key: "rv", label: "Reviewed" }, { key: "a", label: "", align: "right" }]}
          rows={d.rows.map((l: any) => ({ e: <Link href={`/employees/${l.employee_id}`} className="flex items-center gap-2"><Avatar name={l.full_name} src={l.avatar_url} size={28} /><b>{l.full_name}</b></Link>, t: label(LEAVE_TYPES, l.leave_type),
            p: `${fmtDate(l.start_date, lk.tz)} → ${fmtDate(l.end_date, lk.tz)}`, d: l.days, r: <span className="block max-w-[220px] truncate">{l.reason ?? "—"}</span>, s: <Badge color={LEAVE_COLOR[l.status]}>{l.status}</Badge>,
            rv: l.reviewer ? <span className="text-xs">{l.reviewer}{l.review_note && <span className="block text-slate-400">{l.review_note}</span>}</span> : "—",
            a: <LeaveReview id={l.id} canReview={manage && l.status === "pending"} canCancel={(l.employee_id === me.employeeId && l.status === "pending") || (manage && l.status === "approved")} /> }))} />}
        <Pagination sp={sp} page={page} pageSize={pageSize} total={d.k.total} />
      </div>
    </>
  );
}
