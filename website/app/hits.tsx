"use client";
import { useEffect, useRef, useState } from "react";
import { whenBooted } from "./boot";
import { takeHits } from "./friend-actions";
import { comeLoose, LOOSE_FOR } from "./loose";
import { hush, isMuted, listen, mute, readySound } from "./sound";
import { tearable } from "./tear";
import type { Hit, Landed } from "@/lib/friends";

// A friend's hit: the cat from the opening pops up, does it, and the page comes apart. For a scratch only its paw
// reaches in from the side, digs in, and tears the page to strips on its way out. Then it all goes back.
const DID: Record<Hit, string> = { bonk: "bonked you", scratch: "scratched you", slipper: "threw a slipper at you" };
const BLACK = "#0d0705", CREAM = "#fff9f7", HOT = "#ff5610";

const Slipper = () => <><path d="M0-46C17-46 25-32 23-14C21 0 17 6 18 18C19 36 14 46 0 46C-14 46-19 36-18 18C-17 6-21 0-23-14C-25-32-17-46 0-46Z" fill={HOT} stroke={BLACK} strokeWidth="2" /><path d="M-20-6C-12-18-4-22 0-30C4-22 12-18 20-6" fill="none" stroke={CREAM} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" /></>;
const Hammer = () => <><path className="edge" d="M0 8V-46" strokeWidth="11" strokeLinecap="round" /><path d="M0 8V-46" stroke="#c98a5e" strokeWidth="6.500" strokeLinecap="round" /><rect x="-31" y="-74" width="62" height="32" rx="7" fill={HOT} stroke={BLACK} strokeWidth="2" /><path d="M-19-74V-42M19-74V-42" stroke={BLACK} strokeWidth="2" /></>;
const HEAD = "M33 36L30 6L53 23C58 22 62 22 67 23L90 6L87 36C93 58 78 72 60 72C42 72 27 58 33 36Z", BODY = "M44 66C20 84 8 130 6 210H114C112 130 100 84 76 66Z", ARM = "M34 104C10 96-14 84-34 58";
const Cat = ({ kind }: { kind: Hit }) => (
  <svg className="cat" viewBox="-130 -100 360 290"><g className="whole">
    <path className="edge" d={BODY} strokeWidth="5" /><path d={BODY} fill={BLACK} />
    <g className="arm"><path className="edge" d={ARM} strokeWidth="28" strokeLinecap="round" /><circle className="edge" cx="-38" cy="52" r="15" strokeWidth="5" /><path d={ARM} fill="none" stroke={BLACK} strokeWidth="23" strokeLinecap="round" />
      <g className="paw" transform="translate(-38 52)"><g className="tool" transform="rotate(-24)">{kind === "bonk" ? <Hammer /> : <Slipper />}</g><circle r="15" fill={BLACK} /><path d="M-6-13v7M1-14v7M8-12v6" stroke={CREAM} strokeWidth="1.800" strokeLinecap="round" /></g></g>
    <g className="head"><path className="edge" d={HEAD} strokeWidth="7" strokeLinejoin="round" /><path d={HEAD} fill={BLACK} stroke={BLACK} strokeWidth="3" strokeLinejoin="round" /><circle cx="47" cy="45" r="8" fill={HOT} /><circle cx="73" cy="45" r="8" fill={HOT} /><g className="pupils"><ellipse cx="47" cy="45" rx="2" ry="6" /><ellipse cx="73" cy="45" rx="2" ry="6" /></g><path d="M57 57L60 59.500L63 57M60 59.500V62M33 54L17 50M33 58L18 61M87 54L103 50M87 58L102 61" fill="none" stroke={CREAM} strokeWidth="1.700" strokeLinecap="round" /></g>
    <path d="M41 74C50 83 70 83 79 74" fill="none" stroke={HOT} strokeWidth="4" strokeLinecap="round" /><circle cx="60" cy="83" r="4" fill={CREAM} />
  </g></svg>
);

