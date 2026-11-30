// `npm run db:setup` — schema + base data + first Super Admin (idempotent)
import "./env";
import { runSetup } from "../lib/setup";
runSetup().catch((e) => { console.error("✘", e.sqlMessage ?? e.message); process.exit(1); });
