import { minutesText } from "@/lib/days";
import { YEAR_WEEKS, type Square } from "@/lib/stats";

const date = (day: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en", { ...o, timeZone: "UTC" }).format(new Date(day + "T12:00:00Z"));
const SHADE = [0, 32, 54, 77, 100];
const shade = (level: number, color: string) => (level ? `color-mix(in srgb, ${color} ${SHADE[level]}%, var(--panel))` : "color-mix(in srgb, var(--line) 50%, var(--panel))");

// The last year, a square a day, like GitHub's. It slides sideways on a phone, starting at today.
function Year({ name, color, squares }: { name: string; color: string; squares: Square[] }) {
  const set = squares.filter((s, i) => s.total && (i < squares.length - 1 || s.done === s.total)), full = set.filter((s) => s.done === s.total).length;
  const says = `${name}: ${minutesText(squares.reduce((n, s) => n + s.minutes, 0))} studied, ${full} of ${set.length} days finished`;
  const months = squares.flatMap((s, i) => (i % 7 === 0 && (i === 0 || s.day.slice(0, 7) !== squares[i - 7].day.slice(0, 7)) ? [{ x: i / 7, name: date(s.day, { month: "short" }) }] : [])).filter((m, i, all) => !all[i + 1] || all[i + 1].x - m.x > 2); // a month with only a sliver showing has no room for its name
  const whole = (YEAR_WEEKS - 1) * 12, left = squares.length - (YEAR_WEEKS - 1) * 7;
  return (
    <div>
      <h3>{says}</h3>
      <div className="year"><svg viewBox={`0 0 ${YEAR_WEEKS * 12 + 24} 100`} role="img" aria-label={`${says} in the last year`}>
        <pattern id="empty-days" x="26" y="16" width="12" height="12" patternUnits="userSpaceOnUse"><rect width="10" height="10" rx="2" style={{ fill: shade(0, color) }} /></pattern>
        <rect x="26" y="16" width={whole} height="84" fill="url(#empty-days)" /><rect x={26 + whole} y="16" width="12" height={left * 12} fill="url(#empty-days)" />
        {months.map((m) => <text key={m.x} x={26 + m.x * 12} y="9">{m.name}</text>)}
        {["Mon", "Wed", "Fri"].map((d, i) => <text key={d} x="0" y={i * 24 + 25}>{d}</text>)}
        {squares.map((s, i) => (s.level > 0 || s.total > 0) && <rect key={s.day} className="day" x={26 + Math.floor(i / 7) * 12} y={(i % 7) * 12 + 16} width="10" height="10" rx="2" style={{ fill: shade(s.level, color) }}><title>{`${date(s.day, { weekday: "short", day: "numeric", month: "short" })}: ${minutesText(s.minutes)}${s.total ? `, ${s.done} of ${s.total} ${s.total === 1 ? "goal" : "goals"}` : ""}`}</title></rect>)}
      </svg></div>
    </div>
  );
}
// These people's years under each other, you in orange. Anyone who keeps theirs private isn't in years, so they're left out.
export function Years({ me, people, years }: { me: string; people: { id: string; name: string }[]; years: Record<string, Square[]> }) {
  return (
    <>
      <h2 className="tag soft">The last year</h2>
      <div className="weeks">{people.map((p) => years[p.id] && <Year key={p.id} name={p.id === me ? "You" : p.name} color={p.id === me ? "var(--you)" : "var(--them)"} squares={years[p.id]} />)}</div>
      <p className="quiet shades">Less <svg viewBox="0 0 58 10" aria-hidden="true">{SHADE.map((_, i) => <rect key={i} x={i * 12} width="10" height="10" rx="2" style={{ fill: shade(i, "var(--you)") }} />)}</svg> More study time. Finished goals count too.</p>
    </>
  );
}
