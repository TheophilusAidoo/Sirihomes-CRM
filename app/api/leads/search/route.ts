import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
export async function GET(req: Request) {
  const me = await getSession();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 60);
  if (q.length < 2) return NextResponse.json([]);
  const digits = q.replace(/\D/g, "");
  const rows = await db(me, (tx) => tx`select id, lead_code, client_name, phone, interested_property, assigned_to from leads where deleted_at is null
    and (client_name like ${"%" + q + "%"} or lead_code like ${"%" + q + "%"} ${digits.length >= 3 ? tx`or phone_normalized like ${"%" + digits + "%"}` : tx``}) order by client_name limit 10`);
  return NextResponse.json(rows);
}
