import { after } from "next/server";
import { checkClassroom, hideWork, showWork } from "./classroom-actions";
import { CheckButton } from "./classroom-ui";
import type { Person } from "@/lib/auth";
import { dueText, hiddenWork, homeworkOf, isStale, linkOf, sync } from "@/lib/classroom";
import { query } from "@/lib/db";
import { TROUBLE } from "@/lib/named";
import { googleReady } from "@/lib/google";

const SAID: Record<string, string> = {
  unticked: "Classroom needs at least two boxes ticked: your classes and your course work. Try once more.",
  stopped: "Google didn't connect it. If it said your college doesn't allow it, only your college can change that.",
};
const Connect = ({ again }: { again?: boolean }) => <form action="/auth/classroom" method="post"><button className="small">{again ? "Connect again" : "Connect Classroom"}</button></form>;

// Unsubmitted work with a due date, only ever for the person it belongs to.
export async function Classroom({ person, said }: { person: Person; said?: string }) {
  const link = await linkOf(query, person.id), now = Date.now();
  if (!link) {
    if (!googleReady()) return person.runs_group ? <p className="quiet">Google Classroom can show up here once the site has its Google keys. Only you see this note.</p> : null;
    return <section className="connect"><div><b>See what&apos;s due</b><small>Connect Google Classroom with your college account. It can only read, and only you see it.</small>{said && SAID[said] && <p className="problem" role="alert">{SAID[said]}</p>}</div><Connect /></section>;
  }
  if (await isStale(query, person.id)) after(() => sync(query, person.id));
  const [work, hidden] = await Promise.all([homeworkOf(query, person.id), hiddenWork(query, person.id)]), late = work.filter((w) => w.due < now), next = work.filter((w) => w.due >= now);
  const List = ({ of }: { of: typeof work }) => <ul className="homework">{of.map((w) => <li key={w.id} className={w.due < now ? "late" : undefined}><div>{w.link ? <a href={w.link} target="_blank" rel="noopener noreferrer">{w.title}<span className="sr"> (opens Classroom)</span></a> : <b>{w.title}</b>}<small>{w.course}</small></div><span>{dueText(w.due, now, person.time_zone)}</span><form action={hideWork.bind(null, w.id)}><button className="plain">Hide<span className="sr"> {w.title}</span></button></form></li>)}</ul>;
  return (
    <section>
      <h2 className="tag soft">Due in Classroom</h2>
      {link.expired && <div className="connect"><div><b>Classroom needs connecting again</b><small>Google ends the connection now and then. This list may be out of date.</small></div><Connect again /></div>}
      {link.problem && !link.expired && <div className="connect"><div><b>Classroom couldn&apos;t be read</b><small>{TROUBLE[link.problem]}{work.length > 0 && " This list may be out of date."}</small></div>{link.problem === "blocked" && <Connect again />}</div>}
      {next.length > 0 ? <List of={next.slice(0, 5)} /> : !link.problem && !link.expired && <p>Nothing due that you haven&apos;t handed in.</p>}
      {next.length > 5 && <details><summary>{next.length - 5} more</summary><List of={next.slice(5)} /></details>}
      {late.length > 0 && <details><summary>{late.length} past the due date</summary><List of={late} /></details>}
      {hidden > 0 && <form action={showWork} className="linked"><small>{hidden} hidden here. {hidden === 1 ? "It's" : "They're"} still in Classroom.</small><button className="plain">Show again</button></form>}
      {!link.expired && <form action={checkClassroom} className="linked"><small>{link.checked ? `Checked ${new Intl.DateTimeFormat("en-GB", { timeZone: person.time_zone, hour: "2-digit", minute: "2-digit" }).format(link.checked)}` : "Checking…"}</small><CheckButton /></form>}
    </section>
  );
}
