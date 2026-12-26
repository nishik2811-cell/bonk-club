"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as auth from "@/lib/auth";
import { disconnect } from "@/lib/classroom";
import { query } from "@/lib/db";
import { sendMail } from "@/lib/mail";
import { goodAsk } from "@/lib/notch";
import { letIn, letOut, me } from "@/lib/session";
import { MAIL, siteUrl } from "@/lib/site";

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
    button: "Confirm my email", link, note: "If you didn't sign up, you can ignore this email." });
  return devLink(link);
}

export async function join(_: FormState, f: FormData): Promise<FormState> {
  const name = auth.cleanName(text(f, "name")), typed = text(f, "email"), email = auth.cleanEmail(typed), password = text(f, "password");
  const back = { name, email: typed };
  if (!name) return { ...back, error: "Add the name your friends will see." };
  if (!email) return { ...back, error: "That email address doesn't look right." };
  if (email === MAIL) return { ...back, error: "That's this site's own address. Sign in with Google to use it." };
  if (!auth.goodPassword(password)) return { ...back, error: SHORT };
  if (await auth.tooManySignUps(query)) return { ...back, error: "Too many people are signing up right now. Try again in an hour." };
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

// ---- deleting your own account: a PIN by email, then the PIN back, then one last yes
export type PinState = { error?: string; sent?: number; again?: boolean; note?: string } | undefined;
async function who() { const p = await me(); if (!p) redirect("/sign-in"); return p; }

export async function emailPin(): Promise<PinState> {
  const p = await who(), made = await auth.newPin(query, p.id);
  if ("no" in made) return made.no === "recent" ? { sent: Date.now(), again: true } : { error: `That's ${auth.PINS_A_DAY} PINs in a day, which is the limit. Try again tomorrow.` };
  await sendMail({ to: p.email, name: p.name, subject: "Your PIN to delete your account", pin: made.pin,
    line: `Type this PIN on your profile to delete your account. It works for ${auth.PIN_MINUTES} minutes.`,
    note: "If you didn't ask for this, don't share the PIN. Nothing is deleted without it, but someone may be using your account, so sign out and choose a new password." });
  return { sent: Date.now() };
}
export async function checkPin(_: PinState, f: FormData): Promise<PinState> {
  const p = await who(), r = await auth.checkPin(query, p.id, text(f, "pin"));
  if (r !== "right") return { error: r === "wrong" ? "That PIN isn't right. Check the newest email." : "That PIN doesn't work any more. Get a new one." };
  return { note: auth.signNote("delete", { id: p.id }, 10) };
}
// ---- a new username: it has to be free, then a PIN by email, then it changes
export type NameState = { error?: string; sent?: number; again?: boolean; name?: string; saved?: boolean } | undefined;
export async function emailNamePin(_: NameState, f: FormData): Promise<NameState> {
  const p = await who(), name = text(f, "username").slice(0, 40), error = await auth.usernameProblem(query, p.id, name);
  if (error) return { error, name };
  const made = await auth.newPin(query, p.id, "username");
  if ("no" in made) return made.no === "recent" ? { sent: Date.now(), again: true, name } : { name, error: `That's ${auth.PINS_A_DAY} PINs in a day, which is the limit. Try again tomorrow.` };
  await sendMail({ to: p.email, name: p.name, subject: "Your PIN to change your username", pin: made.pin,
    line: `Type this PIN on your profile to change your username. It works for ${auth.PIN_MINUTES} minutes.`,
    note: "If you didn't ask for this, don't share the PIN. Nothing changes without it, but someone may be using your account, so sign out and choose a new password." });
  return { sent: Date.now(), name };
}
export async function changeName(_: NameState, f: FormData): Promise<NameState> {
  const p = await who(), name = text(f, "username"), error = await auth.usernameProblem(query, p.id, name);
  if (error) return { error };
  const r = await auth.checkPin(query, p.id, text(f, "pin"), "username");
  if (r !== "right") return { error: r === "wrong" ? "That PIN isn't right. Check the newest email." : "That PIN doesn't work any more. Get a new one." };
  const late = await auth.setUsername(query, p.id, name); // someone may have taken it a moment ago
  if (late) return { error: late };
  revalidatePath("/", "layout");
  return { saved: true };
}
export async function deleteAccount(_: PinState, f: FormData): Promise<PinState> {
  const p = await who();
  if (auth.readNote<{ id: string }>("delete", text(f, "note"))?.id !== p.id) return { error: "That took too long. Cancel and get a new PIN." };
  await disconnect(query, p.id); // takes the Classroom permission back at Google as well
  await auth.deleteAccount(query, p.id);
  await letOut();
  redirect("/sign-in?problem=deleted");
}
