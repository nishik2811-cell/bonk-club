import { BADGES } from "@/lib/profile";

// Badges are enamel pins: a solid shape with a metal rim, a picture, and a ribbon that says what it's for.
const INK = "#1a0902", CREAM = "#fff6ec", GOLD = "#ffc94d", HOT = "#ff5610";
const burst = Array.from({ length: 32 }, (_, i) => { const a = (i / 32) * Math.PI * 2, r = i % 2 ? 46 : 54; return `${(60 + Math.cos(a) * r).toFixed(1)} ${(58 + Math.sin(a) * r).toFixed(1)}`; }).join("L");
const SHAPES = {
  burst: `M${burst}Z`,
  shield: "M60 7C76 17 92 19 107 18C110 58 99 92 60 113C21 92 10 58 13 18C28 19 44 17 60 7Z",
  hex: "M60 6L107 32V86L60 113L13 86V32Z",
  round: "M60 7A52 52 0 1 1 60 111A52 52 0 1 1 60 7Z",
  arch: "M13 111V57A47 47 0 0 1 107 57V111Z",
  heart: "M60 113C24 88 7 66 7 42C7 22 22 10 38 10C48 10 56 15 60 23C64 15 72 10 82 10C98 10 113 22 113 42C113 66 96 88 60 113Z",
};
const Flame = ({ x = 60, y = 82, s = 1, out = GOLD, mid = CREAM }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}><path d="M0-62C4-48 23-41 23-20C23-6 13 0 0 0C-13 0-23-6-23-20C-23-31-16-35-14-43C-10-38-7-37-6-33C-2-42-4-52 0-62Z" fill={out} stroke={INK} strokeWidth="3" strokeLinejoin="round" /><path d="M1-31C3-22 11-20 11-12C11-5 7-2 0-2C-7-2-11-5-11-12C-11-20-1-22 1-31Z" fill={mid} /></g>
);
const Rays = ({ color }: { color: string }) => <g fill={color}>{Array.from({ length: 12 }, (_, i) => <path key={i} d="M60 58L54-20H66Z" transform={`rotate(${i * 30 + 15} 60 58)`} />)}</g>;
const Clock = ({ r = 25, y = 52 }) => <g transform={`translate(60 ${y})`} stroke={INK} strokeWidth="3" strokeLinecap="round"><circle r={r} fill={CREAM} /><path d={`M0 0V${-r * 0.62}M0 0L${r * 0.45} ${r * 0.25}`} fill="none" strokeWidth="4" /><path d={`M0 ${-r + 5}v1M0 ${r - 6}v1M${-r + 5} 0h1M${r - 6} 0h1`} /></g>;
// One toe for each round.
const Paw = () => <g fill={CREAM} stroke={INK} strokeWidth="3" strokeLinejoin="round">{[[32, 50, -28], [48, 32, -9], [72, 32, 9], [88, 50, 28]].map(([x, y, a]) => <ellipse key={x} rx="8.5" ry="11.5" transform={`translate(${x} ${y}) rotate(${a})`} />)}<path d="M60 49C70 49 74 58 80 64C87 71 83 82 73 82C68 82 65 80 60 80C55 80 52 82 47 82C37 82 33 71 40 64C46 58 50 49 60 49Z" fill={HOT} /></g>;
const Cat = ({ x, y, s = 1, color, eyes }: { x: number; y: number; s?: number; color: string; eyes: string }) => <g transform={`translate(${x} ${y}) scale(${s})`}><path d="M-16-6L-15-23L-6-16C-2-17 2-17 6-16L15-23L16-6C18 8 9 15 0 15C-9 15-18 8-16-6Z" fill={color} stroke={INK} strokeWidth="2.500" strokeLinejoin="round" /><g fill={eyes}><circle cx="-7" cy="-2" r="3" /><circle cx="7" cy="-2" r="3" /></g><path d="M-2 5L0 7L2 5" fill="none" stroke={eyes} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></g>;

