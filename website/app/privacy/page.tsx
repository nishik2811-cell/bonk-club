import type { Metadata } from "next";
import Link from "next/link";
import { Door } from "../hero";
import { APP, MAIL } from "@/lib/site";

export const metadata: Metadata = { title: `Privacy · ${APP}` };

// Google asks for this page. Keep it true: change it when the site starts keeping or sending something new.
export default function Privacy() {
  return (
    <Door>
      <div className="terms">
        <h1>Privacy</h1>
        <p>{APP} is a small study tracker to use with your friends. There are no ads and no tracking, and nothing about you is sold.</p>

        <h2>What it keeps</h2>
        <ul>
          <li>Your name, username, email address and time zone, and a profile picture if you add one. The original photo never leaves your device, only a small copy without its location. A group's icon works the same way. If you use a password, only a scrambled version that can't be turned back into it.</li>
          <li>The last day you were here.</li>
          <li>What you do here: goals, study time, plans, badges, stories, friends, groups and hits. Friends you have in common see who hit whom and why, like "for unfinished goals", never which goal.</li>
          <li>If you turn on notifications, the address your browser gives for that device. Turning them off or signing out there deletes it.</li>
          <li>One cookie that keeps you signed in for up to 90 days.</li>
        </ul>

        <h2>Who sees it</h2>
        <ul>
          <li>Anyone can make an account, and anyone with one can find your name, username and picture.</li>
          <li>You choose who sees your goals, streak, hours and badges: everyone here, friends, or only you. People in your study groups count as friends for this.</li>
          <li>A focus session with no goal is only yours: friends see that you're focusing, never on what.</li>
          <li>The study bots are part of the site, not people. Being friends with one shows your things to nobody.</li>
          <li>Other members never see your email address. Whoever runs the site looks after the database, so they could. Their admin page shows your name, username, email address, the days you joined and were last here, and how many plans you've made, so they can help you or ban someone. It doesn't show your goals, plans or chats.</li>
        </ul>

        <h2>If you use Google</h2>
        <ul>
          <li>Signing in gives {APP} your name, your email address and an ID number for your Google account.</li>
          <li>Connecting Google Classroom is optional and read-only. It reads your classes, your coursework and whether you've handed it in, only to show you what's due. If you allow it, it also reads what your teachers posted, so you can pick lectures by class. That list is only shown to you and isn't kept.</li>
          <li>It keeps the class, title, link and due date of work that's still open, and an encrypted key to check for more. Other members can't see any of it.</li>
          <li>Adding a lecture from Google Drive is optional. You pick the files in Google's own list, and {APP} can only open those. They're read on your device, like any lecture you add to the planner. Google's key for them goes to your browser, works for an hour and isn't saved in the database.</li>
          <li>What comes from Google is never used for ads or sold. The AI planner gets none of it, except the lectures you pick yourself: their names, their length and the words on their pages.</li>
          <li>Disconnect Classroom on your profile and all of that is deleted. You can also take access back in your <a href="https://myaccount.google.com/connections">Google account</a>.</li>
        </ul>

        <h2>Who helps run it</h2>
        <ul>
          <li>Vercel runs the site, Neon holds the database and Gmail sends the emails.</li>
          <li>Notifications go through whoever makes your browser, like Google, Apple or Mozilla. They&apos;re encrypted, so only your device can read them.</li>
          <li>If you use the AI planner, your goal goes to Tavily, which searches the web. For exams that's your subjects and what you're studying, and with lectures it's a few words on what they teach. Your goal, your level, your times, your exams with their dates and what you find hard, and the topics in your plan go to NVIDIA, which writes it. So does what you tell the planner in its chat, and it may look something up at Tavily to answer. The chat is kept with your plan, and only you can see it. So that a plan leaves room for the rest of your days, the names and times of your goals, to-dos and exams go along, and how long your classes are. Lecture files you add are read on your device: their names, their length and the words on their pages (up to about 12,000 letters from each) go to NVIDIA and are kept with your plan, and the files themselves aren't. For files from Google Drive, the day each was uploaded is kept too, to put them in order. Nothing from Google Classroom goes along. Your name and email address don't.</li>
          <li>If you upload a photo of your timetable, the photo and your batch go to NVIDIA to be read. The photo isn't kept here. If you use the chat under your timetable, your classes and what you type go there too, and the chat isn't kept. Only you can see your timetable.</li>
          <li>Only you can see your calendar, your exams and your to-do list.</li>
        </ul>

        <h2>Deleting your account</h2>
        <p>Press Delete account at the bottom of your profile. We email you a PIN, you type it in and confirm, and your account and everything in it are deleted straight away. If you connected Classroom, that's disconnected too. The database's recovery history can hold a copy for a little longer. If you can't sign in, choose a new password first.</p>

        <h2>Questions</h2>
        <p>Write to <a href={`mailto:${MAIL}`}>{MAIL}</a> about anything: your data, a problem, or an idea.</p>

        <p className="quiet">Last changed on 26 December 2026. <Link href="/sign-in">Back to {APP}</Link></p>
      </div>
    </Door>
  );
}
