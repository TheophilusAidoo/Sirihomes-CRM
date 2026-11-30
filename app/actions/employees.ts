"use server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { actionUser, can } from "@/lib/auth";
import { db } from "@/lib/db";
import { run, formObject, UserError } from "@/lib/action";
import { logActivity, diff, notify } from "@/lib/activity";
import { saveImage } from "@/lib/storage";
import { randomUUID } from "crypto";

const optInt = z.preprocess((v) => (v === undefined || v === "" ? undefined : Number(v)), z.number().int().optional());
const password = z.string().min(8, "At least 8 characters").regex(/[A-Z]/, "Include an uppercase letter").regex(/[0-9]/, "Include a number");
const empSchema = z.object({
  employee_code: z.string().max(20).optional(),
  full_name: z.string({ required_error: "Full name is required" }).min(2, "Full name is required").max(120),
  gender: z.enum(["male", "female", "other"]).optional(),
  nationality: z.string().max(80).optional(),
  phone: z.string().regex(/^\+?[0-9 ()\-]{6,20}$/, "Enter a valid phone number").optional(),
  email: z.string({ required_error: "Email is required" }).email("Enter a valid email"),
  address: z.string().max(300).optional(),
  emergency_contact_name: z.string().max(120).optional(),
  emergency_contact_phone: z.string().max(30).optional(),
  department_id: optInt, position_id: optInt,
  manager_id: z.string().uuid().optional(),
  joining_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  status: z.enum(["active", "inactive", "on_leave", "suspended", "resigned"]).default("active"),
});

export async function saveEmployeeAction(id: string | null, fd: FormData) {
  return run(async () => {
    const me = await actionUser("employees.manage");
    const o = formObject(fd);
    const v = empSchema.parse(o);
    const avatar = fd.get("avatar");
    let avatar_url: string | undefined;
    if (avatar instanceof File && avatar.size > 0) avatar_url = await saveImage(avatar, "avatars").catch((e) => { throw new UserError(e.message); });
    const login = o.create_login === "on" ? z.object({ role_id: z.coerce.number({ invalid_type_error: "Select a role" }).int().positive("Select a role"), password }).parse(o) : null;
    if (login && !can(me, "users.manage")) throw new UserError("You need User Management permission to create login accounts.");
    return db(me, async (tx) => {
      if (v.manager_id && v.manager_id === id) throw new UserError("An employee cannot be their own manager.");
      let empId = id;
      if (id) {
        const [before] = await tx`select * from employees where id = ${id} and deleted_at is null`;
        if (!before) throw new UserError("Employee not found.");
        const fields = { ...v, employee_code: v.employee_code ?? before.employee_code, ...(avatar_url ? { avatar_url } : {}) };
        await tx`update employees set ${tx(fields as any)} where id = ${id}`;
        await tx`update users set email = ${v.email} where employee_id = ${id}`;
        if (["inactive", "suspended", "resigned"].includes(v.status) && before.status !== v.status) await tx`update users set token_version = token_version + 1 where employee_id = ${id}`;
        await logActivity(tx, me, { entity: "employee", entityId: id, action: "updated", description: `Employee ${v.full_name} updated`, meta: { changes: diff(before, fields) } });
      } else {
        let code = v.employee_code;
        if (!code) {
          await tx`update sequences set value = last_insert_id(greatest(value, (select coalesce(max(cast(regexp_substr(employee_code, '[0-9]+') as unsigned)), 0) from employees)) + 1) where name = 'employee_code'`;
          code = `EMP-${String((await tx`select last_insert_id() n`)[0].n).padStart(4, "0")}`;
        }
        empId = randomUUID();
        await tx`insert into employees ${tx({ ...v, id: empId, employee_code: code, avatar_url: avatar_url ?? null } as any)}`;
        await logActivity(tx, me, { entity: "employee", entityId: empId, action: "created", description: `Employee ${v.full_name} (${code}) created` });
      }
      if (login) {
        const exists = await tx`select 1 from users where employee_id = ${empId}`;
        if (!exists.length) {
          await tx`insert into users (id, employee_id, email, password_hash, role_id) values (${randomUUID()}, ${empId}, ${v.email}, ${await bcrypt.hash(login.password, 12)}, ${login.role_id})`;
          await logActivity(tx, me, { entity: "user", entityId: empId, action: "created", description: `Login account created for ${v.full_name}` });
          await notify(tx, [empId], { type: "welcome", title: "Welcome to SIRI HOMES CRM", body: "Your account is ready. Check in from the top bar when you start your day." });
        }
      }
      revalidatePath("/employees");
      return { id: empId };
    });
  }, "Employee saved");
}

