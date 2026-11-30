import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { formOptions } from "@/lib/q/employees";
import { PageHeader } from "@/components/server";
import { EmployeeForm } from "@/components/client/employee-form";
export const metadata = { title: "Add Employee" };
export default async function NewEmployee() {
  const me = await requireUser("employees.manage");
  const o = await db(me, formOptions);
  return (<><PageHeader title="Add Employee" crumbs={[{ label: "Employees", href: "/employees" }, { label: "Add Employee" }]} /><EmployeeForm managers={o.managers as any} roles={o.roles as any} /></>);
}
