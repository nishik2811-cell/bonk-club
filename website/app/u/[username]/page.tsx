import { notFound, redirect } from "next/navigation";
import { HitButtons, TieButton } from "../../friends/friends-ui";
import { Hero } from "../../hero";
import { Badges, Numbers } from "../../profile/parts";
import { Unfriend } from "../../profile/profile-ui";
import { Face, Stories } from "../../stories";
import { Years } from "../../year";
import { AimBar } from "../../goals/aims";
import { aimsOf } from "@/lib/aims";
import { dayFor, minutesText } from "@/lib/days";
import { query } from "@/lib/db";
import { doingNow, friendsNow, howToday, personByUsername } from "@/lib/friends";
import { dayItems } from "@/lib/goals";
import { badgesOf, facts, rings } from "@/lib/profile";
import { isBot } from "@/lib/named";
import { me } from "@/lib/session";
import { year } from "@/lib/stats";

export default async function Person({ params }: { params: Promise<{ username: string }> }) {
  const person = await me();
  if (!person) redirect("/sign-in");
  const them = await personByUsername(query, person.id, decodeURIComponent((await params).username).toLowerCase());
  if (!them) notFound();
  if (them.link === "you") redirect("/profile");
  const hero = (line?: string) => <Hero on="friends">{them.picture && <Face name={them.name} picture={them.picture} />}<p className="tag">@{them.username}{isBot(them.username) && " · Bot"}</p><h1>{them.name}</h1>{line && <p className="streak-line">{line}</p>}</Hero>;
  const isFriend = them.link === "friend", today = dayFor(them.time_zone);
  // Everyone sees what was set to "Everyone here"; the rest is for friends, and private things for nobody. The queries decide, not this page.
  const [now, items, aims, stories, f, badges, years] = await Promise.all([isFriend ? friendsNow(query, person.id, person.time_zone) : [], dayItems(query, them.id, today, person.id), aimsOf(query, them.id, person.id), isFriend ? rings(query, person.id) : [],
    them.shows ? facts(query, them.id, them.time_zone, undefined, person.id) : null, them.shows ? badgesOf(query, them.id) : [], them.shows ? year(query, person.id, [them.id, person.id], person.time_zone) : null]);
  const friend = now.find((x) => x.id === them.id);
  return (
    <>
      {hero(friend && (friend.doing ? doingNow(friend) : howToday(friend.today)))}
      <section className="page">
        {!isFriend && <><p>{them.link === "asking" ? `${them.name} wants to be friends.` : `You'll see more of ${them.name}'s progress once you're friends.`}</p><p className="tie"><TieButton id={them.id} name={them.name} link={them.link} /></p></>}
        {friend && <Stories rings={stories.filter((s) => s.id === them.id)} now={Date.now()} />}
        {f ? <Numbers f={f} /> : friend && <p className="quiet">{them.name} keeps their streak, hours and badges private.</p>}
        {years && <Years me={person.id} people={[them, person]} years={years} />}
        {(friend || items.length > 0) && <h2 className="tag soft">Today</h2>}
        {items.length ? <ul className="seen">{items.map((i) => <li key={i.id} className={i.done ? "done" : undefined}><span>{i.title}</span><small>{i.target_minutes ? `${minutesText(i.minutes)} of ${minutesText(i.target_minutes)}${i.by_hand ? `, ${minutesText(i.by_hand)} added by hand` : ""}` : i.done ? "Done" : "Not yet"}</small></li>)}</ul> : friend && <p className="quiet">Nothing to show for today.</p>}
        {friend && <p className="tie"><HitButtons id={them.id} name={them.name} cant={friend.cant} by={friend.by} /></p>}
        {aims.length > 0 && <><h2 className="tag soft">Long-term goals</h2><ul className="aims">{aims.map((a) => <li key={a.id}><strong>{a.title}</strong><AimBar aim={a} today={today} /></li>)}</ul></>}
        {them.shows && <Badges got={badges.map((b) => b.badge)} locked={false} />}
        {friend && <div className="out"><Unfriend id={them.id} name={them.name} /></div>}
      </section>
    </>
  );
}
