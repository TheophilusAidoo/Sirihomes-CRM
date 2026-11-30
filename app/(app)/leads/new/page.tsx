import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/server";
import { LeadForm } from "@/components/client/lead-form";
export const metadata = { title: "Add New Lead" };
export default async function NewLead() {
  await requireUser("leads.create");
  return (<><PageHeader title="Add New Lead" subtitle="Only client name and phone are required — fill the rest as you learn more." crumbs={[{ label: "Leads", href: "/leads" }, { label: "Add New Lead" }]} /><LeadForm /></>);
}
