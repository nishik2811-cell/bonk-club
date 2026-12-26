"use client";
import Link from "next/link";
import { startTransition, useActionState, useRef, useState, useTransition } from "react";
import { askIn, joinGroup, leaveGroup, makeGroup, removeGroup, saveGroup, saveIcon, setAdmin, takeOut } from "../group-actions";
import { Picture } from "../profile/picture";
import { Face } from "../stories";
import { MOST_PEOPLE, type Group, type GroupRow } from "@/lib/groups";
import { isBot } from "@/lib/named";

const list = (names: string[]) => new Intl.ListFormat("en").format(names);
const withWhom = (people: string[]) => (people.length ? `With ${list(people)}` : "Only you so far");
const SEEN = "Everyone in a group sees what you show your friends, including people who join later. Anything set to “Only me” stays hidden.";

export const GroupList = ({ groups, open }: { groups: GroupRow[]; open?: string }) => (
  <ul className="friends">{groups.map((g) => <li key={g.id} className="group"><Link href={g.id === open ? "/friends" : `/friends?group=${g.id}`} scroll={false} aria-expanded={g.id === open}><Face name={g.name} picture={g.picture} /><span><b>{g.name}</b><small>{withWhom(g.people)}</small></span></Link></li>)}</ul>
);
export function GroupInvites({ groups }: { groups: GroupRow[] }) {
  const [busy, go] = useTransition();
  return (
    <>
      <ul className="friends">{groups.map((g) => (
        <li key={g.id}><Face name={g.name} picture={g.picture} /><div className="asked"><b>{g.name}</b><small>{withWhom(g.people)}</small></div>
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
const ROLE = { runs: "Runs it", admin: "Admin" };
// Everyone sees who's in it and who the admins are. What else is here depends on what you're allowed to do.
export function GroupPeople({ group, me, friends, room }: { group: Group; me: string; friends: Pal[]; room: number }) {
  const { id, owns, runs, may_add, people } = group, [state, act, busy] = useActionState(askIn, undefined), [asking, ask] = useState<string>(), [going, go] = useTransition();
  return (
    <details className="add"><summary>People and admins</summary>
      {may_add && (room < 1 ? <p className="quiet">The group is full.</p> : friends.length > 0 ? <form action={act} key={state?.saved}><input type="hidden" name="id" value={id} /><Pick friends={friends} room={room} />{state?.error && <p className="problem" role="alert">{state.error}</p>}<div className="send"><button className="small" disabled={busy}>Ask them to join</button></div></form> : <p className="quiet">All your friends are in it already.</p>)}
      <ul className="people">{people.map((p) => (
        <li key={p.id}><span>{p.name}{p.id === me && " (you)"}</span>{(p.role || !p.joined) && <small>{p.role ? ROLE[p.role] : "Hasn't answered yet"}</small>}
          {asking === p.id ? <div className="sure"><p>Take {p.name} out of the group? They aren't told.</p><button className="small danger" type="button" disabled={going} onClick={() => go(() => takeOut(id, p.id))}>Take out</button><button className="plain" type="button" autoFocus onClick={() => ask(undefined)}>Keep them</button></div>
            : p.id !== me && <span className="can">
              {owns && p.joined && !isBot(p.username) && <button className="plain" type="button" disabled={going} onClick={() => go(() => setAdmin(id, p.id, p.role !== "admin"))}>{p.role === "admin" ? "Stop being admin" : "Make admin"}<span className="sr">: {p.name}</span></button>}
              {(owns || (runs && !p.role)) && <button className="plain" type="button" onClick={() => ask(p.id)} aria-label={`Take ${p.name} out`}>Take out</button>}</span>}
        </li>))}</ul>
      <p className="quiet">{group.adds === "all" ? "Everyone here can add people. Only admins can take someone out." : "Only admins can add people or take someone out."}</p>
    </details>
  );
}
export function GroupSettings({ group }: { group: Group }) {
  const [state, act, busy] = useActionState(saveGroup, undefined), { id, name, picture, adds } = group;
  return (
    <details className="add"><summary>Name, icon and permissions</summary>
      <Picture name={name} picture={picture} save={(f) => saveIcon(id, f)} remove={() => saveIcon(id, null)} note="Everyone in the group sees it." />
      <form onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); startTransition(() => act(f)); }}>
        <input type="hidden" name="id" value={id} />
        <label><span>Name</span><input name="name" required maxLength={40} defaultValue={name} autoComplete="off" /></label>
        <fieldset><legend>Who can add people?</legend><div className="choices">{([["admins", "Only admins"], ["all", "Everyone in it"]] as const).map(([v, says]) => <label key={v}><input type="radio" name="adds" value={v} defaultChecked={v === adds} /><span>{says}</span></label>)}</div><small>Either way, people can only add their own friends, and only admins can take someone out.</small></fieldset>
        {state?.error && <p className="problem" role="alert">{state.error}</p>}
        <div className="send"><button className="small" disabled={busy}>Save</button>{state?.saved && <small role="status">Saved.</small>}</div>
      </form>
    </details>
  );
}
// Whoever runs it can also delete it for everyone.
export function Leave({ id, alone, owns }: { id: string; alone: boolean; owns: boolean }) {
  const [asking, ask] = useState<"leave" | "delete" | false>(false), [busy, go] = useTransition();
  if (!asking) return <><button className="plain" type="button" onClick={() => ask("leave")}>Leave group</button>{owns && !alone && <button className="plain warn" type="button" onClick={() => ask("delete")}>Delete group</button>}</>;
  if (asking === "delete") return <div className="sure"><p>Delete this group for everyone in it? Its points and board go for good. Everyone keeps their own study time.</p><button className="small danger" type="button" disabled={busy} onClick={() => go(() => removeGroup(id))}>Delete group</button><button className="plain" type="button" autoFocus onClick={() => ask(false)}>Keep it</button></div>;
  return <div className="sure"><p>{alone ? "Nobody else has joined, so the group goes away for good." : "You and anyone here who isn't your friend stop seeing each other's progress. Someone has to ask you to get back in."}</p><button className="small danger" type="button" disabled={busy} onClick={() => go(() => leaveGroup(id))}>Leave group</button><button className="plain" type="button" autoFocus onClick={() => ask(false)}>Stay</button></div>;
}
