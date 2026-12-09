import "server-only";
import type { Tx } from "../db";
import type { Range } from "../dates";
import { bucketFor, addDays } from "../dates";
import { within, prevRange, delta, buckets, trunc, dateList, dayLabel, monthList, monthLabel, addMonths } from "./common";
import { REVENUE_DEAL } from "../constants";

async function counts(tx: Tx, r: { from: string | null; to: string }) {
  const [c] = await tx`select
    (select count(*) from leads l where deleted_at is null ${within(tx, "l.created_at", r)}) as total_leads,
    (select count(*) from leads l join lead_statuses s on s.id = l.status_id where l.deleted_at is null and s.key = 'fresh' ${within(tx, "l.created_at", r)}) as fresh,
    (select count(*) from leads l where deleted_at is null and qualified_at is not null ${within(tx, "l.qualified_at", r)}) as qualified,
    (select count(*) from call_logs c join leads l on l.id = c.lead_id and l.deleted_at is null where true ${within(tx, "c.called_at", r)}) as calls,
    (select count(*) from call_logs c join leads l on l.id = c.lead_id and l.deleted_at is null where c.is_connected ${within(tx, "c.called_at", r)}) as connected,
    (select count(*) from meetings m join leads l on l.id = m.lead_id and l.deleted_at is null where m.status not in ('cancelled','rescheduled') ${within(tx, "m.scheduled_at", r)}) as meetings,
    (select count(*) from meetings m join leads l on l.id = m.lead_id and l.deleted_at is null where m.status = 'completed' ${within(tx, "m.scheduled_at", r)}) as meetings_done,
    (select count(*) from leads l where deleted_at is null and won_at is not null ${within(tx, "l.won_at", r)}) as won,
    (select count(*) from leads l where deleted_at is null and lost_at is not null ${within(tx, "l.lost_at", r)}) as lost`;
  return c as Record<string, number>;
}

export async function dashboardStats(tx: Tx, r: Range) {
  const p = prevRange(r);
  const [cur, prev, [live]] = await Promise.all([
    counts(tx, r), p ? counts(tx, p) : Promise.resolve(null),
    tx`select
      (select count(*) from leads where deleted_at is null and created_at >= current_date) as new_today,
      (select count(*) from leads where deleted_at is null and created_at >= current_date - interval 1 day and created_at < current_date) as new_yesterday,
      (select count(*) from leads l join lead_statuses s on s.id = l.status_id where l.deleted_at is null and s.key = 'interested') as interested,
      (select count(*) from leads l join lead_statuses s on s.id = l.status_id where l.deleted_at is null and s.key in ('calling','call_again')) as calling,
      (select count(*) from follow_ups f join leads l on l.id = f.lead_id and l.deleted_at is null where f.status = 'pending' and f.due_at >= current_date and f.due_at < current_date + interval 1 day) as fu_today,
      (select count(*) from follow_ups f join leads l on l.id = f.lead_id and l.deleted_at is null where f.status = 'pending' and f.due_at < now()) as fu_overdue,
      (select count(*) from employees where deleted_at is null and status in ('active','on_leave')) as employees,
      (select count(*) from attendance a join employees e on e.id = a.employee_id and e.deleted_at is null where a.work_date = current_date and a.check_in_at is not null) as present`,
  ]);
  const d = (k: string) => delta(cur[k], prev?.[k]);
  return { cur, live, d, newTodayDelta: delta(live.new_today, live.new_yesterday) };
}

