import Link from "next/link";
import { redirect } from "next/navigation";
import { signOut } from "../actions";
import { disconnectClassroom } from "../classroom-actions";
import { disconnectNotch } from "../study-actions";
import { Hero } from "../hero";
import { Stories } from "../stories";
import { Badges, Numbers } from "./parts";
import { Picture } from "./picture";
import { Push } from "./push";
import { DeleteAccount, Look, Members, SeesForm, ShareForm, UsernameForm } from "./profile-ui";
import { AimBar } from "../goals/aims";
import { aimsOf } from "@/lib/aims";
import { usernameIdeas } from "@/lib/auth";
import { linkOf } from "@/lib/classroom";
import { dayFor } from "@/lib/days";
import { query } from "@/lib/db";
import { award, badgesOf, facts, offers, rings } from "@/lib/profile";
import { hasNotch } from "@/lib/notch";
import { PICTURE } from "@/lib/picture";
import { pushKey } from "@/lib/push";
import type { Sees } from "@/lib/sees";
import { me } from "@/lib/session";
import { MAIL } from "@/lib/site";

export default async function Profile() {
  const person = await me();
  if (!person) redirect("/sign-in");
  const f = await facts(query, person.id, person.time_zone);
  await award(query, person.id, f);
  const [badges, stories, aims, [{ sees, picture }], members, linked, notch, ideas] = await Promise.all([badgesOf(query, person.id), rings(query, person.id), aimsOf(query, person.id, person.id), query<{ sees: Sees; picture: string | null }>(`select u.sees, ${PICTURE} from users u where u.id = $1`, [person.id]),
    person.runs_group ? query<{ id: string; name: string; username: string }>("select id::text, name, username from users where id <> $1 and email_verified_at is not null and bot_at is null order by name", [person.id]) : [], linkOf(query, person.id), hasNotch(query, person.id), usernameIdeas(query, person.name)]);
  const got = badges.map((b) => b.badge), can = offers(f, got, aims.filter((a) => a.fresh));
  return (
    <>
      <Hero on="profile"><Picture name={person.name} picture={picture} /><p className="tag">@{person.username}</p><h1>{person.name}</h1></Hero>
      <section className="page">
        <Numbers f={f} />
        <h2 className="tag soft">Your story</h2>
        <Stories rings={stories.filter((s) => s.mine)} now={Date.now()} />
        {can.length ? <ShareForm offers={can} /> : <p className="quiet">Finish your day, focus for 10 minutes or earn a badge, and you can share it here.</p>}
        <Badges got={got} locked />
        {aims.length > 0 && <><h2 className="tag soft">Long-term goals</h2><ul className="aims">{aims.map((a) => <li key={a.id}><strong>{a.title}</strong><AimBar aim={a} today={dayFor(person.time_zone)} /></li>)}</ul></>}
        <h2 className="tag soft">Your account</h2>
        <UsernameForm key={person.username} username={person.username} ideas={ideas} email={person.email} />
        <Look />
        <SeesForm sees={sees} />
        <Push publicKey={pushKey().publicKey} />
        {linked && <form action={disconnectClassroom} className="linked"><span>Google Classroom is connected.</span><button className="plain">Disconnect</button></form>}
        {notch && <form action={disconnectNotch} className="linked"><span>Desk Cat is connected.</span><button className="plain">Disconnect</button></form>}
        {!notch && <p className="linked"><span>Want your timer and a cat on your computer&apos;s screen?</span><Link href="/notch">Meet Desk Cat</Link></p>}
        <p className="quiet">Signed in as {person.email}. Only you can see that.</p>
        {person.admin && <p className="linked"><span>You run this site.</span><Link href="/admin">Admin page</Link></p>}
        <p className="quiet">Something broken, or got an idea? Write to <a href={`mailto:${MAIL}`}>{MAIL}</a>.</p>
        {members.length > 0 && <details className="add"><summary>People on this site ({members.length})</summary><Members people={members} /></details>}
        <form action={signOut} className="out"><button className="small" type="submit">Sign out</button></form>
        <div className="leave"><DeleteAccount email={person.email} handsOver={members.length > 0} /></div>
      </section>
    </>
  );
}
