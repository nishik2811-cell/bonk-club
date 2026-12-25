"use client";
import { useEffect, useState, useTransition } from "react";
import { pushIsOn, pushOff, pushOn } from "../push-actions";

type How = "off" | "on" | "blocked" | "iphone" | "never";
const SAYS: Record<How, string> = {
  off: "Get a notification when a friend hits you or someone wants to be friends, even when the site is closed.",
  on: "Notifications are on for this device.",
  blocked: "Your browser is blocking notifications from this site. Allow them in its settings for this site, then come back here.",
  iphone: "For notifications on an iPhone or iPad, press Share, then Add to Home Screen. Open the site from there and come back to this page.",
  never: "This browser can't show notifications. Try Chrome, Edge, Firefox or Safari.",
};
const same = (a: ArrayBuffer | null, b: string) => a && btoa(String.fromCharCode(...new Uint8Array(a))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") === b;

export function Push({ publicKey }: { publicKey: string }) {
  const [how, set] = useState<How | null>(null), [problem, say] = useState(""), [busy, go] = useTransition();
  useEffect(() => { (async () => {
    if (!("serviceWorker" in navigator && "PushManager" in window && "Notification" in window))
      return set(/iPhone|iPad/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) ? "iphone" : "never");
    if (Notification.permission === "denied") return set("blocked");
    const on = await (await navigator.serviceWorker.getRegistration("/"))?.pushManager.getSubscription();
    set(on && same(on.options.applicationServerKey, publicKey) && (await pushIsOn(on.endpoint)) ? "on" : "off");
  })().catch(() => set("off")); }, [publicKey]);

  const turnOn = () => { const asked = Notification.requestPermission(); go(async () => { // asked straight from the tap, or iPhones refuse
    say("");
    try {
      if ((await asked) !== "granted") return set(Notification.permission === "denied" ? "blocked" : "off");
      await navigator.serviceWorker.register("/sw.js");
      const { pushManager } = await navigator.serviceWorker.ready, old = await pushManager.getSubscription();
      if (old && !same(old.options.applicationServerKey, publicKey)) await old.unsubscribe();
      const device = await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicKey });
      if (await pushOn(device.toJSON())) set("on"); else say("That didn't go through. Try again.");
    } catch { say("That didn't go through. Try again."); }
  }); };
  const turnOff = () => go(async () => {
    say("");
    try {
      const device = await (await navigator.serviceWorker.getRegistration("/"))?.pushManager.getSubscription();
      if (device) { await pushOff(device.endpoint); await device.unsubscribe(); }
      set("off");
    } catch { say("That didn't go through. Try again."); }
  });
  if (!how) return null;
  return (
    <div className="linked"><span>{SAYS[how]}{problem && <small className="problem" role="alert"> {problem}</small>}</span>
      {how === "off" && <button type="button" className="small" disabled={busy} onClick={turnOn}>{busy ? "Turning on…" : "Turn on"}</button>}
      {how === "on" && <button type="button" className="plain" disabled={busy} onClick={turnOff}>Turn off</button>}
    </div>
  );
}