// Drawn pointing left with the inner claws' tips at 0; the arm is long enough to never show its end.
const TOES = [[70, -66], [52, -22], [52, 22], [70, 66]];
const Paw = () => (
  <svg className="reach" viewBox="0 -100 3000 200">
    <g className="edge" strokeWidth="6"><path d="M150 0H3000" strokeWidth="124" />{TOES.map(([x, y]) => <circle key={y} cx={x} cy={y} r="29" />)}<ellipse cx="136" cy="0" rx="92" ry="90" /></g>
    <g className="claws">{TOES.map(([x, y]) => <path key={y} d={`M${x - 8} ${y - 14}C${x - 32} ${y - 13} ${x - 47} ${y - 7} ${x - 52} ${y}C${x - 40} ${y + 1} ${x - 28} ${y + 5} ${x - 8} ${y + 13}Z`} fill={CREAM} stroke={BLACK} strokeWidth="2.500" strokeLinejoin="round" />)}</g>
    <path d="M150 0H3000" stroke={BLACK} strokeWidth="118" /><g fill={BLACK}><ellipse cx="136" cy="0" rx="92" ry="90" />{TOES.map(([x, y]) => <circle key={y} cx={x} cy={y} r="29" />)}</g>
    <path d="M62-44h46M56 0h50M62 44h46" stroke={CREAM} strokeWidth="4" strokeLinecap="round" />
  </svg>
);

const PEEK = 300, DRAW = 560, DIVE = 730, RIP = 960, RIPPED = 700, MEND = 2900, WHOLE = 3480; // ms: when each part is over; RIPPED counts from RIP
const mix = (a: number, b: number, k: number) => a + (b - a) * k, part = (t: number, a: number, b: number) => Math.min(1, Math.max(0, (t - a) / (b - a)));
// Where the paw goes: from the right edge down to its mark and back out. d is how far the claws are from where they dug in.
function reachIn(W: number, H: number) {
  const small = W <= 760, angle = (small ? 40 : 16) * Math.PI / 180, out = [Math.cos(angle), -Math.sin(angle)], down = [Math.sin(angle), Math.cos(angle)];
  const gap = Math.min(W * 0.09, H * 0.072), from = [W * (small ? 0.1 : 0.14), H * (small ? 0.6 : 0.64)], far = (W - from[0]) / out[0] + gap * 4, bow = (d: number) => Math.sin((d / far) * Math.PI) * gap * 0.9;
  const at = (d: number) => [from[0] + out[0] * d + down[0] * bow(d), from[1] + out[1] * d + down[1] * bow(d)];
  const paw = (t: number) => far * (t < PEEK ? mix(1, 0.66, 1 - (1 - part(t, 0, PEEK)) ** 3) : t < DRAW ? mix(0.66, 0.76, part(t, PEEK, DRAW) ** 0.6) : t < DIVE ? mix(0.76, 0, part(t, DRAW, DIVE) ** 2.4) : t < RIP ? 0 : part(t, RIP, RIP + RIPPED) ** 2.1 * 1.02);
  return { paw, at, angle, scale: gap / 44, track: { from, out, down, gap, far, bow } };
}

