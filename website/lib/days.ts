// A day here ends at 4am where the person lives, so studying at 1am still counts for the evening before.
// Days are plain "2026-12-25" text everywhere, which can't drift between time zones.
export const DAY_ENDS_AT = 4;

export function dayFor(timeZone: string, now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)!.value;
  const date = `${get("year")}-${get("month")}-${get("day")}`;
  return Number(get("hour")) < DAY_ENDS_AT ? addDays(date, -1) : date; // read off the local clock, so clock changes don't matter
}
export function addDays(day: string, n: number) {
  const d = new Date(day + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const weekday = (day: string) => (new Date(day + "T00:00:00Z").getUTCDay() + 6) % 7; // Monday is 0
export const EVERY_DAY = 127;
export function daysText(mask: number) {
  if (mask === EVERY_DAY) return "Every day";
  if (mask === 31) return "Weekdays";
  if (mask === 96) return "Weekends";
  return WEEKDAYS.filter((_, i) => mask & (1 << i)).map((d) => d.slice(0, 3)).join(", ");
}
export function minutesText(m: number) {
  const h = Math.floor(m / 60), r = m % 60;
  const min = `${r}\u00a0min`; // all of it stays on one line
  return h ? (r ? `${h}h\u00a0${min}` : `${h}h`) : min;
}
