"use client";
import Link, { useLinkStatus } from "next/link";
import { useRef, useState } from "react";

// A link in the menu. Its page is fetched whole once the mouse rests on it, so it's usually there by the click, and the line under it moves at once.
// Only then: every page asked for wakes the server up, and going along the menu to the last one used to ask for all ten.
export function Go(p: React.ComponentProps<typeof Link>) {
  const [near, setNear] = useState(false), timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const soon = () => { timer.current = setTimeout(() => setNear(true), 130); }, not = () => clearTimeout(timer.current);
  return <Link {...p} prefetch={near} onMouseEnter={soon} onMouseLeave={not} onFocus={soon} onBlur={not} onTouchStart={() => setNear(true)}>{p.children}<Going /></Link>;
}
function Going() { return useLinkStatus().pending ? <span className="going" /> : null; }
