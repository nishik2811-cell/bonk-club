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
          <li>Your name, username, email address and time zone, and a profile picture if you add one. The original photo never leaves your device, only a small copy without its location. If you use a password, only a scrambled version that can't be turned back into it.</li>
          <li>What you do here: goals, study time, plans, badges, stories, friends, groups and hits.</li>
          <li>If you turn on notifications, the address your browser gives for that device. Turning them off or signing out there deletes it.</li>
          <li>One cookie that keeps you signed in for up to 90 days.</li>
        </ul>

        <h2>Who sees it</h2>
        <ul>
          <li>Anyone can make an account, and anyone with one can find your name, username and picture.</li>
          <li>You choose who sees your goals, streak, hours and badges: everyone here, friends, or only you. People in your study groups count as friends for this.</li>
          <li>The study bots are part of the site, not people. Being friends with one shows your things to nobody.</li>
          <li>Other members never see your email address. Whoever runs the site looks after the database, so they could.</li>
        </ul>

        <h2>If you use Google</h2>
        <ul>
          <li>Signing in gives {APP} your name, your email address and an ID number for your Google account.</li>
          <li>Connecting Google Classroom is optional and read-only. It reads your classes, your coursework and whether you've handed it in, only to show you what's due.</li>
          <li>It keeps the class, title, link and due date of work that's still open, and an encrypted key to check for more. Other members can't see any of it.</li>
          <li>What comes from Google is never used for ads, sold, or given to the AI planner.</li>
          <li>Disconnect Classroom on your profile and all of that is deleted. You can also take access back in your <a href="https://myaccount.google.com/connections">Google account</a>.</li>
        </ul>

        <h2>Who helps run it</h2>
        <ul>
          <li>Vercel runs the site, Neon holds the database and Gmail sends the emails.</li>
          <li>Notifications go through whoever makes your browser, like Google, Apple or Mozilla. They&apos;re encrypted, so only your device can read them.</li>
          <li>If you use the AI planner, your goal goes to Tavily, which searches the web. For exams that's your subjects and what you're studying. Your goal, your level, your times, your exams with their dates and what you find hard, and the topics in your plan go to NVIDIA, which writes it. Your name and email address don't.</li>
          <li>If you upload a photo of your timetable, the photo and your batch go to NVIDIA to be read. The photo isn't kept here. Only you can see your timetable.</li>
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
