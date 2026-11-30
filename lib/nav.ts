import type { Permission } from "./permissions";
export type NavItem = { label: string; href: string; icon: string; any?: Permission[] };
export type NavSection = { title: string; items: NavItem[] };
const LEADS: Permission[] = ["leads.view_all", "leads.view_team", "leads.view_own"];

export const NAV: NavSection[] = [
  { title: "Main", items: [{ label: "Dashboard", href: "/dashboard", icon: "LayoutDashboard" }] },
  { title: "Lead Management", items: [
    { label: "Lead Dashboard", href: "/leads/dashboard", icon: "PieChart", any: LEADS },
    { label: "Lead List", href: "/leads", icon: "Users", any: LEADS },
    { label: "Add New Lead", href: "/leads/new", icon: "UserPlus", any: ["leads.create"] },
    { label: "Group Leads", href: "/leads/groups", icon: "FolderKanban", any: ["groups.manage"] },
    { label: "Lead Pool", href: "/leads/pool", icon: "Inbox", any: ["leads.assign"] },
    { label: "Lead Assignment", href: "/leads/assignment", icon: "Shuffle", any: ["leads.assign"] },
  ] },
  { title: "Sales Activities", items: [
    { label: "Calling Dashboard", href: "/calls", icon: "PhoneCall", any: LEADS },
    { label: "Call History", href: "/calls/history", icon: "History", any: LEADS },
    { label: "Follow-up Management", href: "/follow-ups", icon: "CalendarClock", any: LEADS },
    { label: "Qualified Leads", href: "/qualified", icon: "BadgeCheck", any: LEADS },
    { label: "Meetings", href: "/meetings", icon: "Handshake", any: LEADS },
    { label: "Sales & Revenue", href: "/sales", icon: "Banknote", any: ["sales.manage", "sales.create"] },
  ] },
  { title: "Employees", items: [
    { label: "Employee List", href: "/employees", icon: "IdCard", any: ["employees.view"] },
    { label: "Add Employee", href: "/employees/new", icon: "UserRoundPlus", any: ["employees.manage"] },
    { label: "Attendance", href: "/attendance", icon: "Fingerprint" },
    { label: "Leave Management", href: "/leave", icon: "Plane" },
    { label: "Employee Performance", href: "/performance", icon: "Trophy", any: ["performance.view"] },
  ] },
  { title: "Reports", items: [
    { label: "Lead Report", href: "/reports/leads", icon: "FileBarChart", any: ["reports.view"] },
    { label: "Assign Lead Report", href: "/reports/assignments", icon: "FileStack", any: ["reports.view"] },
    { label: "Lead & Call Activity", href: "/reports/lead-call-activity", icon: "Activity", any: ["reports.view"] },
    { label: "Missing Follow-up", href: "/reports/missing-follow-up", icon: "CalendarX", any: ["reports.view"] },
    { label: "Missing Meeting", href: "/reports/missing-meeting", icon: "CalendarOff", any: ["reports.view"] },
    { label: "Unclosed Meeting", href: "/reports/unclosed-meeting", icon: "CircleDashed", any: ["reports.view"] },
    { label: "Employee Performance", href: "/reports/employee-performance", icon: "BarChart3", any: ["reports.view"] },
    { label: "Lead Conversion", href: "/reports/conversion", icon: "Filter", any: ["reports.view"] },
    { label: "Attendance Report", href: "/reports/attendance", icon: "ClipboardCheck", any: ["reports.view", "attendance.manage"] },
    { label: "Sales Report", href: "/reports/sales", icon: "Receipt", any: ["reports.view", "sales.manage"] },
  ] },
  { title: "Administration", items: [
    { label: "Notifications", href: "/notifications", icon: "Bell" },
    { label: "User Management", href: "/admin/users", icon: "UserCog", any: ["users.manage"] },
    { label: "Roles & Permissions", href: "/admin/roles", icon: "ShieldCheck", any: ["roles.manage"] },
    { label: "System Settings", href: "/admin/settings", icon: "Settings", any: ["settings.manage"] },
  ] },
];

export function navFor(perms: string[]): NavSection[] {
  return NAV.map((s) => ({ ...s, items: s.items.filter((i) => !i.any || i.any.some((p) => perms.includes(p))) })).filter((s) => s.items.length);
}
