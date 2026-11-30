// OPTIONAL demo data for testing/training. Never run in production.
import { scriptSql } from "./db";
import { randomUUID } from "crypto";
import bcrypt from "bcryptjs";

let s = 42;
const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = <T,>(a: T[]): T => a[Math.floor(rnd() * a.length)];
const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
const DAY = 86400000;

const FIRST = ["Ahmed","Fatima","Omar","Layla","James","Olivia","Raj","Priya","Ivan","Elena","Chen","Mei","Hassan","Noor","Lucas","Sofia","Daniel","Aisha","Yusuf","Hana","Arjun","Zara","Michael","Emma","Khalid","Mariam","Pierre","Chloe","Ali","Sara"];
const LAST = ["Al Mansoori","Khan","Smith","Patel","Petrov","Wang","Haddad","Rossi","Müller","Kapoor","Johnson","Al Falasi","Dubois","Ivanova","Nakamura","Rahman","Garcia","O'Brien","Sharma","Al Zaabi"];
const COUNTRIES: [string, string, string][] = [["United Arab Emirates","Emirati","+971 5"],["India","Indian","+91 9"],["United Kingdom","British","+44 7"],["Russia","Russian","+7 9"],["China","Chinese","+86 13"],["Saudi Arabia","Saudi","+966 5"],["Germany","German","+49 15"],["France","French","+33 6"],["Pakistan","Pakistani","+92 3"],["Italy","Italian","+39 3"]];
const PROJECTS = ["Palm Royale Residences","Marina Crest Tower","Emirates Hills Estate","Downtown Skyline","Bluewaters Bay","Creek Harbour Vista","Jumeirah Golf Villas","Business Bay Heights","Dubai Hills Grove","Saadiyat Pearl"];
const LOCS = ["Palm Jumeirah","Dubai Marina","Downtown Dubai","Business Bay","Dubai Hills","Emirates Hills","JVC","Creek Harbour","Saadiyat Island","Bluewaters"];

