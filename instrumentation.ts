// Runs once when the server starts: prepares the database automatically so a fresh
// Hostinger / cPanel deployment works without terminal access. Disable with AUTO_SETUP=false.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    if (process.env.AUTO_SETUP === "false" || !process.env.DATABASE_URL) return;
    const { runSetup } = await import("./lib/setup");
    await runSetup((m) => console.log("[setup]", m)).catch((e) => console.error("[setup] failed:", e?.sqlMessage ?? e?.message));
  }
}
