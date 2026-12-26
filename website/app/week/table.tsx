import { More } from "../more";
import { minutesText, WEEKDAYS } from "@/lib/days";
import type { Mark, Progress } from "@/lib/progress";

const SAYS: Record<Mark, string> = { done: "all done", part: "partly done", missed: "missed", open: "not done yet", off: "nothing set", ahead: "still to come" };
const Dot = ({ mark }: { mark: Mark }) => (
  <svg className={`dot ${mark}`} viewBox="0 0 20 20" role="img" aria-label={SAYS[mark]}>
    {mark === "off" || mark === "ahead" ? <circle cx="10" cy="10" r="1.500" /> : <circle cx="10" cy="10" r="8" />}
    {mark === "part" && <path d="M10 2a8 8 0 0 1 0 16z" />}
  </svg>
);
// Everyone's week, a dot a day. "now" is which weekday it is, Monday first.
export const WeekTable = ({ people, me, now }: { people: Progress[]; me: string; now: number }) => (
  <>
    <table className="week">
      <thead>
        <tr><th scope="col"><span className="sr">Name</span></th>
          {WEEKDAYS.map((d, i) => <th key={d} scope="col" className={i === now ? "now" : undefined}><abbr title={d}>{d[0]}</abbr></th>)}
          <th scope="col" className="number">Streak</th><th scope="col" className="number">Focused</th></tr>
      </thead>
      <tbody>
        <More columns={10}>{people.map((p) => (
          <tr key={p.id}>
            <th scope="row">{p.name}{p.id === me && <small> you</small>}</th>
            {p.week.map((m, i) => <td key={i} className={i === now ? "now" : undefined}><Dot mark={m} /></td>)}
            <td className="number streak">{p.shows ? <><b>{p.streak}</b> {p.streak === 1 ? "day" : "days"}</> : "–"}</td>
            <td className="number studied">{p.minutes ? minutesText(p.minutes) : "–"}</td>
          </tr>
        ))}</More>
      </tbody>
    </table>
    <ul className="key" aria-hidden="true">{(["done", "part", "missed", "off"] as Mark[]).map((m) => <li key={m}><Dot mark={m} />{SAYS[m]}</li>)}</ul>
  </>
);
