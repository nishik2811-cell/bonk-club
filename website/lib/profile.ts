// Profiles: what someone has done so far, the badges that earns, and the stories they share about it.
import type { Query } from "./db.ts";
import { PICTURE } from "./picture.ts";
import { dayFor, minutesText } from "./days.ts";
import { DAYS } from "./progress.ts";
import { may } from "./sees.ts";

export type Facts = { streak: number; best: number; days: number; minutes: number; longest: number; rounds: number; early: boolean; friends: number; done_today: boolean; today: number };
// Badges count time from the timer only, so nobody can type their way to 100 hours.
export async function facts(q: Query, id: string, zone: string, now = new Date(), viewer = id): Promise<Facts> {
  const today = dayFor(zone, now);
  const [[d], [s], [f]] = await Promise.all([
    q(`with ${DAYS}, runs as (select *, count(*) filter (where done < total and day < today) over (order by day) as run from days),
       each as (select run, count(*) filter (where done = total)::int as n from runs group by run)
       select coalesce((select max(n) from each), 0)::int as best, coalesce((select n from each order by run desc limit 1), 0)::int as streak,
         (select count(*) from days where done = total)::int as days, exists (select 1 from days where day = today and done = total) as done_today`, [[id], [today], viewer]),
    q(`with r as (select s.day, s.started_at, s.planned_minutes * 60 as planned,
           greatest(0, least(s.planned_minutes * 60, extract(epoch from coalesce(s.ended_at, s.paused_at, now()) - s.started_at) - s.paused_seconds)) as secs
         from sessions s join goals g on g.id = s.goal_id where s.user_id = $1 and s.started_at is not null and g.target_minutes is not null and ${may("g.user_id", "g.sees", "$3::bigint")}),
       per as (select day, sum(secs) as secs, count(*) filter (where secs >= planned)::int as full_rounds from r group by day)
       select (coalesce(sum(secs), 0) / 60)::int as minutes, (coalesce(max(secs), 0) / 60)::int as longest, coalesce(max(full_rounds), 0)::int as rounds,
         exists (select 1 from r where secs >= planned and extract(hour from started_at at time zone $2) between 4 and 6) as early from per`, [id, zone, viewer]),
    q(`select (select count(*) from friends x join users u on u.id = x.friend_id where x.user_id = $1 and u.bot_at is null)::int as friends,
       coalesce((select sum(s.seconds) / 60 from studied s join goals g on g.id = s.goal_id where g.user_id = $1 and s.day = $2::date and ${may("g.user_id", "g.sees", "$3::bigint")}), 0)::int as today`, [id, today, viewer]),
  ]);
  return { ...d, ...s, ...f } as Facts;
}

type Badge = { name: string; how: string; mark: string; got: (f: Facts) => boolean };
const streak = (n: number): Badge => ({ name: `${n}-day streak`, how: `Finish ${n} days in a row`, mark: `${n} DAYS`, got: (f) => f.best >= n });
const hours = (n: number): Badge => ({ name: `${n} hours`, how: `Focus for ${n} hours with the timer`, mark: `${n} HOURS`, got: (f) => f.minutes >= n * 60 });
export const BADGES: Record<string, Badge> = {
  "first-day": { name: "First full day", how: "Finish everything you set for a day", mark: "DAY ONE", got: (f) => f.days >= 1 },
  "streak-3": streak(3), "streak-7": streak(7), "streak-30": streak(30), "streak-100": streak(100),
  "hours-10": hours(10), "hours-50": hours(50), "hours-100": hours(100),
  "rounds-4": { name: "Four rounds", how: "Finish 4 rounds in one day", mark: "4 ROUNDS", got: (f) => f.rounds >= 4 },
  "big-day": { name: "Big day", how: "Focus for 4 hours in one day", mark: "4 HOURS", got: (f) => f.longest >= 240 },
  "early": { name: "Early bird", how: "Start and finish a round before most people are up, from 4 to 7am", mark: "4–7 AM", got: (f) => f.early },
  "friends-3": { name: "Good company", how: "Have 3 friends here", mark: "3 FRIENDS", got: (f) => f.friends >= 3 },
};
// Hands out what's been earned. Once earned, a badge stays.
export async function award(q: Query, id: string, f: Facts) {
  const got = Object.keys(BADGES).filter((b) => BADGES[b].got(f));
  if (got.length) await q("insert into badges (user_id, badge) select $1, unnest($2::text[]) on conflict do nothing", [id, got]);
}
export const badgesOf = async (q: Query, id: string) =>
  (await q<{ badge: string; earned_at: Date; fresh: boolean }>("select badge, earned_at, earned_at > now() - interval '24 hours' as fresh from badges where user_id = $1 order by earned_at, badge", [id])).filter((b) => BADGES[b.badge]);

