"use client";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { PLACES, type Place } from "./art";
import { whenBooted } from "./boot";

// The way round the site: one picture for each place, scrolled through like cards. The page's own scrolling
// does the moving, so wheels, touchpads, fingers and keyboards all work; this only draws what it means.
// Pressing the picture in the middle opens it to fill the panel, and then its page follows.
const SMALL = 0.3, GAP = 0.055, ROW = 34;
const DROP = 130, SPREAD = 800; // ms: after the opening, the pictures drop onto a pile and then spread out
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const soft = (v: number) => v * v * (3 - 2 * v);

export function Scroll({ says, children }: { says: Record<Place, string>; children: React.ReactNode }) {
  const router = useRouter(), places = Object.entries(PLACES) as [Place, (typeof PLACES)[Place]][];
  const [middle, setMiddle] = useState(0);
  const stage = useRef<HTMLDivElement>(null), track = useRef<HTMLDivElement>(null), opening = useRef(false);

  useEffect(() => {
    for (const [, p] of places) router.prefetch(p.href);
    const box = stage.current!, roll = track.current!, still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const cards = [...box.querySelectorAll<HTMLElement>(".card")], rows = [...box.querySelectorAll<HTMLElement>(".pick li:not(.ruler)")], ruler = box.querySelector<HTMLElement>(".ruler i")!;
    let at = -1, open = 0, last = 0, frame = 0, seen = -1, landed = Infinity;
    const wait = whenBooted((played) => { landed = played ? performance.now() : -Infinity; });
    const paint = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000), near = (rate: number) => (still ? 1 : 1 - Math.exp(-rate * dt));
      last = now;
      const W = box.clientWidth, H = box.clientHeight, want = roll.scrollTop / (roll.children[0] as HTMLElement).offsetHeight;
      at = at < 0 ? want : at + (want - at) * near(12); // smooths the steps of a mouse wheel
      open += (Number(opening.current) - open) * near(8);
      const since = now - landed, spread = soft(clamp((since - DROP * (cards.length + 2)) / SPREAD));
      const w = Math.min(W * 0.62, H * 0.66), h = H * 0.68, size = cards.map((_, i) => mix(1, SMALL, soft(clamp(Math.abs(i - at)))));
      // Stack the cards at their sizes, then slide the stack so the one being looked at sits in the middle.
      const centres: number[] = []; let y = 0;
      size.forEach((s, i) => { y += i ? (size[i - 1] + s) * h / 2 + H * GAP : 0; centres.push(y); });
      const low = Math.max(0, Math.min(cards.length - 1, Math.floor(at))), high = Math.min(cards.length - 1, low + 1), here = mix(centres[low], centres[high], clamp(at - low));
      cards.forEach((c, i) => {
        const me = i === Math.round(at), grow = me ? soft(clamp(open)) : 0, away = me ? 0 : Math.sign(i - at) * open * H * 0.45;
        c.style.width = `${mix(w, W, grow)}px`; c.style.height = `${mix(h, H, grow)}px`;
        const turn = cards.length - 1 - i, lean = Math.sin(i * 2.4); // the first place lands last, on top
        c.style.transform = `translate(-50%, -50%) translate(${mix(lean * w * 0.09, 0, spread)}px, ${mix(Math.cos(i * 2.4) * h * 0.06, centres[i] - here + away, spread)}px) scale(${mix(0.36 + 0.07 * lean, size[i], spread)})`;
        c.style.zIndex = String(spread < 1 ? turn - cards.length : me ? 1 : 0); /* never above the names or the layer that takes the presses */ c.style.visibility = since > turn * DROP ? "" : "hidden";
        c.style.setProperty("--dim", String(mix(0.42, 0.05, grow) * spread));
      });
      rows.forEach((r, i) => { const d = i - at; r.style.transform = `translateY(${d * ROW}px)`; r.style.opacity = String(clamp(1.75 - Math.abs(d) * 1.05) * (1 - open) * spread); r.style.fontWeight = Math.abs(d) < 0.5 ? "650" : "450"; });
      ruler.style.transform = `translateY(${-(at % 1) * ROW}px)`; ruler.parentElement!.style.opacity = String((1 - open) * spread);
      box.parentElement!.style.setProperty("--open", String(open));
      if (Math.round(at) !== seen) { seen = Math.round(at); setMiddle(seen); }
      frame = requestAnimationFrame(paint);
    };
    frame = requestAnimationFrame(paint);
    return () => { wait(); cancelAnimationFrame(frame); };
  }, []);

  const press = (i: number) => {
    if (i !== middle) return track.current?.children[i]?.scrollIntoView({ block: "center", behavior: "smooth" });
    opening.current = true;
    router.prefetch(places[i][1].href, { kind: "full" }); // while the picture opens
    setTimeout(() => router.push(places[i][1].href), 520); // the page takes over as the picture fills the panel
  };

  return (
    <div className="home">
      <div className="over">{children}</div>
      <div className="stage" ref={stage}>
        {places.map(([key, p], i) => <div className="card" key={key} aria-hidden="true"><Image src={p.src} alt="" fill sizes="(max-width: 760px) 100vw, 60vw" placeholder="blur" loading={i < 2 ? "eager" : "lazy"} style={{ objectFit: "cover" }} /></div>)}
        <ul className="pick" aria-hidden="true">
          {places.map(([key, p]) => <li key={key}><b>{p.name}</b><span>{says[key]}</span></li>)}
          <li className="ruler"><i>{Array.from({ length: 13 }, (_, n) => <s key={n} />)}</i></li>
        </ul>
        <nav className="track" ref={track} aria-label="Places">
          {places.map(([key, p], i) => <div className="stop" key={key}><button type="button" onClick={() => press(i)} aria-label={`${p.name}: ${says[key]}`} data-cursor={i === middle ? "OPEN" : undefined} /></div>)}
        </nav>
        <span className="tag corner left">{String(middle + 1).padStart(2, "0")}</span>
        <span className="tag corner right">{String(places.length).padStart(2, "0")}</span>
        <span className="credit stage-credit">{places[middle][1].by}</span>
      </div>
    </div>
  );
}
