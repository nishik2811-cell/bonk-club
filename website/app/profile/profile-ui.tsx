"use client";
import { useActionState, useState, useTransition } from "react";
import { answer, saveSees, saveUsername, share } from "../friend-actions";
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
export function UsernameForm({ username }: { username: string }) {
  const [state, act, busy] = useActionState(saveUsername, undefined);
  return (
    <form action={act}>
      <label><span>Username</span><input name="username" defaultValue={username} key={username} maxLength={21} autoComplete="off" autoCapitalize="none" spellCheck={false} required /></label>
      <small>Friends can find you with this. Letters, numbers and underscores.</small>
      {state?.error ? <p className="problem" role="alert">{state.error}</p> : state?.saved ? <p role="status">Saved.</p> : null}
      <div className="send"><button className="small" disabled={busy}>Save</button></div>
    </form>
  );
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
  if (!asking) return <button className="plain" type="button" onClick={() => ask(true)}>Remove friend</button>;
  return <div className="sure"><p>Stop being friends with {name}? You won't see each other's progress any more, except in a study group you're both in. They aren't told.</p><button className="small danger" type="button" disabled={busy} onClick={() => go(() => answer(id, "unfriend"))}>Remove friend</button><button className="plain" type="button" autoFocus onClick={() => ask(false)}>Stay friends</button></div>;
}
// Only for whoever runs the site: takes someone off it altogether.
export function Members({ people }: { people: { id: string; name: string; username: string }[] }) {
  const [asking, ask] = useState<string>();
  return (
    <ul className="people">{people.map((p) => (
      <li key={p.id}><span>{p.name}</span><small>@{p.username}</small>
        {asking !== p.id ? <button className="plain" type="button" onClick={() => ask(p.id)} aria-label={`Remove ${p.name}`}>Remove</button>
          : <form action={removePerson} className="sure"><input type="hidden" name="id" value={p.id} /><p>Remove {p.name} from the site? Their goals and history are deleted for good. They can still come back with the invite link, until you change it.</p><button className="small danger" type="submit">Remove for good</button><button className="plain" type="button" autoFocus onClick={() => ask(undefined)}>Keep {p.name}</button></form>}
      </li>
    ))}</ul>
  );
}