export async function dashboardCharts(tx: Tx, r: Range) {
  const unit = bucketFor(r);
    const b = await buckets(tx, r, unit);
  // 1. leads vs meetings (last 15 days ending at range end)
  const days15 = dateList(addDays(r.to, -14), r.to);
  const lv = await tx`select date_format(created_at, '%Y-%m-%d') d, count(*) n from leads where deleted_at is null and created_at >= ${days15[0]} and created_at < date_add(${r.to}, interval 1 day) group by 1`;
  const mv = await tx`select date_format(m.scheduled_at, '%Y-%m-%d') d, count(*) n from meetings m join leads l on l.id = m.lead_id and l.deleted_at is null
    where m.status not in ('cancelled','rescheduled') and m.scheduled_at >= ${days15[0]} and m.scheduled_at < date_add(${r.to}, interval 1 day) group by 1`;
  const leadVsMeeting = days15.map((d) => ({ label: dayLabel(d), leads: lv.find((x) => x.d === d)?.n ?? 0, meetings: mv.find((x) => x.d === d)?.n ?? 0 }));
  // 2. acquisition by top sources
  const topSources = await tx`select coalesce(src.name, 'Unknown') name, count(*) n from leads l left join lead_sources src on src.id = l.source_id
    where l.deleted_at is null ${within(tx, "l.created_at", r)} group by 1 order by 2 desc limit 4`;
  const srcNames = topSources.map((s) => s.name as string);
  const acqRows = await tx`select ${trunc(tx, unit, "l.created_at")} d, coalesce(src.name, 'Unknown') name, count(*) n
    from leads l left join lead_sources src on src.id = l.source_id where l.deleted_at is null ${within(tx, "l.created_at", r)} group by 1, 2`;
  const acquisition = b.map((x) => {
    const row: any = { label: x.label };
    for (const [i] of srcNames.entries()) row[`s${i}`] = 0;
    row.other = 0;
    for (const a of acqRows.filter((a) => a.d === x.d)) { const i = srcNames.indexOf(a.name); if (i >= 0) row[`s${i}`] += a.n; else row.other += a.n; }
    return row;
  });
  // 3. calling activity
  const callRows = await tx`select ${trunc(tx, unit, "c.called_at")} d, count(*) dialed, count(case when c.is_connected then 1 end) connected,
      count(case when c.call_status = 'interested' then 1 end) interested
    from call_logs c join leads l on l.id = c.lead_id and l.deleted_at is null where true ${within(tx, "c.called_at", r)} group by 1`;
  const calling = b.map((x) => { const c = callRows.find((c) => c.d === x.d); return { label: x.label, dialed: c?.dialed ?? 0, connected: c?.connected ?? 0, interested: c?.interested ?? 0 }; });
  // 4. status breakdown
  const statusBreakdown = await tx`select s.key, s.name, s.color, count(l.id) value from lead_statuses s
    left join leads l on l.status_id = s.id and l.deleted_at is null ${within(tx, "l.created_at", r)} group by s.id, s.\`key\`, s.name, s.color, s.sort_order order by s.sort_order`;
  // 5. monthly sales (last 12 months ending range end)
  const months = monthList(addMonths(r.to, -11), r.to);
  const mrows = await tx`select date_format(s.deal_date, '%Y-%m-01') m, count(*) deals from sales s join leads l on l.id = s.lead_id
    where s.deleted_at is null and s.deal_status in ${tx(REVENUE_DEAL)} and s.deal_date >= ${months[0]} and s.deal_date < date_add(${months.at(-1)!}, interval 1 month) group by 1`;
  const monthly = months.map((m) => ({ label: monthLabel(m), deals: mrows.find((x) => x.m === m)?.deals ?? 0 }));
  // 6. employee comparison
  const employees = await employeePerformance(tx, r, 8);
  // 7. funnel (leads created in range)
  const [f] = await tx`select count(*) total,
      count(case when exists (select 1 from call_logs c where c.lead_id = l.id) then 1 end) contacted,
      count(case when exists (select 1 from call_logs c where c.lead_id = l.id and c.is_connected) then 1 end) connected,
      count(case when l.qualified_at is not null then 1 end) qualified,
      count(case when exists (select 1 from meetings m where m.lead_id = l.id and m.status not in ('cancelled')) then 1 end) meeting,
      count(case when l.won_at is not null then 1 end) won
    from leads l where l.deleted_at is null ${within(tx, "l.created_at", r)}`;
  // 8. revenue
  const revRows = await tx`select ${trunc(tx, unit, "s.deal_date")} d, sum(s.deal_amount) revenue, sum(s.commission) commission
    from sales s join leads l on l.id = s.lead_id where s.deleted_at is null and s.deal_status in ${tx(REVENUE_DEAL)} ${within(tx, "s.deal_date", r)} group by 1`;
  const revenue = b.map((x) => { const v = revRows.find((c) => c.d === x.d); return { label: x.label, revenue: v?.revenue ?? 0, commission: v?.commission ?? 0 }; });
  return { leadVsMeeting, acquisition, srcNames, calling, statusBreakdown, monthly, employees, funnel: f, revenue };
}

