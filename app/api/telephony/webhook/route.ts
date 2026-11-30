import { NextResponse } from "next/server";
import { dbSystem } from "@/lib/db";
import { validTwilioSignature, verifyRef } from "@/lib/telephony";

/** Twilio status callback → creates a call log automatically (agents can add the outcome afterwards). */
export async function POST(req: Request) {
  const url = new URL(req.url);
  const form = Object.fromEntries((await req.formData()).entries()) as Record<string, string>;
  const publicUrl = (process.env.APP_URL ? process.env.APP_URL + url.pathname : url.origin + url.pathname) + url.search;
  if (!validTwilioSignature(publicUrl, form, req.headers.get("x-twilio-signature"))) return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  const data = verifyRef(url.searchParams.get("ref") ?? "");
  if (!data) return NextResponse.json({ error: "Invalid reference" }, { status: 400 });
  const [leadId, employeeId] = data.split(":");
  const duration = Number(form.CallDuration ?? 0);
  const status = form.CallStatus === "completed" && duration > 0 ? "connected" : form.CallStatus === "busy" ? "busy" : "no_answer";
  await dbSystem(async (tx) => {
    await tx`insert ignore into call_logs (lead_id, employee_id, called_at, duration_seconds, call_status, is_connected, provider, provider_call_id, recording_url, remarks)
      values (${leadId}, ${employeeId}, now() - interval ${duration} second, ${duration}, ${status}, ${status === "connected"}, 'twilio', ${form.CallSid ?? null}, ${form.RecordingUrl ?? null}, 'Logged automatically by telephony')`;
    await tx`update leads set last_contact_at = now() where id = ${leadId}`;
  });
  return new NextResponse("<Response/>", { headers: { "Content-Type": "text/xml" } });
}
