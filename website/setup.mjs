// npm run setup: makes .env.local if it's missing.
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
if (!existsSync(".env.local")) {
  const fill = { AUTH_SECRET: randomBytes(32).toString("base64url") };
  writeFileSync(".env.local", readFileSync(".env.example", "utf8").replace(/^(AUTH_SECRET)=.*$/gm, (_, k) => `${k}=${fill[k]}`), { mode: 0o600 });
}
