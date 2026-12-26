"use client";
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { Weapon } from "../drawings";
import { answer, find, hit } from "../friend-actions";
import { More } from "../more";
import { Face } from "../stories";
import { isBot } from "@/lib/named";
import { DID, doingNow, howToday, type CantHit, type Friend, type Hit, type Link as Tie, type Seen, type Someone } from "@/lib/friends";

export function HitButtons({ id, name, cant, by }: { id: string; name: string; cant: CantHit | null; by: string | null }) {
  const [picking, pick] = useState(false), [landed, land] = useState(false), [busy, go] = useTransition();
  if (landed || cant === "already") return <small role="status">Hit sent</small>;
  if (cant === "taken") return <small>{by ? `${by} got there first` : "Already hit today"}</small>;
  if (cant === "yours") return <small>Finish your day to hit back</small>;
  if (cant) return null;
  if (!picking) return <button className="small" type="button" onClick={() => pick(true)}>Hit</button>;
  const throwIt = (kind: Hit) => go(async () => { if (!(await hit(id, kind))) land(true); pick(false); });
  return <span className="weapons" role="group" aria-label={`Hit ${name} with`}>{(["bonk", "scratch", "slipper"] as Hit[]).map((k, i) => <button key={k} type="button" className="small" autoFocus={!i} disabled={busy} title={{ bonk: "Bonk", scratch: "Scratch", slipper: "Flying slipper" }[k]} aria-label={{ bonk: "Bonk", scratch: "Scratch", slipper: "Flying slipper" }[k]} onClick={() => throwIt(k)}><Weapon kind={k} /></button>)}</span>;
}
// So everyone sees who got hit, and what for.
export const LatelyHit = ({ hits, today }: { hits: Seen[]; today: string }) => hits.length > 0 && (
  <><h2 className="tag soft">Who got hit</h2><ul className="lately"><More>{hits.map((h) => <li key={h.id}><Weapon kind={h.kind} /><span><b>{h.from}</b> {DID[h.kind]} <b>{h.to}</b>{h.why && ` for ${h.why}`}</span><small>{h.day >= today ? "Today" : "Yesterday"}</small></li>)}</More></ul></>
);
// In a study group some of them may not be your friends: those get a way to add them, not to hit them.
export function FriendRows({ friends, rings = {}, ties = {} }: { friends: Friend[]; rings?: Record<string, "fresh" | "seen">; ties?: Record<string, Tie> }) {
  return (
    <ul className="friends"><More>{friends.map((f) => (
      <li key={f.id}>
        <Link href={`/u/${f.username}`}><Face name={f.name} picture={f.picture} ring={rings[f.id]} /><span><b>{f.name}</b><small className={f.doing === "studying" || f.doing === "active" ? "live" : undefined}>{f.doing ? doingNow(f) : howToday(f.today)}{f.streak > 0 && ` · ${f.streak}-day streak`}{isBot(f.username) && " · Bot"}</small></span></Link>
        {(ties[f.id] ?? "friend") === "friend" ? <HitButtons id={f.id} name={f.name} cant={f.cant} by={f.by} /> : <TieButton id={f.id} name={f.name} link={ties[f.id]} />}
      </li>
    ))}</More></ul>
  );
}
// Add, accept, or say where things stand.
export function TieButton({ id, name, link }: { id: string; name: string; link: Tie }) {
  const [busy, go] = useTransition(), [now, set] = useState(link);
  useEffect(() => set(link), [link]);
  const press = (what: "ask" | "accept" | "decline" | "takeBack", then: Tie) => go(async () => { await answer(id, what); set(then); });
  if (now === "friend") return <small>Friends</small>;
  if (now === "asked") return <span className="weapons"><small role="status">Request sent</small><button type="button" className="plain" disabled={busy} onClick={() => press("takeBack", "none")} aria-label={`Take back your request to ${name}`}>Take back</button></span>;
  if (now === "asking") return <span className="weapons"><button type="button" className="small strong" disabled={busy} onClick={() => press("accept", "friend")} aria-label={`Accept ${name}`}>Accept</button><button type="button" className="small" disabled={busy} onClick={() => press("decline", "none")} aria-label={`Decline ${name}`}>Decline</button></span>;
  return <button type="button" className="small" disabled={busy} onClick={() => press("ask", "asked")} aria-label={`Add ${name}`}>Add friend</button>;
}
export const PeopleRows = ({ people }: { people: (Someone & { link: Tie })[] }) => (
  <ul className="friends">{people.map((p) => <li key={p.id}><Link href={`/u/${p.username}`}><Face name={p.name} picture={p.picture} /><span><b>{p.name}</b><small>@{p.username}{isBot(p.username) && " · Bot"}</small></span></Link><TieButton id={p.id} name={p.name} link={p.link} /></li>)}</ul>
);
export function Search() {
  const [typed, type] = useState(""), [found, set] = useState<{ for: string; people: (Someone & { link: Tie })[] }>();
  const words = typed.trim().replace(/^@/, "");
  useEffect(() => {
    if (words.length < 2) return set(undefined);
    let old = false;
    const t = setTimeout(async () => { const people = await find(words); if (!old) set({ for: words, people }); }, 250);
    return () => { old = true; clearTimeout(t); };
  }, [words]);
  return (
    <search>
      <label><span>Find someone</span><input type="search" value={typed} onChange={(e) => type(e.target.value)} placeholder="Name or @username" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={40} /></label>
      <div aria-live="polite">{found && (found.people.length ? <PeopleRows people={found.people} /> : <p className="quiet">Nobody here called “{found.for}”. Send them the link below.</p>)}</div>
    </search>
  );
}
export function InviteLink({ link }: { link: string }) {
  const [copied, set] = useState(false), local = /\/\/(localhost|127\.)/.test(link);
  return (
    <div className="invite">
      <p>Not on here yet? Send them the link to sign up.</p>
      <button type="button" className="small" onClick={async () => { await navigator.clipboard.writeText(link); set(true); setTimeout(() => set(false), 2000); }}>{copied ? "Copied" : "Copy link"}</button>
      {local && <small>The site only runs on this computer for now, so the link won't open anywhere else until it's online.</small>}
    </div>
  );
}