const OUT = "cubic-bezier(.16,1,.3,1)", IN = "cubic-bezier(.6,0,.9,.4)";
function perform(stage: HTMLElement, kind: Hit, landed: () => void) {
  const $ = <T extends Element = SVGGElement>(s: string) => stage.querySelector<T>(s)!, running: Animation[] = [], page = document.documentElement, heard = listen();
  let stopped = false, tidy = () => {}, frame = 0;
  const wait = (ms: number) => new Promise<void>((r) => setTimeout(() => { if (!stopped) r(); }, ms));
  const go = (el: Element, frames: Keyframe[], o: KeyframeAnimationOptions) => { const a = el.animate(frames, { fill: "both", ...o }); running.push(a); return a; };
  const jolt = (x: number, y: number, turn: number) => document.querySelectorAll<HTMLElement>("body > .panel").forEach((p, i) => {
    p.style.transformOrigin = `50% ${innerHeight / 2 - p.getBoundingClientRect().top}px`;
    const at = (k: number) => `translate(${x * k}px, ${y * k}px) rotate(${(i ? turn : -turn * 0.6) * k}deg)`;
    go(p, [{ transform: "none" }, { transform: at(1), offset: 0.13, easing: "ease-in-out" }, { transform: at(-0.36), offset: 0.42, easing: "ease-in-out" }, { transform: at(0.12), offset: 0.7, easing: "ease-in-out" }, { transform: "none" }], { duration: 950, fill: "none", easing: "ease-out" });
  });
  const swing = (deg: number) => { const art = document.querySelector(".hero > .art"); if (art) go(art, [{ transform: "none" }, { transform: `rotate(${deg}deg)`, offset: 0.16, easing: "ease-in-out" }, { transform: `rotate(${-deg * 0.45}deg)`, offset: 0.4, easing: "ease-in-out" }, { transform: `rotate(${deg * 0.2}deg)`, offset: 0.66, easing: "ease-in-out" }, { transform: "none" }], { duration: 1300, fill: "none", easing: "ease-out" }); };
  const land = (x: number, y: number) => { tidy = comeLoose($<HTMLElement>(".pieces"), kind, { x, y }, heard); landed(); };

  const done = (async () => {
    if (kind === "scratch") {
      const { paw, at, angle, scale, track } = reachIn(innerWidth, innerHeight), el = $<SVGSVGElement>(".reach"), claws = $(".claws"), tear = tearable($<HTMLElement>(".pieces"), track);
      let swung = false, dug = false, ripping = false, mending = false, ready = 0, t0 = 0;
      el.style.height = `${200 * scale}px`; el.style.width = `${3000 * scale}px`;
      return new Promise<void>((over) => {
        const move = (now: number) => {
          if (ready++ < 3) { t0 = now; frame = requestAnimationFrame(move); return; } // let the copies be drawn first, unseen
          const t = now - t0, d = paw(t), [x, y] = at(d);
          el.style.transform = `translate(${x}px, ${y - 100 * scale}px) rotate(${-angle}rad)`;
          claws.setAttribute("transform", `translate(${34 * (1 - part(t, PEEK, PEEK + 200))} 0)`); // out while it draws back
          if (t > DRAW && !swung) { swung = true; heard?.whoosh((DIVE - DRAW) / 1000 + 0.03, 0.3); }
          if (t > DIVE && !dug) { dug = true; heard?.dig(); document.querySelectorAll("body > .panel").forEach((p) => go(p, [{ transform: "none", easing: "ease-out" }, { transform: "translate(-20px, 9px)", offset: 0.35, easing: "ease-in-out" }, { transform: "none" }], { duration: RIP - DIVE - 40, fill: "none" })); }
          if (t > RIP) {
            if (!ripping) { ripping = true; heard?.rip(); landed(); }
            if (t > MEND + 120 && !mending) { mending = true; heard?.mend(); }
            const shut = part(t, MEND, WHOLE), open = 1 - shut * shut * (3 - 2 * shut), free = Math.max(0, t - RIP - RIPPED * 0.86) / 1000; // it springs apart once the last of it gives
            tear(d, (1 - (1 - part(t, RIP, RIP + 380)) ** 2) * open, (1 - Math.exp(-6 * free) * Math.cos(11 * free)) * open, Math.sin(t / 130) * Math.exp(-2.2 * free) * open);
          }
          if (t < WHOLE) frame = requestAnimationFrame(move); else over();
        };
        move(0);
      });
    }
    const whole = $(".whole"), arm = $(".arm"), head = $(".head"), pupils = $(".pupils"), paw = $(".paw");
    page.style.overflowX = "clip"; // a tilted page would otherwise scroll sideways
    go(whole, [{ transform: "translateY(300px)" }, { transform: "translateY(-8px)", offset: 0.75 }, { transform: "none" }], { duration: 520, easing: OUT });
    go(pupils, [{ transform: "none" }, { transform: "translate(-4px,-2px)", offset: 0.4 }, { transform: "translate(-4px,-2px)" }], { duration: 500, delay: 420 });
    go(head, [{ transform: "none" }, { transform: "rotate(-9deg)" }], { duration: 260, delay: 480, easing: "ease-in-out" });
    await wait(620);
    go(arm, [{ transform: "none" }, { transform: "rotate(62deg)" }], { duration: 330, easing: "cubic-bezier(.3,0,.2,1)" });
    await wait(340);
    go(arm, [{ transform: "rotate(62deg)" }, { transform: "rotate(-38deg)" }, { transform: "rotate(-30deg)" }], { duration: 210, easing: IN });
    heard?.whoosh(kind === "bonk" ? 0.14 : 0.36, 0.4);
    if (kind === "bonk") {
      await wait(120);
      const r = paw.getBoundingClientRect(); heard?.bonk((r.left / innerWidth) * 2 - 1); land(r.left, r.top); jolt(0, 24, -1.7); swing(-3);
    } else if (kind === "slipper") {
      const from = paw.getBoundingClientRect(), art = document.querySelector("body > main")!.getBoundingClientRect(), s = $<SVGSVGElement>(".flying"), w = s.getBoundingClientRect(), x = art.left + art.width * 0.46, y = Math.max(0, art.top) + Math.min(innerHeight - Math.max(0, art.top), art.height) * 0.27;
      const at = (X: number, Y: number, turn: number, z = 1) => `translate(${X - w.width / 2}px,${Y - w.height / 2}px) rotate(${turn}deg) scale(${z})`;
      $(".tool").style.opacity = "0"; s.style.opacity = "1";
      go(s, [{ transform: at(from.left, from.top, -40, 0.8) }, { transform: at((from.left + x) / 2 - 60, y - 40, -330, 1.15), easing: "ease-in" }, { transform: at(x, y, -560) }], { duration: 380, easing: "ease-out" });
      await wait(375);
      heard?.smack((x / innerWidth) * 2 - 1); land(x, y); jolt(-6, -14, -0.8); swing(5);
      go(s, [{ transform: at(x, y, -560), easing: "ease-out" }, { transform: at(x + 40, y - 50, -600), offset: 0.28, easing: "ease-in" }, { transform: at(x + 120, innerHeight + 160, -790) }], { duration: 950 });
    }
    await wait(560); // it looks at what it did, then at you
    go(pupils, [{ transform: "translate(-4px,-2px)" }, { transform: "translate(-3px,3px)" }], { duration: 160 });
    await wait(620);
    go(pupils, [{ transform: "translate(-3px,3px)" }, { transform: "none" }], { duration: 120 }); go(head, [{ transform: "rotate(-9deg)" }, { transform: "none" }], { duration: 200 });
    await wait(420);
    go(whole, [{ transform: "none" }, { transform: "translateY(-10px)", offset: 0.3 }, { transform: "translateY(300px)" }], { duration: 420, easing: "ease-in" });
    await wait(LOOSE_FOR - 1600 + 250);
  })();
  const stop = () => { stopped = true; hush(); cancelAnimationFrame(frame); tidy(); stage.querySelector(".pieces")!.replaceChildren(); running.forEach((a) => a.cancel()); page.style.overflowX = ""; document.querySelectorAll<HTMLElement>("body > .panel").forEach((p) => { p.style.transformOrigin = ""; }); };
  return { done, stop };
}

