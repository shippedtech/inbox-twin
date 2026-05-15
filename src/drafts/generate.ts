/**
 * Draft generation — Claude + the consolidated style profile.
 *
 * This is the part that *uses* what dreaming distilled. Pure inference,
 * no LLM-side memory. The "memory" is the system prompt we hand-curate.
 */
import Anthropic from "@anthropic-ai/sdk";
import { loadProfile } from "../memory/store.js";
import type { SentEmail } from "../gmail/inbox.js";

const MODEL = process.env.ANTHROPIC_MODEL ?? "claude-sonnet-4-6";
const claude = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

export interface DraftRequest {
  incoming: { from: string; subject: string; body: string };
  /** Last N messages in the thread (oldest first). */
  threadContext?: SentEmail[];
}

export interface DraftResult {
  body: string;
  /** Which style rules influenced this draft, for the review UI. */
  citedRules: string[];
  estimatedTokens: number;
}

export async function generateDraft(req: DraftRequest): Promise<DraftResult> {
  const profile = await loadProfile();
  const personNote = profile.people[normalizeEmail(req.incoming.from)];

  const styleRules = Object.values(profile.style)
    .filter((r) => r.confidence > 0.35)
    .sort((a, b) => b.confidence - a.confidence);

  const system = [
    "You draft email replies that sound exactly like the user.",
    "",
    "USER STYLE PROFILE (rules learned from their own sent mail, by confidence):",
    ...styleRules.map((r) => `  · [${r.confidence.toFixed(2)}] ${r.key}: ${r.value}`),
    "",
    personNote ? `RECIPIENT NOTES for ${personNote.email}:\n${personNote.notes.map((n) => `  · ${n}`).join("\n")}` : "",
    "",
    "Output ONLY the email body. No subject line, no preamble. Match the tone implied above.",
    "If unsure between two styles, prefer the one with higher confidence.",
  ].filter(Boolean).join("\n");

  const userContent = [
    req.threadContext?.length
      ? `THREAD HISTORY (most recent last):\n${req.threadContext.map((m) => `--- from: ${m.from}\n${m.bodyText}`).join("\n\n")}\n\n`
      : "",
    `INCOMING (reply to this):\nfrom: ${req.incoming.from}\nsubject: ${req.incoming.subject}\n\n${req.incoming.body}`,
  ].join("");

  const res = await claude.messages.create({
    model: MODEL,
    max_tokens: 1024,
    system,
    messages: [{ role: "user", content: userContent }],
  });

  const text = res.content[0]?.type === "text" ? res.content[0].text : "";

  return {
    body: text.trim(),
    citedRules: styleRules.slice(0, 5).map((r) => r.key),
    estimatedTokens: res.usage.input_tokens + res.usage.output_tokens,
  };
}

function normalizeEmail(s: string): string {
  const m = s.match(/<([^>]+)>/);
  return (m ? m[1] : s).trim().toLowerCase();
}