async function main() {
  const sql = scriptSql();
  const [{ n }] = await sql`select count(*) n from t_leads`;
  if (n > 0) { console.log("Leads already exist — demo seed skipped."); return sql.end(); }
  const role = Object.fromEntries((await sql`select \`key\`, id from roles`).map((r) => [r.key, r.id]));
  const dept = Object.fromEntries((await sql`select name, id from departments`).map((r) => [r.name, r.id]));
  const pos = Object.fromEntries((await sql`select name, id from job_positions`).map((r) => [r.name, r.id]));
  const st = Object.fromEntries((await sql`select \`key\`, id from lead_statuses`).map((r) => [r.key, r.id]));
  const sources = (await sql`select id from lead_sources`).map((r) => r.id);
  const ptypes = (await sql`select id from property_types`).map((r) => r.id);
  const hash = await bcrypt.hash("Demo@12345", 10);
  let code = 2;
  const mk = async (name: string, email: string, roleKey: string, d: string, p: string, manager: string | null, gender: string) => {
    const id = randomUUID();
    await sql`insert into employees (id, employee_code, full_name, email, phone, gender, nationality, department_id, position_id, manager_id, joining_date, status)
      values (${id}, ${"EMP-" + String(code++).padStart(4, "0")}, ${name}, ${email}, ${"+971 50 " + int(100, 999) + " " + int(1000, 9999)}, ${gender}, ${pick(COUNTRIES)[1]},
        ${dept[d]}, ${pos[p]}, ${manager}, ${new Date(Date.now() - int(200, 900) * DAY).toISOString().slice(0, 10)}, 'active')`;
    await sql`insert into users (id, employee_id, email, password_hash, role_id) values (${randomUUID()}, ${id}, ${email}, ${hash}, ${role[roleKey]})`;
    return id;
  };
  await mk("Sarah Whitfield", "admin.demo@topluxuryproperty.com", "admin", "Administration", "Administrator", null, "female");
  await mk("Huda Al Suwaidi", "hr.demo@topluxuryproperty.com", "hr_manager", "Human Resources", "HR Manager", null, "female");
  const m1 = await mk("Marcus Bennett", "manager1.demo@topluxuryproperty.com", "sales_manager", "Sales", "Sales Manager", null, "male");
  const m2 = await mk("Reem Haddad", "manager2.demo@topluxuryproperty.com", "sales_manager", "Sales", "Sales Manager", null, "female");
  const agentNames: [string, string][] = [["Arjun Mehta","male"],["Natalia Volkova","female"],["Youssef Karim","male"],["Grace Liu","female"],["Tom Harrington","male"],["Amira Saleh","female"],["Diego Moreno","male"],["Leena Thomas","female"]];
  const agents: string[] = [];
  for (const [i, [nm, g]] of agentNames.entries())
    agents.push(await mk(nm, `agent${i + 1}.demo@topluxuryproperty.com`, "sales_agent", "Sales", i % 3 === 0 ? "Senior Sales Agent" : "Sales Agent", i < 4 ? m1 : m2, g));
  const skill = agents.map(() => 0.6 + rnd() * 0.8);

  const now = Date.now();
  const flow = ["fresh","new","calling","call_again","connected","interested","not_interested","qualified","meeting_scheduled","meeting_completed","negotiation","won","lost","invalid_number","dnd"];
  const weights = [6,6,8,6,6,10,10,9,6,5,4,8,7,3,2];
  const wsum = weights.reduce((a, b) => a + b, 0);
  const wpick = () => { let r = rnd() * wsum; for (let i = 0; i < flow.length; i++) { r -= weights[i]; if (r < 0) return flow[i]; } return "new"; };
  const rank: Record<string, number> = { fresh:0,new:0,invalid_number:1,dnd:1,calling:1,call_again:1,not_interested:2,connected:2,interested:2,lost:3,qualified:3,meeting_scheduled:4,meeting_completed:5,negotiation:5,won:6 };

  const leads: any[] = [], calls: any[] = [], fus: any[] = [], meets: any[] = [], sales: any[] = [], assigns: any[] = [], rems: any[] = [];
  const usedPhones = new Set<string>();
  for (let i = 0; i < 520; i++) {
    const age = Math.floor(Math.pow(rnd(), 1.3) * 170);
    const created = new Date(now - age * DAY - int(0, 10) * 3600000);
    let status = wpick();
    if (age < 2 && rnd() < 0.6) status = pick(["fresh", "new"]);
    const ai = rnd() < 0.08 && rank[status] === 0 ? -1 : int(0, agents.length - 1);
    const agent = ai >= 0 ? agents[ai] : null;
    if (agent && rank[status] >= 3 && rnd() > skill[ai] * 0.9) status = pick(["not_interested", "call_again", "interested"]);
    const [country, nat, pre] = pick(COUNTRIES);
    let phone = ""; do { phone = `${pre}${int(1000000, 9999999)}`; } while (usedPhones.has(phone.replace(/\D/g, "")));
    usedPhones.add(phone.replace(/\D/g, ""));
    const name = `${pick(FIRST)} ${pick(LAST)}`;
    const bmin = pick([1, 1.5, 2, 3, 5, 8, 12, 20]) * 1_000_000;
    const id = crypto.randomUUID();
    const r = rank[status];
    const lead: any = {
      id, lead_code: `TLP-${1001 + i}`, client_name: name, country, phone, phone_normalized: phone.replace(/\D/g, ""), email: name.toLowerCase().replace(/[^a-z]+/g, ".") + int(1, 99) + "@example.com",
      nationality: nat, preferred_contact: pick(["phone", "whatsapp", "email"]), interested_property: pick(PROJECTS), property_type_id: pick(ptypes),
      preferred_location: pick(LOCS), budget_min: bmin, budget_max: bmin * 1.5, bedrooms: pick(["Studio", "1", "2", "3", "4", "5+"]),
      purpose: pick(["investment", "personal"]), buying_timeline: pick(["immediately", "1_month", "3_months", "6_months", "12_months", "exploring"]),
      source_id: pick(sources), status_id: st[status], priority: pick(["low", "medium", "medium", "high", "urgent"]),
      assigned_to: agent, assigned_at: agent ? new Date(created.getTime() + 600000) : null, created_by: agent ?? m1,
      created_at: created, updated_at: created, last_contact_at: null, next_follow_up_at: null, qualified_at: null, qualified_by: null,
      qualification_remarks: null, won_at: null, lost_at: null, notes: null,
    };
    if (agent) assigns.push({ lead_id: id, from_employee: null, to_employee: agent, assigned_by: ai < 4 ? m1 : m2, method: pick(["manual", "round_robin", "bulk"]), created_at: lead.assigned_at });
    const span = Math.max(1, age);
    if (agent && r >= 1) {
      const nCalls = int(1, r >= 3 ? 6 : 3);
      let t = created.getTime() + int(1, 20) * 3600000;
      for (let c = 0; c < nCalls && t < now; c++) {
        const last = c === nCalls - 1;
        let cs = pick(["no_answer", "busy", "connected", "call_again", "switched_off"]);
        if (last) cs = status === "invalid_number" ? "invalid_number" : status === "dnd" ? "dnd" : status === "not_interested" || status === "lost" ? "not_interested" : status === "call_again" || status === "calling" ? pick(["call_again", "no_answer"]) : r >= 2 ? "interested" : "connected";
        const conn = ["connected", "interested", "not_interested", "call_again", "dnd"].includes(cs);
        calls.push({ lead_id: id, employee_id: agent, called_at: new Date(t), duration_seconds: conn ? int(40, 900) : int(0, 30), call_status: cs, is_connected: conn,
          remarks: conn ? pick(["Discussed payment plan", "Client wants floor plans", "Asked for brochure on WhatsApp", "Will discuss with family", "Comparing with other projects", "Interested in sea view units"]) : "No response",
          created_at: new Date(t), updated_at: new Date(t) });
        lead.last_contact_at = new Date(t);
        t += int(4, Math.max(5, span * 24 / nCalls)) * 3600000;
      }
    }
    if (agent && r >= 3) {
      lead.qualified_at = new Date(created.getTime() + Math.min(span, int(1, 10)) * DAY * 0.5);
      lead.qualified_by = agent; lead.qualification_remarks = "Confirmed budget and buying timeline";
    }
    if (agent && r >= 4) {
      const when = status === "meeting_scheduled" ? new Date(now + int(-1, 7) * DAY + int(10, 17) * 3600000 - (now % DAY)) : new Date(created.getTime() + span * DAY * 0.7);
      meets.push({ lead_id: id, employee_id: agent, scheduled_at: when, location: pick(["Sales Gallery, Downtown", "Site visit — " + lead.interested_property, "Client office", "Zoom"]),
        meeting_type: rnd() < 0.3 ? "online" : "physical", status: status === "meeting_scheduled" ? (when.getTime() < now && rnd() < 0.5 ? "scheduled" : pick(["scheduled", "confirmed"])) : "completed",
        remarks: "Present " + lead.interested_property, completed_at: status === "meeting_scheduled" ? null : when, created_by: agent, created_at: new Date(when.getTime() - 3 * DAY), updated_at: when });
      if (rnd() < 0.15) meets.push({ lead_id: id, employee_id: agent, scheduled_at: new Date(when.getTime() - 2 * DAY), location: "Sales Gallery", meeting_type: "physical",
        status: pick(["cancelled", "no_show", "rescheduled"]), remarks: "", completed_at: null, created_by: agent, created_at: new Date(when.getTime() - 5 * DAY), updated_at: when });
    }
    if (agent && r >= 1 && !["won", "lost", "not_interested", "invalid_number", "dnd"].includes(status)) {
      // history of completed follow-ups + one open follow-up (some overdue)
      for (let f = 0; f < int(0, 2); f++) {
        const d = new Date(created.getTime() + rnd() * span * DAY);
        if (d.getTime() < now) fus.push({ lead_id: id, employee_id: agent, due_at: d, follow_up_type: pick(["call", "whatsapp", "email"]), status: rnd() < 0.85 ? "completed" : "missed",
          remarks: "Check decision", outcome: "Spoke with client", completed_at: d, created_by: agent, created_at: new Date(d.getTime() - DAY), updated_at: d });
      }
      if (rnd() < 0.85) {
        const off = rnd() < 0.25 ? -int(1, 72) : rnd() < 0.3 ? int(1, 10) : int(12, 240);
        const d = new Date(now + off * 3600000);
        fus.push({ lead_id: id, employee_id: agent, due_at: d, follow_up_type: pick(["call", "whatsapp", "email", "site_visit"]), status: "pending",
          remarks: pick(["Send updated price list", "Confirm site visit", "Discuss payment plan", "Call back after family discussion"]), outcome: null, completed_at: null, created_by: agent, created_at: new Date(now - int(1, 72) * 3600000), updated_at: new Date() });
        lead.next_follow_up_at = d;
      }
    }
    if (agent && status === "won") {
      const dealDate = new Date(Math.min(now - 3600000, created.getTime() + int(7, 45) * DAY));
      const value = Math.round(bmin * (1 + rnd() * 0.4) / 1000) * 1000;
      const amount = Math.round(value * (0.95 + rnd() * 0.05) / 1000) * 1000;
      lead.won_at = dealDate;
      sales.push({ lead_id: id, employee_id: agent, property_name: lead.interested_property + " — Unit " + int(101, 4505), property_value: value, deal_amount: amount,
        commission: Math.round(amount * 0.02), deal_date: dealDate.toISOString().slice(0, 10), payment_status: pick(["paid", "partial", "pending"]),
        deal_status: pick(["booked", "closed", "closed"]), created_by: agent, created_at: dealDate, updated_at: dealDate });
    }
    if (status === "lost") lead.lost_at = lead.last_contact_at ?? created;
    if (agent && rnd() < 0.4) rems.push({ lead_id: id, employee_id: agent, body: pick(["Prefers communication on WhatsApp after 6pm", "Looking for ready-to-move units only", "Wants a high floor with sea view", "Cash buyer", "Needs mortgage pre-approval"]), created_at: created, updated_at: created });
    leads.push(lead);
  }
  const chunk = async (table: string, rows: any[]) => { for (let i = 0; i < rows.length; i += 200) await sql`insert into ${sql(table)} ${sql(rows.slice(i, i + 200))}`; };
  await chunk("t_leads", leads); await chunk("t_lead_assignments", assigns); await chunk("t_call_logs", calls); await chunk("t_follow_ups", fus);
  await chunk("t_meetings", meets); await chunk("t_sales", sales); await chunk("t_remarks", rems);
  await sql`update sequences set value = ${1000 + leads.length} where name = 'lead_code'`;
  await sql`update sequences set value = ${code - 1} where name = 'employee_code'`;
  await sql`insert into activity_logs (actor_id, entity, entity_id, lead_id, action, description, created_at)
    select created_by, 'lead', id, id, 'created', 'Lead created', created_at from t_leads`;

  // attendance for past 45 days (Mon–Fri), Asia/Dubai working hours 09:00–18:00
  const emps = (await sql`select id from employees where deleted_at is null`).map((r: any) => r.id);
  const att: any[] = [];
  for (let d = 45; d >= 1; d--) {
    const day = new Date(now - d * DAY); const dow = day.getUTCDay();
    if (dow === 0 || dow === 6) continue;
    const date = day.toISOString().slice(0, 10);
    for (const e of emps) {
      const r = rnd(); if (r < 0.05) continue; // absent
      const lateMin = r < 0.18 ? int(16, 75) : int(-20, 10);
      const inAt = new Date(`${date}T05:00:00Z`).getTime() + lateMin * 60000; // 09:00 Dubai = 05:00Z
      const half = r > 0.97;
      const outAt = inAt + (half ? int(180, 230) : int(480, 560)) * 60000;
      const worked = Math.round((outAt - inAt) / 60000);
      att.push({ employee_id: e, work_date: date, check_in_at: new Date(inAt), check_out_at: new Date(outAt), worked_minutes: worked,
        status: half ? "half_day" : lateMin > 15 ? "late" : "present", is_late: lateMin > 15, is_early_departure: new Date(outAt).getUTCHours() < 14 });
    }
  }
  await chunk("attendance", att);
  await sql`insert into leave_requests (employee_id, leave_type, start_date, end_date, reason, status)
    values (${agents[5]}, 'annual', current_date + interval 3 day, current_date + interval 7 day, 'Family vacation', 'pending'),
           (${agents[2]}, 'sick', current_date - interval 10 day, current_date - interval 9 day, 'Flu', 'approved')`;
  console.log(`✔ demo data: ${leads.length} leads, ${calls.length} calls, ${fus.length} follow-ups, ${meets.length} meetings, ${sales.length} sales, ${att.length} attendance rows`);
  console.log("  demo logins (password Demo@12345): admin.demo@, manager1.demo@, agent1.demo@, hr.demo@ …topluxuryproperty.com");
  await sql.end();
}
main().catch((e) => { console.error(e); process.exit(1); });
