import { Badge } from "../badge";
import { minutesText } from "@/lib/days";
import { BADGES, type Facts } from "@/lib/profile";

export const Numbers = ({ f }: { f: Facts }) => (
  <dl className="numbers">
    <div><dt>Streak</dt><dd>{f.streak} <small>{f.streak === 1 ? "day" : "days"}</small></dd></div>
    <div><dt>Best streak</dt><dd>{f.best} <small>{f.best === 1 ? "day" : "days"}</small></dd></div>
    <div><dt>On the timer</dt><dd>{minutesText(f.minutes)}</dd></div>
    <div><dt>Full days</dt><dd>{f.days}</dd></div>
  </dl>
);
export function Badges({ got, locked }: { got: string[]; locked: boolean }) {
  const rest = Object.keys(BADGES).filter((b) => !got.includes(b));
  return (
    <>
      <h2 className="tag soft">Badges · {got.length} of {Object.keys(BADGES).length}</h2>
      {!got.length && !locked && <p className="quiet">None yet.</p>}
      <ul className="badges" data-cursor="COLLECT THEM ALL">{[...got, ...(locked ? rest : [])].map((b) => <li key={b}><Badge badge={b} got={got.includes(b)} /><b>{BADGES[b].name}</b><small>{BADGES[b].how}{!got.includes(b) && <span className="sr">, not earned yet</span>}</small></li>)}</ul>
    </>
  );
}
