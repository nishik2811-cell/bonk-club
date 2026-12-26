// The admin page: numbers for the whole site, who's on it, banning, and how many plans people get. It's only for the site's own
// address, and only once that account has signed in with Google, so a password someone else set for it is never enough.
// It shows counts, never what anyone wrote, studied or planned.
import type { Query } from "./db.ts";
import { PLAN_LIMIT, PLANS } from "./plan.ts";
import { MAIL } from "./site.ts";

export const MOST_ALLOWED = 200;
const ADMIN = `exists (select 1 from users a where a.id = $1 and a.email = '${MAIL}' and a.google_sub is not null and a.banned_at is null)`;
export const isAdmin = async (q: Query, me: string) => (await q(`select 1 where ${ADMIN}`, [me])).length > 0;

// Out everywhere at once, Desk Cat and notifications too. Nothing is deleted, so it can be undone. Not the admin, whoever runs the site, or a bot.
export const ban = async (q: Query, me: string, id: string) => (await q(`with b as (update users set banned_at = now() where id = $2 and banned_at is null and bot_at is null and not runs_group and email <> '${MAIL}' and ${ADMIN} returning id),
  out as (delete from logins where user_id in (select id from b)) select id from b`, [me, id])).length > 0;
export const unban = async (q: Query, me: string, id: string) => (await q(`update users set banned_at = null where id = $2 and ${ADMIN} returning id`, [me, id])).length > 0;

// How many new plans in 30 days: for one person, or for everyone who has no number of their own. Empty goes back to the usual.
export const cleanPlans = (typed: string) => { const t = typed.trim(); return t === "" ? null : /^\d{1,3}$/.test(t) && Number(t) <= MOST_ALLOWED ? Number(t) : undefined; };
export const plansFor = async (q: Query, me: string, id: string, n: number | null) => (await q(`update users set plan_limit = $3 where id = $2 and bot_at is null and ${ADMIN} returning id`, [me, id, n])).length > 0;
export const plansForAll = async (q: Query, me: string, n: number | null) => (await q(`insert into site (plans) select $2::int where ${ADMIN} on conflict (one) do update set plans = excluded.plans returning 1`, [me, n ?? PLANS])).length > 0;

export type Member = { id: string; name: string; username: string; email: string; joined: string; seen: string | null; banned: boolean; own: number | null; most: number; made: number; safe: boolean };
export const MOST_SHOWN = 100; // ponytail: the most recent ones; the search finds the rest
export const members = (q: Query, find = "") => q<Member>(`select u.id::text, u.name, u.username, u.email, u.created_at::date::text as joined, u.seen_on::text as seen, u.banned_at is not null as banned, u.plan_limit as own, ${PLAN_LIMIT} as most,
    (select count(*)::int from plans p where p.user_id = u.id and p.problem is null and p.created_at > now() - interval '30 days') as made, u.runs_group or u.email = '${MAIL}' as safe
  from users u where u.bot_at is null and u.email_verified_at is not null and ($1 = '' or strpos(lower(u.name || ' ' || u.username || ' ' || u.email), lower($1)) > 0)
  order by u.seen_on desc nulls last, u.id desc limit ${MOST_SHOWN}`, [find]);

export type Stats = { people: number; fresh: number; today: number; week: number; banned: number; minutes: number; minutes_week: number; plans: number; chats: number; groups: number; hits: number; cats: number; classrooms: number };
export async function stats(q: Query) {
  const real = "from users u where u.bot_at is null and u.email_verified_at is not null", here = "(now() at time zone u.time_zone)::date", time = "from studied s join goals g on g.id = s.goal_id join users u on u.id = g.user_id where u.bot_at is null";
  const [[all], days] = await Promise.all([
    q<Stats>(`select (select count(*) ${real})::int as people, (select count(*) ${real} and u.created_at > now() - interval '7 days')::int as fresh, (select count(*) ${real} and u.seen_on >= ${here})::int as today, (select count(*) ${real} and u.seen_on > ${here} - 7)::int as week,
      (select count(*) ${real} and u.banned_at is not null)::int as banned, (select coalesce(sum(s.seconds), 0) / 60 ${time})::int as minutes, (select coalesce(sum(s.seconds), 0) / 60 ${time} and s.day > current_date - 7)::int as minutes_week,
      (select count(*) from plans where created_at > now() - interval '30 days')::int as plans, (select count(*) from plan_chat where mine and at > now() - interval '30 days')::int as chats, (select count(*) from study_groups)::int as groups,
      (select count(*) from pokes p join users u on u.id = p.from_id where u.bot_at is null)::int as hits, (select count(distinct user_id) from logins where kind = 'notch' and expires_at > now())::int as cats, (select count(*) from classroom)::int as classrooms`),
    q<{ day: string; minutes: number }>(`select d::date::text as day, (select coalesce(sum(s.seconds), 0) / 60 ${time} and s.day = d::date)::int as minutes from generate_series(current_date - 13, current_date, interval '1 day') as d order by d`)]);
  return { ...all, days };
}
