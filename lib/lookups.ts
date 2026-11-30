import "server-only";
import { cache } from "react";
import { sql, getSettings } from "./db";

export type Lookups = {
  statuses: { id: number; key: string; name: string; color: string }[];
  sources: { id: number; name: string }[];
  propertyTypes: { id: number; name: string }[];
  agents: { id: string; name: string; role: string; managerId: string | null }[];
  departments: { id: number; name: string }[];
  positions: { id: number; name: string }[];
  customFields: { key: string; label: string; field_type: string; options: string[]; is_required: boolean }[];
  tz: string; currency: string; defaultCountry: string;
};

export const getLookups = cache(async (): Promise<Lookups> => {
  const [s, statuses, sources, propertyTypes, agents, departments, positions, customFields] = await Promise.all([
    getSettings(),
    sql`select id, \`key\`, name, color from lead_statuses where is_active order by sort_order, id`,
    sql`select id, name from lead_sources where is_active order by name`,
    sql`select id, name from property_types where is_active order by name`,
    // employees who can own leads (role grants a lead visibility permission)
    sql`select e.id, e.full_name as name, r.name as role, e.manager_id as "managerId" from employees e join user_roles u on u.employee_id = e.id join roles r on r.id = u.role_id
        where e.deleted_at is null and e.status in ('active','on_leave') and u.is_active
          and exists (select 1 from role_permissions rp where rp.role_id = r.id and rp.permission_key in ('leads.view_own','leads.view_team','leads.view_all'))
        order by e.full_name`,
    sql`select id, name from departments where is_active order by name`,
    sql`select id, name from job_positions where is_active order by name`,
    sql`select \`key\`, label, field_type, options, is_required from custom_fields where is_active and entity = 'lead' order by sort_order, id`,
  ]);
  return { statuses, sources, propertyTypes, agents, departments, positions, customFields, tz: s.preferences?.timezone ?? "UTC", currency: s.company?.currency ?? "AED", defaultCountry: s.preferences?.default_country ?? "" } as any;
});
