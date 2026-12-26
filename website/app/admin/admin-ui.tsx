"use client";
import { useState } from "react";
import { useFormStatus } from "react-dom";
import { setBan, setPlans } from "../admin-actions";

const Save = ({ children }: { children: string }) => { const { pending } = useFormStatus(); return <button className="small" disabled={pending}>{pending ? "Saving…" : children}</button>; };
export function Plans({ id, now, usual, most, label }: { id?: string; now: number | null; usual: number; most: number; label: string }) {
  return (
    <form action={setPlans} className="allow">
      {id && <input type="hidden" name="id" value={id} />}
      <label><span>{label}</span><input key={String(now)} name="plans" type="number" inputMode="numeric" min={0} max={most} defaultValue={now ?? ""} placeholder={String(usual)} /></label><Save>Save</Save>
    </form>
  );
}
export function Ban({ id, name, banned }: { id: string; name: string; banned: boolean }) {
  const [asking, ask] = useState(false);
  if (banned) return <form action={setBan}><input type="hidden" name="id" value={id} /><Save>Let them back in</Save></form>;
  if (!asking) return <button className="plain" type="button" onClick={() => ask(true)}>Ban {name}</button>;
  return (
    <form action={setBan} className="sure"><input type="hidden" name="id" value={id} /><input type="hidden" name="on" value="1" />
      <p>Ban {name}? They&apos;re signed out everywhere, can&apos;t sign in with this account, and drop off their friends&apos; lists. Nothing is deleted, and you can undo it.</p>
      <button className="small danger">Ban them</button><button className="plain" type="button" autoFocus onClick={() => ask(false)}>Cancel</button></form>
  );
}
