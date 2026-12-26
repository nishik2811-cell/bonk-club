"use client";
import { useEffect, useRef, useState } from "react";
import { whenBooted } from "./boot";

// A wheel of strings, one for each second. The newest arrives on the left and the whole wheel turns one step,
// with the strings swaying after it. In the minute's last second they scatter, and the digits roll over.
// While a round or break is going it counts that instead of the time of day, with a ring for how far along it is.
export type Run = { state: "studying" | "paused" | "break" | "ready"; endsAt: number; length: number; ahead: number }; // ahead: how far the server's clock is from this one
export const leftOf = (r: Run) => (r.state === "paused" ? r.endsAt : Math.max(0, r.endsAt - (Date.now() + r.ahead)));
const R = 168, LABEL = 184, SIZE = 400;
// Where the numbers are now, for when a hit knocks them off. hide: they're loose on the page. kick: the strings get a jolt.
export const wheel = { size: SIZE, marks: [] as { text: string; x: number; y: number }[], hide: false, kick: 0 };
const FALL = 620; // ms a number takes to drop towards the centre and blur away
const two = (n: number) => String(n).padStart(2, "0");
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const ease = (v: number) => (v < 0.5 ? 4 * v ** 3 : 1 - (-2 * v + 2) ** 3 / 2);

type Line = { s: number; born: number; leave: number; near: [number, number]; far: [number, number]; curl: number; pace: number; shift: number };
const newLine = (s: number, born: number): Line => ({ s, born, leave: Infinity, near: [0, 0], far: [0, 0],
  // Each string is one long curve, and neighbours lean opposite ways, so they cross and open like petals.
  curl: (s % 2 ? 1 : -1) * (11 + Math.random() * 8), pace: 0.25 + Math.random() * 0.3, shift: (Math.random() - 0.5) * 2.4 });

