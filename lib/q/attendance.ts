import "server-only";
import type { Tx } from "../db";
import { dateList, dateTable } from "./common";

/** Effective attendance per employee per day, including computed absent / weekend / holiday. */
export async function attendanceGrid(tx: Tx, from: string, to: string, weekend: number[], f: { dept?: number; employee?: string }) {
  return tx`
    with days as (${dateTable(tx, dateList(from, to))}),
    emps as (select e.id, e.full_name, e.employee_code, e.avatar_url, e.joining_date, dp.name dept from employees e left join departments dp on dp.id = e.department_id
      where e.deleted_at is null and e.status <> 'resigned' ${f.dept ? tx`and e.department_id = ${f.dept}` : tx``} ${f.employee ? tx`and e.id = ${f.employee}` : tx``})
    select e.id employee_id, e.full_name, e.employee_code, e.avatar_url, e.dept, days.d work_date, a.check_in_at, a.check_out_at, a.worked_minutes, a.is_late, a.is_early_departure, a.notes,
      coalesce(a.status,
        case when h.id is not null then 'holiday'
             when dayofweek(days.d) - 1 in ${tx(weekend)} then 'weekend'
             when e.joining_date > days.d then 'na'
             when exists (select 1 from leave_requests lr where lr.employee_id = e.id and lr.status = 'approved' and days.d between lr.start_date and lr.end_date) then 'on_leave'
             when days.d < current_date then 'absent'
             else 'pending' end) status
    from emps e cross join days left join attendance a on a.employee_id = e.id and a.work_date = days.d left join holidays h on h.holiday_date = days.d
    order by e.full_name, days.d`;
}
