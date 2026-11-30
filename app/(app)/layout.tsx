import { requireUser } from "@/lib/auth";
import { db, getSettings } from "@/lib/db";
import { getLookups } from "@/lib/lookups";
import { navFor } from "@/lib/nav";
import { Shell } from "@/components/client/shell";
import { LeadActionsProvider } from "@/components/client/lead-actions";
import { runReminders } from "@/lib/reminders";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await requireUser();
  const [settings, lookups] = await Promise.all([getSettings(), getLookups()]);
  await runReminders().catch((e) => console.error("[reminders]", e));
  const [att] = await db(me, (tx) => tx`select check_in_at, check_out_at from attendance where employee_id = ${me.employeeId} and work_date = current_date`);
  const lk = me.permissions.some((p) => p.startsWith("leads.view")) ? lookups : { ...lookups, agents: [] };
  return (
    <Shell me={{ fullName: me.fullName, email: me.email, roleName: me.roleName, avatarUrl: me.avatarUrl, employeeId: me.employeeId, permissions: me.permissions }}
      nav={navFor(me.permissions)} lookups={lk} company={{ name: settings.company.name, product: settings.company.product, logo_url: settings.company.logo_url, logo_only: !!settings.company.logo_only }}
      attendance={att ? { checkIn: att.check_in_at?.toISOString() ?? null, checkOut: att.check_out_at?.toISOString() ?? null } : null}>
      <LeadActionsProvider>{children}</LeadActionsProvider>
    </Shell>
  );
}
