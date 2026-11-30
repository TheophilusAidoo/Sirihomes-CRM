import "server-only";
import type { Tx } from "./db";
import type { SessionUser } from "./auth";

export async function logActivity(tx: Tx, actor: SessionUser | null, a: { entity: string; entityId?: string | number | null; leadId?: string | null; action: string; description: string; meta?: Record<string, any> }) {
  await tx`insert into activity_logs (actor_id, entity, entity_id, lead_id, action, description, meta)
    values (${actor?.employeeId ?? null}, ${a.entity}, ${a.entityId != null ? String(a.entityId) : null}, ${a.leadId ?? null}, ${a.action}, ${a.description}, ${tx.json(a.meta ?? {})})`;
}

export async function notify(tx: Tx, employeeIds: (string | null | undefined)[], n: { type: string; title: string; body?: string; link?: string; dedupeKey?: string }) {
  const ids = [...new Set(employeeIds.filter(Boolean) as string[])];
  for (const id of ids)
    await tx`insert ignore into notifications (employee_id, type, title, body, link, dedupe_key) values (${id}, ${n.type}, ${n.title}, ${n.body ?? null}, ${n.link ?? null}, ${n.dedupeKey ?? null})`;
}

/** Field-level diff for audit logs */
export function diff(before: Record<string, any>, after: Record<string, any>) {
  const changes: Record<string, [any, any]> = {};
  for (const k of Object.keys(after)) {
    const a = before[k] instanceof Date ? before[k].toISOString() : before[k];
    const b = after[k] instanceof Date ? after[k].toISOString() : after[k];
    if (String(a ?? "") !== String(b ?? "")) changes[k] = [a ?? null, b ?? null];
  }
  return changes;
}
