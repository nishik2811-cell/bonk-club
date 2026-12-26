"use client";
import { useState } from "react";
import { minutesText } from "@/lib/days";

export type Series = { name: string; values: number[] };
const mark = (m: number) => m < 60 ? minutesText(m) : `${m / 60}h`; // 1.5h, because "1h 30 min" doesn't fit beside the chart
const STEPS = [15, 30, 60, 120, 180, 240, 360, 600, 1200, 1800, 3000, 6000]; // gridlines fall on round times
// Minutes a day, you beside one friend or the average of them all.
export function Daily({ days, you, them }: { days: { long: string; short: string }[]; you: Series; them: Series | null }) {
  const [on, set] = useState<number | null>(null), all = [you, ...(them ? [them] : [])];
  const most = Math.max(30, ...all.flatMap((s) => s.values)), step = STEPS.find((s) => most / s <= 4) ?? 360, top = Math.ceil(most / step) * step, every = days.length > 14 ? 5 : days.length > 7 ? 3 : 1;
  return (
    <>
      {them && <ul className="legend"><li><i className="you" />You</li><li><i className="them" />{them.name}</li></ul>}
      <div className="plot" aria-hidden="true" onPointerLeave={() => set(null)}>
        {Array.from({ length: top / step + 1 }, (_, i) => <div key={i} className="grid" style={{ bottom: `${(i * step / top) * 100}%` }}><span>{i ? mark(i * step) : 0}</span></div>)}
        <div className="cols">{days.map((d, i) => (
          <div key={i} className={on === i ? "on" : undefined} style={{ height: "100%" }} onPointerEnter={() => set(i)} onPointerDown={() => set(i)}>
            {all.map((s, k) => <i key={k} className={k ? "them" : "you"} style={{ height: `${(s.values[i] / top) * 100}%` }} />)}
            {(days.length - 1 - i) % every === 0 && <small>{d.short}</small>}
          </div>))}</div>
        {on !== null && <div className="tip" style={{ left: `${Math.min(86, Math.max(14, ((on + 0.5) / days.length) * 100))}%` }}><b>{days[on].long}</b>{all.map((s, k) => <span key={k}>{k ? s.name : "You"}<em style={{ fontStyle: "normal" }}>{minutesText(s.values[on])}</em></span>)}</div>}
      </div>
      <details className="table"><summary>Show as a table</summary><table><thead><tr><th scope="col">Day</th>{all.map((s, k) => <th key={k} scope="col">{k ? s.name : "You"}</th>)}</tr></thead><tbody>{days.map((d, i) => <tr key={i}><th scope="row">{d.long}</th>{all.map((s, k) => <td key={k}>{minutesText(s.values[i])}</td>)}</tr>)}</tbody></table></details>
    </>
  );
}

export type Runner = { id: string; name: string; values: number[] };
const TALL = 240, GAP = 17; // px: the graph's height, and the least room a name needs
// Everyone's study time adding up, one line each. You and one person you pick are in colour; more colours than that can't be told apart by everyone, so the rest are grey with their names on.
export function Race({ days, people, me }: { days: { long: string; short: string }[]; people: Runner[]; me: string }) {
  const sums = people.map((p) => { let n = 0; return { ...p, sums: p.values.map((v) => (n += v)), total: p.values.reduce((a, b) => a + b, 0) }; }).sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
  const [picked, pick] = useState(() => sums.find((p) => p.id !== me)?.id), [over, set] = useState<number | null>(null), on = over !== null && over < days.length ? over : null; // fewer days may be showing since it was touched
  const most = Math.max(30, sums[0]?.total ?? 0), step = STEPS.find((s) => most / s <= 4) ?? 12000, top = Math.ceil(most / step) * step, every = days.length > 14 ? 5 : days.length > 7 ? 3 : 1;
  const color = (id: string) => (id === me ? "you" : id === picked ? "them" : ""), say = (p: Runner) => (p.id === me ? "You" : p.name);
  const at = sums.map((p) => TALL * (1 - p.total / top)); // where each name goes: beside its line, moved apart when they're close
  for (let i = 1; i < at.length; i++) at[i] = Math.max(at[i], at[i - 1] + GAP);
  for (let i = at.length - 1, floor = TALL; i >= 0; i--, floor -= GAP) at[i] = Math.min(at[i], floor);
  const x = (i: number) => ((i + 0.5) / days.length) * 100, order = [...sums].sort((a, b) => Number(!!color(a.id)) - Number(!!color(b.id)) || Number(a.id === me) - Number(b.id === me));
  const now = on === null ? [] : [...sums].sort((a, b) => b.sums[on] - a.sums[on]);
  return (
    <>
      <div className="plot race" aria-hidden="true" style={{ height: TALL }} onPointerLeave={() => set(null)}>
        {Array.from({ length: top / step + 1 }, (_, i) => <div key={i} className="grid" style={{ bottom: `${(i * step / top) * 100}%` }}><span>{i ? mark(i * step) : 0}</span></div>)}
        <svg viewBox={`0 0 100 ${top}`} preserveAspectRatio="none">{order.map((p) => <polyline key={p.id} className={color(p.id)} points={p.sums.map((v, i) => `${x(i)},${top - v}`).join(" ")} />)}</svg>
        {order.filter((p) => color(p.id)).map((p) => <b key={p.id} className={color(p.id)} style={{ left: `${x(on ?? days.length - 1)}%`, bottom: `${(p.sums[on ?? days.length - 1] / top) * 100}%` }} />)}
        <div className="cols">{days.map((d, i) => <div key={i} className={on === i ? "on" : undefined} style={{ height: "100%" }} onPointerEnter={() => set(i)} onPointerDown={() => set(i)}>{(days.length - 1 - i) % every === 0 && <small>{d.short}</small>}</div>)}</div>
        {sums.map((p, i) => <span key={p.id} className={`end ${color(p.id)}`} style={{ top: at[i] }}>{say(p)}</span>)}
        {on !== null && <div className="tip" style={{ left: `${Math.min(80, Math.max(16, x(on)))}%` }}><b>By {days[on].long}</b>{now.map((p) => <span key={p.id}>{say(p)}<em style={{ fontStyle: "normal" }}>{minutesText(p.sums[on])}</em></span>)}</div>}
      </div>
      <ul className="ranks">{sums.map((p) => {
        const row = <><s className={color(p.id)} /><b>{say(p)}</b><strong>{minutesText(p.total)}</strong></>;
        return <li key={p.id}>{p.id === me ? <div>{row}</div> : <button type="button" aria-pressed={p.id === picked} onClick={() => pick(p.id)}>{row}</button>}</li>;
      })}</ul>
      {people.length > 2 && <p className="quiet">Pick a name to colour their line.</p>}
      <details className="table"><summary>Show as a table</summary><div><table><thead><tr><th scope="col">Day</th>{sums.map((p) => <th key={p.id} scope="col">{say(p)}</th>)}</tr></thead><tbody>{days.map((d, i) => <tr key={i}><th scope="row">{d.long}</th>{sums.map((p) => <td key={p.id}>{minutesText(p.values[i])}</td>)}</tr>)}</tbody></table></div></details>
    </>
  );
}
