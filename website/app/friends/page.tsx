import { redirect } from "next/navigation";
import { Hero } from "../hero";
import { Stories } from "../stories";
import { GroupInvites, GroupList, MakeGroup } from "../g/group-ui";
import { startCrew } from "../group-actions";
import { FriendRows, InviteLink, PeopleRows, Search } from "./friends-ui";
import { hasCrew, spareBots } from "@/lib/bots";
import { query } from "@/lib/db";
import { friendsNow, requests } from "@/lib/friends";
import { myGroups } from "@/lib/groups";
import { rings } from "@/lib/profile";
import { me } from "@/lib/session";
import { siteUrl } from "@/lib/site";

export default async function Friends() {
  const person = await me();
  if (!person) redirect("/sign-in");
  const [friends, asks, stories, groups, bots, crew] = await Promise.all([friendsNow(query, person.id, person.time_zone), requests(query, person.id), rings(query, person.id), myGroups(query, person.id), spareBots(query, person.id), hasCrew(query, person.id)]);
  const invites = groups.filter((g) => !g.joined), mine = groups.filter((g) => g.joined);
  const studying = friends.filter((f) => f.doing === "studying").length;
  return (
    <>
      <Hero on="friends">
        <p className="tag">{friends.length === 1 ? "1 friend" : `${friends.length} friends`}</p>
        <h1>{!friends.length ? "Find your friends" : studying ? `${studying} studying now` : "Nobody's studying"}</h1>
      </Hero>
      <section className="page">
        <Stories rings={stories} now={Date.now()} />
        {asks.theirs.length > 0 && <><h2 className="tag soft">Wants to be friends</h2><PeopleRows people={asks.theirs.map((p) => ({ ...p, link: "asking" as const }))} /></>}
        {invites.length > 0 && <><h2 className="tag soft">Asked you to join</h2><GroupInvites groups={invites} /></>}
        {(friends.length > 0 || mine.length > 0) && <><h2 className="tag soft">Study groups</h2>{mine.length > 0 ? <GroupList groups={mine} /> : <p className="quiet">See how everyone in a group is doing, with all of you on one graph.</p>}
          {friends.length > 0 && <MakeGroup friends={friends.map(({ id, name, username }) => ({ id, name, username })).sort((a, b) => a.name.localeCompare(b.name))} />}</>}
        {friends.length > 0 && <><h2 className="tag soft">Friends</h2><FriendRows friends={friends} rings={Object.fromEntries(stories.map((r) => [r.id, r.fresh ? "fresh" : "seen"]))} />
          {friends.some((f) => !f.cant) && <p className="quiet">You can hit each friend once a day, while they have something unfinished and aren't studying.</p>}</>}
        {(bots.length > 0 || !crew) && <><h2 className="tag soft">Study bots</h2><PeopleRows people={bots.map((b) => ({ ...b, link: "none" as const }))} />
          <p className="quiet">They aren't real people. They study most days, so there's usually someone around, and one of them hits you if you slack off. Unfriend them whenever you like.</p>
          {!crew && <form action={startCrew} className="crew"><button className="small">Start a group with all three</button></form>}</>}
        <div className="find"><Search /></div>
        {asks.yours.length > 0 && <><h2 className="tag soft">Waiting for their answer</h2><PeopleRows people={asks.yours.map((p) => ({ ...p, link: "asked" as const }))} /></>}
        <InviteLink link={`${siteUrl()}/join`} />
      </section>
    </>
  );
}