const PINS: Record<string, { shape: keyof typeof SHAPES; color: string; rim?: string; art: React.ReactNode }> = {
  "first-day": { shape: "burst", color: HOT, art: <><circle cx="60" cy="54" r="31" fill={CREAM} stroke={INK} strokeWidth="3" /><path d="M45 55L56 66L77 42" fill="none" stroke={INK} strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" /></> },
  "streak-3": { shape: "shield", color: "#e2432a", art: <Flame s={0.98} y={80} /> },
  "streak-7": { shape: "shield", color: "#d4447c", art: <><Flame x={34} s={0.6} y={78} /><Flame x={86} s={0.6} y={78} /><Flame y={80} /></> },
  "streak-30": { shape: "shield", color: "#6a4fb3", art: <><Rays color="#8a70d0" /><Flame s={1.080} y={82} out={HOT} mid={GOLD} /></> },
  "streak-100": { shape: "shield", color: INK, art: <><Rays color="#4a2410" /><Flame s={0.9} y={84} out={HOT} mid={GOLD} /><path d="M42 31L39 14L51 22L60 10L69 22L81 14L78 31Z" fill={GOLD} stroke={INK} strokeWidth="3" strokeLinejoin="round" /></> },
  "hours-10": { shape: "hex", color: "#1f8a78", art: <><path d="M42 74L35 82M78 74L85 82" stroke={INK} strokeWidth="5" strokeLinecap="round" /><circle cx="41" cy="29" r="8" fill={GOLD} stroke={INK} strokeWidth="3" /><circle cx="79" cy="29" r="8" fill={GOLD} stroke={INK} strokeWidth="3" /><Clock /></> },
  "hours-50": { shape: "hex", color: "#2f66b8", art: <g stroke={INK} strokeWidth="3" strokeLinejoin="round"><path d="M42 27H78C78 43 65 45 65 52C65 59 78 61 78 77H42C42 61 55 59 55 52C55 45 42 43 42 27Z" fill={CREAM} /><path d="M49 37H71C68 44 62 45 60 50C58 45 52 44 49 37ZM47 74C50 65 57 66 60 60C63 66 70 65 73 74Z" fill={GOLD} stroke="none" /><rect x="37" y="19" width="46" height="9" rx="3" fill={HOT} /><rect x="37" y="76" width="46" height="9" rx="3" fill={HOT} /></g> },
  "hours-100": { shape: "hex", color: INK, art: <><Rays color="#4a2410" />{[1, -1].map((d) => <g key={d} transform={`translate(60 54) scale(${d} 1)`} fill={GOLD}>{[60, 35, 10, -15, -40].map((a) => <ellipse key={a} rx="9" ry="4.500" transform={`rotate(${a}) translate(36 0) rotate(68)`} />)}</g>)}<Clock r={23} y={54} /></> },
  "rounds-4": { shape: "round", color: "#2f7d52", art: <Paw /> },
  "big-day": { shape: "arch", color: "#f08fa9", art: <><circle cx="84" cy="38" r="12" fill={GOLD} /><path d="M-4 112L34 60L50 78L66 40L124 112Z" fill="#5a4aa0" stroke={INK} strokeWidth="3" strokeLinejoin="round" /><path d="M66 40L55 66L63 61L69 68L75 60L82 60Z" fill={CREAM} /><path d="M66 41V18" stroke={INK} strokeWidth="3.500" strokeLinecap="round" /><path d="M66 18L87 24L66 31Z" fill={HOT} stroke={INK} strokeWidth="2.500" strokeLinejoin="round" /></> },
  "early": { shape: "round", color: "#8f78d6", art: <><g stroke={GOLD} strokeWidth="6" strokeLinecap="round">{[-72, -36, 0, 36, 72].map((a) => <path key={a} d="M60 38V31" transform={`rotate(${a} 60 74)`} />)}</g><circle cx="60" cy="74" r="28" fill={GOLD} stroke={INK} strokeWidth="3" /><path d="M0 84C22 68 40 70 60 78C82 86 98 74 124 72V120H0Z" fill="#23604f" stroke={INK} strokeWidth="3" /><path d="M24 40Q31 32 36 40Q41 32 48 40" fill="none" stroke={INK} strokeWidth="3.500" strokeLinecap="round" strokeLinejoin="round" /></> },
  "friends-3": { shape: "heart", color: "#ff8fa6", art: <><Cat x={33} y={46} s={0.95} color={HOT} eyes={INK} /><Cat x={87} y={46} s={0.95} color={CREAM} eyes={INK} /><Cat x={60} y={62} s={1.150} color={INK} eyes={HOT} /></> },
};

export function Badge({ badge, got = true }: { badge: string; got?: boolean }) {
  const pin = PINS[badge], text = BADGES[badge]?.mark ?? "", w = Math.max(48, text.length * 7.400 + 16);
  if (!pin) return null;
  const d = SHAPES[pin.shape], id = `pin-${badge}`;
  return (
    <svg className={got ? "badge" : "badge locked"} viewBox="0 0 120 122" aria-hidden="true">
      <clipPath id={id}><path d={d} /></clipPath>
      <path d={d} fill={INK} stroke={INK} strokeWidth="9" strokeLinejoin="round" />
      <g clipPath={`url(#${id})`}><rect width="120" height="122" fill={pin.color} />{pin.art}<path d="M-10 62L62-10H86L-10 86Z" fill="#fff" opacity=".16" /></g>
      <path d={d} fill="none" stroke={GOLD} strokeWidth="4.500" strokeLinejoin="round" />
      <g stroke={INK} strokeWidth="2.500" strokeLinejoin="round" transform="translate(60 97)">
        <path d={`M${-w / 2 + 6}-5H${-w / 2 - 9}L${-w / 2 - 3} 4L${-w / 2 - 9} 13H${-w / 2 + 6}ZM${w / 2 - 6}-5H${w / 2 + 9}L${w / 2 + 3} 4L${w / 2 + 9} 13H${w / 2 - 6}Z`} fill="#e7c9b4" />
        <rect x={-w / 2} y="-10" width={w} height="19" rx="2.500" fill={CREAM} />
      </g>
      <text x="60" y="97.500" dominantBaseline="central" textAnchor="middle">{text}</text>
    </svg>
  );
}
