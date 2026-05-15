/**
 * Memory store — style profile + people book, with daily snapshots.
 *
 * For now this is a simple JSON-on-disk implementation. The real version
 * uses Postgres + pgvector for semantic retrieval (see drizzle schema in
 * `src/memory/schema.ts`). Swapping is just a matter of replacing the
 * load/save functions; the consolidator doesn't care.
 */
import * as fs from "node:fs/promises";
import * as path from "node:path";
import type { DiffOp } from "../dreaming/cycle.js";

const ROOT = process.env.MEMORY_DIR ?? ".memory";
const STYLE_PATH = path.join(ROOT, "style.json");
const PEOPLE_PATH = path.join(ROOT, "people.json");
const SNAPSHOT_DIR = "examples";

export interface StyleRule {
  key: string;
  value: string;
  confidence: number;   // 0..1, decays when contradicted, grows when reinforced
  firstSeen: string;
  lastSeen: string;
}

export interface PersonNote {
  email: string;
  notes: string[];
  prefersFirstName: boolean;
  toneOverride?: "formal" | "casual" | "warm";
}

export interface ProfileSnapshot {
  style: Record<string, StyleRule>;
  people: Record<string, PersonNote>;
}

export async function loadProfile(): Promise<ProfileSnapshot> {
  await fs.mkdir(ROOT, { recursive: true });
  const style = await readJson<Record<string, StyleRule>>(STYLE_PATH, {});
  const people = await readJson<Record<string, PersonNote>>(PEOPLE_PATH, {});
  return { style, people };
}

export async function applyDiff(diff: DiffOp[]): Promise<void> {
  const profile = await loadProfile();
  const now = new Date().toISOString();

  for (const op of diff) {
    if (op.op === "add" && op.kind === "style") {
      profile.style[op.key] = {
        key: op.key,
        value: op.value,
        confidence: clamp(op.confidence, 0, 1),
        firstSeen: now,
        lastSeen: now,
      };
    } else if (op.op === "reinforce" && op.kind === "style") {
      const rule = profile.style[op.key];
      if (rule) {
        rule.confidence = clamp(rule.confidence + (op.delta ?? 0.1), 0, 1);
        rule.lastSeen = now;
      }
    } else if (op.op === "weaken" && op.kind === "style") {
      const rule = profile.style[op.key];
      if (rule) {
        rule.confidence = clamp(rule.confidence - (op.delta ?? 0.15), 0, 1);
        if (rule.confidence === 0) delete profile.style[op.key];
      }
    } else if (op.op === "annotate" && op.kind === "people") {
      profile.people[op.key] ??= { email: op.key, notes: [], prefersFirstName: false };
      profile.people[op.key]!.notes.push(op.note);
    }
  }

  await fs.writeFile(STYLE_PATH, JSON.stringify(profile.style, null, 2));
  await fs.writeFile(PEOPLE_PATH, JSON.stringify(profile.people, null, 2));
}

/** Snapshot the profile under examples/style-profile.day-NN.json for the EP02 timelapse. */
export async function snapshot(): Promise<string> {
  await fs.mkdir(SNAPSHOT_DIR, { recursive: true });
  const profile = await loadProfile();
  const day = await currentDayNumber();
  const out = path.join(SNAPSHOT_DIR, `style-profile.day-${String(day).padStart(2, "0")}.json`);
  await fs.writeFile(out, JSON.stringify(profile, null, 2));
  return out;
}

async function currentDayNumber(): Promise<number> {
  // Count existing snapshots; first call = day 0.
  try {
    const files = await fs.readdir(SNAPSHOT_DIR);
    return files.filter((f) => f.startsWith("style-profile.day-")).length;
  } catch {
    return 0;
  }
}

async function readJson<T>(p: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await fs.readFile(p, "utf-8")) as T;
  } catch {
    return fallback;
  }
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}
