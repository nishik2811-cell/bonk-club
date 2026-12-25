"use client";
import { Children, useState } from "react";

const FIRST = 5, WHOLE = 8; // up to eight rows are simply shown, so a full study group is never cut short
// The first few rows of a long list, and a button for the rest. "keep" is a row that always shows, like your own place on a leaderboard.
export function More({ children, keep = -1, columns }: { children: React.ReactNode; keep?: number; columns?: number }) {
  const [all, show] = useState(false), rows = Children.toArray(children);
  if (all || rows.length <= WHOLE) return rows;
  const button = <button type="button" className="plain" onClick={() => show(true)}>Show all {rows.length}</button>;
  return <>{rows.filter((_, i) => i < FIRST || i === keep)}{columns ? <tr className="more"><td colSpan={columns}>{button}</td></tr> : <li className="more">{button}</li>}</>;
}
