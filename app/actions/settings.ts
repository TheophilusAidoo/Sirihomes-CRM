"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { actionUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { run, formObject, UserError } from "@/lib/action";
import { logActivity } from "@/lib/activity";
import { saveImage } from "@/lib/storage";
import { resetPool } from "@/lib/db";

const time = z.string().regex(/^\d{2}:\d{2}$/, "Use HH:MM");
const SCHEMAS = {
  company: z.object({ name: z.string().min(2, "Company name is required").max(120), product: z.string().max(80).default(""), email: z.string().email().optional().or(z.literal("")).default(""), phone: z.string().max(40).default(""),
    address: z.string().max(300).default(""), website: z.string().max(200).default(""), currency: z.string().transform((s) => s.toUpperCase()).pipe(z.string().regex(/^[A-Z]{3}$/, "3-letter ISO code, e.g. AED")).default("AED"), logo_only: z.boolean().default(false) }),
  preferences: z.object({ timezone: z.string().refine((tz) => { try { new Intl.DateTimeFormat("en", { timeZone: tz }); return true; } catch { return false; } }, "Unknown time zone"),
    page_size: z.coerce.number().int().min(10).max(100).default(25), default_country: z.string().max(80).optional() }),
  attendance: z.object({ work_start: time, work_end: time, grace_minutes: z.coerce.number().int().min(0).max(240), half_day_hours: z.coerce.number().min(0).max(12), weekend_days: z.array(z.coerce.number().int().min(0).max(6)).default([]) })
    .refine((v) => v.work_end > v.work_start, { path: ["work_end"], message: "End must be after start" }),
  notifications: z.object({ assignment: z.boolean(), followup_due: z.boolean(), followup_overdue: z.boolean(), meeting_reminder_minutes: z.coerce.number().int().min(5).max(1440), missed_after_hours: z.coerce.number().int().min(0).max(720) }),
} as const;

export async function saveSettingsAction(key: keyof typeof SCHEMAS, fd: FormData) {
  return run(async () => {
    const me = await actionUser("settings.manage");
    const o = formObject(fd);
    if (key === "notifications") for (const k of ["assignment", "followup_due", "followup_overdue"]) o[k] = o[k] === "on";
    if (key === "company") o.logo_only = o.logo_only === "on";
    if (key === "attendance") o.weekend_days = o.weekend_days ?? [];
    const v: Record<string, any> = SCHEMAS[key].parse(o);
    if (key === "company") {
      const logo = fd.get("logo");
      if (logo instanceof File && logo.size > 0) v.logo_url = await saveImage(logo, "branding", 2_000_000).catch((e) => { throw new UserError(e.message); });
      if (o.remove_logo === "on") { v.logo_url = ""; v.logo_only = false; }
    }
    return db(me, async (tx) => {
      await tx`insert into system_settings (\`key\`, value, updated_by) values (${key}, ${tx.json(v)}, ${me.employeeId})
        on duplicate key update value = json_merge_patch(value, values(value)), updated_by = values(updated_by)`;
      if (key === "preferences") resetPool();
      await logActivity(tx, me, { entity: "settings", entityId: key, action: "updated", description: `System settings updated: ${key}`, meta: v });
      revalidatePath("/", "layout");
      revalidatePath("/login");
    });
  }, "Settings saved");
}

