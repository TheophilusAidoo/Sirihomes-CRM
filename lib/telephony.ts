import "server-only";
import crypto from "crypto";

/**
 * Telephony provider abstraction. Add new providers by implementing `Provider`.
 * Configure with TELEPHONY_PROVIDER=twilio and TWILIO_* env vars.
 */
export type CallRequest = { agentPhone: string; clientPhone: string; callbackUrl: string; ref: string };
type Provider = { name: string; dial(req: CallRequest): Promise<{ providerCallId: string }> };

const twilio: Provider = {
  name: "twilio",
  async dial({ agentPhone, clientPhone, callbackUrl, ref }) {
    const sid = process.env.TWILIO_ACCOUNT_SID!, token = process.env.TWILIO_AUTH_TOKEN!, from = process.env.TWILIO_FROM_NUMBER!;
    // Ring the agent first, then bridge to the client (TwiML <Dial>), recording the call.
    const twiml = `<Response><Dial callerId="${from}" record="record-from-answer">${clientPhone.replace(/[^\d+]/g, "")}</Dial></Response>`;
    const body = new URLSearchParams({ To: agentPhone, From: from, Twiml: twiml, StatusCallback: `${callbackUrl}?ref=${encodeURIComponent(ref)}`, StatusCallbackEvent: "completed" });
    const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Calls.json`, { method: "POST", headers: { Authorization: "Basic " + Buffer.from(`${sid}:${token}`).toString("base64"), "Content-Type": "application/x-www-form-urlencoded" }, body });
    if (!r.ok) throw new Error(`Twilio error ${r.status}: ${await r.text()}`);
    return { providerCallId: (await r.json()).sid };
  },
};

export function provider(): Provider | null {
  const p = process.env.TELEPHONY_PROVIDER;
  if (p === "twilio" && process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM_NUMBER) return twilio;
  return null;
}

/** Signs call references so the public webhook can trust lead/employee ids. */
export const signRef = (data: string) => `${data}.${crypto.createHmac("sha256", process.env.AUTH_SECRET!).update(data).digest("hex").slice(0, 32)}`;
export function verifyRef(ref: string) {
  const i = ref.lastIndexOf(".");
  if (i < 0) return null;
  const data = ref.slice(0, i);
  const exp = signRef(data).slice(i + 1);
  return crypto.timingSafeEqual(Buffer.from(exp), Buffer.from(ref.slice(i + 1).padEnd(exp.length).slice(0, exp.length))) ? data : null;
}
/** Validates Twilio's X-Twilio-Signature header */
export function validTwilioSignature(url: string, params: Record<string, string>, sig: string | null) {
  if (!sig || !process.env.TWILIO_AUTH_TOKEN) return false;
  const data = url + Object.keys(params).sort().map((k) => k + params[k]).join("");
  const exp = crypto.createHmac("sha1", process.env.TWILIO_AUTH_TOKEN).update(data).digest("base64");
  return exp.length === sig.length && crypto.timingSafeEqual(Buffer.from(exp), Buffer.from(sig));
}
