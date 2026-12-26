// Study bots, so there's always someone around. They're ordinary rows in users with bot_at set: how far their days have been played.
// Nothing runs while nobody's here: the next visit fills in what they've done since. The same day always comes out the same.
import type { Query } from "./db.ts";
import { addDays, dayFor, weekday } from "./days.ts";
import { hit, lastWhy, HITS, type Hit } from "./friends.ts";
import { makeGroup } from "./groups.ts";
import { award, facts, share } from "./profile.ts";

const ZONE = "Asia/Kolkata", HISTORY = 14;
type Bot = { name: string; goal: string; target: number; blocks: string[]; least: number; most: number; off: number; lengths: number[]; subjects: string[]; says: string[]; hits?: true;
  habit: { title: string; days: number; at: string; keeps: number } }; // keeps: how often they really do it
export const BOTS: Bot[] = [
  { name: "Riya", goal: "Study", target: 75, blocks: ["06:05", "14:05"], least: 3, most: 6, off: 0.05, lengths: [25, 25, 30, 45], subjects: ["Biology", "Organic chemistry", "Physics", "Biology", "Mock test"],
    says: ["up before the sun", "one more chapter", "done, going for a walk", "ok that was a lot", "biology is mostly memorising names"], habit: { title: "Morning walk", days: 127, at: "07:50", keeps: 0.92 } },
  { name: "Ishaan", goal: "Coding", target: 60, blocks: ["10:35", "17:35"], least: 2, most: 5, off: 0.1, lengths: [25, 30, 45, 45], subjects: ["Algorithms", "Web project", "Maths", "Web project"],
    says: ["it finally compiled", "bugs: 0, me: 1", "your turn", "deleted more than I wrote", "legs day AND coding"], hits: true, habit: { title: "Gym", days: 0b0010101, at: "19:15", keeps: 0.8 } },
  { name: "Myra", goal: "Exam prep", target: 50, blocks: ["20:35"], least: 1, most: 4, off: 0.25, lengths: [25], subjects: ["History", "Economics", "English"], // the one who slacks off
    says: ["did it at the last minute", "night owl things", "I said I'd do it and I did", "coffee helped"], habit: { title: "Read 10 pages", days: 127, at: "23:20", keeps: 0.6 } },
];
const wave = (n: number) => Math.abs(Math.sin(n * 12.9898) * 43758.5453) % 1;
const luck = (b: Bot, day: string, what: number) => wave((Date.parse(day) / 864e5 % 5000) * 7.13 + BOTS.indexOf(b) * 101 + what * 0.37);
const username = (b: Bot) => `${b.name.toLowerCase()}_bot`;
const clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
// Nobody starts on the dot, takes the same break every time, or studies every single day.
export function roundsOf(b: Bot, day: string) {
  if (luck(b, day, 1) < b.off) return [];
  const count = b.least + Math.floor(luck(b, day, 2) * (b.most - b.least + 1)), all = [];
  for (const [i, block] of b.blocks.entries()) {
    const [h, m] = block.split(":").map(Number), n = Math.floor((count + b.blocks.length - 1 - i) / b.blocks.length), subject = b.subjects[Math.floor(luck(b, day, 3 + i) * b.subjects.length)];
    for (let r = 0, at = h * 60 + m + Math.floor(luck(b, day, 5 + i) * 35); r < n; r++) {
      const minutes = b.lengths[Math.floor(luck(b, day, 10 + i * 10 + r) * b.lengths.length)];
      all.push({ username: username(b), day, at: clock(at), round: r % 4 + 1, minutes, subject });
      at += minutes + 5 + Math.floor(luck(b, day, 40 + i * 10 + r) * 10);
    }
  }
  return all;
}

