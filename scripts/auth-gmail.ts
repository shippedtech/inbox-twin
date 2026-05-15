/**
 * One-time Gmail OAuth setup.
 * Opens a browser-less code flow: paste your client id/secret in .env first.
 * Run: npm run auth
 */
import { OAuth2Client } from "google-auth-library";
import * as fs from "node:fs/promises";
import * as readline from "node:readline/promises";
import { stdin, stdout } from "node:process";

const SCOPES = [
  "https://www.googleapis.com/auth/gmail.readonly",
  "https://www.googleapis.com/auth/gmail.compose",
];

const oauth = new OAuth2Client({
  clientId: process.env.GMAIL_CLIENT_ID,
  clientSecret: process.env.GMAIL_CLIENT_SECRET,
  redirectUri: "urn:ietf:wg:oauth:2.0:oob",
});

const url = oauth.generateAuthUrl({ access_type: "offline", scope: SCOPES });
console.log("\n1. Open this URL in a browser logged into the Gmail you want to use:\n");
console.log("   " + url + "\n");
console.log("2. Authorize the app, then paste the code Google gives you below.\n");

const rl = readline.createInterface({ input: stdin, output: stdout });
const code = (await rl.question("auth code: ")).trim();
rl.close();

const { tokens } = await oauth.getToken(code);
await fs.writeFile(".gmail-token.json", JSON.stringify(tokens, null, 2));
console.log("\n✓ token saved to .gmail-token.json (gitignored). Run `npm run bootstrap` next.");
