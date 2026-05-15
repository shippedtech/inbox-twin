/**
 * Tiny CLI for reviewing today's drafts in the terminal.
 * Real version: Next.js panel under /app/review with shadcn + diff view.
 *
 * Run: npm run review
 */
import { fetchSentSince } from "../gmail/inbox.js";
import { generateDraft } from "./generate.js";

const today = new Date(); today.setHours(0, 0, 0, 0);
const sent = await fetchSentSince(today);
console.log(`\n📬 ${sent.length} emails to potentially reply to today.\n`);

// TODO: in the real version, fetch UNREAD INCOMING (not sent),
//       group by thread, generate draft per thread.
// This stub just shows the wiring is sound.
for (const m of sent.slice(0, 3)) {
  console.log(`── thread ${m.threadId} ──`);
  console.log(`  to: ${m.to}`);
  console.log(`  re: ${m.subject}`);
  const draft = await generateDraft({
    incoming: { from: m.to, subject: m.subject, body: m.bodyText.slice(0, 1500) },
  });
  console.log(`\n  draft (${draft.estimatedTokens} tokens, rules: ${draft.citedRules.slice(0, 3).join(", ")}):\n`);
  console.log(draft.body.split("\n").map((l) => "    " + l).join("\n"));
  console.log();
}