export async function deleteEmployeeAction(id: string) {
  return run(async () => {
    const me = await actionUser("employees.manage");
    if (id === me.employeeId) throw new UserError("You cannot delete your own record.");
    return db(me, async (tx) => {
      const [{ n }] = await tx`select count(*) n from leads where assigned_to = ${id} and deleted_at is null`;
      if (n > 0) throw new UserError(`Reassign this employee's ${n} lead(s) before deleting.`);
      const [e] = await tx`select full_name from employees where id = ${id}`;
      await tx`update employees set deleted_at = now(), status = 'resigned' where id = ${id}`;
      await tx`update users set is_active = false, token_version = token_version + 1 where employee_id = ${id}`;
      await logActivity(tx, me, { entity: "employee", entityId: id, action: "deleted", description: `Employee ${e?.full_name} deleted` });
    });
  }, "Employee removed");
}

/* ---------------- user accounts ---------------- */
export async function saveUserAction(fd: FormData) {
  return run(async () => {
    const me = await actionUser("users.manage");
    const o = formObject(fd);
    const v = z.object({ employee_id: z.string().uuid("Select an employee"), role_id: z.coerce.number().int().positive("Select a role"), password: password.optional() }).parse(o);
    return db(me, async (tx) => {
      const [e] = await tx`select id, email, full_name from employees where id = ${v.employee_id} and deleted_at is null`;
      if (!e) throw new UserError("Employee not found.");
      const [u] = await tx`select id, role_id from users where employee_id = ${e.id}`;
      const [role] = await tx`select \`key\`, name from roles where id = ${v.role_id}`;
      if (role?.key === "super_admin" && me.roleKey !== "super_admin") throw new UserError("Only a Super Admin can grant the Super Admin role.");
      if (u) {
        if (e.id === me.employeeId && u.role_id !== v.role_id) throw new UserError("You cannot change your own role.");
        await tx`update users set role_id = ${v.role_id}, token_version = token_version + case when role_id <> ${v.role_id} then 1 else 0 end where id = ${u.id}`;
        if (v.password) await tx`update users set password_hash = ${await bcrypt.hash(v.password, 12)}, token_version = token_version + 1, failed_logins = 0, locked_until = null where id = ${u.id}`;
        await logActivity(tx, me, { entity: "user", entityId: u.id, action: "updated", description: `Account for ${e.full_name} updated (role ${role.name}${v.password ? ", password reset" : ""})` });
      } else {
        if (!v.password) throw new z.ZodError([{ code: "custom", path: ["password"], message: "Password is required for new accounts" }]);
        await tx`insert into users (id, employee_id, email, password_hash, role_id) values (${randomUUID()}, ${e.id}, ${e.email}, ${await bcrypt.hash(v.password, 12)}, ${v.role_id})`;
        await logActivity(tx, me, { entity: "user", entityId: e.id, action: "created", description: `Login account created for ${e.full_name} (${role.name})` });
      }
    });
  }, "User account saved");
}
export async function setUserActiveAction(userId: string, active: boolean) {
  return run(async () => {
    const me = await actionUser("users.manage");
    if (userId === me.id) throw new UserError("You cannot deactivate your own account.");
    return db(me, async (tx) => {
      await tx`update users set is_active = ${active}, token_version = token_version + 1 where id = ${userId}`;
      await logActivity(tx, me, { entity: "user", entityId: userId, action: active ? "activated" : "deactivated", description: `User account ${active ? "activated" : "deactivated"}` });
    });
  }, "Account updated");
}
export async function changeOwnPasswordAction(fd: FormData) {
  return run(async () => {
    const me = await actionUser();
    const v = z.object({ current: z.string().min(1, "Required"), password, confirm: z.string() }).refine((x) => x.password === x.confirm, { path: ["confirm"], message: "Passwords do not match" }).parse(formObject(fd));
    return db(me, async (tx) => {
      const [u] = await tx`select password_hash from users where id = ${me.id}`;
      if (!(await bcrypt.compare(v.current, u.password_hash))) throw new z.ZodError([{ code: "custom", path: ["current"], message: "Current password is incorrect" }]);
      await tx`update users set password_hash = ${await bcrypt.hash(v.password, 12)} where id = ${me.id}`;
      await logActivity(tx, me, { entity: "user", entityId: me.id, action: "password_changed", description: "Changed own password" });
    });
  }, "Password changed");
}

