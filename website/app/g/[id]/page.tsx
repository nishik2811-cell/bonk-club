import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { FriendRows } from "../../friends/friends-ui";
import { Hero } from "../../hero";
import { Race } from "../../week/charts";
import { WeekTable } from "../../week/table";
import { Years } from "../../year";
import { ChangeGroup, Leave } from "../group-ui";
import { Ranking } from "../ranking";
import { dayFor, minutesText, weekday } from "@/lib/days";
import { query } from "@/lib/db";
import { peopleNow } from "@/lib/friends";
import { daysThisWeek, groupFor, groupProgress, groupStats, groupYear, MOST_PEOPLE, rankThem } from "@/lib/groups";
import { me } from "@/lib/session";
import { RANGES } from "@/lib/stats";

const date = (day: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en", { ...o, timeZone: "UTC" }).format(new Date(day + "T12:00:00Z"));

export default async function StudyGroup({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ days?: string }> }) {
  const person = await me();
  if (!person) redirect("/sign-in");
  const { id } = await params, asked = (await searchParams).days, range = RANGES.find((r) => String(r) === asked) ?? 7;
  const group = /^\d{1,18}$/.test(id) ? await groupFor(query, person.id, id) : null;
  if (!group) notFound(); // the same answer whether it isn't there or isn't yours
  const zone = person.time_zone, joined = group.people.filter((p) => p.joined), waiting = group.people.filter((p) => !p.joined), ids = joined.map((p) => p.id);
  const [now, everyone, s, week, years, [{ hides }], friends] = await Promise.all([peopleNow(query, person.id, ids, zone), groupProgress(query, person.id, ids, zone), groupStats(query, person.id, ids, zone, range), groupStats(query, person.id, ids, zone, daysThisWeek(zone)), groupYear(query, person.id, ids, zone),
    query<{ hides: boolean }>("select sees = 'me' as hides from users where id = $1", [person.id]),
    group.runs ? query<{ id: string; name: string; username: string }>("select u.id::text, u.name, u.username from friends f join users u on u.id = f.friend_id where f.user_id = $1 and not (u.id = any($2::bigint[])) order by u.name, u.id", [person.id, group.people.map((p) => p.id)]) : []]);
  everyone.sort((a, b) => Number(b.id === person.id) - Number(a.id === person.id) || a.name.localeCompare(b.name));
  const names = (all: { name: string }[]) => new Intl.ListFormat("en").format(all.map((p) => p.name)), hidden = everyone.filter((p) => !p.shows && p.id !== person.id);
  const together = s.scores.reduce((n, p) => n + p.minutes, 0), studying = now.filter((p) => p.doing === "studying").length;
  return (
    <>
      <Hero on="friends">
        <p className="tag">Study group, {joined.length === 1 ? "1 person" : `${joined.length} people`}</p>
        <h1>{group.name}</h1>
        {studying > 0 && <p className="streak-line">{studying} studying now</p>}
      </Hero>
      <section className="page">
        {now.length > 0 && <FriendRows friends={now} ties={Object.fromEntries(joined.map((p) => [p.id, p.link]))} />}
        {waiting.length > 0 && <p className="quiet">Waiting for {names(waiting)} to join.</p>}
        <h2 className="tag soft">This week's ranking</h2>
        <Ranking places={rankThem(week.scores, new Map(everyone.map((p) => [p.id, p.streak])))} me={person.id} pictures={Object.fromEntries(everyone.map((p) => [p.id, p.picture]))} />
        {hides && joined.length > 1 && <p className="quiet">You're not in the ranking or on the graph, because you keep your hours private. You can <Link href="/profile">show them to friends and groups</Link>.</p>}
        {hidden.length > 0 && <p className="quiet">{names(hidden)} {hidden.length === 1 ? "keeps" : "keep"} their hours private.</p>}
        <div className="chips"><nav aria-label="How far back">{RANGES.map((r) => <Link key={r} href={`/g/${group.id}?days=${r}`} scroll={false} aria-current={r === range ? "true" : undefined}>{r} days</Link>)}</nav></div>
        <h2 className="tag soft">Study time, adding up</h2>
        <p className="together"><b>{minutesText(together)}</b> {joined.length > 1 ? "together" : "so far"} in the last {range} days</p>
        <Race me={person.id} people={s.scores.map((p) => ({ id: p.id, name: p.name, values: p.daily }))} days={s.days.map((d) => ({ long: date(d, { weekday: "short", day: "numeric", month: "short" }), short: range === 7 ? date(d, { weekday: "short" }) : date(d, { day: "numeric", month: "short" }) }))} />
        <h2 className="tag soft">Day by day this week</h2>
        <WeekTable people={everyone} me={person.id} now={weekday(dayFor(zone))} />
        <Years me={person.id} people={everyone} years={years} />
        {group.runs && <ChangeGroup id={group.id} people={group.people.filter((p) => p.id !== person.id)} friends={friends} room={MOST_PEOPLE - group.people.length} />}
        <div className="out"><Leave id={group.id} alone={joined.length === 1} /></div>
      </section>
    </>
  );
}
