import { NextResponse } from "next/server";
import { getSession, can } from "@/lib/auth";
import { db } from "@/lib/db";
import { provider, signRef } from "@/lib/telephony";
import { logActivity } from "@/lib/activity";

/** Click-to-call. Returns { mode: "tel" } when no provider is configured (client falls back to tel: link). */
export async function POST(req: Request) {
  const me = await getSession();
  if (!me || !can(me, "calls.log")) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { leadId } = await req.json().catch(() => ({}));
  const p = provider();
  if (!p) return NextResponse.json({ mode: "tel" });
  try {
    return await db(me, async (tx) => {
      const [l] = await tx`select id, phone, client_name from leads where id = ${leadId} and deleted_at is null`;
      if (!l) return NextResponse.json({ error: "Lead not found" }, { status: 404 });
      const [e] = await tx`select phone from employees where id = ${me.employeeId}`;
      if (!e?.phone) return NextResponse.json({ mode: "tel", error: "Add your phone number to your employee profile to use click-to-call." });
      const base = process.env.APP_URL ?? new URL(req.url).origin;
      const { providerCallId } = await p.dial({ agentPhone: e.phone, clientPhone: l.phone, callbackUrl: `${base}/api/telephony/webhook`, ref: signRef(`${l.id}:${me.employeeId}`) });
      await logActivity(tx, me, { entity: "call", leadId: l.id, action: "dial", description: `Click-to-call started via ${p.name}`, meta: { providerCallId } });
      return NextResponse.json({ mode: "provider", providerCallId });
    });
  } catch (err) {
    console.error("[telephony]", err);
    return NextResponse.json({ mode: "tel", error: "Telephony provider unavailable" });
  }
}