/* ---------------- roles ---------------- */
export async function saveRoleAction(id: number | null, fd: FormData) {
  return run(async () => {
    const me = await actionUser("roles.manage");
    const o = formObject(fd);
    const v = z.object({ name: z.string().min(2, "Role name is required").max(60), description: z.string().max(200).optional() }).parse(o);
    const perms: string[] = (o.perms as string[] | undefined)?.filter(Boolean) ?? [];
    return db(me, async (tx) => {
      let roleId = id;
      if (id) {
        const [r] = await tx`select \`key\` from roles where id = ${id}`;
        if (r?.key === "super_admin") throw new UserError("The Super Admin role always has full access and cannot be edited.");
        await tx`update roles set name = ${v.name}, description = ${v.description ?? null} where id = ${id}`;
      } else {
        const key = v.name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") + "_" + Date.now().toString(36);
        roleId = (await tx`insert into roles (\`key\`, name, description) values (${key}, ${v.name}, ${v.description ?? null})`).insertId!;
      }
      await tx`delete from role_permissions where role_id = ${roleId}`;
      if (perms.length) await tx`insert into role_permissions (role_id, permission_key) select ${roleId}, \`key\` from permissions where \`key\` in ${tx(perms)}`;
      await logActivity(tx, me, { entity: "role", entityId: roleId, action: "saved", description: `Role "${v.name}" saved with ${perms.length} permissions`, meta: { perms } });
    });
  }, "Role saved");
}
export async function deleteRoleAction(id: number) {
  return run(async () => {
    const me = await actionUser("roles.manage");
    return db(me, async (tx) => {
      const [r] = await tx`select is_system, name from roles where id = ${id}`;
      if (r?.is_system) throw new UserError("Built-in roles cannot be deleted.");
      const [{ n }] = await tx`select count(*) n from users where role_id = ${id}`;
      if (n) throw new UserError(`${n} user(s) still have this role.`);
      await tx`delete from roles where id = ${id}`;
      await logActivity(tx, me, { entity: "role", entityId: id, action: "deleted", description: `Role "${r?.name}" deleted` });
    });
  }, "Role deleted");
}

/* ---------------- leave ---------------- */
const leaveSchema = z.object({
  leave_type: z.enum(["annual", "sick", "casual", "unpaid", "maternity", "paternity", "other"]),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Start date is required"),
  end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "End date is required"),
  reason: z.string().max(1000).optional(),
  employee_id: z.string().uuid().optional(),
}).refine((v) => v.end_date >= v.start_date, { path: ["end_date"], message: "End date must be on or after start date" });
export async function requestLeaveAction(fd: FormData) {
  return run(async () => {
    const me = await actionUser();
    const v = leaveSchema.parse(formObject(fd));
    const emp = v.employee_id && can(me, "leave.manage") ? v.employee_id : me.employeeId;
    return db(me, async (tx) => {
      const overlap = await tx`select 1 from leave_requests where employee_id = ${emp} and status in ('pending','approved') and start_date <= ${v.end_date} and end_date >= ${v.start_date}`;
      if (overlap.length) throw new UserError("There is already a leave request covering these dates.");
      const r = { id: (await tx`insert into leave_requests (employee_id, leave_type, start_date, end_date, reason) values (${emp}, ${v.leave_type}, ${v.start_date}, ${v.end_date}, ${v.reason ?? null})`).insertId };
      const hr = await tx`select u.employee_id from user_roles u join role_permissions rp on rp.role_id = u.role_id and rp.permission_key = 'leave.manage' where u.is_active`;
      await notify(tx, hr.map((h) => h.employee_id).filter((x) => x !== me.employeeId), { type: "leave_request", title: `Leave request from ${me.fullName}`, body: `${v.leave_type} · ${v.start_date} → ${v.end_date}`, link: "/leave?status=pending" });
      await logActivity(tx, me, { entity: "leave", entityId: r.id, action: "requested", description: `Leave requested ${v.start_date} → ${v.end_date}` });
    });
  }, "Leave request submitted");
}
export async function reviewLeaveAction(id: number, decision: "approved" | "rejected" | "cancelled", note?: string) {
  return run(async () => {
    const me = await actionUser();
    return db(me, async (tx) => {
      const [r] = await tx`select l.*, e.full_name from leave_requests l join employees e on e.id = l.employee_id where l.id = ${id}`;
      if (!r) throw new UserError("Leave request not found.");
      if (decision === "cancelled") { if (r.employee_id !== me.employeeId && !can(me, "leave.manage")) throw new UserError("Not permitted."); }
      else if (!can(me, "leave.manage")) throw new UserError("You do not have permission to review leave.");
      if (r.status !== "pending" && !(decision === "cancelled" && r.status === "approved")) throw new UserError(`This request is already ${r.status}.`);
      await tx`update leave_requests set status = ${decision}, reviewed_by = ${me.employeeId}, reviewed_at = now(), review_note = ${note ?? null} where id = ${id}`;
      if (decision === "approved") {
        const days: string[] = [];
        for (let d = r.start_date as string; d <= r.end_date && days.length < 370; d = new Date(Date.parse(d + "T00:00:00Z") + 86400000).toISOString().slice(0, 10)) days.push(d);
        await tx`insert ignore into attendance ${tx(days.map((d) => ({ employee_id: r.employee_id, work_date: d, status: "on_leave", notes: "Approved " + r.leave_type + " leave", edited_by: me.employeeId })))}`;
      }
      if (decision === "cancelled") await tx`delete from attendance where employee_id = ${r.employee_id} and status = 'on_leave' and work_date between ${r.start_date} and ${r.end_date} and check_in_at is null`;
      if (r.employee_id !== me.employeeId) await notify(tx, [r.employee_id], { type: "leave_reviewed", title: `Your leave request was ${decision}`, body: note, link: "/leave" });
      await logActivity(tx, me, { entity: "leave", entityId: id, action: decision, description: `Leave for ${r.full_name} ${decision}` });
    });
  }, `Leave ${decision}`);
}
