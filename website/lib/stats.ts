// The numbers behind the Week page: who studied how much, day by day, and what on.
// Give it the viewer and their friends. Anyone who keeps their numbers to themselves is left out, and so are goals the viewer may not see.
import type { Query } from "./db.ts";
import { addDays, dayFor, weekday } from "./days.ts";
import type { Hit } from "./friends.ts";
import { DAYS } from "./progress.ts";
import { may } from "./sees.ts";

export const RANGES = [7, 14, 30], GRID_WEEKS = 12;
export type Score = { id: string; name: string; username: string; rank: number; minutes: number; byHand: number; done: number; total: number; hits: Partial<Record<Hit, number>>; taken: number; given: number; daily: number[]; grid: (number | null)[] };
export type Stats = { days: string[]; gridDays: string[]; scores: Score[] };

export async function stats(q: Query, viewer: string, ids: string[], zone: string, range: number, now = new Date()): Promise<Stats> {
  const today = dayFor(zone, now), days = Array.from({ length: range }, (_, i) => addDays(today, i - range + 1));
  const start = addDays(today, -weekday(today) - (GRID_WEEKS - 1) * 7), gridDays = Array.from({ length: GRID_WEEKS * 7 }, (_, i) => addDays(start, i));
  const people = await q<{ id: string; name: string; username: string; time_zone: string }>(`select u.id::text, u.name, u.username, u.time_zone from users u where u.id = any($1::bigint[]) and u.email_verified_at is not null and ${may("u.id", "u.sees", "$2::bigint")} order by u.name, u.id`, [ids, viewer]);
  const who = people.map((p) => p.id);
  const [study, went, hits] = await Promise.all([
    q<{ id: string; day: string; seconds: number; by_hand: number }>(
      `select g.user_id::text as id, s.day::text, sum(s.seconds)::int as seconds,
         coalesce((select sum(x.added_minutes) from sessions x join goals y on y.id = x.goal_id where y.user_id = g.user_id and x.day = s.day and ${may("y.user_id", "y.sees", "$4::bigint")}), 0)::int as by_hand
       from studied s join goals g on g.id = s.goal_id where g.user_id = any($1::bigint[]) and s.day between $2::date and $3::date and ${may("g.user_id", "g.sees", "$4::bigint")} group by g.user_id, s.day`, [who, days[0], today, viewer]),
    q<{ id: string; day: string; done: number; total: number }>(`with ${DAYS} select user_id::text as id, day::text, done, total from days where day >= least($4::date, $5::date)`,
      [who, people.map((p) => dayFor(p.time_zone, now)), viewer, days[0], start]),
    q<{ from_id: string; to_id: string; kind: Hit; n: number }>("select from_id::text, to_id::text, kind, count(*)::int as n from pokes where (to_id = any($1::bigint[]) or from_id = any($1::bigint[])) and day between $2::date and $3::date group by 1, 2, 3", [who, days[0], today]),
  ]);
  const scores = people.map((p): Score => {
    const mine = new Map(study.filter((s) => s.id === p.id).map((s) => [s.day, s])), set = new Map(went.filter((w) => w.id === p.id).map((w) => [w.day, w]));
    const daily = days.map((d) => Math.floor((mine.get(d)?.seconds ?? 0) / 60)), sum = (f: (d: string) => number) => days.reduce((n, d) => n + f(d), 0);
    const took: Score["hits"] = {};
    for (const h of hits) if (h.to_id === p.id) took[h.kind] = (took[h.kind] ?? 0) + h.n;
    return {
      hits: took, taken: Object.values(took).reduce((a, b) => a + b, 0), given: hits.reduce((n, h) => n + (h.from_id === p.id ? h.n : 0), 0),
      id: p.id, name: p.name, username: p.username, rank: 0, daily, minutes: daily.reduce((a, b) => a + b, 0), byHand: sum((d) => mine.get(d)?.by_hand ?? 0),
      done: sum((d) => Number(set.has(d) && set.get(d)!.done === set.get(d)!.total)), total: sum((d) => Number(set.has(d) && (d !== today || set.get(d)!.done === set.get(d)!.total))),
      grid: gridDays.map((d) => { const x = set.get(d); return x ? x.done / x.total : null; }),
    };
  }).sort((a, b) => b.minutes - a.minutes);
  for (const s of scores) s.rank = 1 + scores.filter((o) => o.minutes > s.minutes).length; // the same time is the same place
  return { days, gridDays, scores };
}
export const MOST_SUBJECTS = 5;
export async function subjects(q: Query, id: string, zone: string, range: number, now = new Date()) {
  const today = dayFor(zone, now);
  const all = (await q<{ name: string; seconds: number }>(
    `select min(name) as name, sum(seconds)::int as seconds from (
       select coalesce(s.subject, g.title) as name, coalesce(s.added_minutes * 60, greatest(0, least(s.planned_minutes * 60, floor(extract(epoch from coalesce(s.ended_at, s.paused_at, now()) - s.started_at) - s.paused_seconds)::int))) as seconds
       from sessions s join goals g on g.id = s.goal_id where g.user_id = $1 and s.day between $2::date and $3::date) x group by lower(name) having sum(seconds) >= 60 order by 2 desc, 1`, [id, addDays(today, 1 - range), today]))
    .map((s) => ({ name: s.name, minutes: Math.floor(s.seconds / 60) }));
  const rest = all.slice(MOST_SUBJECTS).reduce((n, s) => n + s.minutes, 0);
  return rest ? [...all.slice(0, MOST_SUBJECTS), { name: "Everything else", minutes: rest }] : all;
}
