import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET() {
  const me = await getSession();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return db(me, async (tx) => {
    const [{ unread }] = await tx`select count(*) unread from notifications where employee_id = ${me.employeeId} and read_at is null`;
    const items = await tx`select id, type, title, body, link, read_at, created_at from notifications where employee_id = ${me.employeeId} order by created_at desc limit 15`;
    return NextResponse.json({ unread, items });
  });
}
export async function POST(req: Request) {
  const me = await getSession();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  await db(me, (tx) => body.all
    ? tx`update notifications set read_at = now() where employee_id = ${me.employeeId} and read_at is null`
    : tx`update notifications set read_at = coalesce(read_at, now()) where id = ${Number(body.id) || 0} and employee_id = ${me.employeeId}`);
  return NextResponse.json({ ok: true });
}
