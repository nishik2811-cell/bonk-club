// One database, two places it can live: a hosted Postgres when DATABASE_URL is set,
// otherwise a real Postgres running inside this process with its files in .data/ (development only).
import { createHash } from "node:crypto";
import { attachDatabasePool } from "@vercel/functions";

export type Row = Record<string, any>;
export type Query = <T extends Row = Row>(text: string, params?: unknown[]) => Promise<T[]>;

// ponytail: created on first use, fine while tables only get added; add proper migrations before changing a live column.
export const SCHEMA = `
create table if not exists users (
  id bigint generated always as identity primary key,
  name text not null,
  email text not null unique,
  email_verified_at timestamptz,
  password_hash text,
  google_sub text unique,
  time_zone text not null default 'UTC',
  runs_group boolean not null default false,
  failed_tries int not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists one_person_runs_group on users (runs_group) where runs_group;
create table if not exists logins (
  token_hash text primary key,
  user_id bigint not null references users on delete cascade,
  expires_at timestamptz not null
);
create table if not exists email_tokens (
  token_hash text primary key,
  user_id bigint not null references users on delete cascade,
  purpose text not null,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
alter table email_tokens add column if not exists tries int not null default 0; -- only for PINs, which are short enough to guess
-- Past days never change: editing a goal ends this row and adds one that starts tomorrow.
create table if not exists goals (
  id bigint generated always as identity primary key,
  user_id bigint not null references users on delete cascade,
  line bigint,                    -- the first version's id; empty on the first version itself
  title text not null,
  days smallint not null,         -- one bit per weekday, Monday first
  target_minutes int,             -- only for study goals; the rest are ticked off
  starts_on date not null,
  ends_on date                    -- the last day it counts
);
create index if not exists goals_by_person on goals (user_id);
create unique index if not exists one_next_version on goals (line, starts_on) where line is not null;
create table if not exists checkins (
  goal_id bigint not null references goals on delete cascade,
  day date not null,
  primary key (goal_id, day)
);
create table if not exists sessions (
  id bigint generated always as identity primary key,
  goal_id bigint not null references goals on delete cascade,
  day date not null,
  added_minutes int               -- typed in by hand; the timer adds its own columns later
);
create index if not exists sessions_by_goal on sessions (goal_id, day);
-- The timer. It stores times, never a ticking count, so it stays right if the page closes or the phone sleeps.
alter table sessions add column if not exists user_id bigint references users on delete cascade;
alter table sessions add column if not exists subject text;
alter table sessions alter column goal_id drop not null; -- a focus session can be for anything. Without a goal it counts towards nothing, and only they see what it is
alter table sessions add column if not exists round int;
alter table sessions add column if not exists planned_minutes int;
alter table sessions add column if not exists started_at timestamptz;
alter table sessions add column if not exists paused_at timestamptz;
alter table sessions add column if not exists paused_seconds int not null default 0;
alter table sessions add column if not exists ended_at timestamptz;
alter table sessions add column if not exists open boolean not null default false; -- the one timer a person has going
create unique index if not exists one_open_timer on sessions (user_id) where open;
alter table users add column if not exists focus_minutes int not null default 25;
alter table users add column if not exists break_minutes int not null default 5;
alter table users add column if not exists long_break_minutes int not null default 15;
-- Every bit of time, typed in or timed. A round is worth at most its planned length, however long it's left.
create or replace view timed as
  select goal_id, day, coalesce(added_minutes * 60, greatest(0, least(planned_minutes * 60,
    floor(extract(epoch from coalesce(ended_at, paused_at, now()) - started_at) - paused_seconds)::int))) as seconds from sessions;
-- Only the study. The timer works for the gym or a guitar too, but that time never counts as studying.
create or replace view studied as select goal_id, day, seconds from timed where exists (select 1 from goals g where g.id = goal_id and g.target_minutes is not null);
-- Friends. A request is a row nobody has accepted yet; there is only ever one row between two people.
alter table users add column if not exists username text unique;
update users set username = coalesce(nullif(left(regexp_replace(lower(name), '[^a-z0-9]+', '', 'g'), 14), ''), 'friend') || '-' || id where username is null;
create table if not exists friendships (
  from_id bigint not null references users on delete cascade,
  to_id bigint not null references users on delete cascade,
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  declined_at timestamptz,        -- kept, so someone who was turned down can't keep asking
  primary key (from_id, to_id),
  check (from_id <> to_id)
);
create unique index if not exists one_row_per_pair on friendships (least(from_id, to_id), greatest(from_id, to_id));
alter table users add column if not exists banned_at timestamptz; -- by the admin: can't sign in, and drops off everyone's lists until it's undone
create or replace view friends as
  select a.user_id, a.friend_id from (select from_id as user_id, to_id as friend_id from friendships where accepted_at is not null
  union all select to_id, from_id from friendships where accepted_at is not null) a where not exists (select 1 from users u where u.id = a.friend_id and u.banned_at is not null);
-- Study groups. Being asked in is a row without a joined_at; whoever joined first runs the group.
create table if not exists study_groups (
  id bigint generated always as identity primary key,
  name text not null
);
create table if not exists group_members (
  group_id bigint not null references study_groups on delete cascade,
  user_id bigint not null references users on delete cascade,
  joined_at timestamptz,
  primary key (group_id, user_id)
);
create index if not exists groups_by_person on group_members (user_id);
-- Who sees what someone shows their friends: their friends, and people who have joined a group they've joined. Hits and stories stay with "friends".
create or replace view close as
  select user_id, friend_id as other_id from friends
  union all select a.user_id, b.user_id from group_members a join group_members b using (group_id) where a.joined_at is not null and b.joined_at is not null and a.user_id <> b.user_id;
create table if not exists pokes (
  id bigint generated always as identity primary key,
  from_id bigint not null references users on delete cascade,
  to_id bigint not null references users on delete cascade,
  day date not null,              -- the day of the person being hit
  kind text not null check (kind in ('bonk', 'scratch', 'slipper')),
  created_at timestamptz not null default now(),
  seen_at timestamptz,
  unique (from_id, to_id, day)
);
-- Slaps became scratches.
alter table pokes drop constraint if exists pokes_kind_check;
update pokes set kind = 'scratch' where kind = 'slap';
alter table pokes add constraint pokes_kind_check check (kind in ('bonk', 'scratch', 'slipper'));
create index if not exists pokes_waiting on pokes (to_id) where seen_at is null;
alter table pokes add column if not exists told_at timestamptz; -- shown in the desktop notch; seen_at is for the site
alter table pokes add column if not exists why text; -- what it was for. Only older ones have none
create unique index if not exists pokes_one_a_day on pokes (to_id, day) where why is not null; -- whoever gets there first, even when two press at once
create table if not exists badges (
  user_id bigint not null references users on delete cascade,
  badge text not null,
  earned_at timestamptz not null default now(),
  primary key (user_id, badge)
);
create table if not exists stories (
  id bigint generated always as identity primary key,
  user_id bigint not null references users on delete cascade,
  kind text not null,             -- a badge's name, or streak, day or study
  title text not null,            -- written by the site from what really happened, never typed in
  caption text,
  created_at timestamptz not null default now()
);
create index if not exists stories_by_person on stories (user_id, created_at);
create table if not exists story_views (
  story_id bigint not null references stories on delete cascade,
  user_id bigint not null references users on delete cascade,
  primary key (story_id, user_id)
);
-- Who may see it: everyone on the site, friends, or only me.
alter table goals add column if not exists sees text not null default 'friends' check (sees in ('everyone', 'friends', 'me'));
alter table users add column if not exists sees text not null default 'friends' check (sees in ('everyone', 'friends', 'me')); -- streak, hours and badges
-- Long-term goals, with steps to tick off or hours to study.
create table if not exists aims (
  id bigint generated always as identity primary key,
  user_id bigint not null references users on delete cascade,
  title text not null,
  starts_on date not null,
  ends_on date not null,
  hours int,
  sees text not null default 'friends' check (sees in ('everyone', 'friends', 'me')),
  done_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists aims_by_person on aims (user_id);
create table if not exists aim_steps (
  id bigint generated always as identity primary key,
  aim_id bigint not null references aims on delete cascade,
  title text not null,
  done_at timestamptz
);
create index if not exists steps_by_aim on aim_steps (aim_id);
-- The notch app signs in with its own key, which works for the timer and nothing else.
alter table logins add column if not exists kind text not null default 'site';
-- The AI planner.
create table if not exists plans (
  id bigint generated always as identity primary key,
  user_id bigint not null references users on delete cascade,
  goal text not null,
  level text not null default '',
  weeks int not null,
  days smallint not null,
  minutes int not null,           -- the most time a day
  state text not null default 'working' check (state in ('working', 'draft', 'failed', 'active', 'ended')),
  problem text,
  note text,                      -- what the planner wants to say: whether it fits, or what it changed
  sources jsonb not null default '[]',
  goal_id bigint,                 -- the goal it fills in (the first version's id)
  starts_on date,
  ends_on date,
  created_at timestamptz not null default now()
);
drop index if exists one_active_plan; -- from when there was only ever one
create index if not exists plans_by_person on plans (user_id, state);
create unique index if not exists one_new_plan on plans (user_id) where state in ('working', 'draft', 'failed');
create table if not exists plan_days (
  plan_id bigint not null references plans on delete cascade,
  n int not null,                 -- 1, 2, 3…; which day it falls on follows from the time studied so far
  topic text not null,
  task text not null,
  sources jsonb not null default '[]',
  primary key (plan_id, n)
);
alter table plans add column if not exists base_minutes int not null default 5; -- what each topic is worth; below the most time a day, so there's room to catch up
alter table plans add column if not exists eased_on date;        -- the day it was given more room, which can't make that same day shorter
alter table plans add column if not exists trimming_at timestamptz; -- set while the AI is working on fewer topics
alter table plans add column if not exists trims int not null default 0;
-- Google Classroom, read only. Nobody but the person themself ever sees any of this.
create table if not exists classroom (
  user_id bigint primary key references users on delete cascade,
  token text not null,            -- encrypted; it can only read classes and the person's own work
  checked_at timestamptz,
  expired boolean not null default false
);
create table if not exists homework (
  user_id bigint not null references classroom on delete cascade,
  course_id text not null,
  id text not null,
  course text not null,
  title text not null,
  link text,
  due_at timestamptz not null,
  primary key (user_id, course_id, id)
);
create table if not exists pictures (
  user_id bigint primary key references users on delete cascade,
  key text not null unique,       -- its web address, new for every picture
  image bytea not null
);
create table if not exists pushes (  -- a phone or browser that shows notifications. Signing out there deletes it.
  endpoint text primary key,
  login text not null references logins on delete cascade,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
create table if not exists timetables (  -- only ever shown to the person it belongs to
  user_id bigint primary key references users on delete cascade,
  classes jsonb not null default '[]',
  month text,                     -- how many photos the AI has read for them and messages it answered, and in which month
  reads int not null default 0
);
alter table timetables add column if not exists talks int not null default 0;
-- Exams and one-off things to do. Only the person themself ever sees them.
create table if not exists exams (
  id bigint generated always as identity primary key,
  user_id bigint not null references users on delete cascade,
  subject text not null,
  day date not null,
  at time,                        -- when it starts, if they know
  feel smallint not null default 2 check (feel between 1 and 3), -- easy, okay, hard
  parts text not null default ''  -- what's hard about it, in their words
);
create index if not exists exams_by_person on exams (user_id, day);
create table if not exists todos (
  id bigint generated always as identity primary key,
  user_id bigint not null references users on delete cascade,
  title text not null,
  day date,
  done_on date
);
create index if not exists todos_by_person on todos (user_id);
alter table users add column if not exists bot_at timestamptz; -- only for the study bots in lib/bots.ts
alter table exams add column if not exists color text not null default 'orange'; -- in the calendar
alter table todos add column if not exists color text not null default 'grey';
alter table plans add column if not exists exams boolean not null default false; -- written around their exam dates
alter table plan_days add column if not exists exam_id bigint references exams on delete set null; -- the exam it's for: no use once that's over
alter table plans add column if not exists span int; -- how many days it runs for; without it, whole weeks
alter table plans add column if not exists daily_minutes int; -- what a normal day asks for: more than one topic when time is short. Without it, one topic
alter table plans add column if not exists lectures jsonb not null default '[]'; -- the lecture files they added: name, length, the words on their pages (shortened), and how long it should take
alter table todos add column if not exists days int not null default 0; -- the weekdays it comes back on, Monday first, from "day" on. 0 is once
alter table todos add column if not exists until date; -- the last day it can come back on
alter table plan_days add column if not exists done_on date; -- the day they ticked it off. Study time can also finish it: see now in plan.ts
alter table plans add column if not exists calendar jsonb; -- what they asked to have on their calendar: "all", or a list of topics. Empty until they've been asked
create table if not exists todo_ticks ( -- the days a repeating one was done, or was taken off
  todo_id bigint not null references todos on delete cascade,
  day date not null,
  skipped boolean not null default false,
  primary key (todo_id, day)
);
alter table friendships add column if not exists taken_back boolean not null default false; -- whoever asked changed their mind. Kept, so asking again doesn't nag
alter table group_members add column if not exists role smallint not null default 0; -- 2 runs it, 1 is an admin
alter table study_groups add column if not exists adds text not null default 'admins' check (adds in ('admins', 'all')); -- who can ask people in
alter table study_groups add column if not exists picture_key text unique;
alter table study_groups add column if not exists picture bytea;
alter table classroom add column if not exists problem text; -- why the last check didn't work, see TROUBLE in lib/named.ts
alter table homework add column if not exists hidden boolean not null default false; -- they don't want to see it here; it stays in Classroom
alter table users add column if not exists seen_on date; -- the last day they opened the site, in their own time zone
alter table users add column if not exists plan_limit int; -- new plans in 30 days, when the admin gave them their own number
create table if not exists site (one boolean primary key default true check (one), plans int not null); -- what the admin changed for everyone
create table if not exists plan_chat ( -- what was said about a plan
  id bigint generated always as identity primary key,
  plan_id bigint not null references plans on delete cascade,
  mine boolean not null,          -- theirs, or the planner's answer
  text text not null,
  at timestamptz not null default now()
);
create index if not exists chat_of_plan on plan_chat (plan_id, id);`;

