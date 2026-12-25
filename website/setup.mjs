// npm run setup: makes .env.local if it's missing. npm run invite: prints the invite link.
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
if (!existsSync(".env.local")) {
  const fill = { AUTH_SECRET: randomBytes(32).toString("base64url"), INVITE_CODE: randomBytes(12).toString("base64url") };
  writeFileSync(".env.local", readFileSync(".env.example", "utf8").replace(/^(AUTH_SECRET|INVITE_CODE)=.*$/gm, (_, k) => `${k}=${fill[k]}`), { mode: 0o600 });
}
process.loadEnvFile(".env.local");
if (process.argv[2] === "invite") console.log(`${process.env.SITE_URL}/join#${process.env.INVITE_CODE}`);
