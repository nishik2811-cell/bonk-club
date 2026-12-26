import Link from "next/link";
import { SignInForm } from "../forms";
import { Door } from "../hero";
import { googleReady } from "@/lib/google";
import { goodAsk } from "@/lib/notch";
import { me } from "@/lib/session";

// Opened by the Connect button in the notch.
export default async function Connect({ searchParams }: { searchParams: Promise<{ port?: string; challenge?: string; done?: string }> }) {
  const { port, challenge, done } = await searchParams, person = await me();
  if (done) return <Door><h1>All connected</h1><p>The notch and the site now share one timer.</p><Link className="button" href="/study">Start studying</Link></Door>;
  if (!goodAsk(port, challenge)) return <Door><h1>That didn't work</h1><p>Press Connect in the notch again.</p><Link className="button" href="/">Home</Link></Door>;
  if (!person) return <Door><SignInForm google={googleReady()} notch={{ port: port!, challenge: challenge! }} /></Door>;
  return (
    <Door>
      <h1>Connect the notch?</h1>
      <p>It will show the timer for <b>{person.name}</b> (@{person.username}), your study goals and hits from your friends, and can start, pause and end rounds. Nothing else.</p>
      <form action="/connect/allow" method="post">
        <input type="hidden" name="port" value={port} /><input type="hidden" name="challenge" value={challenge} />
        <button type="submit">Allow</button>
      </form>
      <p className="quiet">Didn't press Connect in the notch just now? <Link href="/">Leave this page</Link></p>
    </Door>
  );
}
