import Link from "next/link";
import { FriendRows } from "../friends/friends-ui";
import { Race } from "../week/charts";
import { WeekTable } from "../week/table";
import { Years } from "../year";
import { GroupPeople, GroupSettings, Leave } from "./group-ui";
import { Ranking } from "./ranking";
import { dayFor, minutesText, weekday } from "@/lib/days";
import { query } from "@/lib/db";
import { peopleNow } from "@/lib/friends";
import { daysThisWeek, groupProgress, groupStats, groupYear, MOST_PEOPLE, rankThem, type Group } from "@/lib/groups";
import { RANGES } from "@/lib/stats";

const date = (day: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en", { ...o, timeZone: "UTC" }).format(new Date(day + "T12:00:00Z"));

// One group, opened under its name on the Friends page.
export async function Inside({ group, person, asked }: { group: Group; person: { id: string; time_zone: string }; asked?: string }) {
  const range = RANGES.find((r) => String(r) === asked) ?? 7;
  const zone = person.time_zone, joined = group.people.filter((p) => p.joined), waiting = group.people.filter((p) => !p.joined), ids = joined.map((p) => p.id);
  const [now, everyone, s, week, years, [{ hides }], friends] = await Promise.all([peopleNow(query, person.id, ids, zone), groupProgress(query, person.id, ids, zone), groupStats(query, person.id, ids, zone, range), groupStats(query, person.id, ids, zone, daysThisWeek(zone)), groupYear(query, person.id, ids, zone),
    query<{ hides: boolean }>("select sees = 'me' as hides from users where id = $1", [person.id]),
    group.may_add ? query<{ id: string; name: string; username: string }>("select u.id::text, u.name, u.username from friends f join users u on u.id = f.friend_id where f.user_id = $1 and not (u.id = any($2::bigint[])) order by u.name, u.id", [person.id, group.people.map((p) => p.id)]) : []]);
  everyone.sort((a, b) => Number(b.id === person.id) - Number(a.id === person.id) || a.name.localeCompare(b.name));
  const names = (all: { name: string }[]) => new Intl.ListFormat("en").format(all.map((p) => p.name)), hidden = everyone.filter((p) => !p.shows && p.id !== person.id);
  const together = s.scores.reduce((n, p) => n + p.minutes, 0);
  return (
    <>
        {now.length > 0 && <FriendRows friends={now} ties={Object.fromEntries(joined.map((p) => [p.id, p.link]))} />}
        {waiting.length > 0 && <p className="quiet">Waiting for {names(waiting)} to join.</p>}
        <h2 className="tag soft">This week's ranking</h2>
        <Ranking places={rankThem(week.scores, new Map(everyone.map((p) => [p.id, p.streak])))} me={person.id} pictures={Object.fromEntries(everyone.map((p) => [p.id, p.picture]))} />
        {hides && joined.length > 1 && <p className="quiet">You're not in the ranking or on the graph, because you keep your hours private. You can <Link href="/profile">show them to friends and groups</Link>.</p>}
        {hidden.length > 0 && <p className="quiet">{names(hidden)} {hidden.length === 1 ? "keeps" : "keep"} their hours private.</p>}
        <div className="chips"><nav aria-label="How far back">{RANGES.map((r) => <Link key={r} href={`/friends?group=${group.id}&days=${r}`} scroll={false} aria-current={r === range ? "true" : undefined}>{r} days</Link>)}</nav></div>
        <h2 className="tag soft">Study time, adding up</h2>
        <p className="together"><b>{minutesText(together)}</b> {joined.length > 1 ? "together" : "so far"} in the last {range} days</p>
        <Race me={person.id} people={s.scores.map((p) => ({ id: p.id, name: p.name, values: p.daily }))} days={s.days.map((d) => ({ long: date(d, { weekday: "short", day: "numeric", month: "short" }), short: range === 7 ? date(d, { weekday: "short" }) : date(d, { day: "numeric", month: "short" }) }))} />
        <h2 className="tag soft">Day by day this week</h2>
        <WeekTable people={everyone} me={person.id} now={weekday(dayFor(zone))} />
        <Years me={person.id} people={everyone} years={years} />
        <GroupPeople group={group} me={person.id} friends={friends} room={MOST_PEOPLE - group.people.length} />
        {group.runs && <GroupSettings key={group.name} group={group} />}
        <div className="leave"><Leave id={group.id} alone={joined.length === 1} owns={group.owns} /></div>
    </>
  );
}
