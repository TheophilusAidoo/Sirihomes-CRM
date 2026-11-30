export type Opt = { value: string; label: string };
const o = (pairs: [string, string][]): Opt[] => pairs.map(([value, label]) => ({ value, label }));

export const PRIORITIES = o([["low", "Low"], ["medium", "Medium"], ["high", "High"], ["urgent", "Urgent"]]);
export const PRIORITY_COLOR: Record<string, string> = { low: "#64748b", medium: "#0638C9", high: "#f59e0b", urgent: "#dc2626" };
export const TIMELINES = o([["immediately", "Immediately"], ["1_month", "Within 1 Month"], ["3_months", "Within 3 Months"], ["6_months", "Within 6 Months"], ["12_months", "Within 12 Months"], ["exploring", "Just Exploring"]]);
export const PURPOSES = o([["investment", "Investment"], ["personal", "Personal Use"]]);
export const CONTACT_METHODS = o([["phone", "Phone Call"], ["whatsapp", "WhatsApp"], ["email", "Email"], ["sms", "SMS"]]);
export const BEDROOMS = o([["Studio", "Studio"], ["1", "1"], ["2", "2"], ["3", "3"], ["4", "4"], ["5+", "5+"]]);

export const CALL_STATUSES = o([["connected", "Connected"], ["interested", "Interested"], ["not_interested", "Not Interested"], ["call_again", "Call Again"], ["no_answer", "No Answer"], ["busy", "Busy"], ["switched_off", "Switched Off"], ["invalid_number", "Invalid Number"], ["dnd", "DND"]]);
export const CONNECTED_CALL = ["connected", "interested", "not_interested", "call_again", "dnd"];
export const CALL_COLOR: Record<string, string> = { connected: "#0d9488", interested: "#16a34a", not_interested: "#78716c", call_again: "#ea580c", no_answer: "#f59e0b", busy: "#f59e0b", switched_off: "#94a3b8", invalid_number: "#525252", dnd: "#991b1b" };
/** suggested lead status after a call outcome */
export const CALL_TO_LEAD_STATUS: Record<string, string> = { connected: "connected", interested: "interested", not_interested: "not_interested", call_again: "call_again", no_answer: "calling", busy: "calling", switched_off: "calling", invalid_number: "invalid_number", dnd: "dnd" };

export const FOLLOWUP_TYPES = o([["call", "Phone Call"], ["whatsapp", "WhatsApp"], ["email", "Email"], ["sms", "SMS"], ["meeting", "Meeting"], ["site_visit", "Site Visit"], ["other", "Other"]]);
export const FOLLOWUP_STATUSES = o([["pending", "Pending"], ["completed", "Completed"], ["rescheduled", "Rescheduled"], ["missed", "Missed"], ["cancelled", "Cancelled"]]);
export const FOLLOWUP_COLOR: Record<string, string> = { pending: "#f59e0b", completed: "#16a34a", rescheduled: "#0638C9", missed: "#dc2626", cancelled: "#64748b", overdue: "#dc2626" };

export const MEETING_TYPES = o([["physical", "Physical"], ["online", "Online"]]);
export const MEETING_STATUSES = o([["scheduled", "Scheduled"], ["confirmed", "Confirmed"], ["completed", "Completed"], ["rescheduled", "Rescheduled"], ["cancelled", "Cancelled"], ["no_show", "No Show"]]);
export const MEETING_COLOR: Record<string, string> = { scheduled: "#0638C9", confirmed: "#7c3aed", completed: "#16a34a", rescheduled: "#f59e0b", cancelled: "#64748b", no_show: "#dc2626" };
export const OPEN_MEETING = ["scheduled", "confirmed"];

export const EMPLOYEE_STATUSES = o([["active", "Active"], ["inactive", "Inactive"], ["on_leave", "On Leave"], ["suspended", "Suspended"], ["resigned", "Resigned"]]);
export const EMPLOYEE_COLOR: Record<string, string> = { active: "#16a34a", inactive: "#64748b", on_leave: "#f59e0b", suspended: "#dc2626", resigned: "#525252" };
export const GENDERS = o([["male", "Male"], ["female", "Female"], ["other", "Other"]]);

export const ATTENDANCE_STATUSES = o([["present", "Present"], ["late", "Late"], ["absent", "Absent"], ["half_day", "Half Day"], ["on_leave", "On Leave"], ["holiday", "Holiday"]]);
export const ATTENDANCE_COLOR: Record<string, string> = { present: "#16a34a", late: "#f59e0b", absent: "#dc2626", half_day: "#ea580c", on_leave: "#7c3aed", holiday: "#0ea5e9" };
export const LEAVE_TYPES = o([["annual", "Annual"], ["sick", "Sick"], ["casual", "Casual"], ["unpaid", "Unpaid"], ["maternity", "Maternity"], ["paternity", "Paternity"], ["other", "Other"]]);
export const LEAVE_COLOR: Record<string, string> = { pending: "#f59e0b", approved: "#16a34a", rejected: "#dc2626", cancelled: "#64748b" };

export const PAYMENT_STATUSES = o([["pending", "Pending"], ["partial", "Partial"], ["paid", "Paid"], ["refunded", "Refunded"]]);
export const DEAL_STATUSES = o([["pending", "Pending"], ["booked", "Booked"], ["closed", "Closed"], ["cancelled", "Cancelled"]]);
export const DEAL_COLOR: Record<string, string> = { pending: "#f59e0b", booked: "#0638C9", closed: "#16a34a", cancelled: "#dc2626", partial: "#f59e0b", paid: "#16a34a", refunded: "#64748b" };
export const REVENUE_DEAL = ["booked", "closed"];

export const label = (opts: Opt[], v: string | null | undefined) => opts.find((x) => x.value === v)?.label ?? (v ? v.replace(/_/g, " ") : "—");
