import Link from "next/link";
import { redirect } from "next/navigation";
import { DayList } from "../day-list";
import { Badge } from "../badge";
import { FriendRows, LatelyHit } from "../friends/friends-ui";
import { Hero } from "../hero";
import { Classroom } from "../classroom";
import { DayTick, PlanToday } from "../planner/parts";
import { ClassesToday } from "../timetable/today";
import { ExamList, Todos } from "../calendar/calendar-ui";
import { examsOf, inDays, todosOf } from "@/lib/calendar";
import { minutes, timetableOf } from "@/lib/timetable";
import { addDays, dayFor, weekday } from "@/lib/days";
import { query } from "@/lib/db";
import { dayItems, myGoals } from "@/lib/goals";
import { friendsNow, lately } from "@/lib/friends";
import { award, BADGES, badgesOf, facts } from "@/lib/profile";
import { activePlans, topicsOf } from "@/lib/plan";
import { progress } from "@/lib/progress";
import { me } from "@/lib/session";
import { timerNow } from "@/lib/timer";

const longDay = (day: string) => new Intl.DateTimeFormat("en", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(day + "T12:00:00Z"));

export default async function Today({ searchParams }: { searchParams: Promise<{ classroom?: string }> }) {
  const person = await me();
  if (!person) redirect("/sign-in");
  const today = dayFor(person.time_zone), before = addDays(today, -1);
  await award(query, person.id, await facts(query, person.id, person.time_zone));
  const [items, earlier, goals, [mine], friends, badges, plans, classes, { timer }] = await Promise.all([dayItems(query, person.id, today), dayItems(query, person.id, before), myGoals(query, person.id, today), progress(query, person.id, [person.id], person.time_zone), friendsNow(query, person.id, person.time_zone), badgesOf(query, person.id), activePlans(query, person.id, today), timetableOf(query, person.id), timerNow(query, person.id)]);
  const [todos, exams, hits] = await Promise.all([todosOf(query, person.id, today), examsOf(query, person.id, today), lately(query, person.id, today)]);
  const topics = await Promise.all(plans.map((p) => topicsOf(query, p.id)));
  const now = minutes(new Intl.DateTimeFormat("en-GB", { timeZone: person.time_zone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date()));
  const fresh = badges.filter((b) => b.fresh).at(-1)?.badge;
  const done = items.filter((i) => i.done).length, doneBefore = earlier.filter((i) => i.done).length;
  const streak = mine && mine.streak > 0 && <><b>{mine.streak}-day streak</b>{items.length > 0 && done < items.length && " · finish today to make it " + (mine.streak + 1)}</>;
  const heading = !items.length ? (goals.length ? "Nothing set for today." : `Welcome, ${person.name}.`) : done === items.length ? "All done today." : `${done} of ${items.length} done`;
  const top = <Hero on="today"><p className="tag">{longDay(today)}</p><h1>{heading}</h1>{streak && <p className="streak-line">{streak}</p>}</Hero>;
  return (
    <>
      {top}
      <section className="page">
        {items.length > 0 && <DayList items={items} day={today} timer={timer?.state === "studying" || timer?.state === "paused" ? timer.goal_id ?? "0" : ""} under={Object.fromEntries(plans.map((p, i) => [p.goal_id!, <PlanToday key={p.id} plan={p} topics={topics[i]} today={today} under />]))} ticks={Object.fromEntries(plans.map((p, i) => [p.goal_id!, <DayTick key={p.id} plan={p} topics={topics[i]} today={today} day={today} />]))} />}
        {plans.map((p, i) => !items.some((x) => x.line === p.goal_id) && <PlanToday key={p.id} plan={p} topics={topics[i]} today={today} title />)}
        {!items.length && (goals.length ? <p>Enjoy the day off. Days with nothing set don't break your streak.</p> : <p>Start with one thing you want to keep up. <Link href="/goals">Add your first goal</Link></p>)}
        <ClassesToday classes={classes} day={weekday(today)} now={now < 240 ? now + 1440 : now} />
        <h2 className="big">To do</h2>
        <Todos todos={todos} today={today} />
        <p className="quiet"><Link href="/todo">Your whole to-do list</Link>, with your plans and long-term goals</p>
        {exams.length > 0 && <><h2 className="tag soft"><Link href="/calendar">Exams coming up</Link></h2><ExamList exams={exams.slice(0, 4).map((e) => ({ ...e, when: inDays(e.day, today) }))} /></>}
        <Classroom person={person} said={(await searchParams).classroom} />
        {earlier.length > 0 && (
          <details className="earlier" open={Boolean(mine?.rescue)}>
            <summary>Yesterday: {doneBefore} of {earlier.length} done</summary>
            {mine && mine.rescue > 1 ? <p className="rescue">Did you do these but forget to tick them? Fill in yesterday before 4am to keep your {mine.rescue}-day streak.</p>
              : <p className="quiet">Forgot to tick something? You can still fill in yesterday until 4am.</p>}
            <DayList items={earlier} day={before} />
          </details>
        )}
        {fresh && <Link className="earned" href="/profile"><Badge badge={fresh} /><span><b>New badge: {BADGES[fresh].name}</b><small>Share it with your friends</small></span></Link>}
        <h2 className="tag soft">Friends today</h2>
        {friends.length ? <FriendRows friends={friends} /> : <p className="quiet"><Link href="/friends">Find your friends</Link> to see how their day is going.</p>}
        <LatelyHit hits={hits} today={today} />
      </section>
    </>
  );
}