const TABLES = { lead_statuses: "Lead status", lead_sources: "Lead source", property_types: "Property type", departments: "Department", job_positions: "Job position" } as const;
type T = keyof typeof TABLES;
export async function saveLookupAction(table: T, id: number | null, fd: FormData) {
  return run(async () => {
    const me = await actionUser("settings.manage");
    if (!TABLES[table]) throw new UserError("Unknown list.");
    const o = formObject(fd);
    const v = z.object({ name: z.string().min(1, "Name is required").max(80), color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional() }).parse(o);
    return db(me, async (tx) => {
      const row: Record<string, any> = { name: v.name };
      if (table === "lead_statuses") row.color = v.color ?? "#64748b";
      if (id) await tx`update ${tx(table)} set ${tx(row)} where id = ${id}`;
      else if (table === "lead_statuses") {
        const key = v.name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || "status";
        const [{ so }] = await tx`select coalesce(max(sort_order), 0) + 10 so from lead_statuses`;
        await tx`insert into lead_statuses (\`key\`, name, color, sort_order) values (${key + "_" + Date.now().toString(36)}, ${v.name}, ${row.color}, ${so})`;
      } else await tx`insert into ${tx(table)} ${tx(row)}`;
      await logActivity(tx, me, { entity: table, entityId: id, action: id ? "updated" : "created", description: `${TABLES[table]} "${v.name}" ${id ? "updated" : "added"}` });
      revalidatePath("/", "layout");
    });
  }, "Saved");
}
export async function toggleLookupAction(table: T, id: number, active: boolean) {
  return run(async () => {
    const me = await actionUser("settings.manage");
    if (!TABLES[table]) throw new UserError("Unknown list.");
    return db(me, async (tx) => {
      if (table === "lead_statuses" && !active) {
        const [s] = await tx`select is_system from lead_statuses where id = ${id}`;
        if (s?.is_system) throw new UserError("Built-in statuses are used by automation and cannot be disabled.");
      }
      await tx`update ${tx(table)} set is_active = ${active} where id = ${id}`;
      await logActivity(tx, me, { entity: table, entityId: id, action: active ? "enabled" : "disabled", description: `${TABLES[table]} ${active ? "enabled" : "disabled"}` });
      revalidatePath("/", "layout");
    });
  }, "Updated");
}

export async function saveHolidayAction(fd: FormData) {
  return run(async () => {
    const me = await actionUser("settings.manage");
    const v = z.object({ holiday_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date required"), name: z.string().min(2, "Name required").max(80) }).parse(formObject(fd));
    return db(me, async (tx) => { await tx`insert into holidays ${tx(v)} on duplicate key update name = values(name)`; await logActivity(tx, me, { entity: "holiday", action: "saved", description: `Holiday ${v.name} on ${v.holiday_date}` }); });
  }, "Holiday saved");
}
export async function deleteHolidayAction(id: number) {
  return run(async () => { const me = await actionUser("settings.manage"); return db(me, async (tx) => { await tx`delete from holidays where id = ${id}`; }); }, "Holiday removed");
}

export async function saveCustomFieldAction(id: number | null, fd: FormData) {
  return run(async () => {
    const me = await actionUser("settings.manage");
    const o = formObject(fd);
    const v = z.object({ label: z.string().min(2, "Label required").max(60), field_type: z.enum(["text", "number", "date", "select"]), options: z.string().optional(), is_required: z.boolean() })
      .parse({ ...o, is_required: o.is_required === "on" });
    const options = v.field_type === "select" ? (v.options ?? "").split(",").map((x) => x.trim()).filter(Boolean) : [];
    if (v.field_type === "select" && !options.length) throw new z.ZodError([{ code: "custom", path: ["options"], message: "Add comma-separated options" }]);
    return db(me, async (tx) => {
      if (id) await tx`update custom_fields set label = ${v.label}, field_type = ${v.field_type}, options = ${tx.json(options)}, is_required = ${v.is_required} where id = ${id}`;
      else {
        const key = v.label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 40) || "field";
        const [{ so }] = await tx`select coalesce(max(sort_order), 0) + 1 so from custom_fields`;
        await tx`insert into custom_fields (\`key\`, label, field_type, options, is_required, sort_order) values (${key}, ${v.label}, ${v.field_type}, ${tx.json(options)}, ${v.is_required}, ${so})`;
      }
      await logActivity(tx, me, { entity: "custom_field", entityId: id, action: "saved", description: `Custom field "${v.label}" saved` });
      revalidatePath("/", "layout");
    });
  }, "Custom field saved");
}
export async function toggleCustomFieldAction(id: number, active: boolean) {
  return run(async () => { const me = await actionUser("settings.manage"); return db(me, async (tx) => { await tx`update custom_fields set is_active = ${active} where id = ${id}`; revalidatePath("/", "layout"); }); }, "Updated");
}