export async function localDb(dir?: string): Promise<Query> {
  const { PGlite } = await import("@electric-sql/pglite");
  const db = new PGlite(dir);
  await db.exec(SCHEMA);
  return async (text, params) => (await db.query(text, params as any[])).rows as any;
}

// Sets the tables up once for each version of SCHEMA. Doing it on every start would lock them while other copies of the site are reading.
async function setUp(pool: import("pg").Pool) {
  const version = createHash("sha256").update(SCHEMA).digest("hex");
  const done = async (db: Pick<import("pg").Pool, "query">) => (await db.query("select 1 from set_up where version = $1", [version])).rows.length > 0;
  if (await done(pool).catch((e) => { if (e.code === "42P01") return false; throw e; })) return; // 42P01: a new database, no such table yet
  const db = await pool.connect();
  try {
    await db.query("begin");
    await db.query("select pg_advisory_xact_lock(7266)"); // copies starting together take turns, and the later ones find it done
    await db.query("create table if not exists set_up (version text primary key, at timestamptz not null default now())");
    if (!(await done(db))) {
      await db.query(SCHEMA);
      await db.query("insert into set_up (version) values ($1)", [version]);
    }
    await db.query("commit");
    db.release();
  } catch (e) { db.release(true); throw e; } // closing the connection undoes everything since "begin"
}

