"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { actionUser } from "@/lib/auth";
import { db, getSettings, type Tx } from "@/lib/db";
import { run, formObject, UserError } from "@/lib/action";
import { logActivity } from "@/lib/activity";

/** Computes status flags from check-in/out and attendance settings (in the company time zone). */
async function evaluate(tx: Tx, workDate: string, inAt: Date | null, outAt: Date | null) {
  const a = (await getSettings()).attendance;
  const [r] = await tx`select
      ${inAt} > timestamp(${workDate}, ${a.work_start + ":00"}) + interval ${a.grace_minutes} minute as late,
      ${outAt} < timestamp(${workDate}, ${a.work_end + ":00"}) as early,
      round(timestampdiff(second, ${inAt}, ${outAt}) / 60) as mins`;
  const late = !!(inAt && r.late), early = !!(outAt && r.early), mins = inAt && outAt ? Math.max(0, r.mins) : null;
  const status = mins != null && mins < a.half_day_hours * 60 ? "half_day" : late ? "late" : "present";
  return { late, early, mins, status };
}

export async function checkInAction() {
  return run(async () => {
    const me = await actionUser();
    return db(me, async (tx) => {
      const [{ d }] = await tx`select date_format(current_date, '%Y-%m-%d') d`;
      const [ex] = await tx`select id, check_in_at from attendance where employee_id = ${me.employeeId} and work_date = ${d}`;
      if (ex?.check_in_at) throw new UserError("You have already checked in today.");
      const now = new Date();
      const ev = await evaluate(tx, d, now, null);
      if (ex) await tx`update attendance set check_in_at = ${now}, status = ${ev.status}, is_late = ${ev.late} where id = ${ex.id} and check_in_at is null`;
      else await tx`insert into attendance (employee_id, work_date, check_in_at, status, is_late) values (${me.employeeId}, ${d}, ${now}, ${ev.status}, ${ev.late})`;
      await logActivity(tx, me, { entity: "attendance", action: "check_in", description: ev.late ? "Checked in (late)" : "Checked in" });
      revalidatePath("/attendance");
      return { checkIn: now.toISOString(), late: ev.late };
    });
  }, "Checked in — have a productive day!");
}

export async function checkOutAction() {
  return run(async () => {
    const me = await actionUser();
    return db(me, async (tx) => {
      const [{ d }] = await tx`select date_format(current_date, '%Y-%m-%d') d`;
      const [ex] = await tx`select * from attendance where employee_id = ${me.employeeId} and work_date = ${d}`;
      if (!ex?.check_in_at) throw new UserError("You need to check in first.");
      if (ex.check_out_at) throw new UserError("You have already checked out today.");
      const now = new Date();
      const ev = await evaluate(tx, d, ex.check_in_at, now);
      await tx`update attendance set check_out_at = ${now}, worked_minutes = ${ev.mins}, is_early_departure = ${ev.early}, status = ${ev.status} where id = ${ex.id} and check_out_at is null`;
      await logActivity(tx, me, { entity: "attendance", action: "check_out", description: `Checked out (${Math.floor((ev.mins ?? 0) / 60)}h ${(ev.mins ?? 0) % 60}m)` });
      revalidatePath("/attendance");
      return { checkOut: now.toISOString() };
    });
  }, "Checked out. See you tomorrow!");
}

const editSchema = z.object({
  employee_id: z.string().uuid("Select an employee"),
  work_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date is required"),
  check_in: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  check_out: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  status: z.enum(["present", "late", "absent", "half_day", "on_leave", "holiday"]).optional(),
  notes: z.string().max(500).optional(),
});
/** HR/Admin manual create or correction (permission: attendance.manage) */
export async function saveAttendanceAction(fd: FormData) {
  return run(async () => {
    const me = await actionUser("attendance.manage");
    const v = editSchema.parse(formObject(fd));
    if (v.check_in && v.check_out && v.check_out <= v.check_in) throw new UserError("Check-out must be after check-in.");
    return db(me, async (tx) => {
      const [t] = await tx`select case when ${v.check_in ?? null} is null then null else timestamp(${v.work_date}, ${(v.check_in ?? "00:00") + ":00"}) end as i,
                                  case when ${v.check_out ?? null} is null then null else timestamp(${v.work_date}, ${(v.check_out ?? "00:00") + ":00"}) end as o`;
      const ev = await evaluate(tx, v.work_date, t.i, t.o);
      const status = v.status ?? (t.i ? ev.status : "absent");
      const [before] = await tx`select * from attendance where employee_id = ${v.employee_id} and work_date = ${v.work_date}`;
      await tx`insert into attendance (employee_id, work_date, check_in_at, check_out_at, worked_minutes, status, is_late, is_early_departure, notes, edited_by)
        values (${v.employee_id}, ${v.work_date}, ${t.i}, ${t.o}, ${ev.mins}, ${status}, ${ev.late}, ${ev.early}, ${v.notes ?? null}, ${me.employeeId})
        on duplicate key update check_in_at = values(check_in_at), check_out_at = values(check_out_at), worked_minutes = values(worked_minutes),
          status = values(status), is_late = values(is_late), is_early_departure = values(is_early_departure), notes = values(notes), edited_by = values(edited_by)`;
      await logActivity(tx, me, { entity: "attendance", entityId: v.employee_id, action: before ? "edited" : "created", description: `Attendance ${before ? "edited" : "recorded"} for ${v.work_date}`, meta: { before: before ?? null, status } });
    });
  }, "Attendance saved");
}
