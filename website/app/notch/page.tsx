import type { Metadata } from "next";
import Link from "next/link";
import { Door } from "../hero";
import { APP } from "@/lib/site";

export const metadata: Metadata = { title: `The notch · ${APP}`, description: "Your study timer and a cat, on your computer's screen." };
const FILES = "https://github.com/nishik2811-cell/bonk-club-app/releases/latest/download/Bonk-Club"; // the names are set in notch/package.json

export default function Notch() {
  return (
    <Door>
      <div className="terms">
        <h1>The notch</h1>
        <p>Your study timer and a cat, always on your screen. It shares one timer with the site, and it shows up when a round starts.</p>
        <div className="downloads"><a className="button" href={FILES + ".exe"}>Windows</a><a className="button" href={FILES + ".dmg"}>Mac</a><a className="button" href={FILES + ".deb"}>Ubuntu</a></div>
        <p className="quiet">About 100 MB, or 220 MB for Mac. It works without the notch too: this is only if you want it.</p>

        <h2>Opening it the first time</h2>
        <p>Your computer will warn you, because the app isn&apos;t registered with Microsoft or Apple. That costs money every year. Only go past the warning if you got the file from this page.</p>
        <ul>
          <li><b>Windows:</b> open the file. If a blue box shows up, press <b>More info</b>, then <b>Run anyway</b>.</li>
          <li><b>Mac:</b> open the file and drag Bonk Club to Applications. Open it once, then go to <b>System Settings → Privacy &amp; Security</b>, scroll down and press <b>Open Anyway</b>.</li>
          <li><b>Ubuntu:</b> double-click the file and press <b>Install</b>.</li>
        </ul>

        <h2>Then</h2>
        <ul>
          <li>Press <b>Connect</b> in the notch, and <b>Allow</b> in your browser.</li>
          <li>Drag it to any edge of your screen. On Windows and Mac it starts at the bottom.</li>
          <li>The small cat by your clock has a menu to show it, open it when you log in, or quit.</li>
          <li>Song controls only work on Ubuntu for now.</li>
        </ul>
        <p><Link href="/">Back to {APP}</Link></p>
      </div>
    </Door>
  );
}
