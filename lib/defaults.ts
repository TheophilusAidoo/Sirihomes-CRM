export const LEAD_STATUSES: [key: string, name: string, color: string][] = [
  ["fresh", "Fresh", "#0ea5e9"],
  ["new", "New", "#0638C9"],
  ["qualified", "Qualified", "#7c3aed"],
  ["interested", "Interested", "#16a34a"],
  ["not_interested", "Not Interested", "#78716c"],
  ["calling", "Calling", "#f59e0b"],
  ["call_again", "Call Again", "#ea580c"],
  ["connected", "Connected", "#0d9488"],
  ["meeting_scheduled", "Meeting Scheduled", "#4f46e5"],
  ["meeting_completed", "Meeting Completed", "#9333ea"],
  ["negotiation", "Negotiation", "#db2777"],
  ["won", "Won", "#15803d"],
  ["lost", "Lost", "#dc2626"],
  ["invalid_number", "Invalid Number", "#525252"],
  ["dnd", "Do Not Disturb (DND)", "#991b1b"],
];
export const LEAD_SOURCES = ["Website", "Facebook Ads", "Instagram", "Google Ads", "Property Finder", "Bayut", "Referral", "Walk-in", "Exhibition", "Cold Call", "WhatsApp"];
export const PROPERTY_TYPES = ["Apartment", "Villa", "Townhouse", "Penthouse", "Commercial"];
export const DEPARTMENTS = ["Sales", "Management", "Human Resources", "Marketing", "Administration"];
export const POSITIONS: [string, string][] = [
  ["Sales Agent", "Sales"], ["Senior Sales Agent", "Sales"], ["Sales Manager", "Sales"], ["HR Manager", "Human Resources"],
  ["Administrator", "Administration"], ["Marketing Executive", "Marketing"], ["Director", "Management"],
];
export const DEFAULT_SETTINGS: Record<string, unknown> = {
  company: {
    name: "SIRIHOMES", product: "SIRIHOMES CRM", email: "info@topluxuryproperty.com", phone: "",
    address: "", website: "", logo_url: "", logo_only: false, currency: "AED",
  },
  preferences: { timezone: "Asia/Dubai", page_size: 20, default_country: "United Arab Emirates" },
  attendance: { work_start: "09:00", work_end: "18:00", grace_minutes: 15, half_day_hours: 4, weekend_days: [0, 6] },
  notifications: { assignment: true, followup_due: true, followup_overdue: true, meeting_reminder_minutes: 60, missed_after_hours: 24 },
  assignment: { auto_assign_new: false, method: "round_robin", rr_pointer: null },
};
