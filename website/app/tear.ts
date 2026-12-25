// Tears the page itself. The screen is copied into five strips, cut along the four claws, and laid over the real page.
// Behind the claws the strips lean away from each other and show the dark underneath; ahead of them it's still whole.
export type Track = { from: number[]; out: number[]; down: number[]; gap: number; far: number; bow: (d: number) => number };
type Strip = { el: HTMLElement; panels: HTMLElement[]; pull: number };
const ROOM = 300, WIDE = 3000; // px: how far the strips reach past the screen, so no outer edge ever shows
const PULLS = [-1, -0.52, 0.06, 0.45, 1]; // which way each strip goes, and how far

export function tearable(into: HTMLElement, { from, out, down, gap, far, bow }: Track) {
  const W = innerWidth, H = innerHeight, live = [...document.querySelectorAll<HTMLElement>("body > .panel")], base = live.map((p) => p.getBoundingClientRect());
  const first = Math.min(...[[0, 0], [W, 0], [0, H], [W, H]].map(([x, y]) => (x - from[0]) * out[0] + (y - from[1]) * out[1])) - ROOM, step = gap * 0.24, count = Math.ceil((far - first) / step) + 1;
  // Each cut wanders a little and has small teeth. The paper's white core shows past the print by an uneven amount.
  const cuts = [-1.5, -0.5, 0.5, 1.5].map((k) => { const bends = Array.from({ length: count / 5 + 3 }, () => Math.random() - 0.5);
    return Array.from({ length: count }, (_, i) => { const j = Math.floor(i / 5), u = (i % 5) / 5; return { off: k * gap + (bends[j] + (bends[j + 1] - bends[j]) * u) * gap * 0.42 + (Math.random() - 0.5) * gap * 0.13, core: [0, 1].map(() => gap * (0.05 + Math.random() * 0.13)) }; }); });
  const point = (d: number, off: number) => `${(from[0] + out[0] * d + down[0] * (off + bow(d)) + ROOM).toFixed(1)}px ${(from[1] + out[1] * d + down[1] * (off + bow(d)) + ROOM).toFixed(1)}px`;
  // One side of a strip, from its loose end up. core: which side of the cut the white shows on, if any.
  const side = (cut: (typeof cuts)[0] | undefined, wide: number, core: 0 | 1 | null) => cut ? cut.map((c, i) => point(first + i * step, c.off + (core === null ? 0 : (core ? 1 : -1) * c.core[core]))) : [point(first, wide), point(far, wide)];
  const shape = (i: number, core: boolean) => `polygon(${[...side(cuts[i - 1], -WIDE, core ? 0 : null), ...side(cuts[i], WIDE, core ? 1 : null).reverse()].join(",")})`;

  const make = (cls: string, to: HTMLElement) => { const e = document.createElement("div"); e.className = cls; to.append(e); return e; };
  const torn = make("torn", into), dark = make("under", torn), strips: Strip[] = PULLS.map((pull, n) => {
    const el = make("strip", torn), paper = make("paper", el), page = make("print", el);
    const panels = live.map((p, i) => {
      const c = p.cloneNode(true) as HTMLElement, r = base[i];
      Object.assign(c.style, { position: "absolute", left: `${r.left + ROOM}px`, top: `${r.top + ROOM}px`, width: `${r.width}px`, height: `${r.height}px`, margin: "0" });
      c.querySelectorAll(".out, dialog, script").forEach((e) => e.remove());
      c.querySelectorAll("[id], [name]").forEach((e) => { e.removeAttribute("id"); e.removeAttribute("name"); }); // copies must not join the real page's forms
      c.querySelectorAll("img").forEach((m) => { m.loading = "eager"; m.decoding = "sync"; });
      page.append(c);
      const was = [...p.querySelectorAll<HTMLElement>(".track, nav, .stories")]; [...c.querySelectorAll<HTMLElement>(".track, nav, .stories")].forEach((e, j) => { e.scrollTop = was[j]?.scrollTop ?? 0; e.scrollLeft = was[j]?.scrollLeft ?? 0; });
      return c;
    });
    paper.style.clipPath = shape(n, true); page.style.clipPath = shape(n, false);
    return { el, panels, pull };
  });
  torn.inert = true; // copies of links and forms mustn't be reachable with the keyboard
  const clocks = live.map((p) => p.querySelector<HTMLCanvasElement>(".fan canvas")).flatMap((c) => (c ? [{ c, copies: strips.map((s) => s.el.querySelector<HTMLCanvasElement>(".fan canvas")!) }] : []));
  const clock = () => { for (const { c, copies } of clocks) for (const m of copies) { if (m.width !== c.width) m.width = m.height = c.width; const x = m.getContext("2d")!; x.clearRect(0, 0, m.width, m.height); if (c.width) x.drawImage(c, 0, 0); } };
  let cutTo = -1, drawn = 0;
  clock(); // now, while it can't be seen: the first time is slow

  // D: where the claws are. lean: how far the strips fan out, 0 to 1. apart: how far they've sprung apart as a whole.
  return (D: number, lean: number, apart: number, sway: number) => {
    const to = Math.min(D, far);
    // Everything here stops at the claws. The strips themselves are cut once, so only their positions change.
    if (to !== cutTo) { cutTo = to; const upTo = (d: number) => (to < far ? `polygon(${[point(first, -WIDE), point(d, -WIDE), point(d, WIDE), point(first, WIDE)].join(",")})` : "none");
      torn.style.clipPath = upTo(to); dark.style.clipPath = upTo(to - 4); } // the dark stops just short, or its edge shows as a line
    torn.style.opacity = String(Math.min(1, lean * 8)); // the last of the white edge fades as it closes
    const now = live.map((p) => p.getBoundingClientRect()), rise = H * 0.15 / Math.hypot(W, H * 0.3);
    for (const [i, s] of strips.entries()) {
      // A shear, so a strip stays joined to the whole page right where the claws are.
      const k = -rise * lean * (s.pull + (i % 4 ? sway * 0.16 * (i - 2.4) : 0)), away = apart * s.pull * H * 0.065, at = (from[0] * out[0] + from[1] * out[1]) + to;
      s.el.style.transform = `matrix(${1 + k * down[0] * out[0]}, ${k * down[1] * out[0]}, ${k * down[0] * out[1]}, ${1 + k * down[1] * out[1]}, ${down[0] * (away - k * at)}, ${down[1] * (away - k * at)})`;
      s.panels.forEach((c, j) => { const x = now[j].left - base[j].left, y = now[j].top - base[j].top; c.style.transform = x || y ? `translate(${x}px, ${y}px)` : ""; }); // the page can still be scrolled
    }
    if (performance.now() - drawn > 120) { drawn = performance.now(); clock(); } // a few times a second is plenty in pieces
  };
}
