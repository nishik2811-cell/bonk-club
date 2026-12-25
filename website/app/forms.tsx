"use client";
import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { confirm, forgot, join, reset, signIn, type FormState } from "./actions";

const Problem = ({ state }: { state: FormState }) => <p className="problem" role="alert">{state?.error}</p>;

function Field(p: React.InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  const { label, hint, ...input } = p;
  return <label><span>{label}</span><input {...input} />{hint && <small>{hint}</small>}</label>;
}

// The invite code sits after the # in the link, a part browsers never send to the server on their own.
function useBrowser() {
  const [seen, set] = useState({ invite: "", timeZone: "UTC", ready: false });
  useEffect(() => set({ invite: decodeURIComponent(location.hash.slice(1)), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC", ready: true }), []);
  return seen;
}

function Google({ invite = "", timeZone }: { invite?: string; timeZone: string }) {
  return (
    <>
      <form action="/auth/google" method="post">
        <input type="hidden" name="invite" value={invite} /><input type="hidden" name="timeZone" value={timeZone} />
        <button className="google" type="submit">
          <svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true"><path fill="#4285F4" d="M45.1 24.5c0-1.6-.1-3.100-.4-4.500H24v8.500h11.800a10 10 0 0 1-4.400 6.600v5.500h7.100c4.200-3.800 6.600-9.500 6.600-16.100z"/><path fill="#34A853" d="M24 46c5.900 0 10.900-2 14.500-5.400l-7.100-5.500c-2 1.300-4.500 2.100-7.400 2.100-5.700 0-10.500-3.900-12.300-9H4.300v5.700A22 22 0 0 0 24 46z"/><path fill="#FBBC05" d="M11.700 28.200a13.200 13.200 0 0 1 0-8.400v-5.700H4.300a22 22 0 0 0 0 19.800z"/><path fill="#EA4335" d="M24 10.800c3.200 0 6.100 1.100 8.400 3.300l6.300-6.300A22 22 0 0 0 4.300 14.100l7.400 5.700c1.800-5.200 6.600-9 12.300-9z"/></svg>
          Continue with Google
        </button>
      </form>
      <p className="or"><span>or with email</span></p>
    </>
  );
}

const DevLink = ({ link }: { link?: string }) => (link ? <p className="quiet">No mail server is set up yet, so <a href={link}>here's your link</a>.</p> : null);
const Sent = ({ to, link, children }: { to: string; link?: string; children: React.ReactNode }) => <div className="sent" role="status"><h1>Check your email</h1><p>We sent a link to <b>{to}</b>. {children}</p><p className="quiet">Nothing there? Look in spam, or try again in a minute.</p><DevLink link={link} /></div>;

export function JoinForm({ google }: { google: boolean }) {
  const [state, act, busy] = useActionState(join, undefined);
  const { invite, timeZone, ready } = useBrowser();
  if (state?.sent) return <Sent to={state.sent} link={state.devLink}>Open it to finish joining.</Sent>;
  return (
    <>
      <h1>Join your friends</h1>
      {google && <Google invite={invite} timeZone={timeZone} />}
      <form action={act}>
        <input type="hidden" name="timeZone" value={timeZone} />
        {ready && !invite ? <Field label="Invite code" name="invite" required autoComplete="off" hint="It comes with the invite link." /> : <input type="hidden" name="invite" value={invite} />}
        <Field label="Your name" name="name" required maxLength={30} autoComplete="nickname" defaultValue={state?.name} hint="This is what your friends see." />
        <Field label="Email" name="email" type="email" required autoComplete="email" defaultValue={state?.email} hint="Only for signing in. Friends don't see it." />
        <Field label="Password" name="password" type="password" required minLength={8} maxLength={128} autoComplete="new-password" hint="At least 8 characters." />
        <Problem state={state} />
        <button type="submit" disabled={busy}>{busy ? "Joining…" : "Join"}</button>
      </form>
      <p className="quiet">Already in? <Link href="/sign-in">Sign in</Link></p>
      <p className="quiet"><Link href="/privacy">Privacy</Link></p>
    </>
  );
}

export function SignInForm({ google, problem, notch }: { google: boolean; problem?: string; notch?: { port: string; challenge: string } }) {
  const [state, act, busy] = useActionState(signIn, undefined);
  const { timeZone } = useBrowser();
  if (state?.sent) return <Sent to={state.sent} link={state.devLink}>Confirm your address first, then you're in.</Sent>;
  return (
    <>
      <h1>{notch ? "Sign in to connect the notch" : "Welcome back"}</h1>
      {google && <Google timeZone={timeZone} />}
      <form action={act}>
        <Field label="Email" name="email" type="email" required autoComplete="email" defaultValue={state?.email} />
        <Field label="Password" name="password" type="password" required autoComplete="current-password" />
        {notch && <><input type="hidden" name="port" value={notch.port} /><input type="hidden" name="challenge" value={notch.challenge} /></>}
        <Problem state={state ?? (problem ? { error: problem } : undefined)} />
        <button type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      </form>
      <p className="quiet"><Link href="/forgot">Forgot your password?</Link></p>
      {notch && google && <p className="quiet">If you use Google, press Connect in the notch again once you're in.</p>}
      <p className="quiet">New here? You need the invite link from a friend.</p>
      <p className="quiet"><Link href="/privacy">Privacy</Link></p>
    </>
  );
}

export function ForgotForm() {
  const [state, act, busy] = useActionState(forgot, undefined);
  if (state?.sent) return <div className="sent" role="status"><h1>Check your email</h1><p>If <b>{state.sent}</b> has an account, a link is on its way. It works for one hour.</p><p className="quiet">Nothing there? Look in spam, or try again in a minute.</p><DevLink link={state.devLink} /></div>;
  return (
    <>
      <h1>Forgot your password?</h1>
      <form action={act}>
        <Field label="Email" name="email" type="email" required autoComplete="email" defaultValue={state?.email} />
        <Problem state={state} />
        <button type="submit" disabled={busy}>{busy ? "Sending…" : "Send me a link"}</button>
      </form>
      <p className="quiet"><Link href="/sign-in">Back to sign in</Link></p>
    </>
  );
}

export function ResetForm({ token }: { token: string }) {
  const [state, act, busy] = useActionState(reset, undefined);
  return (
    <>
      <h1>Choose a new password</h1>
      <form action={act}>
        <input type="hidden" name="token" value={token} />
        <Field label="New password" name="password" type="password" required minLength={8} maxLength={128} autoComplete="new-password" hint="At least 8 characters. This signs you out on other devices." />
        <Problem state={state} />
        <button type="submit" disabled={busy}>{busy ? "Saving…" : "Save and sign in"}</button>
      </form>
      <p className="quiet"><Link href="/forgot">Send a new link</Link></p>
    </>
  );
}

// A button, not automatic: some mail apps open links by themselves to scan them, which would use this one up.
export function ConfirmForm({ token }: { token: string }) {
  const [state, act, busy] = useActionState(confirm, undefined);
  return (
    <>
      <h1>One last tap</h1>
      <form action={act}>
        <input type="hidden" name="token" value={token} />
        <Problem state={state} />
        <button type="submit" disabled={busy}>{busy ? "Confirming…" : "Confirm my email"}</button>
      </form>
      <p className="quiet"><Link href="/sign-in">Go to sign in</Link></p>
    </>
  );
}
