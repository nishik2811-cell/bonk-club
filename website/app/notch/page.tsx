import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import bar from "../art/desk-cat.png";
import { Hero } from "../hero";
import { me } from "@/lib/session";
import { APP, MAIL } from "@/lib/site";

export const metadata: Metadata = { title: `Desk Cat · ${APP}`, description: "Your study timer and a cat, on your computer's screen." };
const FILES = "https://github.com/nishik2811-cell/bonk-club-app/releases/latest/download/Bonk-Club"; // the names are set in notch/package.json

export default async function DeskCat() {
  return (
    <>
      <Hero on="cat" bare={!(await me())}><h1>Meet Desk Cat</h1></Hero>
      <section className="page terms">
        <Image className="desk-cat" src={bar} alt="A cat beside your timer and the song you're playing, in a small bar at the edge of the screen" />
        <p>A cat that sits on your screen and keeps time while you study. It shares one timer with the site, and shows the song you&apos;re playing.</p>
        <div className="downloads"><a className="button" href={FILES + ".exe"}>Windows</a><a className="button" href={FILES + ".dmg"}>Mac</a><a className="button" href={FILES + ".deb"}>Ubuntu</a><a className="button" href={FILES + ".AppImage"}>Other Linux</a></div>
        <p className="quiet">About 100 MB, or 220 MB for Mac. The site works fine without it.</p>

        <h2>Opening it the first time</h2>
        <p>Your computer will warn you, because the app isn&apos;t registered with Microsoft or Apple. That costs money every year. Only go past the warning if you got the file from this page.</p>
        <ul>
          <li><b>Windows:</b> open the file. If a blue box shows up, press <b>More info</b>, then <b>Run anyway</b>.</li>
          <li><b>Mac:</b> open the file and drag Bonk Club to Applications. Open it once, then go to <b>System Settings → Privacy &amp; Security</b>, scroll down and press <b>Open Anyway</b>.</li>
          <li><b>Ubuntu:</b> double-click the file and press <b>Install</b>.</li>
          <li><b>Other Linux</b> (Fedora, Arch and so on): right-click the file, open <b>Properties</b>, allow it to run as a program, then double-click it.</li>
        </ul>

        <h2>Then</h2>
        <ul>
          <li>Press <b>Connect</b> on Desk Cat, and <b>Allow</b> in your browser.</li>
          <li>Drag it to any edge of your screen. On Windows and Mac it starts at the bottom.</li>
          <li>The small cat by your clock has a menu to hide or show it, open it when you log in, or quit.</li>
          <li>When there&apos;s a newer version, an <b>Update</b> button shows up. Press it and it does the rest. Ubuntu asks for your password.</li>
          <li>Play a song in your browser or a music app, and it shows up with its buttons. If it doesn&apos;t, update that app, or play it in your browser.</li>
        </ul>
        <p>Stuck? Write to <a href={`mailto:${MAIL}`}>{MAIL}</a> and say which computer you have.</p>
        <p><Link href="/">Back to {APP}</Link></p>
      </section>
    </>
  );
}
