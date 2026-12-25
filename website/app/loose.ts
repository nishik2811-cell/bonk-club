import { wheel } from "./fan-clock";
import type { Noises } from "./sound";
import type { Hit } from "@/lib/friends";

// Makes the page come apart: every word, number and button in view turns into a loose piece that falls, piles up and
// goes back. The words are copies laid exactly over the real ones, which are only made see-through meanwhile.
type Piece = { el: HTMLElement | SVGElement; real: boolean; r: DOMRect; box: Box; x: number; y: number; a: number; vx: number; vy: number; va: number; end: number; wait: number; late: number; down: boolean };
type Box = { l: number; r: number; b: number; t: number; pile: Record<number, number>; scrolls: boolean };
const PULL = 3300, REST = 1750, BACK = 760, SPREAD = 230, MOST = 420; // px/s², ms, ms, ms, pieces
export const LOOSE_FOR = REST + BACK + SPREAD;
const FONT = ["fontFamily", "fontSize", "fontWeight", "fontStyle", "fontVariantNumeric", "letterSpacing", "textTransform", "color"] as const;
const either = () => Math.random() - 0.5;

function collect(into: HTMLElement) {
  const pieces: Piece[] = [], H = innerHeight;
  const add = (el: Piece["el"], r: DOMRect, box: Box, real = false) => { if (pieces.length < MOST) pieces.push({ el, real, r, box, x: 0, y: 0, a: 0, vx: 0, vy: 0, va: 0, end: 0, wait: 0, late: Math.random() * SPREAD, down: false }); };
  const copy = (r: DOMRect, from: Element, over: Partial<CSSStyleDeclaration> = {}) => {
    const s = document.createElement("span"), cs = getComputedStyle(from);
    let seen = 1; for (let e: Element | null = from; e && !e.classList.contains("panel"); e = e.parentElement) seen *= Number(getComputedStyle(e).opacity);
    for (const k of FONT) s.style[k] = cs[k];
    Object.assign(s.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width + 1}px`, height: `${r.height}px`, lineHeight: `${r.height}px`, opacity: String(seen), ...over });
    if (from.closest(".on-art")) s.className = "off-art"; // white on the painting, so it has to change colour once it's off it
    return s;
  };
  for (const panel of document.querySelectorAll<HTMLElement>("body > .panel")) {
    const p = panel.getBoundingClientRect(), box: Box = { l: p.left, r: p.right, t: Math.max(0, p.top), b: Math.min(p.bottom, H), pile: {}, scrolls: getComputedStyle(panel).position !== "sticky" };
    const inView = (r: DOMRect) => r.width > 1 && r.height > 1 && r.top < box.b && r.bottom > box.t && r.left >= box.l - 2 && r.right <= box.r + 2;
    const shows = (e: Element) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    for (const e of panel.querySelectorAll<HTMLElement>("button, a.button, input, select, textarea")) {
      const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
      if (!inView(r) || !shows(e) || (cs.backgroundColor === "rgba(0, 0, 0, 0)" && (cs.borderTopStyle === "none" || cs.borderTopWidth === "0px"))) continue;
      const s = copy(r, e, { width: `${r.width}px`, lineHeight: "1.2", display: "grid", gridAutoFlow: "column", placeContent: "center", background: cs.backgroundColor, border: cs.border, borderRadius: cs.borderRadius });
      s.append(...[...e.childNodes].map((c) => c.cloneNode(true))); // an input has none, so nothing typed is copied
      e.dataset.gone = ""; into.append(s); add(s, r, box);
    }
    for (const e of panel.querySelectorAll("svg")) {
      const r = e.getBoundingClientRect();
      if (e.closest("[data-gone]") || !inView(r) || r.width > 260 || !shows(e)) continue;
      e.style.color = getComputedStyle(e).color; add(e, r, box, true);
    }
    const walk = document.createTreeWalker(panel, NodeFilter.SHOW_TEXT), range = document.createRange();
    for (let t = walk.nextNode(); t; t = walk.nextNode()) {
      const from = t.parentElement!;
      if (!t.nodeValue!.trim() || from.closest(".sr, .out, [data-gone], svg, script, style, noscript, dialog, select, textarea") || !shows(from)) continue;
      const big = parseFloat(getComputedStyle(from).fontSize) >= 32;
      for (const m of t.nodeValue!.matchAll(big ? /\S/gu : /\S+/g)) {
        range.setStart(t, m.index); range.setEnd(t, m.index + m[0].length);
        const r = range.getBoundingClientRect();
        if (!inView(r)) continue;
        const s = copy(r, from); s.textContent = m[0]; into.append(s); add(s, r, box);
      }
    }
    const canvas = panel.querySelector<HTMLCanvasElement>(".fan canvas");
    if (canvas) {
      const c = canvas.getBoundingClientRect(), k = c.width / wheel.size, size = 10 * k;
      for (const m of wheel.marks) { const r = new DOMRect(c.left + c.width / 2 + m.x * k - size * 0.6, c.top + c.height / 2 + m.y * k - size / 2, size * 1.2, size), s = copy(r, canvas, { fontSize: `${size}px` }); s.textContent = m.text; into.append(s); add(s, r, box); }
    }
  }
  return pieces;
}

// from: where it was hit.
export function comeLoose(into: HTMLElement, kind: Hit, from: { x: number; y: number }, heard: Noises | null) {
  const pieces = collect(into), top = scrollY;
  pieces.sort((p, q) => q.r.bottom - p.r.bottom); // the lowest lands first and lies at the bottom
  for (const p of pieces) {
    const cx = p.r.left + p.r.width / 2, cy = p.r.top + p.r.height / 2;
    // Pieces share columns, and each column's heap grows with what has already landed there.
    const key = Math.round(cx / 34), had = p.box.pile[key] ?? 0, d = Math.hypot(cx - from.x, cy - from.y) || 1, push = kind === "slipper" ? 1500 * Math.exp(-d / 420) : 0;
    p.end = p.box.b - 6 - had - p.r.bottom; p.box.pile[key] = had + Math.min(p.r.height, 60) * 0.55;
    p.vx = ((cx - from.x) / d) * push + either() * 170; p.vy = ((cy - from.y) / d) * push - 120 - Math.random() * 300;
    p.va = either() * (p.r.width > 200 ? 40 : 620); p.wait = kind === "slipper" ? d * 0.35 : Math.random() * 90;
  }
  document.body.dataset.loose = ""; wheel.hide = true; wheel.kick = 1;
  const t0 = performance.now();
  let last = t0, frame = 0, drops = 0, going = false;
  const tidy = () => {
    cancelAnimationFrame(frame); into.replaceChildren(); wheel.hide = false; delete document.body.dataset.loose;
    for (const e of document.querySelectorAll<HTMLElement>("[data-gone]")) delete e.dataset.gone;
    for (const p of pieces) if (p.real) { p.el.style.translate = p.el.style.rotate = p.el.style.color = ""; }
  };
  const tick = (now: number) => {
    const t = now - t0, dt = Math.min(0.032, (now - last) / 1000), rolled = scrollY - top;
    last = now;
    if (t > REST && !going) { going = true; heard?.back(); }
    for (const p of pieces) {
      let k = 1;
      if (t < REST) {
        if (t > p.wait) {
          p.vy += PULL * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.va * dt;
          if (p.y > p.end && p.vy > 0) { if (!p.down) { p.down = true; if (drops++ < 70) heard?.drop(Math.min(1, Math.sqrt(p.r.width * p.r.height) / 80), ((p.r.left + p.x) / innerWidth) * 2 - 1); } p.y = p.end; p.vy *= -0.26; p.vx *= 0.55; p.va *= 0.35; }
          p.x = Math.min(p.box.r - 4 - p.r.right, Math.max(p.box.l + 4 - p.r.left, p.x));
        }
      } else { const u = Math.min(1, Math.max(0, (t - REST - p.late) / BACK)); k = -(2.4 * (u - 1) ** 3 + 1.4 * (u - 1) ** 2); } // goes a little past its place, then settles
      const x = p.x * k, y = p.y * k - (!p.real && p.box.scrolls ? rolled : 0), a = p.a * k;
      if (p.real) { p.el.style.translate = `${x}px ${y}px`; p.el.style.rotate = `${a}deg`; } else p.el.style.transform = `translate(${x}px,${y}px) rotate(${a}deg)`;
    }
    if (t < LOOSE_FOR) frame = requestAnimationFrame(tick); else tidy();
  };
  tick(t0);
  return tidy;
}
