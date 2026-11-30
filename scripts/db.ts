// Script-side connection (no time-zone dependency for setup/seed: UTC session)
import "./env";
import mysql from "mysql2/promise";
import { makeSql, poolOptions } from "../lib/sql";
export function scriptSql(offset = "+00:00") {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is required");
  const pool = mysql.createPool(poolOptions(url, offset));
  pool.on("connection", (c: any) => {
    c.query(`SET time_zone = '${offset}'`);
    c.query("REPLACE INTO app_session (conn_id, emp, scope) VALUES (CONNECTION_ID(), NULL, 'all')"); // scripts see everything
  });
  const sql = makeSql(async () => pool);
  return Object.assign(sql, { end: () => pool.end() });
}
