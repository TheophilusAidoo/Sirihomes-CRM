// Idempotent database setup: schema (tables + scoped views), base data and the first Super Admin.
// Used by `npm run db:setup` and automatically at server start (instrumentation.ts) unless AUTO_SETUP=false.
import mysql from "mysql2/promise";
import bcrypt from "bcryptjs";
import { randomUUID } from "crypto";
import { readFileSync } from "fs";
import path from "path";
import { makeSql, poolOptions } from "./sql";
import { PERMISSIONS, DEFAULT_ROLES } from "./permissions";
import { LEAD_STATUSES, LEAD_SOURCES, PROPERTY_TYPES, DEPARTMENTS, POSITIONS, DEFAULT_SETTINGS } from "./defaults";

export async function runSetup(log: (m: string) => void = console.log) {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is required (mysql://user:password@host:3306/database)");
  const c = await mysql.createConnection({ uri: url, multipleStatements: true });
  try {
    await c.query(readFileSync(path.join(process.cwd(), "db", "schema.sql"), "utf8"));
    const [[v]]: any = await c.query("select version() v");
    log(`✔ schema ready (${v.v})`);
  } finally { await c.end(); }

  const pool = mysql.createPool({ ...poolOptions(url, "+00:00"), connectionLimit: 2 });
  pool.on("connection", (cn: any) => cn.query("SET time_zone = '+00:00'"));
  const sql = makeSql(async () => pool);
  try {
    for (const [key, [module, description]] of Object.entries(PERMISSIONS))
      await sql`insert into permissions (\`key\`, module, description) values (${key}, ${module}, ${description})
        on duplicate key update module = values(module), description = values(description)`;
    for (const r of DEFAULT_ROLES) {
      const [existing] = await sql`select id from roles where \`key\` = ${r.key}`;
      const roleId = existing?.id ?? (await sql`insert into roles (\`key\`, name, description, is_system) values (${r.key}, ${r.name}, ${r.description}, 1)`).insertId;
      // defaults only for new roles (keep admin customisations); super admin always gets everything
      if (!existing || r.key === "super_admin") for (const p of r.permissions) await sql`insert ignore into role_permissions values (${roleId}, ${p})`;
    }
    let i = 0;
    for (const [key, name, color] of LEAD_STATUSES)
      await sql`insert ignore into lead_statuses (\`key\`, name, color, sort_order, is_system) values (${key}, ${name}, ${color}, ${i++ * 10}, 1)`;
    const [{ n: hasSources }] = await sql`select count(*) n from lead_sources`;
    if (!hasSources) for (const n of LEAD_SOURCES) await sql`insert ignore into lead_sources (name) values (${n})`;
    const [{ n: hasTypes }] = await sql`select count(*) n from property_types`;
    if (!hasTypes) for (const n of PROPERTY_TYPES) await sql`insert ignore into property_types (name) values (${n})`;
    const [{ n: hasDepts }] = await sql`select count(*) n from departments`;
    if (!hasDepts) {
      for (const n of DEPARTMENTS) await sql`insert ignore into departments (name) values (${n})`;
      for (const [n, d] of POSITIONS) await sql`insert ignore into job_positions (name, department_id) values (${n}, (select id from departments where name = ${d}))`;
    }
    for (const [k, val] of Object.entries(DEFAULT_SETTINGS)) await sql`insert ignore into system_settings (\`key\`, value) values (${k}, ${sql.json(val)})`;

    const [{ n: users }] = await sql`select count(*) n from users`;
    const email = process.env.SEED_ADMIN_EMAIL, pw = process.env.SEED_ADMIN_PASSWORD;
    if (!users && email && pw) {
      const id = randomUUID();
      await sql`insert into employees (id, employee_code, full_name, email, status, joining_date, department_id, position_id)
        values (${id}, 'EMP-0001', ${process.env.SEED_ADMIN_NAME || "System Administrator"}, ${email}, 'active', current_date,
          (select id from departments where name = 'Administration'), (select id from job_positions where name = 'Administrator'))`;
      await sql`update sequences set value = greatest(value, 1) where name = 'employee_code'`;
      await sql`insert into users (id, employee_id, email, password_hash, role_id)
        values (${randomUUID()}, ${id}, ${email}, ${await bcrypt.hash(pw, 12)}, (select id from roles where \`key\` = 'super_admin'))`;
      log(`✔ super admin created: ${email}`);
    } else if (!users) log("⚠ no users yet — set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD to create the first Super Admin");
    log("✔ base data ready");
  } finally { await pool.end(); }
}
