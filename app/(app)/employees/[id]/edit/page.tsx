import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { formOptions } from "@/lib/q/employees";
import { PageHeader } from "@/components/server";
import { EmployeeForm } from "@/components/client/employee-form";
export const metadata = { title: "Edit Employee" };
export default async function EditEmployee({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireUser("employees.manage");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const d = await db(me, async (tx) => ({ ...(await formOptions(tx)), emp: (await tx`select e.*, e.joining_date joining_date, exists (select 1 from user_roles u where u.employee_id = e.id) has_login from employees e where id = ${id} and deleted_at is null`)[0] }));
  if (!d.emp) notFound();
  return (<><PageHeader title={`Edit ${d.emp.full_name}`} crumbs={[{ label: "Employees", href: "/employees" }, { label: d.emp.full_name, href: `/employees/${id}` }, { label: "Edit" }]} /><EmployeeForm emp={d.emp} hasLogin={d.emp.has_login} managers={d.managers as any} roles={d.roles as any} /></>);
}
