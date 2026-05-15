/**
 * Append-only log of dream cycles for the EP02 timelapse.
 * One JSON line per cycle, in `.memory/cycles.jsonl`.
 */
import * as fs from "node:fs/promises";
import * as path from "node:path";

const LOG_PATH = path.join(process.env.MEMORY_DIR ?? ".memory", "cycles.jsonl");

export interface CycleLog {
  at: string;
  emailsReviewed: number;
  operations: number;
  summary: string;
  durationMs: number;
}

export async function logCycle(entry: CycleLog): Promise<void> {
  await fs.mkdir(path.dirname(LOG_PATH), { recursive: true });
  await fs.appendFile(LOG_PATH, JSON.stringify(entry) + "\n");
}

export async function readCycles(): Promise<CycleLog[]> {
  try {
    const raw = await fs.readFile(LOG_PATH, "utf-8");
    return raw.trim().split("\n").map((l) => JSON.parse(l) as CycleLog);
  } catch {
    return [];
  }
}
