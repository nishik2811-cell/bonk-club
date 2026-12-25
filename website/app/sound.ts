// The sounds of a hit, made from noise and a few tones, so there are no files to load.
const rand = () => Math.random() * 2 - 1;

export function noises(ac: BaseAudioContext, to: AudioNode) {
  const now = () => ac.currentTime, rate = ac.sampleRate;
  const make = (seconds: number, fill: (l: Float32Array, r: Float32Array) => void) => { const b = ac.createBuffer(2, Math.ceil(seconds * rate), rate); fill(b.getChannelData(0), b.getChannelData(1)); return b; };
  const hiss = make(1.5, (l, r) => { for (let i = 0; i < l.length; i++) { l[i] = rand(); r[i] = rand(); } });
  // Paper: hundreds of tiny snaps, coming faster as the claws speed up, over a rough hiss. Then it gives, and the strips flap.
  const paper = (seconds: number) => make(seconds + 0.6, (l, r) => {
    const end = seconds * rate; let level = 0;
    for (let i = 0; i < end; i++) { if (i % 170 === 0) level = Math.random() ** 2; const p = i / end, v = level * 0.2 * (0.25 + p) * Math.min(1, i / 300); l[i] += rand() * v; r[i] += rand() * v; }
    for (let i = 0; i < end; i += (-Math.log(1 - Math.random()) * rate) / (90 + 420 * (i / end))) {
      const p = i / end, loud = Math.random() ** 2 * (0.4 + 0.6 * p), long = rate * (0.0008 + Math.random() * 0.004), side = 0.5 + rand() * 0.25 + (p - 0.5) * 0.5;
      for (let j = 0; j < long && i + j < end; j++) { const v = rand() * loud * (1 - j / long); l[Math.floor(i + j)] += v * (1 - side); r[Math.floor(i + j)] += v * side; }
    }
    for (let i = 0; i < 0.6 * rate; i++) { const t = i / rate, k = Math.floor(end + i), v = 0.75 * Math.exp(-t * 60) + 0.13 * Math.exp(-t * 6) * Math.max(0, Math.sin(2 * Math.PI * (15 * t - 6 * t * t))); if (k < l.length) { l[k] += rand() * v * 0.7; r[k] += rand() * v; } }
  });
  const ripping = paper(0.7), rustling = paper(0.3);

  const chain = (src: AudioScheduledSourceNode, gain: number, side: number, ...through: AudioNode[]) => { const g = ac.createGain(), p = ac.createStereoPanner(); g.gain.value = gain; p.pan.value = Math.max(-0.8, Math.min(0.8, side)); [src, ...through, g, p, to].reduce((a, b) => (a.connect(b as AudioNode), b as any)); return g.gain; };
  const filter = (type: BiquadFilterType, f: number, Q = 0.7, gain = 0) => { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = Q; b.gain.value = gain; return b; };
  const noise = (buffer: AudioBuffer, long: number, speed = 1) => { const s = ac.createBufferSource(); s.buffer = buffer; s.playbackRate.value = speed; s.start(now(), buffer === hiss ? Math.random() : 0); s.stop(now() + long); return s; };
  const fade = (g: AudioParam, long: number) => { const v = g.value, t = now(); g.setValueAtTime(v, t); g.exponentialRampToValueAtTime(0.0001, t + long); };
  const tone = (f: number, drop: number, long: number, gain: number, side = 0, type: OscillatorType = "sine") => { const o = ac.createOscillator(), t = now(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * drop, t + long); o.start(); o.stop(t + long); fade(chain(o, gain, side), long); };
  const burst = (f: number, Q: number, long: number, gain: number, side = 0) => fade(chain(noise(hiss, long), gain, side, filter("bandpass", f, Q)), long);

  return {
    // Something swinging through the air.
    whoosh(long: number, side = 0) { const t = now(), f = filter("bandpass", 300, 1.1), g = chain(noise(hiss, long), 0, side, f); f.frequency.exponentialRampToValueAtTime(1500, t + long); g.setValueAtTime(0.0001, t); g.exponentialRampToValueAtTime(0.5, t + long * 0.8); g.linearRampToValueAtTime(0, t + long); },
    dig() { tone(130, 0.35, 0.2, 0.8, -0.3); burst(2600, 0.8, 0.07, 0.6, -0.3); },
    rip() { chain(noise(ripping, 1.3), 1.1, 0, filter("highpass", 450), filter("peaking", 2800, 0.8, 7), filter("lowpass", 9500)); },
    mend() { chain(noise(rustling, 0.6, 1.25), 0.35, 0, filter("highpass", 900), filter("lowpass", 7000)); },
    bonk(side: number) { tone(430, 0.72, 0.16, 0.7, side, "triangle"); tone(1010, 0.8, 0.07, 0.3, side); tone(120, 0.4, 0.26, 0.9, side); burst(1500, 1, 0.03, 0.7, side); },
    smack(side: number) { burst(1300, 0.6, 0.09, 1.5, side); burst(4200, 0.8, 0.035, 0.9, side); tone(170, 0.45, 0.14, 0.7, side); },
    // One piece landing: small ones tick, big ones knock.
    drop(big: number, side: number) { const f = 1900 - 1500 * big; tone(f * (0.85 + Math.random() * 0.3), 0.6, 0.03 + 0.07 * big, 0.07 + 0.3 * big, side, "triangle"); burst(f * 1.7, 1.2, 0.02 + 0.03 * big, 0.1 + 0.25 * big, side); },
    back() { const t = now(), f = filter("bandpass", 500, 0.9), g = chain(noise(hiss, 0.9), 0, 0, f); f.frequency.exponentialRampToValueAtTime(2400, t + 0.8); g.setValueAtTime(0.0001, t); g.linearRampToValueAtTime(0.13, t + 0.45); g.linearRampToValueAtTime(0, t + 0.9); },
  };
}
export type Noises = ReturnType<typeof noises>;

export const isMuted = () => { try { return localStorage.muted === "1"; } catch { return false; } };
export const mute = (on: boolean) => { try { if (on) localStorage.muted = "1"; else delete localStorage.muted; } catch {} if (on) hush(); };
let ac: AudioContext | undefined, out: GainNode | undefined;
export const hush = () => { if (ac && out) { out.gain.setTargetAtTime(0, ac.currentTime, 0.03); out = undefined; } };
// Browsers only allow sound once someone has pressed something on the site, and iPhones want it started by the press
// itself. So it's got ready on each press until it runs, and a hit before that is silent.
export function readySound() {
  const start = () => { try { ac ??= new AudioContext(); void ac.resume(); } catch {} if (ac?.state === "running") stop(); };
  const stop = () => { removeEventListener("pointerup", start); removeEventListener("keydown", start); };
  addEventListener("pointerup", start); addEventListener("keydown", start);
  if (navigator.userActivation?.hasBeenActive) start(); // they pressed "Sign in" a moment ago
  return stop;
}
export function listen(): Noises | null {
  if (isMuted() || ac?.state !== "running") return null;
  try {
    hush();
    const limit = ac.createDynamicsCompressor(); limit.threshold.value = -14; limit.ratio.value = 8; limit.attack.value = 0.002; limit.release.value = 0.12;
    out = ac.createGain(); out.gain.value = 0.55; out.connect(limit).connect(ac.destination);
    return noises(ac, out);
  } catch { return null; }
}
