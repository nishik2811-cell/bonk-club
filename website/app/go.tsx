"use client";
import Link, { useLinkStatus } from "next/link";
import { useState } from "react";

// A link in the menu. Its page is fetched whole as soon as the mouse is over it, so it's usually there by the click, and the line under it moves at once.
export function Go(p: React.ComponentProps<typeof Link>) {
  const [near, setNear] = useState(false), soon = () => setNear(true);
  return <Link {...p} prefetch={near || null} onMouseEnter={soon} onFocus={soon} onTouchStart={soon}>{p.children}<Going /></Link>;
}
function Going() { return useLinkStatus().pending ? <span className="going" /> : null; }
