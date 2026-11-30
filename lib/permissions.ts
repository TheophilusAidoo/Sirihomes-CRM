// Central permission catalogue — shared by seed script, server guards and UI.
export const PERMISSIONS = {
  // leads
  "leads.view_all": ["Leads", "View every lead in the company"],
  "leads.view_team": ["Leads", "View leads of own team + lead pool"],
  "leads.view_own": ["Leads", "View own assigned / created leads"],
  "leads.create": ["Leads", "Create leads"],
  "leads.edit": ["Leads", "Edit lead information & status"],
  "leads.delete": ["Leads", "Delete leads"],
  "leads.assign": ["Leads", "Assign / reassign leads, use lead pool & auto distribution"],
  "leads.export": ["Leads", "Export lead data"],
  "groups.manage": ["Leads", "Create and manage lead groups"],
  // sales activities
  "calls.log": ["Sales Activities", "Log calls"],
  "followups.manage": ["Sales Activities", "Create / update follow-ups"],
  "meetings.manage": ["Sales Activities", "Create / update meetings"],
  "sales.create": ["Sales", "Record deals for accessible leads"],
  "sales.manage": ["Sales", "Edit / delete deals, view revenue dashboard"],
  // employees & HR
  "employees.view": ["Employees", "View employee directory & profiles"],
  "employees.manage": ["Employees", "Create / edit / deactivate employees"],
  "performance.view": ["Employees", "View & compare employee performance"],
  "attendance.manage": ["HR", "View & edit all attendance"],
  "leave.manage": ["HR", "Approve / reject leave requests"],
  // reports
  "reports.view": ["Reports", "Access reports (scoped by lead visibility)"],
  // administration
  "users.manage": ["Administration", "Create user accounts, reset passwords"],
  "roles.manage": ["Administration", "Edit roles & permissions"],
  "settings.manage": ["Administration", "Manage system settings & lookups"],
  "announcements.send": ["Administration", "Broadcast announcements"],
} as const;

export type Permission = keyof typeof PERMISSIONS;
const ALL = Object.keys(PERMISSIONS) as Permission[];

export const DEFAULT_ROLES: { key: string; name: string; description: string; permissions: Permission[] }[] = [
  { key: "super_admin", name: "Super Admin", description: "Full access to the entire system", permissions: ALL },
  {
    key: "admin", name: "Admin", description: "Manage leads, employees, assignments, meetings and reports",
    permissions: ALL.filter((p) => !["roles.manage", "settings.manage", "leads.view_team", "leads.view_own"].includes(p)),
  },
  {
    key: "sales_manager", name: "Sales Manager", description: "Team performance, lead assignment and monitoring",
    permissions: ["leads.view_team", "leads.create", "leads.edit", "leads.assign", "leads.export", "groups.manage", "calls.log",
      "followups.manage", "meetings.manage", "sales.create", "employees.view", "performance.view", "reports.view"],
  },
  {
    key: "sales_agent", name: "Sales Agent", description: "Work assigned leads: calls, follow-ups, meetings",
    permissions: ["leads.view_own", "leads.create", "leads.edit", "calls.log", "followups.manage", "meetings.manage", "sales.create"],
  },
  {
    key: "hr_manager", name: "HR Manager", description: "Employee records, attendance and leave",
    permissions: ["employees.view", "employees.manage", "attendance.manage", "leave.manage", "reports.view"],
  },
];

export function leadScope(perms: readonly string[]): "all" | "team" | "own" | "none" {
  if (perms.includes("leads.view_all")) return "all";
  if (perms.includes("leads.view_team")) return "team";
  if (perms.includes("leads.view_own")) return "own";
  return "none";
}
