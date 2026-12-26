"use client";
import { useEffect, useRef, useState } from "react";
import { APP } from "@/lib/site";

const [LEFT, RIGHT] = APP.toUpperCase().split(" ");

// The opening: the cat looks about, the name slides in on both sides and closes up, the screen flares orange
// and tears open from the middle. Once per tab on the way in, and on every reload; a press or a key skips it.
const TEARS_AT = 3150, FLARE = 380, TEAR = 950; // ms
// Runs before anything is drawn, so the page never flashes up first.
export const BOOT = `try{var look=localStorage.look;if(look)document.documentElement.dataset.look=look}catch{}try{if((performance.getEntriesByType("navigation")[0]?.type==="reload"||/^\\/(sign-in)?$/.test(location.pathname)&&!sessionStorage.booted)&&!matchMedia("(prefers-reduced-motion: reduce)").matches){sessionStorage.booted=1;window.bootAt=performance.now();document.documentElement.dataset.boot=""}}catch{}`;

const going = () => "boot" in document.documentElement.dataset;
// Runs now, or once the page has come into view. played: whether there was an opening at all.
export function whenBooted(run: (played: boolean) => void) {
  if (!going()) { run(false); return () => {}; }
  const go = () => run(true);
  addEventListener("booted", go, { once: true });
  return () => removeEventListener("booted", go);
}

// The torn edge of one half: teeth in one strip, and crumbs that hang on for a moment in another. Drawn once, while
// the cat is on; after that everything in the opening is only moved and faded, which stays smooth while the page loads.
const EDGE = 40; // px, as in the styles
function tornEdge(teeth: HTMLCanvasElement, crumbs: HTMLCanvasElement) {
  const sharp = Math.min(2, devicePixelRatio || 1), W = innerWidth;
  const [t, c] = [teeth, crumbs].map((x) => { x.width = W * sharp; x.height = EDGE * sharp; const ctx = x.getContext("2d")!; ctx.scale(sharp, sharp); ctx.fillStyle = "#ff5610"; return ctx; });
  t.beginPath(); t.moveTo(0, 0); // small teeth, with a long one here and there
  for (let x = 0; x <= W + 3; x += 3) t.lineTo(x, 1 + Math.random() * 7 + (Math.random() < 0.09 ? Math.random() * 16 : 0));
  t.lineTo(W + 3, 0); t.fill();
  for (let i = 0; i < 35; i++) { const r = 0.8 + Math.random() * 2.2; c.beginPath(); c.ellipse(Math.random() * W, 10 + Math.random() * 24, r * 0.7, r * 1.6, 0, 0, 7); c.fill(); }
}

export function Boot() {
  const [step, set] = useState<"start" | "flare" | "tear" | "over">("start"), box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!going()) return set("over");
    for (const e of box.current!.querySelectorAll(".edge")) tornEdge(...([...e.children] as [HTMLCanvasElement, HTMLCanvasElement]));
    const flare = () => set((s) => (s === "start" ? "flare" : s)), t = setTimeout(flare, Math.max(0, TEARS_AT - (performance.now() - (window as any).bootAt)));
    addEventListener("keydown", flare); addEventListener("pointerdown", flare);
    return () => { clearTimeout(t); removeEventListener("keydown", flare); removeEventListener("pointerdown", flare); };
  }, []);
  useEffect(() => {
    if (step === "flare") { const t = setTimeout(() => set("tear"), FLARE); return () => clearTimeout(t); }
    if (step !== "tear") return;
    // The page starts moving while the tear is still opening.
    const t = setTimeout(() => { delete document.documentElement.dataset.boot; dispatchEvent(new Event("booted")); }, TEAR * 0.45), end = setTimeout(() => set("over"), TEAR + 50);
    return () => { clearTimeout(t); clearTimeout(end); };
  }, [step]);
  if (step === "over") return null;
  return (
    <div className={`boot ${step}`} ref={box} aria-hidden="true" data-cursor="SKIP">
      <div className="names">
        <p><small>(20</small><b><i>{LEFT}</i></b></p>
        <div className="kitty">
          <Part of="tail"><path d="M84 150C104 152 113 138 108 124C105 115 95 117 98 126" /></Part>
          <Part><path d="M44 74C30 92 26 122 30 150M76 74C90 92 94 122 90 150M30 150C38 157 82 157 90 150M52 152V128M68 152V128" />
            <path className="collar" d="M41 72C50 81 70 81 79 72" /><circle className="bell" cx="60" cy="81" r="3.500" /></Part>
          <div className="part head">
            <Part><path d="M33 34C27 58 42 71 60 71C78 71 93 58 87 34" /></Part>
            <Part of="ear left"><path d="M34 36L31 9L52 24" /></Part><Part of="ear right"><path d="M86 36L89 9L68 24" /></Part>
            <div className="part front">
              <Part of="eyes"><circle cx="47" cy="45" r="7.500" /><circle cx="73" cy="45" r="7.500" /><ellipse className="slit" cx="47" cy="45" rx="1.800" ry="5.500" /><ellipse className="slit" cx="73" cy="45" rx="1.800" ry="5.500" /></Part>
              <Part><path d="M57 56.500L60 59L63 56.500M60 59V61M34 54L20 51M34 58L21 61M86 54L100 51M86 58L99 61" /></Part>
            </div>
          </div>
        </div>
        <p><small>26)</small><b><i>{RIGHT}</i></b></p>
      </div>
      {["top", "bottom"].map((half) => <div className={`half ${half}`} key={half}><div className="edge"><canvas /><canvas className="crumbs" /></div></div>)}
    </div>
  );
}

// Each moving part of the cat is its own layer: browsers can move those without redrawing, but not the insides of one drawing.
function Part({ of = "", children }: { of?: string; children: React.ReactNode }) { return <svg className={`part ${of}`} viewBox="0 0 120 170">{children}</svg>; }
