"use client";
import { useEffect, useRef } from "react";

// An orange square with a few words beside it instead of the arrow, for a mouse or touchpad only.
// The words come from the nearest data-cursor. A new one shows at once as noise in the shape of the words,
// flickers, and then its letters lock in here and there until it reads. It fades soon after, until you're over something else. Typing fields keep the text cursor.
const NOISE = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789$#%&*/";
const FLICKER = 45, HOLD = 180, SETTLE = 340, STAY = 800; // ms: between noise frames, all noise, letters locking in, then how long it reads
const noise = () => NOISE[Math.floor(Math.random() * NOISE.length)];

export function Cursor() {
  const whole = useRef<HTMLDivElement>(null), label = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const fits = matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)");
    const box = whole.current!, tag = label.current!, root = document.documentElement;
    let mouse = { x: 0, y: 0 }, at = { x: 0, y: 0 }, seen = false, frame = 0, before = 0;
    let under: Element | undefined, words = "", shown: string[] = [], locks: number[] = [], flickered = 0, over = 0, wide = 0;

    const look = (target: Element, now: number) => {
      const typing = Boolean(target.closest("textarea, input:not([type=radio]):not([type=checkbox])"));
      root.classList.toggle("typing", typing);
      const solid = Boolean(target.closest("button:not(.plain, .row, .small, .google), .button:not(.small)")); // orange themselves, with words of their own
      box.classList.toggle("dark", solid);
      box.classList.toggle("light", Boolean(target.closest(".on-art, .stop button, .boot")));
      const next = typing || solid ? "" : target.closest<HTMLElement>("[data-cursor]")?.dataset.cursor ?? "";
      if (next === words) return;
      words = next; flickered = 0; over = now + HOLD + SETTLE + STAY;
      locks = [...words].map(() => now + HOLD + Math.random() * SETTLE);
      wide = words.length * 8; // 13px letters all as wide as each other. Measuring it every frame made the whole page stutter
    };
    const spell = (now: number) => {
      const fresh = now - flickered > FLICKER;
      if (fresh) flickered = now;
      shown = [...words].map((c, i) => (c === " " || now >= locks[i] ? c : fresh || !shown[i] || shown[i] === " " ? noise() : shown[i]));
      const text = shown.join("");
      if (tag.textContent !== text) tag.textContent = text;
    };
    const loop = (now: number) => {
      const near = 1 - Math.exp(-45 * Math.min(0.05, (now - before) / 1000)); // eases to the mouse the same at any screen speed
      before = now;
      const top = [...document.querySelectorAll("dialog:modal")].at(-1); // a pop-up covers everything opened before it, so the cursor is put on top again
      if (top !== under || !box.matches(":popover-open")) { under = top; if (box.matches(":popover-open")) box.hidePopover(); box.showPopover(); }
      at.x += (mouse.x - at.x) * near; at.y += (mouse.y - at.y) * near;
      const target = document.elementFromPoint(mouse.x, mouse.y); // checked every frame: things change under a still mouse too
      if (target) look(target, now);
      spell(now);
      box.classList.toggle("read", now > over);
      box.classList.toggle("flip", at.x + 24 + wide > innerWidth);
      box.style.transform = `translate(${at.x}px, ${at.y}px)`;
      frame = requestAnimationFrame(loop);
    };
    const hide = () => { seen = false; words = ""; root.classList.remove("own-cursor", "typing"); cancelAnimationFrame(frame); };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || (e.target as Element).tagName === "IFRAME") return hide();
      mouse = { x: e.clientX, y: e.clientY };
      if (!seen) { seen = true; at = { ...mouse }; root.classList.add("own-cursor"); before = performance.now(); frame = requestAnimationFrame(loop); }
    };
    const into = (e: PointerEvent) => { if ((e.target as Element).tagName === "IFRAME") hide(); }; // a window of Google's: the mouse is its own in there
    const stop = () => { hide(); removeEventListener("pointermove", move); removeEventListener("pointerover", into); root.removeEventListener("mouseleave", hide); removeEventListener("blur", hide); };
    const start = () => { stop(); if (fits.matches) { addEventListener("pointermove", move); addEventListener("pointerover", into); root.addEventListener("mouseleave", hide); addEventListener("blur", hide); } };
    start();
    fits.addEventListener("change", start);
    return () => { stop(); fits.removeEventListener("change", start); };
  }, []);
  return <div ref={whole} className="cursor" popover="manual" aria-hidden="true"><i /><span ref={label} /></div>;
}