async function hostedDb(url: string): Promise<Query> {
  const { Pool } = (await import("pg")).default;
  // A connection can die without a word while Vercel has this copy paused. Give up after 10 seconds and drop it, so a refresh works.
  const pool = new Pool({ connectionString: url.replace(/sslmode=(require|prefer|verify-ca)\b/, "sslmode=verify-full"), /* what pg does anyway, without a warning in the log every time */ max: 5, connectionTimeoutMillis: 10_000, query_timeout: 10_000 });
  pool.on("error", (e) => console.error("Lost an idle database connection:", e.message)); // the database sleeps when quiet; without this the site would crash
  attachDatabasePool(pool); // closes idle connections before Vercel pauses this copy of the site
  await setUp(pool);
  return async (text, params) => (await pool.query(text, params as any[])).rows as any;
}

// Kept on globalThis so a code reload in development doesn't open the same files twice.
const shared = globalThis as { __db?: Promise<Query> };

export const query: Query = async (text, params) => {
  shared.__db ??= (async () => {
    if (process.env.DATABASE_URL) return hostedDb(process.env.DATABASE_URL);
    if (process.env.NODE_ENV === "production" && !process.env.ALLOW_LOCAL_DB) throw new Error("DATABASE_URL is not set");
    return localDb(process.env.LOCAL_DB_DIR || ".data");
  })().catch((e) => { shared.__db = undefined; throw e; }); // a failed start can be tried again
  return (await shared.__db)(text, params);
};
