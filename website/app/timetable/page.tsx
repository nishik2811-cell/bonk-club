import { redirect } from "next/navigation";
import { Hero } from "../hero";
import { Timetable } from "./timetable-ui";
import { dayFor, weekday } from "@/lib/days";
import { query } from "@/lib/db";
import { me } from "@/lib/session";
import { canRead, timetableOf } from "@/lib/timetable";

export const maxDuration = 300; // reading a photo can take a minute or two

export default async function Page() {
  const person = await me();
  if (!person) redirect("/sign-in");
  return (
    <>
      <Hero on="timetable"><h1>Timetable</h1></Hero>
      <section className="page"><Timetable saved={await timetableOf(query, person.id)} today={weekday(dayFor(person.time_zone))} reads={canRead()} /></section>
    </>
  );
}
