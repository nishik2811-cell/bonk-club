"use client";
import Link from "next/link";
import { startTransition, useActionState, useRef, useState, useTransition } from "react";
import { askIn, joinGroup, leaveGroup, makeGroup, takeOut } from "../group-actions";
import { MOST_PEOPLE, type GroupRow, type Member } from "@/lib/groups";

const list = (names: string[]) => new Intl.ListFormat("en").format(names);
const withWhom = (people: string[]) => (people.length ? `With ${list(people)}` : "Only you so far");
const SEEN = "Everyone in a group sees what you show your friends, including people who join later. Anything set to “Only me” stays hidden.";

export const GroupList = ({ groups, open }: { groups: GroupRow[]; open?: string }) => (
  <ul className="friends">{groups.map((g) => <li key={g.id} className="group"><Link href={g.id === open ? "/friends" : `/friends?group=${g.id}`} scroll={false} aria-expanded={g.id === open}><span><b>{g.name}</b><small>{withWhom(g.people)}</small></span></Link></li>)}</ul>
);
export function GroupInvites({ groups }: { groups: GroupRow[] }) {
  const [busy, go] = useTransition();
  return (
    <>
      <ul className="friends">{groups.map((g) => (
        <li key={g.id}><div><b>{g.name}</b><small>{withWhom(g.people)}</small></div>
          <span className="weapons"><button type="button" className="small strong" disabled={busy} aria-label={`Join ${g.name}`} onClick={() => go(() => joinGroup(g.id))}>Join</button><button type="button" className="small" disabled={busy} aria-label={`No thanks to ${g.name}`} onClick={() => go(() => leaveGroup(g.id))}>No thanks</button></span></li>
      ))}</ul>
      <p className="quiet">{SEEN}</p>
    </>
  );
}
type Pal = { id: string; name: string; username: string };
const SHOWN = 5;
// Picks friends by name, a few at a time, so it's the same size with five friends or two hundred.
function Pick({ friends, room }: { friends: Pal[]; room: number }) {
  const [picked, set] = useState<Pal[]>([]), [typed, type] = useState(""), box = useRef<HTMLInputElement>(null);
  const words = typed.trim().replace(/^@/, "").toLowerCase(), left = friends.filter((f) => !picked.some((p) => p.id === f.id));
  const found = left.filter((f) => f.name.toLowerCase().includes(words) || f.username.startsWith(words)), full = picked.length >= room;
  const add = (f: Pal) => { set([...picked, f]); type(""); box.current?.focus(); };
  return (
    <fieldset className="picker"><legend>Who's in it?</legend>
      {picked.length > 0 && <div className="choices">{picked.map((f) => <button key={f.id} type="button" className="small strong" aria-label={`Take ${f.name} off the list`} onClick={() => set(picked.filter((p) => p.id !== f.id))}>{f.name} ✕<input type="hidden" name="friend" value={f.id} /></button>)}</div>}
      {full ? <small role="status">That's everyone a group can hold.</small> : <>
        {friends.length > SHOWN && <input ref={box} type="search" aria-label="Search your friends" placeholder="Search your friends" value={typed} onChange={(e) => type(e.target.value)} onKeyDown={(e) => { if (e.key !== "Enter") return; e.preventDefault(); if (words && found[0]) add(found[0]); }} autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={40} />}
        {found.length > 0 && <ul>{found.slice(0, SHOWN).map((f) => <li key={f.id}><button type="button" onClick={() => add(f)} aria-label={`Add ${f.name}`}><b>{f.name}</b><small>@{f.username}</small><span aria-hidden="true">Add</span></button></li>)}</ul>}
        {words && !found.length ? <small role="status">None of your friends is called “{typed.trim()}”.</small> : found.length > SHOWN && <small>{found.length - SHOWN} more. Type a name to find them.</small>}
      </>}
    </fieldset>
  );
}
export function MakeGroup({ friends }: { friends: Pal[] }) {
  const [state, act, busy] = useActionState(makeGroup, undefined);
  return (
    <details className="add"><summary>Make a study group</summary>
      <form onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); startTransition(() => act(f)); }}>{/* not action={act}: that would empty the boxes when something needs fixing */}
        <label><span>Name</span><input name="name" required maxLength={40} placeholder="Exam squad" autoComplete="off" /></label>
        <Pick friends={friends} room={MOST_PEOPLE - 1} />
        <small>{SEEN}</small>
        {state?.error && <p className="problem" role="alert">{state.error}</p>}
        <div className="send"><button disabled={busy}>Make the group</button></div>
      </form>
    </details>
  );
}
// For whoever runs it: ask more friends in, or take someone out.
export function ChangeGroup({ id, people, friends, room }: { id: string; people: Member[]; friends: Pal[]; room: number }) {
  const [state, act, busy] = useActionState(askIn, undefined), [asking, ask] = useState<string>(), [going, go] = useTransition();
  return (
    <details className="add"><summary>Change who's in it</summary>
      {room < 1 ? <p className="quiet">The group is full.</p> : friends.length > 0 && <form action={act} key={state?.saved}><input type="hidden" name="id" value={id} /><Pick friends={friends} room={room} />{state?.error && <p className="problem" role="alert">{state.error}</p>}<div className="send"><button className="small" disabled={busy}>Ask them to join</button></div></form>}
      <ul className="people">{people.map((p) => (
        <li key={p.id}><span>{p.name}</span>{!p.joined && <small>Hasn't answered yet</small>}
          {asking !== p.id ? <button className="plain" type="button" onClick={() => ask(p.id)} aria-label={`Take ${p.name} out`}>Take out</button>
            : <div className="sure"><p>Take {p.name} out of the group? They aren't told.</p><button className="small danger" type="button" disabled={going} onClick={() => go(() => takeOut(id, p.id))}>Take out</button><button className="plain" type="button" autoFocus onClick={() => ask(undefined)}>Keep them</button></div>}
        </li>))}</ul>
    </details>
  );
}
export function Leave({ id, alone }: { id: string; alone: boolean }) {
  const [asking, ask] = useState(false), [busy, go] = useTransition();
  if (!asking) return <button className="plain" type="button" onClick={() => ask(true)}>Leave group</button>;
  return <div className="sure"><p>{alone ? "Nobody else has joined, so the group goes away for good." : "You and anyone here who isn't your friend stop seeing each other's progress. Someone has to ask you to get back in."}</p><button className="small danger" type="button" disabled={busy} onClick={() => go(() => leaveGroup(id))}>Leave group</button><button className="plain" type="button" autoFocus onClick={() => ask(false)}>Stay</button></div>;
}