// ---- stories
export const STORY_HOURS = 24, MOST_STORIES = 10;
const LIVE = `created_at > now() - interval '${STORY_HOURS} hours'`;
export type Offer = { kind: string; title: string };
// What there is to share right now. The words come from here, never from the form, so a story is always true.
export function offers(f: Facts, badges: string[], reached: { id: string; title: string }[] = []): Offer[] {
  return [
    ...reached.map((a) => ({ kind: `aim-${a.id}`, title: `Reached “${a.title}”` })),
    ...(f.done_today ? [{ kind: "day", title: "Finished everything today" }] : []),
    ...(f.today >= 10 ? [{ kind: "study", title: `Focused for ${minutesText(f.today)} today` }] : []),
    ...(f.streak >= 2 ? [{ kind: "streak", title: `${f.streak}-day streak` }] : []),
    ...badges.filter((b) => BADGES[b]).reverse().map((b) => ({ kind: b, title: `Earned “${BADGES[b].name}”` })),
  ];
}
export async function share(q: Query, id: string, offer: Offer, caption: string) {
  const words = caption.normalize("NFC").replace(/[\p{Cc}\p{Cf}]/gu, "").replace(/\s+/g, " ").trim().slice(0, 80);
  // Sharing the same thing again replaces it, so nobody's story fills up with copies.
  await q(`delete from stories where user_id = $1 and kind = $2 and ${LIVE}`, [id, offer.kind]);
  const made = await q(`insert into stories (user_id, kind, title, caption) select $1, $2, $3, nullif($4, '') where (select count(*) from stories where user_id = $1 and ${LIVE}) < $5 returning id`, [id, offer.kind, offer.title, words, MOST_STORIES]);
  return made.length > 0;
}
export const unshare = (q: Query, id: string, story: string) => q("delete from stories where id = $2 and user_id = $1", [id, story]);

export type Story = { id: string; kind: string; title: string; caption: string | null; at: number; seen: boolean; by: string[] };
export type Ring = { id: string; name: string; username: string; picture: string | null; mine: boolean; fresh: boolean; stories: Story[] };
// Yours and your friends', nobody else's. Only you see who has looked at yours.
export async function rings(q: Query, me: string): Promise<Ring[]> {
  const rows = await q<Story & { user_id: string; name: string; username: string; picture: string | null }>(
    `select s.id::text, s.user_id::text, u.name, u.username, ${PICTURE}, s.kind, s.title, s.caption, (extract(epoch from s.created_at) * 1000)::float8 as at,
       exists (select 1 from story_views v where v.story_id = s.id and v.user_id = $1) as seen,
       case when s.user_id = $1 then coalesce((select json_agg(w.name order by w.name) from story_views v join users w on w.id = v.user_id where v.story_id = s.id), '[]') else '[]' end as by
     from stories s join users u on u.id = s.user_id where s.${LIVE} and (s.user_id = $1 or exists (select 1 from friends f where f.user_id = $1 and f.friend_id = s.user_id)) order by s.created_at, s.id`, [me]);
  const all: Ring[] = [];
  for (const { user_id, name, username, picture, ...s } of rows) {
    let r = all.find((x) => x.id === user_id);
    if (!r) all.push(r = { id: user_id, name, username, picture, mine: user_id === me, fresh: false, stories: [] });
    r.stories.push(s); r.fresh ||= !s.seen && !r.mine;
  }
  return all.sort((a, b) => Number(b.mine) - Number(a.mine) || Number(b.fresh) - Number(a.fresh) || b.stories.at(-1)!.at - a.stories.at(-1)!.at);
}
export const sawStory = (q: Query, me: string, story: string) =>
  q(`insert into story_views (story_id, user_id) select s.id, $1 from stories s join friends f on f.user_id = $1 and f.friend_id = s.user_id where s.id = $2 and s.${LIVE} on conflict do nothing`, [me, story]);
