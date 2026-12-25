"use client";
import { useRouter } from "next/navigation";

// Who to compare with, once there are too many friends for a row of names.
export function Compare({ now, options }: { now: string; options: { name: string; href: string }[] }) {
  const router = useRouter();
  return <label className="compare"><span>Compare with</span><select value={now} onChange={(e) => router.push(e.target.value, { scroll: false })}>{options.map((o) => <option key={o.href} value={o.href}>{o.name}</option>)}</select></label>;
}
