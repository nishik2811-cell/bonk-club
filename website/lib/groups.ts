// Study groups: a few people who all see each other's progress, whether or not they're all friends with each other.
// Whoever made it runs it, and can make others admins. Admins ask their friends in, take people out, and change the name and icon.
// Everyone can ask people in too, if an admin allows it. If whoever runs it leaves, the next admin does, or else whoever joined first.
import type { Query } from "./db.ts";
import { dayFor, weekday } from "./days.ts";
import { LINK, PAIR, type Link, type Someone } from "./friends.ts";
import { isPicture, newKey } from "./picture.ts";
import { progress } from "./progress.ts";
import { stats, year, type Score } from "./stats.ts";

export const MOST_PEOPLE = 8, MOST_GROUPS = 10; // more lines than this can't be told apart on one graph
export type GroupRow = { id: string; name: string; joined: boolean; people: string[]; picture: string | null };
export type Member = Omit<Someone, "picture"> & { joined: boolean; link: Link; role: "runs" | "admin" | null };
export type Adds = "admins" | "all";
export type Group = { id: string; name: string; picture: string | null; owns: boolean; runs: boolean; adds: Adds; may_add: boolean; people: Member[] }; // owns: made it, or took over. runs: that, or an admin

export const cleanName = (s: string) => s.normalize("NFC").replace(/[\p{Cc}\p{Cf}]/gu, "").replace(/\s+/g, " ").trim().slice(0, 40);
const OWNER = "(select r.user_id from group_members r join users u on u.id = r.user_id where r.group_id = $2 and r.joined_at is not null and u.bot_at is null order by r.role desc, r.joined_at, r.user_id limit 1)", OWNS = `${OWNER} = $1`; // never a bot
const RUNS = `(${OWNS} or exists (select 1 from group_members a where a.group_id = $2 and a.user_id = $1 and a.joined_at is not null and a.role > 0))`;
const ADDS = `(${RUNS} or exists (select 1 from group_members a join study_groups s on s.id = a.group_id where s.id = $2 and a.user_id = $1 and a.joined_at is not null and s.adds = 'all'))`;
const EMPTY = "not exists (select 1 from group_members o join users u on u.id = o.user_id where o.group_id = g.id and o.joined_at is not null and u.bot_at is null)";
const SOMEONE_IN = "exists (select 1 from group_members o where o.group_id = m.group_id and o.joined_at is not null)";

// Null when they already have as many groups as anyone needs.
export async function makeGroup(q: Query, me: string, name: string, friends: string[]): Promise<string | null> {
  const [g] = await q<{ id: string }>(
    `with g as (insert into study_groups (name) select $2 where (select count(*) from group_members where user_id = $1 and joined_at is not null) < ${MOST_GROUPS} returning id),
       mine as (insert into group_members (group_id, user_id, joined_at, role) select id, $1, now(), 2 from g),
       theirs as (insert into group_members (group_id, user_id) select g.id, f.friend_id from g, friends f where f.user_id = $1 and f.friend_id = any($3::bigint[]) limit ${MOST_PEOPLE - 1})
     select id::text from g`, [me, name, friends]);
  return g?.id ?? null;
}
export const askIn = (q: Query, me: string, group: string, friends: string[]) => q(
  `insert into group_members (group_id, user_id) select $2, f.friend_id from friends f
   where f.user_id = $1 and f.friend_id = any($3::bigint[]) and ${ADDS} and not exists (select 1 from group_members x where x.group_id = $2 and x.user_id = f.friend_id)
   limit greatest(0, ${MOST_PEOPLE} - (select count(*) from group_members where group_id = $2)) on conflict do nothing`, [me, group, friends]);
export const join = async (q: Query, me: string, group: string) =>
  (await q(`update group_members m set joined_at = now() where m.user_id = $1 and m.group_id = $2 and m.joined_at is null and ${SOMEONE_IN} returning 1`, [me, group])).length > 0;
export const takeOut = (q: Query, me: string, group: string, them: string) => q(`delete from group_members where group_id = $2 and user_id = $3 and user_id <> $1 and ${RUNS} and (${OWNS} or (role = 0 and user_id <> ${OWNER}))`, [me, group, them]); // admins can't take each other out
export const removeGroup = (q: Query, me: string, group: string) => q(`delete from study_groups where id = $2 and ${OWNS}`, [me, group]); // for everyone in it
// Only whoever runs it can. It also marks them as the one who does, so an admin who joined earlier can't take their place.
export const setAdmin = (q: Query, me: string, group: string, them: string, on: boolean) => q(
  `update group_members m set role = case when m.user_id = $1 then 2 else $4::int end where m.group_id = $2 and m.user_id in ($1, $3) and m.joined_at is not null and $1::bigint <> $3::bigint and ${OWNS}
     and exists (select 1 from users b where b.id = $3 and b.bot_at is null)`, [me, group, them, on ? 1 : 0]);
