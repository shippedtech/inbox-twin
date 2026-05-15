# Inbox Twin

> An AI that learns to type like you — overnight.
> Inspired by [Anthropic's Dreaming](https://claude.com/blog/new-in-claude-managed-agents) (research preview). Built on the standard Claude API so anyone can run it today.

**Status:** 🧪 experiment running. Day 0 → Day 14. Episode 02 ships in 14 days with real results.

[![ship](https://img.shields.io/badge/shipped-tech-c5f25c?style=flat-square)](https://youtube.com/@shipped-tech)
[![license](https://img.shields.io/badge/MIT-license-fdf4e6?style=flat-square)](LICENSE)

---

## What this is

Most AI email drafters are useless. They write `"Hi there! Thanks so much for reaching out — looking forward to hearing back!"` and stop there. Generic. Tone-deaf. After two weeks your inbox would file for divorce.

Inbox Twin is a small experiment in **memory consolidation between sessions**, applied to your sent-mail history:

- Every night at 03:33, a cron job reads everything you sent that day.
- It distills your **voice** — tone, sign-offs, who you call by first name, which corporate phrases you would never use.
- Patterns reinforce. Noise gets pruned. The next day, drafts get slightly sharper.
- Repeat for 14 nights. Hypothesis: by day 14, drafts come back sounding like *you*, not the AI.

The mechanism — replay, distill, prune — is the same primitive Anthropic shipped as "Dreaming" on May 06, 2026. That version is in research preview, behind a waitlist I'm not on, so I built a smaller version on top of the standard Claude API that anyone can run today.

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                                                                 │
│   gmail/  ─ Gmail OAuth · read SENT past N days                │
│      │                                                          │
│      ▼                                                          │
│   memory/ ─ vector store (pgvector) + style_profile.md         │
│      │                                                          │
│      ▼ ─────── nightly cron 03:33 ───────                      │
│   dreaming/ ─ replay → distill patterns → prune                │
│      │           ↳ updates style_profile.md                    │
│      │           ↳ updates people_book.md                      │
│      ▼                                                          │
│   drafts/ ─ Claude Sonnet 4.6 + style_profile → reply drafts   │
│      │                                                          │
│      ▼                                                          │
│   UI/ ────── you approve / edit / discard                      │
│      │                                                          │
│      └─── feedback loop back into dreaming                     │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

## Stack

- **Runtime:** Node.js 22, TypeScript
- **LLM:** [`@anthropic-ai/sdk`](https://github.com/anthropics/anthropic-sdk-typescript), `claude-sonnet-4-6`
- **Email:** [`googleapis`](https://github.com/googleapis/google-api-nodejs-client) (Gmail OAuth + Drafts API)
- **Memory:** Postgres + pgvector via [Drizzle](https://orm.drizzle.team/)
- **Cron:** [`node-cron`](https://github.com/node-cron/node-cron) (move to systemd-timer in prod)
- **UI:** Next.js 16 + shadcn (review queue)

About **200 LOC** of actual orchestration. The rest is glue and types.

## Quick start

> ⚠ This is an active experiment, not a production tool. Things will break. PRs welcome.

```bash
git clone https://github.com/shippedtech/inbox-twin
cd inbox-twin
npm install

# 1. Set up Gmail OAuth (one-time)
#    https://console.cloud.google.com → new project → enable Gmail API → OAuth client (Desktop)
cp .env.example .env
# fill: GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, ANTHROPIC_API_KEY, POSTGRES_URL

# 2. Authorize once (opens browser, drop the code back in)
npm run auth

# 3. Cold start: index your last 30 days of sent mail
npm run bootstrap

# 4. Run the nightly dreaming cycle (or wait for cron at 03:33)
npm run dream

# 5. See today's drafts
npm run review
```

## What's the "dreaming" actually doing

Pseudo-code that ships in [`src/dreaming/cycle.ts`](src/dreaming/cycle.ts):

```ts
async function dreamCycle() {
  const today = await gmail.fetchSentToday();
  const previous = await memory.load();

  const consolidated = await claude.messages.create({
    model: 'claude-sonnet-4-6',
    system: `You curate a style profile by reviewing today's sent emails.
             Add new patterns; reinforce confirmed ones; PRUNE contradicted ones.
             Output JSON diff against the existing profile.`,
    messages: [
      { role: 'user', content: JSON.stringify({ previous, today }) }
    ],
  });

  await memory.applyDiff(consolidated);
  await memory.snapshot(`day-${dayNumber()}.json`);  // for the EP02 timelapse
}
```

The interesting bit: it doesn't *replace* memory, it diffs. That's how patterns reinforce across nights, contradictions get arbitrated, and stale rules decay.

## Day-by-day style profile

Snapshots from the running experiment land in `examples/`:

```
examples/
├── style-profile.day-00.json     ← cold start, mostly empty
├── style-profile.day-07.json     ← halfway
├── style-profile.day-14.json     ← Episode 02 reveal
└── drafts.day-00-vs-day-14.md    ← side-by-side same email
```

(These get filled in as the experiment progresses. Watching it live? subscribe at [@shipped-tech](https://youtube.com/@shipped-tech).)

## Next episode

Episode 02 drops in 14 days:
- Real day-0 vs day-14 drafts on the same incoming emails
- Edit-distance graphs over time
- A confession about whether it actually works

If Anthropic ever lets me off the Dreaming waitlist, I'll wire the official version in parallel and compare. Otherwise the standalone version is the whole product.

## Drop your weirdest use case

What would *your* agent do at 3 AM if it had memory between sessions? Open an issue with the `usecase` label or comment under the video. Some I've already heard:

- "front-run my own portfolio"
- "argue with my therapist's AI about my texting patterns"
- "review every PR I pretended to read"
- "plant trees in dwarf fortress"

I'll pick the weirdest one for episode 04.

## License

MIT — do whatever. If you ship something cool with it, tag [@shipped-tech](https://youtube.com/@shipped-tech).
