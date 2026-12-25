import { redirect } from "next/navigation";
import { Hero } from "../hero";
import { AimForm, AimList } from "./aims";
import { GoalForm } from "./goal-form";
import { GoalList } from "./goal-list";
import { aimsOf } from "@/lib/aims";
import { dayFor } from "@/lib/days";
import { query } from "@/lib/db";
import { MOST_GOALS, myGoals } from "@/lib/goals";
import { me } from "@/lib/session";

export default async function Goals() {
  const person = await me();
  if (!person) redirect("/sign-in");
  const today = dayFor(person.time_zone), [goals, aims] = await Promise.all([myGoals(query, person.id, today), aimsOf(query, person.id, person.id)]);
  return (
    <>
      <Hero on="goals">
        <h1>{goals.length ? "Your goals" : "What do you want to keep up?"}</h1>
      </Hero>
      <section className="page">
        {goals.length > 0 && <><h2 className="tag soft">Every day</h2><GoalList goals={goals} today={today} /></>}
        {goals.length < MOST_GOALS && (goals.length ? <details className="add"><summary>Add another goal</summary><GoalForm /></details> : <GoalForm />)}
        <h2 className="tag soft">Long term</h2>
        {aims.length > 0 ? <AimList aims={aims} today={today} /> : <p className="quiet">Something bigger to work towards, like a semester, an exam or a race.</p>}
        <details className="add"><summary>Add a long-term goal</summary><AimForm today={today} /></details>
      </section>
    </>
  );
}