function draw(canvas: HTMLCanvasElement, still: boolean, run: { current: Run | null }) {
  const ctx = canvas.getContext("2d")!;
  let lines: Line[] = [], last = -1, before = 0, turned: number | null = null, swept = 0, frame = 0, timer = 0;

  const paint = () => {
    const now = performance.now(), r0 = run.current && run.current.state !== "ready" ? run.current : null;
    const gone = r0 ? Math.max(0, r0.length - leftOf(r0)) : 0, time = r0 ? gone : Date.now(), sec = Math.floor(time / 1000) % 60, part = (time % 1000) / 1000;
    const dt = Math.min(0.05, (now - before) / 1000);
    before = now;

    if (last < 0) { lines = Array.from({ length: sec + 1 }, (_, s) => newLine(s, now + s * 14)); swept = now + sec * 14; } // sweep in when the page opens
    else if (sec !== last) {
      if (sec < last) { for (const l of lines) l.leave = Math.min(l.leave, now + Math.random() * 200); last = -1; }
      for (let s = last + 1; s <= sec; s++) lines.push(newLine(s, now));
    }
    if (sec === 59 && part > 0.1) for (const l of lines) if (l.leave === Infinity) l.leave = now + Math.random() * 900;
    last = sec;

    const place = sec - 1 + (still ? 1 : ease(clamp(part / 0.8))), moved = turned === null || place < turned ? 0 : (place - turned) * 6;
    turned = place;

    const box = canvas.clientWidth, sharp = Math.min(3, devicePixelRatio || 1), px = Math.round(box * sharp);
    if (canvas.width !== px) canvas.width = canvas.height = px;
    ctx.setTransform((px / SIZE), 0, 0, px / SIZE, px / 2, px / 2);
    ctx.clearRect(-SIZE / 2, -SIZE / 2, SIZE, SIZE);
    const color = getComputedStyle(canvas).color, fade = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
    // The strings are always there, faintly. Waves of shade run out along them, the next one leaving the middle as the last reaches the edge.
    const wave = still ? 0.4 : (now / 1250) % 1;
    for (let i = 0; i <= 14; i++) {
      const r = i / 14, d = ((r - wave + 1.5) % 1) - 0.5, alpha = 0.2 + 0.42 * Math.exp(-((d / 0.2) ** 2));
      fade.addColorStop(r, color.replace("rgb(", "rgba(").replace(")", `, ${alpha.toFixed(3)})`));
    }
    ctx.strokeStyle = fade; ctx.fillStyle = color; ctx.lineWidth = 0.75; ctx.lineCap = "round";
    ctx.font = `10px ${getComputedStyle(canvas).fontFamily}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";

    lines = lines.filter((l) => now < l.leave + FALL);
    wheel.marks = [];
    const kick = wheel.kick * 900; wheel.kick = 0;
    for (const l of lines) {
      if (kick) { l.near[1] += (Math.random() - 0.5) * kick; l.far[1] += (Math.random() - 0.5) * kick; }
      // Blurring is slow, so the sweep, which is dozens at once while the page opens, only fades.
      const come = still ? 1 : ease(clamp((now - l.born) / 350)), go = still ? Number(now >= l.leave) : clamp((now - l.leave) / FALL) ** 1.4;
      const angle = 180 + (place - l.s) * 6, seen = come * (1 - go), out = (0.9 + 0.1 * come) * (1 - 0.5 * go);
      // The middle of each string is pulled along late, then swings back past its place and settles.
      for (const [spring, drag, pull] of [[l.near, 1.5, 34], [l.far, 0.8, 52]] as const) {
        spring[0] -= moved * drag;
        spring[1] += (-pull * spring[0] - 3.4 * spring[1]) * dt;
        spring[0] += spring[1] * dt;
      }
      const curl = still ? l.curl : l.curl * Math.cos(now / 1000 * l.pace + l.shift), at = (deg: number, r: number) => { const a = deg * Math.PI / 180; return [Math.cos(a) * r, Math.sin(a) * r] as const; };
      ctx.globalAlpha = seen;
      ctx.beginPath(); ctx.moveTo(0, 0);
      ctx.bezierCurveTo(...at(angle + l.near[0] + curl * 1.7, R * 0.36 * out), ...at(angle + l.far[0] + curl * 0.9, R * 0.74 * out), ...at(angle, R * out)); ctx.stroke();
      ctx.globalAlpha = seen * 0.85;
      if (go > 0 || (come < 1 && l.born > swept)) ctx.filter = `blur(${((1 - seen) * 3 * sharp).toFixed(1)}px)`;
      const [x, y] = at(angle, LABEL * out);
      if (seen > 0.5) wheel.marks.push({ text: two(l.s), x, y });
      if (!wheel.hide) ctx.fillText(two(l.s), x, y);
      const fresh = still || wheel.hide || l.leave !== Infinity ? 0 : 1 - clamp((now - l.born - 250) / 500); // the newest number arrives in orange
      if (fresh > 0) { ctx.globalAlpha = seen * fresh; ctx.fillStyle = "#ff5610"; ctx.fillText(two(l.s), ...at(angle, LABEL * out)); ctx.fillStyle = color; }
      ctx.filter = "none";
    }
    ctx.globalAlpha = 1;
    if (r0) { // how far through the round or break
      ctx.lineWidth = 2; ctx.strokeStyle = "#ff5610"; ctx.beginPath(); ctx.arc(0, 0, 197, -Math.PI / 2, -Math.PI / 2 + (gone / r0.length) * Math.PI * 2); ctx.stroke();
    }
  };

  // 30 times a second is plenty for something this slow, and leaves the rest of the page twice the room.
  const loop = () => { if (still || performance.now() - before > 30) paint(); if (still) timer = window.setTimeout(loop, 1000 - (Date.now() % 1000) + 5); else frame = requestAnimationFrame(loop); };
  loop();
  return () => { cancelAnimationFrame(frame); clearTimeout(timer); };
}

// One digit in a window as tall as itself: the old one slides up and out while the new one follows from below.
function Digit({ value }: { value: string }) {
  const [shown, show] = useState({ value, old: "" });
  if (shown.value !== value) show({ value, old: shown.value });
  return <b className="digit">{shown.old && <b key={"out" + shown.old + value} className="roll-out">{shown.old}</b>}<b key={"in" + value} className="in">{shown.value}</b></b>;
}

export function FanClock({ run }: { run: Run | null }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef(run);
  live.current = run;
  const [time, setTime] = useState(""); // empty until the browser is ready: only it knows the local time
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => { const d = new Date(), r = live.current && live.current.state !== "ready" ? live.current : null, left = r ? Math.ceil(leftOf(r) / 1000) : 0;
      setTime(r ? two(Math.floor(left / 60)) + ":" + two(left % 60) : two(d.getHours()) + ":" + two(d.getMinutes()));
      timer = setTimeout(tick, r && r.state !== "paused" ? (leftOf(r) % 1000) + 5 : 1000 - (Date.now() % 1000) + 5); };
    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    let stop = () => {};
    const wait = whenBooted(() => { tick(); stop = draw(canvas.current!, calm.matches, live); });
    const again = () => { stop(); stop = draw(canvas.current!, calm.matches, live); };
    calm.addEventListener("change", again);
    return () => { wait(); clearTimeout(timer); stop(); calm.removeEventListener("change", again); };
  }, [run?.state, run?.endsAt]);
  return (
    <div className="fan" role="timer" aria-label={time || "Clock"}>
      <canvas ref={canvas} aria-hidden="true" />
      <span aria-hidden="true">{[...time].map((c, i) => (c === ":" ? <i key={i}>:</i> : <Digit key={i} value={c} />))}</span>
    </div>
  );
}
