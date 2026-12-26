import { redirect } from "next/navigation";
import { Scroll } from "./scroll";
import { Top } from "./top";
import { dayFor, minutesText, weekday } from "@/lib/days";
import { examsOf, inDays, todosOf } from "@/lib/calendar";
import { query } from "@/lib/db";
import { dayItems, myGoals } from "@/lib/goals";
import { friendsNow } from "@/lib/friends";
import { activePlans, newPlan, nowOn, pace, topicsOf } from "@/lib/plan";
import { named } from "@/lib/named";
import { progress } from "@/lib/progress";
import { inbox, me } from "@/lib/session";
import { timetableOf } from "@/lib/timetable";

export default async function Home() {
  const person = await me();
  if (!person) redirect("/sign-in");
  const today = dayFor(person.time_zone);
  const [items, goals, [mine], friends, { asks }, plans, draft, classes] = await Promise.all([dayItems(query, person.id, today), myGoals(query, person.id, today), progress(query, person.id, [person.id], person.time_zone), friendsNow(query, person.id, person.time_zone), inbox(), activePlans(query, person.id, today), newPlan(query, person.id, today), timetableOf(query, person.id)]);
  const [[exam], todos] = await Promise.all([examsOf(query, person.id, today), todosOf(query, person.id, today)]), open = todos.filter((t) => !t.done).length;
  const [plan] = plans, topics = plan ? await topicsOf(query, plan.id) : [], stuck = plans.some((p) => !pace(p, today).fits);
  const studying = friends.filter((f) => f.doing === "studying").length, study = items.filter((i) => i.target_minutes), done = items.filter((i) => i.done).length;
  const some = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
  const lessons = classes.filter((c) => c.day === weekday(today) && c.kind !== "break").length;
  return (
    <Scroll says={{
      study: study.length ? `${minutesText(study.reduce((n, i) => n + i.minutes, 0))} of ${minutesText(study.reduce((n, i) => n + i.target_minutes!, 0))}` : "Start a round",
      today: items.length ? (done === items.length ? "All done" : `${done} of ${items.length} done`) : "Nothing set",
      todo: open ? some(open, "thing") : "Your list, plans and goals",
      calendar: exam ? `${exam.subject} ${inDays(exam.day, today).toLowerCase()}` : "Exams and to-dos",
      timetable: classes.length ? (lessons ? `${lessons} ${lessons === 1 ? "class" : "classes"} today` : "No classes today") : "Add your classes",
      week: mine?.streak ? `${mine.streak}-day streak` : "No streak yet",
      goals: goals.length ? some(goals.length, "goal") : "Add your first",
      friends: asks ? some(asks, "request") : studying ? `${studying} focusing now` : friends.length ? some(friends.length, "friend") : "Find yours",
      planner: draft?.state === "draft" ? "Your plan is ready" : stuck ? "A plan needs a choice" : plans.length > 1 ? some(plans.length, "plan") : plan ? ((topics[nowOn(plan)] && named(topics[nowOn(plan)])) ?? "Your plan") : draft?.state === "working" ? "Writing your plan" : "Plan with AI",
      cat: "A cat for your screen",
      profile: `@${person.username}`,
    }}><Top /></Scroll>
  );
}
