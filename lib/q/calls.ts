import "server-only";
import type { Tx } from "../db";
import type { Range } from "../dates";
import { within } from "./common";
import { str, type SP } from "../qs";

export const empFilter = (tx: Tx, col: string, emp?: string) => (emp ? tx`and ${tx.unsafe(col)} = ${emp}` : tx``);

export function callWhere(tx: Tx, sp: SP, r: Range) {
  const q = str(sp, "q");
  return tx`l.deleted_at is null ${r.preset !== "all" ? within(tx, "c.called_at", r) : tx``} ${empFilter(tx, "c.employee_id", str(sp, "employee"))}
    ${str(sp, "status") ? tx`and c.call_status = ${str(sp, "status")!}` : tx``} ${sp.connected === "1" ? tx`and c.is_connected` : tx``}
    ${q ? tx`and (l.client_name like ${"%" + q + "%"} or l.phone_normalized like ${"%" + q.replace(/\D/g, "") + "%"} or c.remarks like ${"%" + q + "%"})` : tx``}`;
}

export async function dateWiseCalls(tx: Tx, r: Range, emp?: string) {
  return tx`select date_format(c.called_at, '%Y-%m-%d') d, count(*) dialed, count(case when c.is_connected then 1 end) connected,
      count(case when c.call_status = 'interested' then 1 end) interested, count(case when c.call_status = 'not_interested' then 1 end) not_interested,
      count(case when c.call_status = 'call_again' then 1 end) call_again, count(case when c.call_status = 'dnd' then 1 end) dnd,
      count(case when c.call_status = 'invalid_number' then 1 end) invalid, count(distinct c.lead_id) leads, coalesce(sum(c.duration_seconds),0) talk
    from call_logs c join leads l on l.id = c.lead_id and l.deleted_at is null where true ${within(tx, "c.called_at", r)} ${empFilter(tx, "c.employee_id", emp)}
    group by 1 order by 1 desc`;
}