export function Hits({ waiting }: { waiting: number }) {
  const [hits, set] = useState<Landed[]>([]), [n, next] = useState(0), [landed, land] = useState(0), [muted, setMuted] = useState(false), busy = useRef(false), stage = useRef<HTMLDivElement>(null);
  const hit = hits[n];
  useEffect(readySound, []);
  useEffect(() => {
    if (!waiting || busy.current) return;
    busy.current = true;
    takeHits().then((h) => whenBooted((played) => setTimeout(() => set((old) => [...old, ...h]), played ? 1700 : 500))).finally(() => { busy.current = false; });
  }, [waiting]);
  useEffect(() => { // one after another; who it was stays until it's closed
    if (!hit) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { land(n + 1); next(n + 1); return; }
    setMuted(isMuted());
    const act = perform(stage.current!, hit.kind, () => land(n + 1));
    act.done.then(() => next(n + 1));
    return act.stop;
  }, [hit?.id]);
  const close = () => { set([]); next(0); land(0); };
  return (
    <>
      {hit && <div key={hit.id} ref={stage} className="strike" aria-hidden="true"><div className="pieces" />{hit.kind === "scratch" ? <Paw /> : <Cat kind={hit.kind} />}{hit.kind === "slipper" && <svg className="flying" viewBox="-30 -50 60 100"><Slipper /></svg>}</div>}
      <div className="told" role="status">{landed > 0 && <div><p>{hits.slice(0, landed).map((h) => <span key={h.id}><b>{h.name}</b> {DID[h.kind]}. </span>)}</p><button type="button" className="plain" onClick={() => { mute(!muted); setMuted(!muted); }}>{muted ? "Unmute" : "Mute"}</button><button type="button" className="plain" onClick={close}>Close</button></div>}</div>
    </>
  );
}
