/**
 * Gmail integration — Sent mail reader + Draft writer.
 *
 * Uses OAuth 2.0 desktop flow (no redirect URI). Run `npm run auth` once
 * to authorize; token saved to `.gmail-token.json` (gitignored).
 */
import { google, type gmail_v1 } from "googleapis";
import { OAuth2Client } from "google-auth-library";
import * as fs from "node:fs/promises";

const TOKEN_PATH = ".gmail-token.json";
const SCOPES = [
  "https://www.googleapis.com/auth/gmail.readonly",
  "https://www.googleapis.com/auth/gmail.compose",  // for draft creation
];

let _gmail: gmail_v1.Gmail | null = null;

async function getClient(): Promise<gmail_v1.Gmail> {
  if (_gmail) return _gmail;
  const oauth = new OAuth2Client({
    clientId: process.env.GMAIL_CLIENT_ID,
    clientSecret: process.env.GMAIL_CLIENT_SECRET,
    redirectUri: "urn:ietf:wg:oauth:2.0:oob",
  });
  const token = JSON.parse(await fs.readFile(TOKEN_PATH, "utf-8"));
  oauth.setCredentials(token);
  _gmail = google.gmail({ version: "v1", auth: oauth });
  return _gmail;
}

export interface SentEmail {
  id: string;
  to: string;
  from: string;
  subject: string;
  bodyText: string;
  sentAt: Date;
  threadId: string;
}

export async function fetchSentSince(since: Date): Promise<SentEmail[]> {
  const gmail = await getClient();
  const queryDate = since.toISOString().slice(0, 10).replace(/-/g, "/");
  const list = await gmail.users.messages.list({
    userId: "me",
    q: `in:sent after:${queryDate}`,
    maxResults: 500,
  });

  const ids = list.data.messages?.map((m) => m.id!).filter(Boolean) ?? [];
  const out: SentEmail[] = [];

  for (const id of ids) {
    const msg = await gmail.users.messages.get({ userId: "me", id, format: "full" });
    out.push(parseMessage(msg.data));
  }
  return out;
}

export async function createDraft(opts: {
  to: string;
  subject: string;
  body: string;
  threadId?: string;
}): Promise<string> {
  const gmail = await getClient();
  const raw = encodeRawMessage(opts);
  const res = await gmail.users.drafts.create({
    userId: "me",
    requestBody: { message: { raw, threadId: opts.threadId } },
  });
  return res.data.id!;
}

function parseMessage(msg: gmail_v1.Schema$Message): SentEmail {
  const headers = msg.payload?.headers ?? [];
  const get = (n: string) => headers.find((h) => h.name?.toLowerCase() === n.toLowerCase())?.value ?? "";

  return {
    id: msg.id!,
    threadId: msg.threadId!,
    to: get("To"),
    from: get("From"),
    subject: get("Subject"),
    sentAt: new Date(Number(msg.internalDate)),
    bodyText: extractTextBody(msg.payload),
  };
}

function extractTextBody(part?: gmail_v1.Schema$MessagePart): string {
  if (!part) return "";
  if (part.mimeType === "text/plain" && part.body?.data) {
    return Buffer.from(part.body.data, "base64").toString("utf-8");
  }
  for (const child of part.parts ?? []) {
    const t = extractTextBody(child);
    if (t) return t;
  }
  return "";
}

function encodeRawMessage(opts: { to: string; subject: string; body: string }): string {
  const lines = [
    `To: ${opts.to}`,
    `Subject: ${opts.subject}`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=utf-8",
    "",
    opts.body,
  ];
  return Buffer.from(lines.join("\r\n")).toString("base64url");
}
