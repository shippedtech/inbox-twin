# Architecture

## Why dreaming, not RAG

The straightforward way to make an AI write like you is RAG: embed every email you've ever sent, retrieve the 5 most similar ones at draft time, ask the model to imitate. This works for a few weeks. Then it falls apart, for two reasons.

1. **No contradiction handling.** Your style 2 years ago is different from now. RAG gives equal weight to old and new evidence.
2. **No abstraction.** RAG hands the model raw examples. It has to re-derive your "rules" every single call. The rules never sharpen.

Dreaming fixes both. Each night the model *summarizes* the day's sent mail into rules (`avoid "reaching out"`, `signs with just "C,"`, `Yuki gets first-name treatment`). Old rules get reinforced or pruned based on whether the day's behavior matched them. The rules become a tight, low-token system prompt that ships with every draft request the next day.

After 14 nights, the style profile is ~50 rules, each with a confidence score. The drafts use the top 30 of them. Token cost per draft: ~600. Token cost per dream cycle: ~3,000. Total for 14 days of personal email volume: under $2.

## What this is *not*

- **Not RAG.** The model never sees raw old emails at draft time.
- **Not fine-tuning.** Costs would be 100× and you'd need 1000+ samples.
- **Not Anthropic's Dreaming.** That feature (Claude Managed Agents, research preview May 06, 2026) implements the same primitive inside the managed agent runtime. This implementation lives outside, on top of the standard Messages API. Functionally close. Operationally simpler. When access to the managed version opens, we'll wire the two side-by-side and benchmark them in Episode 02.

## Failure modes we've already seen

- **Day 1–3:** profile is so sparse the drafts are still generic. Don't ship to clients until day 7+.
- **Reinforcement runaway:** a phrase you use ironically once gets picked up as a rule. Pruning fixes this by day 4 usually.
- **Tone leakage:** if you reply formally to one client and casually to friends, the profile averages it out. Solution: `people_book.md` per-recipient overrides.

## What I'm watching

Daily metrics logged to `.memory/cycles.jsonl`:

- `emailsReviewed` per cycle
- `operations` (size of the diff)
- `summary` (one-liner the model writes about today's pattern)
- profile size growth, confidence distribution
- edit-distance between drafted reply and the user's actual final send

Edit-distance is the one I expect to drop over 14 days. If it doesn't, the experiment failed and Episode 02 documents why.
