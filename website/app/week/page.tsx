import Link from "next/link";
import { redirect } from "next/navigation";
import { Hero } from "../hero";
import { More } from "../more";
import { Daily } from "./charts";
import { Compare } from "./compare";
import { WeekTable } from "./table";
import { Years } from "../year";
import { addDays, dayFor, minutesText, weekday } from "@/lib/days";
import { query } from "@/lib/db";
import { friendIds, type Hit } from "@/lib/friends";
import { progress } from "@/lib/progress";
import { me } from "@/lib/session";
import { RANGES, stats, subjects, year } from "@/lib/stats";

const HITS: Record<Hit, [string, string]> = { bonk: ["bonk", "bonks"], scratch: ["scratch", "scratches"], slipper: ["slipper", "slippers"] };
const date = (day: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en", { ...o, timeZone: "UTC" }).format(new Date(day + "T12:00:00Z"));
const short = (day: string) => date(day, { day: "numeric", month: "short" });

export default async function Week({ searchParams }: { searchParams: Promise<{ days?: string; with?: string }> }) {
  const person = await me();
  if (!person) redirect("/sign-in");
  const asked = await searchParams, range = RANGES.find((r) => String(r) === asked.days) ?? 7;
  const id = person.id, ids = [id, ...(await friendIds(query, id))], zone = person.time_zone;
  const today = dayFor(zone), now = weekday(today), monday = addDays(today, -now);
  const other = ids.length === 2 ? ids[1] : ids.slice(1).find((x) => x === asked.with); // only ever someone from the friends list
  const [everyone, s, topics, years] = await Promise.all([progress(query, id, ids, zone), stats(query, id, ids, zone, range), subjects(query, id, zone, range), year(query, id, other ? [id, other] : [id], zone)]);
  everyone.sort((a, b) => Number(b.id === id) - Number(a.id === id) || b.minutes - a.minutes || a.name.localeCompare(b.name));
  const mine = s.scores.find((x) => x.id === id)!, friends = s.scores.filter((x) => x.id !== id).sort((a, b) => a.name.localeCompare(b.name));
  const friend = friends.find((f) => f.id === asked.with) ?? (friends.length === 1 ? friends[0] : undefined); // only ever someone from the friends list
  const them = friend ? { name: friend.name, values: friend.daily } : friends.length ? { name: "Friends' average", values: s.days.map((_, i) => Math.round(friends.reduce((n, f) => n + f.daily[i], 0) / friends.length)) } : null;
  const most = Math.max(1, ...s.scores.map((x) => x.minutes)), mostTopic = Math.max(1, ...topics.map((t) => t.minutes)), streaks = new Map(everyone.map((p) => [p.id, p.streak]));
  const bonked = s.scores.filter((x) => x.taken > 0).sort((a, b) => b.taken - a.taken || a.name.localeCompare(b.name));
  const to = (o: { days?: number; with?: string }) => `/week?${new URLSearchParams({ days: String(o.days ?? range), ...((o.with ?? friend?.id) && (o.with ?? friend?.id) !== "all" ? { with: (o.with ?? friend?.id)! } : {}) })}`;
  const chip = (label: string, href: string, on: boolean) => <Link key={href + label} href={href} scroll={false} aria-current={on ? "true" : undefined}>{label}</Link>;
  return (
    <>
      <Hero on="week">
        <p className="tag">{short(monday)} to {short(addDays(monday, 6))}</p>
        <h1>This week</h1>
      </Hero>
      <section className="page">
        <WeekTable people={everyone} me={id} now={now} />

        <div className="chips">
          <nav aria-label="How far back">{RANGES.map((r) => chip(`${r} days`, to({ days: r }), r === range))}</nav>
          {friends.length > 5 ? <Compare now={to({ with: friend?.id ?? "all" })} options={[{ name: "All friends", href: to({ with: "all" }) }, ...friends.map((f) => ({ name: f.name, href: to({ with: f.id }) }))]} /> : friends.length > 1 && <nav aria-label="Compare with">{chip("All friends", to({ with: "all" }), !friend)}{friends.map((f) => chip(f.name, to({ with: f.id }), f.id === friend?.id))}</nav>}
        </div>

        {friends.length > 0 ? <>
          <h2 className="tag soft">Leaderboard, focus time</h2>
          <ol className="board"><More keep={s.scores.findIndex((x) => x.id === id)}>{s.scores.map((x) => (
            <li key={x.id}><i>{x.rank}</i><b>{x.id === id ? "You" : <Link href={`/u/${x.username}`}>{x.name}</Link>}</b>
              <span className={`line ${x.id === id ? "you" : x.id === friend?.id ? "them" : ""}`} style={{ width: `${(x.minutes / most) * 100}%` }} /><strong>{minutesText(x.minutes)}</strong>
              <small>{x.done} of {x.total} days finished{streaks.get(x.id)! > 0 && ` · ${streaks.get(x.id)}-day streak`}{x.byHand > 0 && ` · ${minutesText(x.byHand)} added by hand`}</small></li>
          ))}</More></ol>
          <h2 className="tag soft">Most bonked</h2>
          {bonked.length > 0 ? <ol className="board"><More keep={bonked.findIndex((x) => x.id === id)}>{bonked.map((x) => (
            <li key={x.id}><i>{1 + bonked.filter((o) => o.taken > x.taken).length}</i><b>{x.id === id ? "You" : <Link href={`/u/${x.username}`}>{x.name}</Link>}</b>
              <span className={`line ${x.id === id ? "you" : x.id === friend?.id ? "them" : ""}`} style={{ width: `${(x.taken / bonked[0].taken) * 100}%` }} /><strong>{x.taken} {x.taken === 1 ? "hit" : "hits"}</strong>
              <small>{(Object.keys(HITS) as Hit[]).filter((k) => x.hits[k]).map((k) => `${x.hits[k]} ${HITS[k][x.hits[k] === 1 ? 0 : 1]}`).join(", ")}{x.given > 0 && ` · gave ${x.given}`}</small></li>
          ))}</More></ol> : <p>Nobody got hit in the last {range} days.</p>}
        </> : <p className="quiet"><Link href="/friends">Add a friend</Link> to see a leaderboard and compare your weeks.</p>}

        <h2 className="tag soft">{them ? "Day by day" : "Your focus time, day by day"}</h2>
        <Daily days={s.days.map((d) => ({ long: date(d, { weekday: "short", day: "numeric", month: "short" }), short: range === 7 ? date(d, { weekday: "short" }) : short(d) }))} you={{ name: "You", values: mine.daily }} them={them} />

        <Years me={id} people={friend ? [{ id, name: "You" }, friend] : [{ id, name: "You" }]} years={years} />

        {topics.length > 0 && <><h2 className="tag soft">What you focused on</h2>
          <ul className="subjects">{topics.map((t) => <li key={t.name}><span>{t.name}</span><i className="line you" style={{ width: `${(t.minutes / mostTopic) * 100}%` }} /><strong>{minutesText(t.minutes)}</strong></li>)}</ul></>}
      </section>
    </>
  );
}
