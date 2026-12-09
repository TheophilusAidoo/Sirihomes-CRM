import "server-only";
import ExcelJS from "exceljs";
import { PRIORITIES, TIMELINES } from "./constants";
import { normalizePhone } from "./utils";

export type ImportLeadRow = {
  row: number;
  client_name: string;
  phone: string;
  phone_normalized: string;
  email?: string;
  country?: string;
  interested_property?: string;
  property_type?: string;
  budget_min?: number;
  budget_max?: number;
  buying_timeline?: string;
  source?: string;
  status?: string;
  priority: "low" | "medium" | "high" | "urgent";
  assigned_to?: string;
  notes?: string;
  next_follow_up?: string;
};

const ALIASES: Record<string, string[]> = {
  client_name: ["client name", "client", "name", "full name", "customer", "customer name", "lead name"],
  phone: ["phone", "phone number", "mobile", "mobile number", "contact", "contact number", "whatsapp"],
  email: ["email", "email address", "e-mail"],
  country: ["country", "nationality"],
  interested_property: ["property", "interested property", "project", "unit", "property name"],
  property_type: ["type", "property type", "ptype"],
  budget: ["budget", "budget range"],
  budget_min: ["budget min", "min budget", "budget_min"],
  budget_max: ["budget max", "max budget", "budget_max"],
  buying_timeline: ["timeline", "buying timeline", "purchase timeline"],
  source: ["source", "lead source"],
  status: ["status", "lead status"],
  priority: ["priority"],
  assigned_to: ["assigned to", "assigned", "agent", "owner", "sales agent"],
  notes: ["notes", "remarks", "comment", "comments"],
  next_follow_up: ["next follow-up", "next follow up", "follow-up", "follow up", "next_follow_up"],
};

const norm = (s: string) => s.toLowerCase().replace(/[_*]/g, " ").replace(/\s+/g, " ").trim();

function mapHeader(headers: string[]) {
  const map: Record<string, number> = {};
  headers.forEach((h, i) => {
    const n = norm(String(h ?? ""));
    if (!n) return;
    for (const [field, aliases] of Object.entries(ALIASES)) {
      if (aliases.includes(n) && map[field] == null) map[field] = i;
    }
  });
  return map;
}

function cell(v: unknown): string {
  if (v == null) return "";
  if (v instanceof Date) return v.toISOString();
  if (typeof v === "object" && v && "text" in (v as any)) return String((v as any).text ?? "").trim();
  if (typeof v === "object" && v && "result" in (v as any)) return cell((v as any).result);
  return String(v).trim();
}

function parseBudget(raw: string): { min?: number; max?: number } {
  if (!raw) return {};
  const nums = raw.replace(/[^\d.,\-\–—]/g, " ").split(/[\-\–—]+/).map((x) => Number(x.replace(/,/g, "").trim())).filter((n) => Number.isFinite(n) && n >= 0);
  if (!nums.length) return {};
  if (nums.length === 1) return { min: nums[0] };
  return { min: Math.min(nums[0], nums[1]), max: Math.max(nums[0], nums[1]) };
}

function parseTimeline(raw: string) {
  const n = norm(raw);
  if (!n) return undefined;
  const hit = TIMELINES.find((t) => t.value === n || norm(t.label) === n || n.includes(norm(t.label)) || norm(t.label).includes(n));
  return hit?.value;
}

function parsePriority(raw: string): ImportLeadRow["priority"] {
  const n = norm(raw);
  const hit = PRIORITIES.find((p) => p.value === n || norm(p.label) === n);
  return (hit?.value as ImportLeadRow["priority"]) || "medium";
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cur = "", inQ = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i], next = text[i + 1];
    if (inQ) {
      if (ch === '"' && next === '"') { cur += '"'; i++; }
      else if (ch === '"') inQ = false;
      else cur += ch;
    } else if (ch === '"') inQ = true;
    else if (ch === ",") { row.push(cur); cur = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && next === "\n") i++;
      row.push(cur); rows.push(row); row = []; cur = "";
    } else cur += ch;
  }
  if (cur.length || row.length) { row.push(cur); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim()));
}

async function sheetRows(buf: Buffer, name: string): Promise<string[][]> {
  if (name.endsWith(".csv") || name.endsWith(".txt")) return parseCsv(buf.toString("utf8").replace(/^\uFEFF/, ""));
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as any);
  const ws = wb.worksheets[0];
  if (!ws) return [];
  const out: string[][] = [];
  ws.eachRow({ includeEmpty: false }, (row) => {
    const vals = (row.values as any[]).slice(1).map(cell);
    if (vals.some((v) => v)) out.push(vals);
  });
  return out;
}

function findHeader(rows: string[][]) {
  for (let i = 0; i < Math.min(rows.length, 30); i++) {
    const map = mapHeader(rows[i]);
    if (map.client_name != null && map.phone != null) return { index: i, map };
  }
  return null;
}

/** Parse an uploaded .xlsx/.csv into normalized lead rows ready for insert. */
export async function parseLeadImportFile(file: File): Promise<{ rows: ImportLeadRow[]; skippedEmpty: number }> {
  const name = file.name.toLowerCase();
  if (!/\.(xlsx|xls|csv|txt)$/.test(name)) throw new Error("Upload an Excel (.xlsx) or CSV file.");
  if (file.size > 4_000_000) throw new Error("File must be smaller than 4 MB.");
  const buf = Buffer.from(await file.arrayBuffer());
  const matrix = await sheetRows(buf, name);
  const header = findHeader(matrix);
  if (!header) throw new Error('Could not find a header row with "Client Name" and "Phone" columns.');
  const rows: ImportLeadRow[] = [];
  let skippedEmpty = 0;
  for (let i = header.index + 1; i < matrix.length; i++) {
    const r = matrix[i];
    const get = (k: string) => {
      const idx = header.map[k];
      return idx == null ? "" : cell(r[idx]);
    };
    const client_name = get("client_name");
    const phone = get("phone");
    if (!client_name && !phone) { skippedEmpty++; continue; }
    const budget = parseBudget(get("budget"));
    const minOnly = Number(get("budget_min").replace(/,/g, ""));
    const maxOnly = Number(get("budget_max").replace(/,/g, ""));
    rows.push({
      row: i + 1,
      client_name,
      phone,
      phone_normalized: normalizePhone(phone),
      email: get("email") || undefined,
      country: get("country") || undefined,
      interested_property: get("interested_property") || undefined,
      property_type: get("property_type") || undefined,
      budget_min: Number.isFinite(minOnly) && minOnly > 0 ? minOnly : budget.min,
      budget_max: Number.isFinite(maxOnly) && maxOnly > 0 ? maxOnly : budget.max,
      buying_timeline: parseTimeline(get("buying_timeline")),
      source: get("source") || undefined,
      status: get("status") || undefined,
      priority: parsePriority(get("priority")),
      assigned_to: get("assigned_to") || undefined,
      notes: get("notes") || undefined,
      next_follow_up: get("next_follow_up") || undefined,
    });
  }
  return { rows, skippedEmpty };
}