/** Per-employee KPIs over a period (lead-visibility scoped). */
export async function employeePerformance(tx: Tx, r: { from: string | null; to: string }, limit = 100, employeeId?: string) {
  return tx`
    with emp as (
      select e.id, e.full_name, e.employee_code, e.avatar_url, r.name role from employees e join user_roles u on u.employee_id = e.id join roles r on r.id = u.role_id
      where e.deleted_at is null
      ${employeeId ? tx`and e.id = ${employeeId}` : tx`and exists (select 1 from role_permissions rp where rp.role_id = u.role_id and rp.permission_key in ('leads.view_own'))`}
    ),
    c as (select c.employee_id, count(*) calls, count(case when c.is_connected then 1 end) connected, count(case when c.call_status = 'interested' then 1 end) interested,
            coalesce(sum(c.duration_seconds), 0) talk from call_logs c join leads l on l.id = c.lead_id and l.deleted_at is null where true ${within(tx, "c.called_at", r)} group by 1),
    a as (select l.assigned_to employee_id, count(*) assigned from leads l where l.deleted_at is null group by 1),
    q as (select l.qualified_by employee_id, count(*) qualified from leads l where l.deleted_at is null and l.qualified_at is not null ${within(tx, "l.qualified_at", r)} group by 1),
    m as (select m.employee_id, count(case when m.status = 'completed' then 1 end) meetings_done, count(case when m.status not in ('cancelled','rescheduled') then 1 end) meetings
            from meetings m join leads l on l.id = m.lead_id and l.deleted_at is null where true ${within(tx, "m.scheduled_at", r)} group by 1),
    w as (select l.assigned_to employee_id, count(*) won from leads l where l.deleted_at is null and l.won_at is not null ${within(tx, "l.won_at", r)} group by 1),
    f as (select f.employee_id, count(case when f.status = 'completed' then 1 end) fu_done, count(case when f.status in ('completed','missed') or (f.status = 'pending' and f.due_at < now()) then 1 end) fu_due
            from follow_ups f join leads l on l.id = f.lead_id and l.deleted_at is null where true ${within(tx, "f.due_at", r)} group by 1),
    s as (select s.employee_id, coalesce(sum(s.deal_amount), 0) revenue from sales s join leads l on l.id = s.lead_id where s.deleted_at is null and s.deal_status in ('booked','closed') ${within(tx, "s.deal_date", r)} group by 1)
    select emp.*, coalesce(a.assigned,0) assigned, coalesce(c.calls,0) calls, coalesce(c.connected,0) connected, coalesce(c.interested,0) interested, coalesce(c.talk,0) talk,
      coalesce(q.qualified,0) qualified, coalesce(m.meetings,0) meetings, coalesce(m.meetings_done,0) meetings_done, coalesce(w.won,0) won,
      coalesce(f.fu_done,0) fu_done, coalesce(f.fu_due,0) fu_due, coalesce(s.revenue,0) revenue,
      case when coalesce(a.assigned,0) > 0 then round(coalesce(w.won,0) * 100 / a.assigned, 1) else 0 end as conversion_rate,
      case when coalesce(f.fu_due,0) > 0 then round(coalesce(f.fu_done,0) * 100 / f.fu_due, 1) else 0 end fu_rate
    from emp left join c on c.employee_id = emp.id left join a on a.employee_id = emp.id left join q on q.employee_id = emp.id left join m on m.employee_id = emp.id
      left join w on w.employee_id = emp.id left join f on f.employee_id = emp.id left join s on s.employee_id = emp.id
    order by won desc, calls desc, emp.full_name limit ${limit}`;
}
