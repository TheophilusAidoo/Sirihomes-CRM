import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db, getSettings } from "@/lib/db";
import { getLookups } from "@/lib/lookups";
import { PageHeader, Card, Tabs, Table, Pagination } from "@/components/server";
import { CompanyForm, PreferencesForm, AttendanceForm, NotificationForm, LookupList, Holidays, CustomFields } from "@/components/client/settings";
import { FilterBar } from "@/components/client/filters";
import { fmtDate } from "@/lib/utils";
import { paging, str, type SP } from "@/lib/qs";

export const metadata = { title: "System Settings" };
const TABS = [["company", "Company"], ["preferences", "Preferences"], ["lookups", "Lead Options"], ["organisation", "Departments & Positions"], ["attendance", "Attendance & Hours"], ["notifications", "Notifications"], ["fields", "Custom Fields"], ["integrations", "Integrations"], ["audit", "Audit Log"]];

export default async function Settings({ searchParams }: { searchParams: Promise<SP> }) {
  const me = await requireUser("settings.manage");
  const sp = await searchParams;
  const tab = TABS.some(([k]) => k === sp.tab) ? (sp.tab as string) : "company";
  const s = await getSettings();
  const lk = await getLookups();
  const { page, pageSize, offset } = paging(sp, 30);
  const d = await db(me, async (tx) => {
    if (tab === "lookups") return {
      statuses: await tx`select s.*, (select count(*) from leads l where l.status_id = s.id and l.deleted_at is null) used from lead_statuses s order by sort_order`,
      sources: await tx`select s.*, (select count(*) from leads l where l.source_id = s.id and l.deleted_at is null) used from lead_sources s order by name`,
      types: await tx`select s.*, (select count(*) from leads l where l.property_type_id = s.id and l.deleted_at is null) used from property_types s order by name`,
    };
    if (tab === "organisation") return { depts: await tx`select d.*, (select count(*) from employees e where e.department_id = d.id and e.deleted_at is null) used from departments d order by name`, positions: await tx`select p.*, (select count(*) from employees e where e.position_id = p.id and e.deleted_at is null) used from job_positions p order by name` };
    if (tab === "attendance") return { holidays: await tx`select id, holiday_date, name from holidays where holiday_date >= (current_date - interval 30 day) order by holiday_date` };
    if (tab === "fields") return { fields: await tx`select * from custom_fields order by sort_order, id` };
    if (tab === "audit") {
      const q = str(sp, "q");
      const W = tx`true ${str(sp, "entity") ? tx`and a.entity = ${str(sp, "entity")!}` : tx``} ${q ? tx`and a.description like ${"%" + q + "%"}` : tx``}`;
      return { logs: await tx`select a.id, a.created_at, a.entity, a.action, a.description, a.lead_id, a.ip, e.full_name from activity_logs a left join employees e on e.id = a.actor_id where ${W} order by a.created_at desc limit ${pageSize} offset ${offset}`,
        total: (await tx`select count(*) n from activity_logs a where ${W}`)[0].n, entities: await tx`select distinct entity from activity_logs order by 1` };
    }
    return {};
  }) as any;
  const tel = process.env.TELEPHONY_PROVIDER || "none";
  return (
    <>
      <PageHeader title="System Settings" subtitle="Configure the CRM for your organisation" crumbs={[{ label: "Administration" }, { label: "System Settings" }]} />
      <Tabs active={tab} tabs={TABS.map(([k, l]) => ({ key: k, label: l, href: `/admin/settings?tab=${k}` }))} />
      {tab === "company" && <Card title="Company Details"><CompanyForm v={s.company} /></Card>}
      {tab === "preferences" && <Card title="System Preferences"><PreferencesForm v={s.preferences} /></Card>}
      {tab === "lookups" && <div className="grid gap-6 lg:grid-cols-3"><LookupList table="lead_statuses" title="Lead Statuses" rows={d.statuses} color /><LookupList table="lead_sources" title="Lead Sources" rows={d.sources} /><LookupList table="property_types" title="Property Types" rows={d.types} /></div>}
      {tab === "organisation" && <div className="grid gap-6 lg:grid-cols-2"><LookupList table="departments" title="Departments" rows={d.depts} /><LookupList table="job_positions" title="Job Positions" rows={d.positions} /></div>}
      {tab === "attendance" && <div className="grid gap-6 xl:grid-cols-2"><Card title="Working Hours & Rules"><AttendanceForm v={s.attendance} /></Card><Card title="Public Holidays"><Holidays rows={d.holidays} /></Card></div>}
      {tab === "notifications" && <Card title="Notification Settings"><NotificationForm v={s.notifications} /></Card>}
      {tab === "fields" && <Card title="Custom Lead Fields"><CustomFields rows={d.fields} /></Card>}
      {tab === "integrations" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card title="Telephony (click-to-call)" subtitle={`Provider: ${tel}`}>
            <div className="space-y-3 text-sm text-slate-600">
              <p>Every “Dial” button calls <code className="rounded bg-slate-100 px-1">POST /api/telephony/call</code>. With no provider configured, it falls back to the device dialler (<code>tel:</code> link) and agents log the call manually.</p>
              <p>To enable Twilio click-to-call, set these environment variables and redeploy:</p>
              <pre className="overflow-x-auto rounded-xl bg-navy p-3 text-xs text-brand-100">{`TELEPHONY_PROVIDER=twilio\nTWILIO_ACCOUNT_SID=ACxxxxxxxx\nTWILIO_AUTH_TOKEN=xxxxxxxx\nTWILIO_FROM_NUMBER=+9714xxxxxxx\nAPP_URL=https://crm.yourdomain.com`}</pre>
              <p>The agent&apos;s phone (from their employee profile) rings first, then the client is bridged. Call completion is posted to <code className="rounded bg-slate-100 px-1">/api/telephony/webhook</code> and logged automatically with duration and recording URL.</p>
            </div>
          </Card>
          <Card title="Scheduled reminders" subtitle="Follow-up & meeting notifications">
            <div className="space-y-3 text-sm text-slate-600">
              <p>Reminders run automatically while staff use the app (at most every 5 minutes). For guaranteed delivery, call the cron endpoint every 5–15 minutes:</p>
              <pre className="overflow-x-auto rounded-xl bg-navy p-3 text-xs text-brand-100">{`GET /api/cron/reminders\nAuthorization: Bearer $CRON_SECRET`}</pre>
              <p>On cPanel: <b>Cron Jobs</b> → every 15 minutes → <code>curl -s -H &quot;Authorization: Bearer YOUR_CRON_SECRET&quot; https://crm.yourdomain.com/api/cron/reminders</code></p>
            </div>
          </Card>
        </div>)}
      {tab === "audit" && (
        <>
          <div className="card mb-4 p-4"><FilterBar placeholder="Search audit log…" filters={[{ key: "entity", label: "Entity", options: d.entities.map((e: any) => ({ value: e.entity, label: e.entity })) }]} /></div>
          <div className="card overflow-hidden">
            <Table cols={[{ key: "t", label: "When" }, { key: "u", label: "User" }, { key: "e", label: "Entity" }, { key: "a", label: "Action" }, { key: "d", label: "Description" }, { key: "ip", label: "IP" }]}
              rows={d.logs.map((l: any) => ({ t: fmtDate(l.created_at, lk.tz, true), u: l.full_name ?? "System", e: l.entity, a: l.action, d: l.lead_id ? <Link href={`/leads/${l.lead_id}`} className="block max-w-md truncate hover:text-brand-600">{l.description}</Link> : <span className="block max-w-md truncate">{l.description}</span>, ip: l.ip ?? "" }))} />
            <Pagination sp={sp} page={page} pageSize={pageSize} total={d.total} />
          </div>
        </>)}
    </>
  );
}
