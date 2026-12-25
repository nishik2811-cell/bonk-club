"use client";
import { useEffect, useRef, useState } from "react";
import { APP } from "@/lib/site";

const [LEFT, RIGHT] = APP.toUpperCase().split(" ");

// The opening: the cat looks about, the name slides in on both sides and closes up, the screen flares orange
// and tears open from the middle. Once per tab, on the way in; a press or a key skips it.
const TEARS_AT = 3150, FLARE = 380, TEAR = 950; // ms
// Runs before anything is drawn, so the page never flashes up first.
export const BOOT = `try{if(/^\\/(sign-in)?$/.test(location.pathname)&&!sessionStorage.booted&&!matchMedia("(prefers-reduced-motion: reduce)").matches){sessionStorage.booted=1;window.bootAt=performance.now();document.documentElement.dataset.boot=""}}catch{}`;

const going = () => "boot" in document.documentElement.dataset;
// Runs now, or once the page has come into view. played: whether there was an opening at all.
export function whenBooted(run: (played: boolean) => void) {
  if (!going()) { run(false); return () => {}; }
  const go = () => run(true);
  addEventListener("booted", go, { once: true });
  return () => removeEventListener("booted", go);
}

function tear(canvas: HTMLCanvasElement, done: () => void) {
  const sharp = Math.min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight, ctx = canvas.getContext("2d")!, from = performance.now(), STEP = 3, n = Math.ceil(W / STEP) + 2;
  canvas.width = W * sharp; canvas.height = H * sharp; ctx.scale(sharp, sharp);
  // Torn paper: small teeth, with a long one here and there, and crumbs that hang on for a moment.
  const teeth = () => Array.from({ length: n }, () => Math.random() * 7 + (Math.random() < 0.09 ? Math.random() * 16 : 0)), edges = [[teeth(), teeth()], [teeth(), teeth()]];
  const crumbs = Array.from({ length: 70 }, () => ({ x: Math.random() * W, side: Math.random() < 0.5 ? -1 : 1, off: 10 + Math.random() * 24, r: 0.8 + Math.random() * 2.2, until: 0.2 + Math.random() * 0.7 }));
  let frame = 0;
  const paint = (now: number) => {
    const t = Math.min(1, (now - from) / TEAR), half = 1 + (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2) * (H / 2 + 34), rough = Math.min(1, half / 46), k = 0.5 + 0.5 * Math.sin(t * 14);
    ctx.clearRect(0, 0, W, H); ctx.fillStyle = "#ff5610";
    for (const side of [0, 1]) {
      const out = side ? 1 : -1, [a, b] = edges[side];
      ctx.beginPath(); ctx.moveTo(0, side ? H : 0);
      for (let i = 0; i < n; i++) ctx.lineTo(i * STEP, H / 2 + out * (half - (a[i] + (b[i] - a[i]) * k) * rough));
      ctx.lineTo(W, side ? H : 0); ctx.fill();
    }
    for (const c of crumbs) if (t < c.until && half > c.off + 12) { ctx.beginPath(); ctx.ellipse(c.x, H / 2 + c.side * (half - c.off), c.r * 0.7, c.r * 1.6, 0, 0, 7); ctx.fill(); }
    if (t < 1) frame = requestAnimationFrame(paint); else done();
  };
  frame = requestAnimationFrame(paint);
  return () => cancelAnimationFrame(frame);
}

export function Boot() {
  const [step, set] = useState<"cat" | "flare" | "tear" | "over">("cat"), canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!going()) return set("over");
    const flare = () => set((s) => (s === "cat" ? "flare" : s)), t = setTimeout(flare, Math.max(0, TEARS_AT - (performance.now() - (window as any).bootAt)));
    addEventListener("keydown", flare); addEventListener("pointerdown", flare);
    return () => { clearTimeout(t); removeEventListener("keydown", flare); removeEventListener("pointerdown", flare); };
  }, []);
  useEffect(() => {
    if (step === "flare") { const t = setTimeout(() => set("tear"), FLARE); return () => clearTimeout(t); }
    if (step !== "tear") return;
    // The page starts moving while the tear is still opening.
    const t = setTimeout(() => { delete document.documentElement.dataset.boot; dispatchEvent(new Event("booted")); }, TEAR * 0.45), stop = tear(canvas.current!, () => set("over"));
    return () => { clearTimeout(t); stop(); };
  }, [step]);
  if (step === "over") return null;
  return (
    <div className={`boot ${step}`} aria-hidden="true" data-cursor="SKIP">
      <div className="names">
        <p><small>(20</small><b><i>{LEFT}</i></b></p>
        <svg viewBox="0 0 120 170">
          <path className="tail" d="M84 150C104 152 113 138 108 124C105 115 95 117 98 126" />
          <path d="M44 74C30 92 26 122 30 150M76 74C90 92 94 122 90 150M30 150C38 157 82 157 90 150M52 152V128M68 152V128" />
          <path className="collar" d="M41 72C50 81 70 81 79 72" /><circle className="bell" cx="60" cy="81" r="3.500" />
          <g className="head">
            <path d="M33 34C27 58 42 71 60 71C78 71 93 58 87 34" />
            <path className="ear left" d="M34 36L31 9L52 24" /><path className="ear right" d="M86 36L89 9L68 24" />
            <g className="face"><g className="eyes"><circle cx="47" cy="45" r="7.500" /><circle cx="73" cy="45" r="7.500" /><ellipse className="slit" cx="47" cy="45" rx="1.800" ry="5.500" /><ellipse className="slit" cx="73" cy="45" rx="1.800" ry="5.500" /></g>
              <path d="M57 56.500L60 59L63 56.500M60 59V61M34 54L20 51M34 58L21 61M86 54L100 51M86 58L99 61" /></g>
          </g>
        </svg>
        <p><small>26)</small><b><i>{RIGHT}</i></b></p>
      </div>
      {step === "tear" && <canvas ref={canvas} />}
    </div>
  );
}
