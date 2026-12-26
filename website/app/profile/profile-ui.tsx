"use client";
import { useActionState, useEffect, useState, useTransition } from "react";
import { changeName, checkPin, deleteAccount, emailNamePin, emailPin } from "../actions";
import { answer, saveSees, share } from "../friend-actions";
import { removePerson } from "../goal-actions";
import { SeesField } from "../sees";
import type { Offer } from "@/lib/profile";
import type { Sees } from "@/lib/sees";

export function ShareForm({ offers }: { offers: Offer[] }) {
  const [state, act, busy] = useActionState(share, undefined), [all, more] = useState(false);
  return (
    <form action={act} key={state?.saved}>
      <fieldset><legend className="sr">Share to your story</legend><div className="choices">{(all ? offers : offers.slice(0, 4)).map((o, i) => <label key={o.kind}><input type="radio" name="kind" value={o.kind} defaultChecked={!i} /><span>{o.title}</span></label>)}
        {!all && offers.length > 4 && <button type="button" className="small" onClick={() => more(true)}>{offers.length - 4} more</button>}</div></fieldset>
      <label><span>Say something (optional)</span><input name="caption" maxLength={80} autoComplete="off" /></label>
      {state?.error && <p className="problem" role="alert">{state.error}</p>}
      <div className="send"><button disabled={busy}>Share for 24 hours</button>{state?.saved && <small role="status">Shared with your friends.</small>}</div>
    </form>
  );
}
export function UsernameForm({ username, ideas, email }: { username: string; ideas: string[]; email: string }) {
  const [state, send, busy] = useActionState(emailNamePin, undefined), [name, type] = useState(username), [closed, close] = useState(0);
  if (state?.sent && state.sent !== closed) return <NamePin key={state.sent} name={state.name!} email={email} again={state.again} send={send} sending={busy} cancel={() => close(state.sent!)} />;
  return (
    <form action={send}>
      <label><span>Username</span><input name="username" value={name} onChange={(e) => type(e.target.value)} maxLength={21} autoComplete="off" autoCapitalize="none" spellCheck={false} required /></label>
      <small>Friends find you with this, and nobody else can have the same one. Letters, numbers and underscores.</small>
      {ideas.length > 0 && <div className="ideas"><small>These are free:</small>{ideas.map((i) => <button key={i} type="button" className="small" aria-pressed={name === i} onClick={() => type(i)}>{i}</button>)}</div>}
      {state?.error && <p className="problem" role="alert">{state.error}</p>}
      <div className="send"><button className="small" disabled={busy || name.trim() === username}>{busy ? "Checking…" : "Change it"}</button></div>
    </form>
  );
}
function NamePin({ name, email, again, send, sending, cancel }: { name: string; email: string; again?: boolean; send: (f: FormData) => void; sending: boolean; cancel: () => void }) {
  const [state, change, busy] = useActionState(changeName, undefined);
  if (state?.saved) return <p role="status">You&apos;re @{name.trim().replace(/^@/, "").toLowerCase()} now.</p>;
  return (
    <form action={change} className="sure">
      <input type="hidden" name="username" value={name} />
      <p role="status">{again ? `We sent a PIN to ${email} less than a minute ago. Use that one, or wait a minute for a new one.` : `To check it's you, we sent a PIN to ${email}. It works for 15 minutes. Nothing there? Look in spam.`}</p>
      <label className="pin"><span>PIN to become @{name.trim().replace(/^@/, "").toLowerCase()}</span><input name="pin" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required autoFocus /></label>
      {state?.error && <p className="problem" role="alert">{state.error}</p>}
      <button className="small" disabled={busy}>{busy ? "Checking…" : "Change it"}</button><button className="plain" type="submit" formAction={send} formNoValidate disabled={sending}>Send a new PIN</button><button className="plain" type="button" onClick={cancel}>Keep my old one</button>
    </form>
  );
}
// Kept on this device only, and set before the page is drawn by BOOT.
const LOOKS = { "": "Same as my device", light: "Light", dark: "Dark" };
export function Look() {
  const [look, set] = useState<string>();
  useEffect(() => { try { set(localStorage.look ?? ""); } catch { set(""); } }, []);
  const pick = (v: string) => { set(v); const page = document.documentElement.dataset; if (v) page.look = v; else delete page.look; try { if (v) localStorage.look = v; else delete localStorage.look; } catch {} };
  return <fieldset className="look"><legend>Light or dark</legend><div className="choices">{Object.entries(LOOKS).map(([v, says]) => <label key={v}><input type="radio" name="look" checked={look === v} onChange={() => pick(v)} /><span>{says}</span></label>)}</div></fieldset>;
}
export function SeesForm({ sees }: { sees: Sees }) {
  const [state, act, busy] = useActionState(saveSees, undefined);
  return (
    <form action={act} key={sees}>
      <SeesField sees={sees} legend="Who can see your streak, hours and badges?" />
      <small>With “Only me” you're off your friends' leaderboards and your groups' graphs too. Each goal has its own setting.</small>
      <div className="send"><button className="small" disabled={busy}>Save</button>{state?.saved && <small role="status">Saved.</small>}</div>
    </form>
  );
}
export function Unfriend({ id, name }: { id: string; name: string }) {
  const [asking, ask] = useState(false), [busy, go] = useTransition();
  if (!asking) return <button className="plain" type="button" onClick={() => ask(true)}>Remove friend<span className="sr">: {name}</span></button>;
  return <div className="sure"><p>Stop being friends with {name}? You won't see each other's progress any more, except in a study group you're both in. They aren't told.</p><button className="small danger" type="button" disabled={busy} onClick={() => go(() => answer(id, "unfriend"))}>Remove friend</button><button className="plain" type="button" autoFocus onClick={() => ask(false)}>Stay friends</button></div>;
}
export function DeleteAccount({ email, handsOver }: { email: string; handsOver: boolean }) {
  const [open, show] = useState(false), cancel = () => show(false);
  if (!open) return <button className="plain" type="button" onClick={() => show(true)}>Delete account</button>;
  return <AskForPin email={email} handsOver={handsOver} cancel={cancel} />;
}
function AskForPin({ email, handsOver, cancel }: { email: string; handsOver: boolean; cancel: () => void }) {
  const [state, send, busy] = useActionState(emailPin, undefined);
  if (state?.sent) return <TypePin key={state.sent} email={email} again={state.again} send={send} sending={busy} cancel={cancel} />;
  return (
    <form action={send} className="sure">
      <p>Your goals, study time, badges, stories and friends are deleted for good, and nobody can bring them back.{handsOver && " Whoever has been here longest will run the site after you."}</p>
      <p>To check it's you, we'll email a PIN to {email}.</p>
      {state?.error && <p className="problem" role="alert">{state.error}</p>}
      <button className="small danger" disabled={busy}>{busy ? "Sending…" : "Email me a PIN"}</button><button className="plain" type="button" autoFocus onClick={cancel}>Keep my account</button>
    </form>
  );
}
function TypePin({ email, again, send, sending, cancel }: { email: string; again?: boolean; send: () => void; sending: boolean; cancel: () => void }) {
  const [state, check, busy] = useActionState(checkPin, undefined), [last, remove, going] = useActionState(deleteAccount, undefined);
  if (state?.note) return (
    <form action={remove} className="sure">
      <input type="hidden" name="note" value={state.note} />
      <p role="status"><strong>Delete your account for good?</strong> This is the last step, and it can't be undone.</p>
      {last?.error && <p className="problem" role="alert">{last.error}</p>}
      <button className="small danger" disabled={going}>{going ? "Deleting…" : "Yes, delete it"}</button><button className="plain" type="button" autoFocus onClick={cancel}>Keep my account</button>
    </form>
  );
  return (
    <form action={check} className="sure">
      <p role="status">{again ? `We sent a PIN to ${email} less than a minute ago. Use that one, or wait a minute for a new one.` : `We sent a PIN to ${email}. It works for 15 minutes. Nothing there? Look in spam.`}</p>
      <label className="pin"><span>PIN</span><input name="pin" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required autoFocus /></label>
      {state?.error && <p className="problem" role="alert">{state.error}</p>}
      <button className="small" disabled={busy}>{busy ? "Checking…" : "Continue"}</button><button className="plain" type="submit" formAction={send} formNoValidate disabled={sending}>Send a new PIN</button><button className="plain" type="button" onClick={cancel}>Keep my account</button>
    </form>
  );
}
// Only for whoever runs the site: takes someone off it altogether.
export function Members({ people }: { people: { id: string; name: string; username: string }[] }) {
  const [asking, ask] = useState<string>();
  return (
    <ul className="people">{people.map((p) => (
      <li key={p.id}><span>{p.name}</span><small>@{p.username}</small>
        {asking !== p.id ? <button className="plain" type="button" onClick={() => ask(p.id)} aria-label={`Remove ${p.name}`}>Remove</button>
          : <form action={removePerson} className="sure"><input type="hidden" name="id" value={p.id} /><p>Remove {p.name} from the site? Their goals and history are deleted for good. They can still make a new account.</p><button className="small danger" type="submit">Remove for good</button><button className="plain" type="button" autoFocus onClick={() => ask(undefined)}>Keep {p.name}</button></form>}
      </li>
    ))}</ul>
  );
}
