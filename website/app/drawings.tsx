import type { Hit } from "@/lib/friends";

// The three things that can come flying at someone. Drawn once, used on the buttons and in the cartoon.
export const Weapon = ({ kind }: { kind: Hit }) => (
  <svg className="weapon" viewBox="0 0 64 64" aria-hidden="true">
    {kind === "bonk" && <g transform="rotate(-38 32 32)"><rect className="b" x="28.500" y="26" width="7" height="34" rx="3.500" /><rect className="a" x="12" y="7" width="40" height="21" rx="5" /><path d="M20 7v21M44 7v21" /></g>}
    {kind === "scratch" && [-15, 0, 15].map((x) => <path key={x} className="a" d="M42 7C44 26 37 44 22 58C30 42 34 25 42 7Z" transform={`translate(${x} 0)`} />)}
    {kind === "slipper" && <g transform="rotate(24 32 32)"><path className="a" d="M22 7c10-6 23 0 23 15 0 8-3 12-3 20 0 12-5 18-12 18s-11-6-11-15c0-10-4-17-4-25 0-6 3-11 7-13z" /><path className="strap" d="M31 15c-4 7-10 11-13 18M31 15c5 6 11 9 12 16" /></g>}
  </svg>
);
