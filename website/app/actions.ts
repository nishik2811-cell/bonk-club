"use server";
import { redirect } from "next/navigation";
import * as auth from "@/lib/auth";
import { query } from "@/lib/db";
import { sendMail } from "@/lib/mail";
import { goodAsk } from "@/lib/notch";
import { letIn, letOut } from "@/lib/session";
import { siteUrl } from "@/lib/site";

export type FormState = { error?: string; sent?: string; devLink?: string; name?: string; email?: string } | undefined;
const text = (f: FormData, key: string) => { const v = f.get(key); return typeof v === "string" ? v : ""; };
const SHORT = "Use at least 8 characters for the password.";

// Only while developing on your own computer with no mail server: the page shows the link itself.
const devLink = (link: string) => (process.env.NODE_ENV === "development" && !process.env.SMTP_HOST ? link : undefined);

async function mailConfirm(id: string, name: string, email: string) {
  const token = await auth.emailToken(query, id, "confirm", 48);
  if (!token) return;
  const link = `${siteUrl()}/confirm?token=${token}`;
  await sendMail({ to: email, name, subject: "Confirm your email", line: "One tap and you're in. The link works for 48 hours.",
    button: "Confirm my email", link, note: "If you didn't ask to join, you can ignore this email." });
  return devLink(link);
}

export async function join(_: FormState, f: FormData): Promise<FormState> {
  const name = auth.cleanName(text(f, "name")), typed = text(f, "email"), email = auth.cleanEmail(typed), password = text(f, "password");
  const back = { name, email: typed };
  if (!auth.invited(text(f, "invite").trim())) return { ...back, error: "That invite doesn't work. Ask your friend to send the link again." };
  if (!name) return { ...back, error: "Add the name your friends will see." };
  if (!email) return { ...back, error: "That email address doesn't look right." };
  if (!auth.goodPassword(password)) return { ...back, error: SHORT };
  const id = await auth.register(query, { name, email, password, timeZone: text(f, "timeZone") });
  if (!id) return { ...back, error: "That email already has an account. Sign in instead." };
  return { sent: email, devLink: await mailConfirm(id, name, email) };
}

export async function signIn(_: FormState, f: FormData): Promise<FormState> {
  const typed = text(f, "email"), email = auth.cleanEmail(typed);
  const r = email ? await auth.signIn(query, email, text(f, "password")) : ({ ok: false, why: "wrong" } as const);
  if (!r.ok) {
    if (r.why === "unconfirmed" && r.id) {
      const [u] = await query("select name from users where id = $1", [r.id]);
      return { sent: email!, devLink: await mailConfirm(r.id, u.name, email!) };
    }
    return { email: typed, error: r.why === "locked" ? `Too many wrong tries. Wait ${auth.LOCK_MINUTES} minutes, or reset your password.` : "That email and password don't match." };
  }
  await letIn(r.id);
  const port = text(f, "port"), challenge = text(f, "challenge"); // they came from the notch's Connect button
  redirect(goodAsk(port, challenge) ? `/connect?port=${port}&challenge=${challenge}` : "/");
}

export async function forgot(_: FormState, f: FormData): Promise<FormState> {
  const typed = text(f, "email"), email = auth.cleanEmail(typed);
  if (!email) return { email: typed, error: "That email address doesn't look right." };
  const [u] = await query("select id, name from users where email = $1", [email]);
  const token = u && (await auth.emailToken(query, u.id, "reset", 1));
  if (token) await sendMail({ to: email, name: u.name, subject: "Choose a new password", line: "Here's your link to choose a new password. It works for one hour.",
    button: "Choose a new password", link: `${siteUrl()}/reset?token=${token}`, note: "If you didn't ask for this, ignore this email. Your password stays the same." });
  return { sent: email, devLink: token ? devLink(`${siteUrl()}/reset?token=${token}`) : undefined }; // the same answer whether or not there's an account
}

export async function reset(_: FormState, f: FormData): Promise<FormState> {
  const password = text(f, "password");
  if (!auth.goodPassword(password)) return { error: SHORT };
  const id = await auth.resetPassword(query, text(f, "token"), password);
  if (!id) return { error: "This link has expired or was already used. Ask for a new one." };
  await letIn(id);
  redirect("/");
}

export async function confirm(_: FormState, f: FormData): Promise<FormState> {
  const id = await auth.confirmEmail(query, text(f, "token"));
  if (!id) return { error: "This link has expired or was already used. Sign in and we'll send a new one." };
  await letIn(id);
  redirect("/");
}

export async function signOut() {
  await letOut();
  redirect("/sign-in");
}
