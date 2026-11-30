import "server-only";
import type { Tx } from "../db";
import type { SessionUser } from "../auth";
import { resolveRange } from "../dates";
import { within } from "./common";
import { str, type SP } from "../qs";

const SORTS: Record<string, string> = {
  code: "l.lead_code", name: "l.client_name", created: "l.created_at", status: "s.sort_order", priority: "field(l.priority, 'low','medium','high','urgent')",
  last_contact: "l.last_contact_at", next_fu: "l.next_follow_up_at", assigned: "e.full_name", country: "l.country", property: "l.interested_property",
};
const DATE_COL: Record<string, string> = { created: "l.created_at", won: "l.won_at", lost: "l.lost_at", qualified: "l.qualified_at", last_contact: "l.last_contact_at", next_fu: "l.next_follow_up_at" };

export function leadWhere(tx: Tx, me: SessionUser, sp: SP, tz: string, defaultRange = "all") {
  const r = resolveRange(sp, tz, defaultRange);
  const q = str(sp, "q");
  const statuses = str(sp, "status")?.split(",").filter(Boolean);
  const assigned = str(sp, "assigned") ?? (sp.mine ? "me" : undefined);
  const dcol = DATE_COL[str(sp, "date") ?? "created"] ?? "l.created_at";
  const fu = str(sp, "followup");
  const group = Number(str(sp, "group")) || null;
  const qLike = q ? `%${q.replace(/[%_]/g, "")}%` : null;
  const qDigits = q?.replace(/\D/g, "");
  return tx`l.deleted_at is null
    ${r.preset !== "all" ? within(tx, dcol, r) : tx``}
    ${q ? tx`and (l.client_name like ${qLike} or l.lead_code like ${qLike} or l.email like ${qLike} or l.interested_property like ${qLike} ${qDigits && qDigits.length >= 3 ? tx`or l.phone_normalized like ${"%" + qDigits + "%"}` : tx``})` : tx``}
    ${statuses?.length ? tx`and s.key in ${tx(statuses)}` : tx``}
    ${str(sp, "source") ? tx`and l.source_id = ${Number(str(sp, "source"))}` : tx``}
    ${str(sp, "ptype") ? tx`and l.property_type_id = ${Number(str(sp, "ptype"))}` : tx``}
    ${str(sp, "priority") ? tx`and l.priority = ${str(sp, "priority")!}` : tx``}
    ${str(sp, "country") ? tx`and l.country = ${str(sp, "country")!}` : tx``}
    ${str(sp, "timeline") ? tx`and l.buying_timeline = ${str(sp, "timeline")!}` : tx``}
    ${assigned === "none" ? tx`and l.assigned_to is null` : assigned === "me" ? tx`and l.assigned_to = ${me.employeeId}` : assigned ? tx`and l.assigned_to = ${assigned}` : tx``}
    ${fu === "overdue" ? tx`and l.next_follow_up_at < now()` : fu === "today" ? tx`and l.next_follow_up_at >= current_date and l.next_follow_up_at < (current_date + interval 1 day)` : fu === "none" ? tx`and l.next_follow_up_at is null` : tx``}
    ${group ? tx`and exists (select 1 from lead_group_members gm where gm.lead_id = l.id and gm.group_id = ${group})` : tx``}`;
}

export async function listLeads(tx: Tx, me: SessionUser, sp: SP, tz: string, opts: { limit: number; offset: number; defaultRange?: string }) {
  const where = leadWhere(tx, me, sp, tz, opts.defaultRange);
  const sortCol = SORTS[str(sp, "sort") ?? "created"] ?? "l.created_at";
  const dir = sp.dir === "asc" ? tx`asc` : tx`desc`;
  const [rows, [{ total }]] = await Promise.all([
    tx`select l.id, l.lead_code, l.client_name, l.phone, l.email, l.country, l.interested_property, l.priority, l.created_at, l.last_contact_at, l.next_follow_up_at,
        l.assigned_to, l.budget_min, l.budget_max, l.buying_timeline, l.qualified_at, l.won_at,
        s.key status_key, s.name status_name, s.color status_color, e.full_name assigned_name, src.name source_name, pt.name property_type
      from leads l join lead_statuses s on s.id = l.status_id left join employees e on e.id = l.assigned_to
        left join lead_sources src on src.id = l.source_id left join property_types pt on pt.id = l.property_type_id
      where ${where} order by ${tx.unsafe(sortCol)} ${dir}, l.created_at desc limit ${opts.limit} offset ${opts.offset}`,
    tx`select count(*) total from leads l join lead_statuses s on s.id = l.status_id where ${where}`,
  ]);
  return { rows, total };
}
