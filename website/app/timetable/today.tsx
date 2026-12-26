import Link from "next/link";
import { clock, type Class } from "@/lib/timetable";

// Today's classes, with the one that's on now marked. Without a timetable it's one quiet line.
export function ClassesToday({ classes, day, now }: { classes: Class[]; day: number; now: number }) {
  const mine = classes.filter((c) => c.day === day);
  if (!classes.length) return <p className="quiet"><Link href="/timetable">Add your class timetable</Link> from a photo to see today&apos;s classes here.</p>;
  return (
    <section>
      <h2 className="tag soft"><Link href="/timetable">Classes today</Link></h2>
      {mine.length ? <ul className="classes">{mine.map((c, i) => <li key={i} className={c.to <= now ? "past" : c.from <= now ? "on" : undefined}><span>{clock(c.from)}–{clock(c.to)}</span><div><b>{c.name}</b>{(c.room || c.teacher) && <small>{[c.room, c.teacher].filter(Boolean).join(" · ")}</small>}</div>{c.from <= now && now < c.to && <em>Now</em>}</li>)}</ul> : <p>No classes today.</p>}
    </section>
  );
}
