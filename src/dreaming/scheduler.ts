/**
 * Long-running scheduler: triggers the dreaming cycle at the configured cron.
 * Default: 03:33 every night (when your inbox is quietest).
 *
 * Run with: npm run cron
 * In prod: replace with a systemd timer or Fly.io scheduled machine.
 */
import cron from "node-cron";
import { runDreamCycle } from "./cycle.js";

const schedule = process.env.DREAM_SCHEDULE ?? "33 3 * * *";

console.log(`💤 scheduled dreams · ${schedule} (next: ${new Date(Date.now() + 60_000).toLocaleString()})`);

cron.schedule(schedule, async () => {
  try {
    await runDreamCycle();
  } catch (err) {
    console.error("dream cycle failed:", err);
  }
});

// Run one cycle on startup so you can see it work without waiting until 3 AM.
if (process.argv.includes("--bootstrap-tonight")) {
  void runDreamCycle();
}

// Keep process alive
process.on("SIGTERM", () => process.exit(0));
