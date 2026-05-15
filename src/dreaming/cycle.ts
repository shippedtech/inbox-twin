/**
 * The nightly Dreaming cycle.
 *
 * 1. Read today's sent emails from Gmail.
 * 2. Load existing style profile + people book from memory.
 * 3. Ask Claude to compute a *diff* — patterns to add, reinforce, prune.
 * 4. Apply the diff. Snapshot for the timelapse.
 *
 * The mechanism is the same primitive Anthropic's "Dreaming" (Claude Managed
 * Agents, research preview) implements internally — replay → distill → prune
 * — just rebuilt on top of the standard Claude API so anyone can run it.
 *
 * Scheduled by `src/dreaming/scheduler.ts` (default: 03:33 every night).
 */
import Anthropic from "@anthropic-ai/sdk";
import { fetchSentSince } from "../gmail/inbox.js";
import { loadProfile, applyDiff, snapshot } from "../memory/store.js";
import { logCycle } from "../lib/log.js";

const MODEL = process.env.ANTHROPIC_MODEL ?? "claude-sonnet-4-6";
const claude = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const DREAM_SYSTEM = `You are a style consolidator running between sessions.

You receive: (a) the user's current STYLE_PROFILE (their voice rules learned so far),
(b) the user's PEOPLE_BOOK (per-correspondent notes), and (c) TODAY_SENT (emails
the user actually sent today, verbatim).

Your job: output a JSON diff against the profile. Operations allowed:
  - "add"        : new rule observed today
  - "reinforce"  : an existing rule confirmed by today's behavior (bump confidence)
  - "weaken"     : an existing rule contradicted today (-confidence; drop at 0)
  - "annotate"   : update a PEOPLE_BOOK entry with new context

Be ruthless about pruning. If the user did the opposite of an old rule today, weaken it.
Do NOT preserve rules that the user has stopped following.

Output strict JSON: { "diff": [...], "summary": "one line for the daily log" }`;

export async function runDreamCycle(opts: { dryRun?: boolean } = {}) {
  const t0 = Date.now();
  const yesterday = new Date(Date.now() - 24 * 3600 * 1000);

  const today = await fetchSentSince(yesterday);
  const profile = await loadProfile();

  // The interesting bit: don't replace, diff.
  const res = await claude.messages.create({
    model: MODEL,
    max_tokens: 4096,
    system: DREAM_SYSTEM,
    messages: [
      {
        role: "user",
        content: JSON.stringify({
          STYLE_PROFILE: profile.style,
          PEOPLE_BOOK: profile.people,
          TODAY_SENT: today.map((m) => ({
            to: m.to,
            subject: m.subject,
            body: m.bodyText.slice(0, 4000),  // hard cap, no full chains
          })),
        }),
      },
    ],
  });

  const text = res.content[0]?.type === "text" ? res.content[0].text : "";
  const { diff, summary } = parseDreamOutput(text);

  if (opts.dryRun) {
    console.log("[dry] would apply", diff.length, "operations:", summary);
    return { diff, summary, applied: false };
  }

  await applyDiff(diff);
  await snapshot();  // for the day-N timelapse in examples/

  await logCycle({
    at: new Date().toISOString(),
    emailsReviewed: today.length,
    operations: diff.length,
    summary,
    durationMs: Date.now() - t0,
  });

  console.log(`✨ dreamt for ${((Date.now() - t0) / 1000).toFixed(1)}s · ${today.length} emails · ${diff.length} ops · ${summary}`);
  return { diff, summary, applied: true };
}

function parseDreamOutput(raw: string): { diff: DiffOp[]; summary: string } {
  // Claude can wrap JSON in ```json fences. Strip them.
  const cleaned = raw.replace(/^```json\s*/m, "").replace(/```\s*$/m, "").trim();
  try {
    const parsed = JSON.parse(cleaned);
    return {
      diff: Array.isArray(parsed.diff) ? parsed.diff : [],
      summary: typeof parsed.summary === "string" ? parsed.summary : "(no summary)",
    };
  } catch (err) {
    console.warn("dream output not valid JSON, skipping diff:", err);
    return { diff: [], summary: "parse error" };
  }
}

export type DiffOp =
  | { op: "add"; kind: "style" | "people"; key: string; value: string; confidence: number }
  | { op: "reinforce"; kind: "style" | "people"; key: string; delta?: number }
  | { op: "weaken"; kind: "style" | "people"; key: string; delta?: number }
  | { op: "annotate"; kind: "people"; key: string; note: string };

// Run directly: `npm run dream`
if (import.meta.url === `file://${process.argv[1]}`) {
  runDreamCycle({ dryRun: process.argv.includes("--dry") })
    .then(() => process.exit(0))
    .catch((e) => { console.error(e); process.exit(1); });
}
