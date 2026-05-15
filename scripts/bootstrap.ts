/**
 * Cold start: index the last N days of sent mail so the first dream cycle
 * has substance. Without this the agent has nothing to consolidate.
 *
 * Run once after `npm run auth`. Idempotent.
 */
import { fetchSentSince } from "../src/gmail/inbox.js";
import { runDreamCycle } from "../src/dreaming/cycle.js";

const days = Number(process.env.BOOTSTRAP_DAYS ?? 30);
const since = new Date(Date.now() - days * 24 * 3600 * 1000);

console.log(`📬 fetching sent mail since ${since.toISOString().slice(0, 10)} …`);
const all = await fetchSentSince(since);
console.log(`   found ${all.length} sent emails`);

console.log("\n💤 running first dream cycle on the bootstrap window …");
await runDreamCycle();
console.log("\n✓ bootstrap done. From now on the nightly cron (03:33) handles it.");
