import { Face } from "../stories";
import { minutesText } from "@/lib/days";
import { POINTS, type Place } from "@/lib/groups";

const points = (n: number) => `${n} ${n === 1 ? "point" : "points"}`;
// The top three on a podium, then everyone with what they got their points for.
export function Ranking({ places, me, pictures }: { places: Place[]; me: string; pictures: Record<string, string | null> }) {
  const top = places.filter((p) => p.points > 0).slice(0, 3), say = (p: Place) => (p.id === me ? "You" : p.name);
  return (
    <>
      <p className="quiet">{POINTS.hour} points for every hour, {POINTS.day} for every day you finish, and 1 for each day of your streak, up to {POINTS.streak}. It starts again on Monday.</p>
      {top.length > 0 ? <div className="podium" aria-hidden="true" data-cursor="WHO'S NEXT?">{[top[1], top[0], top[2]].map((p, i) => p ? <div key={p.id} className={`place-${p.rank}`}><Face name={p.name} picture={pictures[p.id]} /><b>{say(p)}</b><small>{points(p.points)}</small><i>{p.rank}</i></div> : <div key={i} />)}</div>
        : <p>Nobody has any points yet this week.</p>}
      {top.length > 0 && <ol className="board places">{places.map((p) => (
        <li key={p.id} className={p.id === me ? "me" : undefined}><i>{p.rank}</i><div><b>{say(p)}</b><small>{[minutesText(p.minutes), `${p.full} full ${p.full === 1 ? "day" : "days"}`, p.streak > 0 && `${p.streak}-day streak`, p.byHand > 0 && `${minutesText(p.byHand)} added by hand`].filter(Boolean).join(" · ")}</small></div><strong>{points(p.points)}</strong></li>
      ))}</ol>}
    </>
  );
}