export type BotHit = { to: string; name: string; kind: Hit; why: string };
// Gives back who got hit, so they can be told.
export async function wakeBots(q: Query, now = new Date()): Promise<BotHit[]> {
  const today = dayFor(ZONE, now), first = addDays(today, 1 - HISTORY), days = Array.from({ length: HISTORY }, (_, i) => addDays(first, i));
  // The email isn't one anybody can type, so nobody can sign in as them or send them mail.
  await q(`with made as (insert into users (name, email, username, time_zone, email_verified_at, created_at, bot_at) select b.name, 'bot:' || b.username, b.username, $2, now(), $3::timestamptz, $3::timestamptz
       from jsonb_to_recordset($1::text::jsonb) as b(name text, username text) where not exists (select 1 from users u where u.username = b.username) on conflict do nothing returning id, username)
     insert into goals (user_id, title, days, target_minutes, starts_on) select made.id, g.title, g.days, g.target, $4::date from made join jsonb_to_recordset($5::text::jsonb) as g(username text, title text, days int, target int) using (username)`,
    [JSON.stringify(BOTS.map((b) => ({ name: b.name, username: username(b) }))), ZONE, new Date(now.getTime() - HISTORY * 864e5).toISOString(), first,
      JSON.stringify(BOTS.flatMap((b) => [{ username: username(b), title: b.goal, days: 127, target: b.target }, { username: username(b), title: b.habit.title, days: b.habit.days, target: null }]))]);
  // They answer a little after you ask, like anyone would.
  await Promise.all([q("update friendships f set accepted_at = now() from users u where u.id = f.to_id and u.bot_at is not null and f.accepted_at is null and f.declined_at is null and not f.taken_back and f.created_at < now() - interval '1 minute'"),
    q("update group_members m set joined_at = now() from users u where u.id = m.user_id and u.bot_at is not null and m.joined_at is null and exists (select 1 from group_members o where o.group_id = m.group_id and o.joined_at is not null)"),
    q(`insert into checkins (goal_id, day) select g.id, h.day from jsonb_to_recordset($1::text::jsonb) as h(username text, title text, day date, at time) join users u on u.username = h.username and u.bot_at is not null
       join goals g on g.user_id = u.id and g.title = h.title and g.target_minutes is null where (h.day + h.at) at time zone '${ZONE}' <= $2::timestamptz and h.day >= g.starts_on on conflict do nothing`,
      [JSON.stringify(days.flatMap((day) => BOTS.filter((b) => b.habit.days & (1 << weekday(day)) && luck(b, day, 7) < b.habit.keeps).map((b) => ({ username: username(b), title: b.habit.title, day, at: b.habit.at })))), now.toISOString()])]);
  // One statement, so two visits at once can't both add the same round.
  const began = await q<{ id: string; username: string }>(
    `with old as (select id, username, bot_at from users where bot_at < $2::timestamptz for update skip locked), played as (update users u set bot_at = $2::timestamptz from old where u.id = old.id)
     insert into sessions (goal_id, user_id, day, subject, round, planned_minutes, started_at)
     select g.id, old.id, r.day, r.subject, r.round, r.minutes, x.at from old join jsonb_to_recordset($1::text::jsonb) as r(username text, day date, at time, round int, minutes int, subject text) using (username) join goals g on g.user_id = old.id and g.target_minutes is not null
       cross join lateral (select (r.day + r.at) at time zone '${ZONE}' as at) x where x.at > old.bot_at and x.at <= $2::timestamptz order by x.at returning user_id::text as id, (select username from old where old.id = user_id) as username`,
    [JSON.stringify(days.flatMap((d) => BOTS.flatMap((b) => roundsOf(b, d)))), now.toISOString()]);
  const landed: BotHit[] = [];
  for (const [id, name] of new Map(began.map((b) => [b.id, b.username]))) {
    const b = BOTS.find((x) => username(x) === name)!, f = await facts(q, id, ZONE, now), n = Date.parse(today) / 864e5;
    await award(q, id, f);
    if (f.done_today && luck(b, today, 8) < 0.6 && !(await q("select 1 from stories where user_id = $1 and kind = 'day' and created_at > now() - interval '20 hours'", [id])).length)
      await share(q, id, { kind: "day", title: "Finished everything today" }, b.says[Math.floor(luck(b, today, 9) * b.says.length)]);
    // Any of them hits back. Ishaan also starts it, but only in the evening where they are, and only with people who've been here lately. hit() has the other rules, like never while they're studying.
    const slack = await q<{ id: string }>(`select u.id::text from friends f join users u on u.id = f.friend_id where f.user_id = $1 and u.bot_at is null and (exists (select 1 from pokes p where p.from_id = u.id and p.to_id = $1 and p.day = $3::date)
      or ($4::boolean and extract(hour from $2::timestamptz at time zone u.time_zone) between 17 and 21
        and exists (select 1 from goals g where g.user_id = u.id and (exists (select 1 from sessions s where s.goal_id = g.id and s.day > $3::date - 4) or exists (select 1 from checkins c where c.goal_id = g.id and c.day > $3::date - 4))))) order by u.id limit 30`, [id, now.toISOString(), today, Boolean(b.hits)]);
    for (const s of slack) { const kind = HITS[(n + Number(s.id)) % HITS.length]; if (!(await hit(q, id, ZONE, s.id, kind, now))) landed.push({ to: s.id, name: b.name, kind, why: await lastWhy(q, id, s.id) }); }
  }
  return landed;
}
// The ones you haven't added or asked.
export const spareBots = (q: Query, me: string) => q<{ id: string; name: string; username: string; picture: null }>(
  "select id::text, name, username, null as picture from users u where bot_at is not null and not exists (select 1 from friendships f where (f.from_id = $1 and f.to_id = u.id) or (f.to_id = $1 and f.from_id = u.id)) order by name", [me]);
export const hasCrew = async (q: Query, me: string) => (await q("select 1 from group_members m join group_members o using (group_id) join users u on u.id = o.user_id where m.user_id = $1 and m.joined_at is not null and u.bot_at is not null", [me])).length > 0;
// All three as friends, and a group with you in it. Null when you're in as many groups as you can be.
export async function startCrew(q: Query, me: string) {
  await q("insert into friendships (from_id, to_id, accepted_at) select $1, id, now() from users where bot_at is not null on conflict (least(from_id, to_id), greatest(from_id, to_id)) do update set accepted_at = coalesce(friendships.accepted_at, now()), declined_at = null", [me]);
  const bots = await q<{ id: string }>("select id::text from users where bot_at is not null"), group = await makeGroup(q, me, "Study crew", bots.map((b) => b.id));
  if (group) await q("update group_members set joined_at = now() where group_id = $1 and joined_at is null", [group]);
  return group;
}