export const saveGroup = async (q: Query, me: string, group: string, name: string, adds: Adds) => (await q(`update study_groups set name = $3, adds = $4 where id = $2 and ${RUNS} returning 1`, [me, group, name, adds])).length > 0;
export async function saveIcon(q: Query, me: string, group: string, image: Uint8Array | null) {
  if (image && !isPicture(image)) return false;
  return (await q(`update study_groups set picture_key = $3, picture = $4 where id = $2 and ${RUNS} returning 1`, [me, group, image && newKey(), image])).length > 0;
}
// Also how you say no to being asked. A group nobody is left in goes away.
export async function leave(q: Query, me: string, group: string) {
  await q("delete from group_members where user_id = $1 and group_id = $2", [me, group]);
  await q(`delete from study_groups g where g.id = $1 and ${EMPTY}`, [group]);
}

// The ones you're in, and the ones waiting for your answer.
export const myGroups = (q: Query, me: string) => q<GroupRow>(
  `select g.id::text, g.name, g.picture_key as picture, m.joined_at is not null as joined,
     (select json_agg(u.name order by x.joined_at, u.id) from group_members x join users u on u.id = x.user_id where x.group_id = g.id and x.joined_at is not null and u.id <> $1) as people
   from group_members m join study_groups g on g.id = m.group_id where m.user_id = $1 and ${SOMEONE_IN} order by g.name, g.id`, [me]).then((all) => all.map((g) => ({ ...g, people: g.people ?? [] })));
// Null unless you've joined it: being asked in shows you who's there, not how they're doing.
export async function groupFor(q: Query, me: string, group: string): Promise<Group | null> {
  const [g] = await q<Omit<Group, "people">>(`select g.id::text, g.name, g.picture_key as picture, g.adds, ${OWNS} as owns, ${RUNS} as runs, ${ADDS} as may_add from study_groups g join group_members m on m.group_id = g.id where g.id = $2 and m.user_id = $1 and m.joined_at is not null`, [me, group]);
  if (!g) return null;
  return { ...g, people: await q<Member>(`select u.id::text, u.name, u.username, m.joined_at is not null as joined, case when u.id = ${OWNER} then 'runs' when m.role > 0 then 'admin' end as role, ${LINK} from group_members m join users u on u.id = m.user_id ${PAIR} where m.group_id = $2 order by m.joined_at nulls last, u.id`, [me, group]) };
}

// You as the others see you, so your private goals don't count here and everyone in the group gets the same numbers.
async function asSeen<T>(me: string, ids: string[], get: (viewer: string, ids: string[]) => Promise<T[]>) {
  const other = ids.find((i) => i !== me);
  return other ? (await Promise.all([get(me, ids.filter((i) => i !== me)), get(other, [me])])).flat() : get(me, ids);
}
export const groupProgress = (q: Query, me: string, ids: string[], zone: string, now = new Date()) => asSeen(me, ids, (v, who) => progress(q, v, who, zone, now));
export async function groupStats(q: Query, me: string, ids: string[], zone: string, range: number, now = new Date()) {
  let days: string[] = [];
  const scores = await asSeen(me, ids, async (v, who) => { const s = await stats(q, v, who, zone, range, now); days = s.days; return s.scores; });
  return { days, scores };
}
export const groupYear = async (q: Query, me: string, ids: string[], zone: string, now = new Date()) => Object.fromEntries(await asSeen(me, ids, async (v, who) => Object.entries(await year(q, v, who, zone, now))));
// The group's own ranking, from Monday on. Finishing your days counts as much as long hours, so showing up beats cramming once.
export const POINTS = { hour: 10, day: 10, streak: 7 }; // for an hour studied, for a finished day, and the most a streak adds (1 a day)
export type Place = { id: string; name: string; rank: number; points: number; minutes: number; byHand: number; full: number; streak: number };
export const pointsFor = (minutes: number, full: number, streak: number) => Math.floor((minutes * POINTS.hour) / 60) + full * POINTS.day + Math.min(streak, POINTS.streak);
export function rankThem(scores: Pick<Score, "id" | "name" | "minutes" | "byHand" | "done">[], streaks: Map<string, number>): Place[] {
  const all = scores.map((s) => { const streak = streaks.get(s.id) ?? 0; return { id: s.id, name: s.name, minutes: s.minutes, byHand: s.byHand, full: s.done, streak, points: pointsFor(s.minutes, s.done, streak) }; });
  return all.map((p) => ({ ...p, rank: 1 + all.filter((o) => o.points > p.points).length })).sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name)); // the same points are the same place
}
export const daysThisWeek = (zone: string, now = new Date()) => weekday(dayFor(zone, now)) + 1;
