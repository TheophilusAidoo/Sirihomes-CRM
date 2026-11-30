import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/server";
import { LeadForm } from "@/components/client/lead-form";
export const metadata = { title: "Edit Lead" };
export default async function EditLead({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireUser("leads.edit");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [lead] = await db(me, (tx) => tx`select * from leads where id = ${id} and deleted_at is null`);
  if (!lead) notFound();
  return (<><PageHeader title={`Edit ${lead.client_name}`} subtitle={lead.lead_code} crumbs={[{ label: "Leads", href: "/leads" }, { label: lead.client_name, href: `/leads/${id}` }, { label: "Edit" }]} /><LeadForm lead={{ ...lead, budget_min: lead.budget_min, budget_max: lead.budget_max }} /></>);
}
