// How everyone is doing: streaks, the week, and today. Always worked out from what was set and what was
// done, never stored, so filling in yesterday or taking back a tick can't leave a wrong number behind.
import type { Query } from "./db.ts";
import { addDays, dayFor, weekday } from "./days.ts";
import { PICTURE } from "./picture.ts";
import { may } from "./sees.ts";

export type Mark = "done" | "part" | "missed" | "open" | "off" | "ahead";
export type Progress = {
  id: string; name: string; username: string; picture: string | null;
  day: string;       // their own today
  streak: number;
  rescue: number;    // the streak they'd have by finishing yesterday, or 0 if yesterday is fine
  today: { done: number; total: number };
  week: Mark[];      // Monday to Sunday
  minutes: number;   // studied this week
  shows: boolean;    // whether their streak and hours are for this viewer
};

// ponytail: goes through every day since each person joined. Fine for about 10 friends over years; keep a daily summary if it ever gets slow.
// $1 the people, $2 their todays, $3 who is looking. Goals the viewer may not see are left out altogether, as if they weren't there.
export const DAYS = `
  p as (select * from unnest($1::bigint[], $2::date[]) as p(user_id, today)),
  asked as (
    select p.user_id, p.today, d.day::date as day,
      case when g.target_minutes is null then exists (select 1 from checkins c where c.goal_id = g.id and c.day = d.day::date)
           else coalesce((select sum(s.seconds) from studied s where s.goal_id = g.id and s.day = d.day::date), 0) >= g.target_minutes * 60 end as done
    from p join goals g on g.user_id = p.user_id
    cross join lateral generate_series(g.starts_on::timestamp, least(g.ends_on, p.today)::timestamp, interval '1 day') as d(day)
    where ${may("g.user_id", "g.sees", "$3::bigint")} and g.days & (1 << (extract(isodow from d.day)::int - 1)) > 0),
  days as (select user_id, today, day, count(*)::int as total, (count(*) filter (where done))::int as done from asked group by user_id, today, day)`;

// Says who to look up every time, so nobody's progress is ever sent to someone who isn't their friend by accident.
export async function progress(q: Query, viewer: string, ids: string[], viewerZone: string, now = new Date()): Promise<Progress[]> {
  const people = await q<{ id: string; name: string; username: string; picture: string | null; time_zone: string; shows: boolean }>(
    `select u.id::text, u.name, u.username, ${PICTURE}, u.time_zone, ${may("u.id", "u.sees", "$2::bigint")} as shows from users u where u.email_verified_at is not null and u.id = any($1::bigint[]) order by u.created_at, u.id`, [ids, viewer]);
  const todays = people.map((p) => dayFor(p.time_zone, now)); // each person's own today
  const viewerToday = dayFor(viewerZone, now), monday = addDays(viewerToday, -weekday(viewerToday));
  const args = [people.map((p) => p.id), todays, viewer];

  const [streaks, days, minutes] = await Promise.all([
    // A streak is every finished day since the last missed one. Days with nothing set never show up here, and today can't be missed yet.
    q<{ user_id: string; streak: number; rescue: number }>(
      `with ${DAYS},
       missed as (select user_id, max(day) filter (where done < total and day < today) as last, max(day) filter (where done < total and day < today - 1) as before from days group by user_id)
       select d.user_id::text,
         (count(*) filter (where d.done = d.total and d.day > coalesce(m.last, '-infinity')))::int as streak,
         (case when m.last = max(d.today) - 1 then 1 + count(*) filter (where d.done = d.total and d.day > coalesce(m.before, '-infinity')) else 0 end)::int as rescue
       from days d join missed m using (user_id) group by d.user_id, m.last, m.before`, args),
    q<{ user_id: string; day: string; total: number; done: number }>(
      `with ${DAYS} select user_id::text, day::text, total, done from days where day >= $4::date and day <= $4::date + 6 or day = today`, [...args, monday]),
    q<{ user_id: string; minutes: number }>(
      `select g.user_id::text, (sum(s.seconds) / 60)::int as minutes from studied s join goals g on g.id = s.goal_id where s.day between $1::date and $1::date + 6 and g.user_id = any($2::bigint[]) and ${may("g.user_id", "g.sees", "$3::bigint")} group by g.user_id`, [monday, args[0], viewer]),
  ]);

  return people.map((p, i) => {
    const mine = new Map(days.filter((d) => d.user_id === p.id).map((d) => [d.day, d])), today = todays[i], s = streaks.find((x) => x.user_id === p.id);
    const mark = (day: string): Mark => {
      const d = mine.get(day);
      if (day > today) return "ahead";
      if (!d) return "off";
      if (d.done === d.total) return "done";
      return d.done ? "part" : day === today ? "open" : "missed";
    };
    return {
      id: p.id, name: p.name, username: p.username, picture: p.picture, day: today, shows: p.shows, streak: (p.shows && s?.streak) || 0, rescue: (p.shows && s?.rescue) || 0,
      today: { done: mine.get(today)?.done ?? 0, total: mine.get(today)?.total ?? 0 },
      week: Array.from({ length: 7 }, (_, n) => mark(addDays(monday, n))),
      minutes: (p.shows && minutes.find((m) => m.user_id === p.id)?.minutes) || 0,
    };
  });
}
