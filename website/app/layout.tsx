import type { Metadata, Viewport } from "next";
import { Inter_Tight, JetBrains_Mono } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { Boot, BOOT } from "./boot";
import { Cursor } from "./cursor";
import { Hits } from "./hits";
import { ClockPanel } from "./clock-panel";
import "./globals.css";
import { query } from "@/lib/db";
import { hasNotch } from "@/lib/notch";
import { inbox, me } from "@/lib/session";
import { APP } from "@/lib/site";
import { timerNow } from "@/lib/timer";

const sans = Inter_Tight({ subsets: ["latin"], variable: "--sans" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--mono" });

export const metadata: Metadata = { title: APP, description: "Study with your friends and keep each other on track.", robots: { index: false } };
export const viewport: Viewport = { themeColor: [{ media: "(prefers-color-scheme: light)", color: "#e6e1df" }, { media: "(prefers-color-scheme: dark)", color: "#0d0705" }] };

export default async function Layout({ children }: { children: React.ReactNode }) {
  const person = await me(), [clock, notch] = person ? await Promise.all([timerNow(query, person.id), hasNotch(query, person.id)]) : [{ timer: null, now: 0 }, false];
  return (
    <html lang="en" suppressHydrationWarning className={`${sans.variable} ${mono.variable}`} data-break={clock.timer?.state === "break" || undefined}>
      <body>
        <script dangerouslySetInnerHTML={{ __html: BOOT }} />
        <Boot />
        <ClockPanel timer={clock.timer} now={clock.now} signedIn={Boolean(person)} notch={notch} />
        <main className="panel">{children}</main>
        {person && <Hits waiting={(await inbox()).hits} />}
        <Cursor />
        <Analytics />
      </body>
    </html>
  );
}
