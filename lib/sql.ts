/**
 * Small tagged-template SQL layer over mysql2.
 *   sql`select * from t where id = ${id}`         -> parameterised query (await it)
 *   sql`... ${sql`and x = ${y}`}`                 -> composable fragments (only run when awaited)
 *   sql`... in ${sql(list)}`                      -> (?, ?, ?)
 *   sql`insert into t ${sql(obj | obj[])}`        -> (cols) values (...)
 *   sql`update t set ${sql(obj)}`                 -> `a` = ?, `b` = ?
 *   sql("table")                                  -> `table` identifier
 *   sql.unsafe("trusted text"), sql.json(value), sql.begin(async tx => ...)
 * Values are always sent as parameters (mysql2 escaping) — never concatenated.
 */
import type { Pool, PoolConnection } from "mysql2/promise";

class Raw { constructor(public text: string) {} }
class Json { constructor(public v: unknown) {} }
class Helper { constructor(public v: unknown) {} }

export type Rows<T = any> = T[] & { affectedRows?: number; insertId?: number };
type Exec = (text: string, values: unknown[]) => Promise<Rows>;

export class Query implements Promise<Rows> {
  readonly [Symbol.toStringTag] = "Promise";
  constructor(private exec: Exec, private strings: readonly string[], private vals: unknown[]) {}
  compile(): { text: string; values: unknown[] } {
    let text = "";
    const values: unknown[] = [];
    this.strings.forEach((s, i) => {
      text += s;
      if (i >= this.vals.length) return;
      const v = this.vals[i];
      if (v instanceof Query) { const c = v.compile(); text += c.text; values.push(...c.values); }
      else if (v instanceof Raw) text += v.text;
      else if (v instanceof Json) { text += "?"; values.push(JSON.stringify(v.v ?? null)); }
      else if (v instanceof Helper) {
        const h = v.v;
        if (typeof h === "string") text += h.split(".").map((p) => "`" + p.replace(/`/g, "") + "`").join(".");
        else if (Array.isArray(h) && (h.length === 0 || typeof h[0] !== "object" || h[0] === null || h[0] instanceof Date)) {
          if (!h.length) text += "(NULL)";
          else { text += "(" + h.map(() => "?").join(", ") + ")"; values.push(...h.map(norm)); }
        } else {
          const rows = (Array.isArray(h) ? h : [h]) as Record<string, unknown>[];
          const cols = Object.keys(rows[0]);
          if (/\bset\s*$/i.test(text)) {
            text += cols.map((c) => "`" + c + "` = ?").join(", ");
            values.push(...cols.map((c) => norm(rows[0][c])));
          } else {
            text += "(" + cols.map((c) => "`" + c + "`").join(", ") + ") values " + rows.map(() => "(" + cols.map(() => "?").join(", ") + ")").join(", ");
            for (const r of rows) values.push(...cols.map((c) => norm(r[c])));
          }
        }
      } else if (Array.isArray(v)) throw new Error("Pass arrays with sql(list) so they expand to (?, ?)");
      else { text += "?"; values.push(norm(v)); }
    });
    return { text, values };
  }
  then<A = Rows, B = never>(ok?: ((v: Rows) => A | PromiseLike<A>) | null, err?: ((e: any) => B | PromiseLike<B>) | null): Promise<A | B> {
    const { text, values } = this.compile();
    return this.exec(text, values).then(ok, err);
  }
  catch<B = never>(err?: ((e: any) => B | PromiseLike<B>) | null): Promise<Rows | B> { return this.then(undefined, err); }
  finally(fn?: (() => void) | null): Promise<Rows> { return this.then((v) => { fn?.(); return v; }, (e) => { fn?.(); throw e; }); }
}
function norm(v: unknown) {
  if (v === undefined) return null;
  if (v instanceof Json) return JSON.stringify(v.v ?? null);
  if (v !== null && typeof v === "object" && !(v instanceof Date) && !Buffer.isBuffer(v)) return JSON.stringify(v);
  return v;
}

export interface Sql {
  (strings: TemplateStringsArray, ...vals: unknown[]): Query;
  (helper: unknown): Helper;
  unsafe(text: string): Raw;
  json(v: unknown): Json;
  begin<T>(fn: (tx: Sql) => Promise<T>): Promise<T>;
}
export type Tx = Sql;

function wrap(res: any): Rows {
  if (Array.isArray(res)) return res as Rows;
  const out: Rows = [] as unknown as Rows;
  out.affectedRows = res?.affectedRows; out.insertId = res?.insertId;
  return out;
}

export function makeSql(getPool: () => Promise<Pool>, conn?: PoolConnection, onBegin?: (c: PoolConnection) => Promise<void>, onEnd?: (c: PoolConnection) => Promise<void>): Sql {
  const exec: Exec = async (text, values) => {
    const target = conn ?? (await getPool());
    try {
      const [res] = await target.query({ sql: text, values });
      return wrap(res);
    } catch (e: any) {
      if (process.env.SQL_DEBUG) console.error("[sql]", e.message, "\n", text);
      throw e;
    }
  };
  const fn = ((a: any, ...rest: unknown[]) => (Array.isArray(a) && "raw" in a ? new Query(exec, a as TemplateStringsArray, rest) : new Helper(a))) as Sql;
  fn.unsafe = (t) => new Raw(t);
  fn.json = (v) => new Json(v);
  fn.begin = async (body) => {
    if (conn) return body(fn); // already in a transaction
    const c = await (await getPool()).getConnection();
    try {
      await c.beginTransaction();
      const tx = makeSql(getPool, c);
      if (onBegin) await onBegin(c);
      const out = await body(tx);
      await c.commit();
      return out;
    } catch (e) {
      await c.rollback().catch(() => {});
      throw e;
    } finally {
      if (onEnd) await onEnd(c).catch(() => {});
      c.release();
    }
  };
  return fn;
}

/** "+04:00" style UTC offset of an IANA time zone right now */
export function tzOffset(tz: string) {
  try {
    const p = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "longOffset" }).formatToParts(new Date()).find((x) => x.type === "timeZoneName")?.value ?? "GMT";
    const m = p.match(/GMT([+-]\d{2}):?(\d{2})?/);
    return m ? `${m[1]}:${m[2] ?? "00"}` : "+00:00";
  } catch { return "+00:00"; }
}

const JSON_COLS = new Set(["value", "custom_data", "meta", "options", "perms"]);
/** mysql2 pool options shared by the app and scripts */
export function poolOptions(uri: string, offset: string) {
  return {
    uri, timezone: offset, dateStrings: ["DATE"] as ["DATE"], decimalNumbers: true, supportBigNumbers: true, charset: "utf8mb4",
    connectionLimit: Number(process.env.DB_POOL_SIZE ?? 10), multipleStatements: false,
    typeCast(field: any, next: () => any) {
      // TINYINT(1) and 0/1 boolean expressions -> JS booleans
      if ((field.type === "TINY" || field.type === "LONGLONG" || field.type === "LONG") && field.length === 1) {
        const s = field.string(); return s === null ? null : s === "1";
      }
      if (field.type === "JSON" || (JSON_COLS.has(field.name) && (field.type === "BLOB" || field.type === "VAR_STRING" || field.type === "STRING"))) {
        const s = field.string("utf8"); if (s == null) return null;
        try { return JSON.parse(s); } catch { return s; }
      }
      return next();
    },
  };
}
