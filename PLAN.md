# Bonk Club: plan

Status: live at https://bonk-club.vercel.app. The website is in `website/`, the desktop notch in `notch/`.

Still to do:

- Add the real keys: Google, email, NVIDIA and Tavily. Until then, Google sign-in, Classroom and the AI planner are only tested against stand-ins.
- Finish the desktop app: try it with the real Spotify app, and on real Windows and Mac computers. It looks for the site at the `homepage` address in `notch/package.json`, which is the live one. `.github/workflows/notch.yml` builds it for Windows, Mac and Ubuntu.
- Go online, which also needs a hosted database and an AI provider that allows live use.

Items marked **(my call)** are choices you haven't confirmed. Change any of them.

## Changed on 25 Dec 2026 (this wins over anything older below)

You asked for these while trying the site:

- **It works like a small social app.** You search for someone you know by name or username and send a friend request. They accept or decline. Only accepted friends see your goals, progress, timer, badges and stories, or can hit you. Anyone can sign up; there is no invite code.
- **Requests:** if you both ask, you're friends straight away. Someone you declined can't keep asking, but you can still add them later. Either of you can unfriend.
- **Profiles:** name, username, streak, best streak, hours studied and badges.
- **Badges** come from what really happened (streaks, hours, full days, rounds) and stay once earned.
- **Stories:** share an achievement on your profile. The site writes what was achieved, you can add a short line, friends see it for 24 hours. **(24 hours is my call)**
- **Leaderboard and comparisons** on the Week page: everyone you're friends with, by study time, and charts of you next to a friend or your friends' average.
- **Study groups:** make one from the Friends page and ask friends in. Pressing its name opens it right there on the page, and pressing it again closes it. Everyone in it sees each other's progress, with everyone's study time adding up on one graph and everyone's year of squares under each other (a friend's own page shows theirs and yours), even if they aren't all friends with each other. That starts only once both have joined, and stops when one leaves. "Only me" things stay hidden, and hits and stories stay between friends. **(8 people at most, 10 groups each, and only whoever runs the group adds people, from their own friends, are my calls)**
- **A group has its own ranking,** by points for the week: 10 for an hour studied, 10 for a finished day, 1 for each day of a streak up to 7. It starts again on Monday and is the same for everyone in the group, so private goals don't count in it. The friends leaderboard on Week stays by study time. **(the amounts are my call)**
- **Long lists of friends are cut short:** the first five, busiest first, then "Show all". Picking friends for a group is a search.
- **The home page scrolls through the places on the site**, not through goals.
- **The notch is connected.** Press Connect in the notch, press Allow on the site, and both show the same timer. Start, pause and end rounds in either one. Disconnect on your profile.
- **Paintings:** only the pink one stayed. The others are now by the same painter, Henri-Edmond Cross, all out of copyright.
- **The notch is a proper app** called Bonk Club, in `notch/`, with an Ubuntu installer (`npm run build` makes it). A small cat in the top bar has a menu: hide or show the notch, update (only when there's a newer version), open the site, connect, open when I log in, quit. If you open it yourself, it stays until you hide it or press ✕. If a round brings it up, it leaves about 20 seconds after there's nothing running. Once put away, it comes back the next time you start studying. **(20 seconds, and not opening at login unless you turn it on, are my calls)**
- **Hits show in the notch too.** It comes out, the cat gets bonked, scratched or hit by the slipper, it says who did it, and it leaves again. A tap skips it. This is a small heads-up: the big one still plays on the site the next time you open it, unless you saw it there first. It never interrupts a study round, shows the newest three at most, and makes no sound. **(all my calls)**
- **The notch stays out of the way of full-screen apps.** It comes out for a moment only when a round or break ends, or a hit lands.
- **The notch stays optional.** Everything works on the site without it.
- **The name is Bonk Club.** The site opens with the cat and the name, once per tab.
- **Hits happen to the whole screen**, not the clock. The cat from the opening pops up and does it, the page falls apart, then puts itself back. Scratch replaced slap: only the cat's big paw reaches in from the side, digs in, and tears the real page into strips on its way out. Hits have sounds (ripping, thuds, pieces landing) with a Mute button.
- **Most bonked:** a second leaderboard on the Week page counts the hits everyone took and gave.
- **Long-term goals** sit beside the daily ones, with steps or hours and an end date.
- **Who sees what:** each goal can be for friends and your study groups, only you or everyone here. So can your streak, hours and badges.
- **The AI planner reacts to a missed day by itself.** The missed time is shared over the days left, up to the most you said you can do in a day. If it no longer fits, you choose: finish later, more time a day, or fewer topics. This replaces the weekly rework by AI described below.
- **Google Classroom:** connect it to see work you haven't handed in, with due dates, on Today. It can only read, and nobody else sees it. Free slots, marks and GPA are off the list.
- **Timers for anything:** goals that are only ticked off (gym, guitar) have a Start timer button on Today too, with the same rounds, breaks and notch. That time is shown but never counts as study, and ticking the goal off stays by hand.
- **Timetable:** its own page in the menu, with a chat to change it by saying what's different. Upload a photo or screenshot and the AI fills in the times, classrooms, teachers and breaks (`website/lib/timetable.ts`). You check it next to your photo before it is saved, and can change, add or remove anything. Today shows the day's classes. Only you see it, the photo is not kept, and it needs the NVIDIA key. Ten photos a month each.
- **To do:** its own page, day by day: today, tomorrow, then by date. Each day has its plan topics, what's due and your own things, and a line to add more. Long-term goals and short-term things without a date are on the side. Everything on it can be ticked, unticked and deleted (`website/app/todo/page.tsx`).
- **Calendar:** exams (date, time, how hard you find it), things to do, Classroom homework, and long-term goals, each exam and to-do in a colour you pick (`website/lib/calendar.ts`). A to-do can come back every week on the days you choose, and be removed from one day, from that day on, or for good. Only you ever see it.
- **Exam plans:** say when your exams are and how you find each subject. Harder ones get more days, the last day before an exam is for that subject, and the plan moves along when a date changes.
- **Plans stay off the calendar** unless you want them there: the planner asks once in the plan's chat, and you can say yes, no, or which parts and how to write them.
- **One tick for a plan's whole day:** the box beside its name does everything it has that day, and its goal counts as done for the day.
- **Focus sessions** (the Focus page, `/study`) can be for anything. The name is optional: type it, pick a suggestion from today's plan, goals and to-dos, or leave it empty for "New session 1". Any session can be renamed or moved to another goal. With no goal it counts towards nothing, and friends only see that you're focusing.
- **The planner plans anything:** studying, the gym, editing a video, a project.
- **Desk Cat keeps up:** while the site is open it looks every 3 seconds, otherwise every 15 (`here` in `website/lib/quiet.ts`). Start new starts at once when there's one goal.
- **The opening** plays once per tab and on every reload.
- **Username:** three free suggestions, nobody can have the same one, and changing it needs a PIN by email.
- **Light or dark:** follows your device, or your choice on the You page.
- **Study bots:** Riya, Ishaan and Myra (`website/lib/bots.ts`), marked as bots. They study most days, accept requests after a minute, join groups, hit back, and Ishaan hits people who slack off in the evening. Nothing runs while nobody's on the site: the next visit fills in what they've done.

## What it's for

A small website that you and your friends open from a link to keep each other on track. Studying is the main thing. Working out, hobbies and other goals sit beside it.

It's working if your friends still open it after a few weeks. It has failed if checking in feels like a chore, or if a friend gives up at the sign-in step.

## What you decided

- It's for keeping each other on track, not for planning trips or hangouts.
- It has daily check-ins and streaks.
- Friends can poke whoever is slacking by hitting them virtually. There are no penalties.
- Study is the focus, with a timer that includes breaks and logs the time itself.
- It's a standalone website.
- It has an AI planner: give it a goal and how long you have, and it researches, makes a plan and keeps your goals updated.
- The AI is not Claude. It uses the same NVIDIA setup as your portfolio chatbot.
- The timer can become a cute floating notch, with the cat from your portfolio as a pet. The look gets decided later.

## What it looks like

There are four screens.

**1. Join**

Press Sign up, then continue with Google, or use a name, email and password and confirm your email. Your phone stays signed in after that.

**2. Today** (the main screen)

```
 STUDY · Physics               Friends right now
                               Friend A  studying, 18 min left
       24:59                   Friend B  on a break
   [ Pause ]  [ End ]          Friend C  nothing yet  [ Hit ]

 Round 2 of 4 · next: 5 min break
 Today: 1h 15m of your 2h goal
 ------------------------------------------------------------
 Your day                                       streak: 12 days
  [~] Study       1h 15m / 2h
  [x] Gym
  [ ] Guitar
 ------------------------------------------------------------
 This week    M  T  W  T  F  S  S    streak   studied
 You          ●  ●  ◐  ●  ◐             12     8h 20m
 Friend A     ●  ○  ●  ●  ●              3     6h 05m
```

On a phone, these sections stack in the same order: timer, friends, your day, week.

**3. My goals**

Add, change or remove goals, pick the days for each, and set timer lengths.

**4. AI planner**

```
 What's the goal?   Pass my physics final
 How long?          6 weeks
 Time you have      up to 2h a day, Mon to Sat
 Where are you now? Fine with mechanics, lost on thermo
                                        [ Make my plan ]
 ------------------------------------------------------------
 Your plan                              based on 5 sources
 Week 1   Thermodynamics basics         1h 30m a day
 Week 2   Heat engines, entropy         2h a day
 ...
 Week 6   Past papers and weak spots    2h a day
                     [ Use this plan ]  [ Change something ]
```

### The look

Inspired by [quynh.moe](https://quynh.moe/): calm, lots of empty space, one big clock, small typewriter-style labels. We borrow the feel and movement, not its code, images or cat.

- **Two rounded panels** on a soft grey background. The timer always stays on the left. The right side changes between Today, Week, Planner and Goals. On a phone they stack, timer first.
- **The timer is the star.** Big bold numbers with thin curved lines fanning out around them, like the reference. As a plain clock, a new line appears every second and the circle starts over each minute. While a study round runs (step 4), the lines count the minutes of the round, so a finished round is a full circle.
- **The clock is a wheel of strings.** The newest second arrives on the left and the wheel turns one step, with the strings swaying and crossing like petals. In the minute's last second they scatter and the digits roll over.
- **Art:** a painting behind the sign-in pages and across the top of Today, Week and Goals. It must be free to use (CC0), such as from the Cleveland Museum of Art.
- **Cursor:** an orange square for mouse and touchpad. It gets a few words only over the clock, things you can tick off and the paintings, where each page has its own line (`website/app/art.ts`). They appear as noise and lock into place letter by letter.
- **Colours:** warm off-white (`#FFF9F7`), very dark brown (`#1A0902`) and one bright orange (`#FF5610`) for things that need attention, such as a running timer or a hit.
- **Breaks invert the colours,** so you can tell from across the room whether you're studying or resting. There's also a light/dark switch. **(my call)**
- **Type:** JetBrains Mono for small labels, which is free. The site's main font, Helvetica Now, is paid, so use a free one with a similar shape. **(my call)**
- **Motion:** lines and panels ease in gently. No long intro, because people open this many times a day. It stays still for people who turn motion off. **(my call)**
- **Readable first:** labels are a bit bigger and darker than on the reference. Typing fields keep the normal text cursor, and people who turn motion off keep their normal pointer.
- **The cat** uses the real drawing code from your portfolio (`cat.js`), plus the seasonal clothes. The working version is in `notch/`.

## How it behaves

### Goals

- Everyone sets their own goals and picks the days for each one.
- Study has a daily time target. Every other goal is a one-tap tick.
- A new goal starts today. Changing or removing one starts tomorrow, so nobody can delete "Gym" at 11pm to save a streak. **(my call)**
- The newest bit of time on a goal can be removed, typed in or timed, today or yesterday.

### Study timer

- The default is 25 min of study and a 5 min break, with a 15 min break after 4 rounds. Each person can change these.
- You can type what you're studying, such as "Physics". This is optional.
- The break starts by itself. The next study round waits for you to tap Start, so a forgotten timer can't log hours you didn't do. **(my call)**
- Ending early keeps the minutes you did. Breaks and paused time don't count.
- Study ticks itself off when your minutes reach the target.
- The timer stays correct if the phone locks or the page closes.
- You can add minutes by hand if you studied without the timer. Friends see them marked "added by hand". **(my call)**

### Notch timer and cat

- **On the site:** while a timer runs, it shrinks into a notch at the top centre of the page. This works everywhere, phones included.
- **On your computer:** a small desktop app puts a real notch at the top centre of your screen, above your other windows. On Ubuntu it takes the clock's place inside the top bar while a timer runs, so it never covers browser tabs. When no timer is running it disappears and the clock is back. The notch shows the time of day too. It starts at the top by itself.
- **Hover to open it.** Rest the mouse on it for a moment and it grows to show the whole scene and the buttons. Move away and it shrinks back. Just passing over does nothing.
- **Drag it anywhere round the screen's edges.** While you hold it, it shrinks into a soft blob carrying the cat and the time, slides along the edge after your mouse and bends smoothly round the corners. Let go and it stretches back out. It starts at the top, then remembers where you left it. **(remembering is my call)**
- **It's the same long bar on every edge,** 820 pixels long and as thin as the top bar. On the left and right it's turned to run down the edge, with the words and the cat turned too. It's shorter only if the screen is too low to fit it.
- **Seasons:** each person picks winter (snow), autumn (falling leaves), rain, summer (sunset and sea) or spring (lots of flowers). The cat dresses for it: scarf, leaf hat, umbrella, sunglasses or flower crown.
- **Rain collects** on the notch in droplets that grow, join up and run down.
- **Snowballs in winter:** press the snow to scoop one, roll it along the ground to grow it, let go to throw it. The cat watches it, walks over and pushes it. A fast one bursts and leaves snow on the cat's head. Balls melt after a while.
- **Music:** it shows and controls whatever the computer is playing, music or video, from an app or a browser tab (Spotify, YouTube Music, YouTube). It's one simple line: previous, play/pause, next and the title. No accounts needed. It can't search or pick playlists.
- **Headphones:** the cat wears them and bobs its head while something plays. The bobbing doesn't follow the real beat.
- Titles stay on your own computer. Friends don't see them, and they're never sent to the site.
- **Connecting it:** the app opens your normal browser, where you're already signed in, and you press Connect. After that it stays signed in. (Google doesn't allow its sign-in inside desktop app windows.) **(my call)**
- **They stay in step.** You can start, pause or end from either one. The button you tap reacts straight away, and the other place catches up within about 10 seconds. **(my call)**
- The app is optional. Friends who don't install it still get everything on the site.
- **The cat** is the one from your portfolio, with its own movements: sitting, walking, licking its paw and washing its face, stretching, looking around, following the mouse, and being petted (click or stroke it for hearts). No leaping. It naps on breaks.
- It's calm while the notch is small, moving only now and then, so it doesn't distract you. It's livelier when open. **(my call)**
- When a friend hits you, the cat takes the bonk. With the app open, that shows up while you're doing other things, so you don't have to open the site.
- The notch needs the internet. If it drops, the countdown keeps going and catches up afterwards.

### AI planner

- You give it a goal and how long you have, in days, weeks or months. Where you're at now and the most time you have in a day are optional. Left empty, it says how long to study each day and why.
- With 3 days or less, or a week of long days, each day is cut into sittings of about 45 minutes.
- You can add your lectures as PDFs or PowerPoints. It works out how long and how hard each one is, and long and hard ones get more of the time. The files are read in the browser: only the name, the length and the words on their pages are sent (about 12,000 letters of each), and the plan follows them instead of what's on the web. They can also come from Google Drive: Google's sign-in opens in the same tab (pop-ups get blocked), the page comes back as it was, and you pick the files in Google's own list. The site can only open those. "Pick from Classroom" lists what your teachers posted, by class, and Google's list then shows just the ones you ticked.
- You can tick a plan's topics off yourself, or the timer does it. Ticks move the plan along; study time and streaks still come only from the timer. A topic can be deleted, but not the last one.
- A plan shorter than a week uses every one of its days.
- Lectures are learned in the order of the numbers in their names. Without numbers it goes by the day they were uploaded to Google, and if that isn't known it asks in the chat and follows the answer.
- You change the plan by chatting with it. It knows which day each topic is on, and your other goals, to-dos, exams and class hours. Nothing from Google Classroom goes to the AI, except lectures you pick yourself.
- It searches the web for things like the syllabus, good resources and sensible pacing, then drafts a day-by-day plan with links to its sources.
- You tap "Use this plan" once. After that it fills in your goals by itself: each day shows that day's topic and study time, and the timer is already set to that topic. **(the one-tap OK is my call)**
- **It updates itself every week.** The first time you open the site in a new week, it looks at what you finished and missed, then reworks the days ahead. You see a short note saying what changed. **(weekly is my call)**
- Updates never touch today or past days, so they can't save or break a streak.
- It never goes over the daily time you gave it. If the goal no longer fits, it says so and asks whether to add time, move the date or drop topics.
- Each person can have up to five plans going, listed on the Planner page. Opening one shows its days and its chat, and it can be removed there or from the list. All the exams share one plan. **(five is my call)**
- It works for hobbies and workouts too. Workout plans stay general, with no injury or diet advice. **(my call)**
- If the AI is down or out of credit, your current plan and everything else keep working.
- It can get things wrong. Check exam dates and syllabus details against your school's own information.

### Streaks

- Your streak goes up by one for each day you finish everything you had set.
- Days with nothing set are skipped. They don't add to the streak or break it.
- Today can't break your streak until the day is over.
- A day ends at 4am in your own time zone, so late-night studying counts for the right day. **(my call)**
- You can still fill in yesterday if you forgot to tick something. After that it's locked. **(my call)**

### Hits (the pokes)

- You can hit a friend who still has something unfinished today and isn't studying right now.
- You pick the hit: a bonk on the head, a scratch, or a flying slipper.
- The next time they open the site, the hit plays across their screen: it flies in, lands with a cartoon "BONK!", and the screen shakes. Then it says "Friend A bonked you. Go study."
- They can hit back, but only once they've finished their day. **(my call)**
- Everyone gets hit once a day at most, by whoever gets there first. It says what for: breaking a streak, missing a day, or unfinished goals. Friends of both see who hit whom and why, never which goal.
- It's cartoon only, with no blood or injuries. People whose phones are set to reduce motion get a still picture without the shake.

### Sign-in and privacy

- Anyone can sign up. Only accepted friends see each other's goals and progress.
- Sign in with Google, or with email and password like SkillSwap: the address is confirmed by email, and "forgot password" sends a link that works once, for an hour.
- Friends see your name, never your email.
- Passwords are stored scrambled (hashed). Five wrong tries lock the account for 15 minutes. A reset link lifts the lock.
- You stay signed in for 90 days.
- Whoever makes the group runs it: they can make others admins and delete the group for everyone. Admins ask people in, take members out (not each other), and change the name, icon and who can add people: only admins, or everyone in it. People can only add their own friends. If whoever runs it leaves, the next admin takes over, or else whoever joined first. Everyone keeps their own goals and history.
- A friend request you sent can be taken back. They aren't told, and asking again doesn't send a second notification.

## Not in the first version

- **Notifications when a round or break ends.** Hits and friend requests do send one, to any phone or computer where you turn it on (on your profile, `website/lib/push.ts`). The end-of-round sound may not play while a phone is locked.
- **A browser pop-out timer.** The desktop app does this better.
- **A phone app.** Phones use the notch on the page.
- **Chat, comments, photos, weekly penalties.**

An end-of-break notification is the most likely thing you'll want next.

## Ways it could be built

| Option | Good | Bad |
|---|---|---|
| **Own website (chosen)** | Anyone can join from a link; timer, live status and pokes all work | Needs hosting and a small database |
| Page hosted on Claude | Quickest to get running | Friends would probably each need a Claude account |
| Shared Notion or Google Sheet | Almost nothing to build | No built-in timer, live status or proper pokes |

## How it's made

These are all my calls.

- **Website:** Next.js, hosted on Vercel.
- **Database:** hosted Postgres. The provider gets picked during setup, after checking what its free tier currently includes.
- **Live status:** the page refreshes its data every 30 seconds while it's open. That's plenty for a friend group and much simpler than a live connection.
- **Size:** designed for about 10 people.
- **AI model:** NVIDIA's hosted API with `nvidia/nemotron-3.5-super-vl-120b-a12b`, the same as your portfolio chatbot. The address, model and key are private settings, so switching to another compatible provider needs little or no code change.
- **Web search:** NVIDIA's API has no search of its own, so the planner uses Tavily. **(my call)** It gives 1,000 free basic searches a month with no card.

### What the AI costs

- **NVIDIA:** free, but only for testing. Its trial terms rule out "production" use and making the service available to others, so a live site for your friends probably isn't covered. They also ban personal data in prompts, and let NVIDIA use what you send to improve its products.
- **Search:** free at this size. a plan takes 3 to 6 searches, so 10 people each making 10 plans a month is 300 to 600 of the 1,000 free searches.
- **Limits:** 8 searches per plan and 10 new plans per person in 30 days (50 for whoever runs the site), and 40 chat messages (200). The planner page says how many plans are left. The admin can change the number for everyone or for one person. Weekly updates don't search.

**Still to decide before friends use the planner:** which AI provider to run it on, since NVIDIA's free access is for testing. Nothing before step 9 depends on this.

### Data

| Table | Holds |
|---|---|
| `users` | name, email, when it was confirmed, hashed password, Google ID, time zone, timer lengths, runs-the-group flag, failed tries, locked until |
| `logins` | scrambled sign-in key, person, expires |
| `email_tokens` | scrambled link key, person, purpose, expires, used |
| `goals` | owner, title, days of the week, target minutes (study only), start day, end day |
| `checkins` | goal, day |
| `sessions` | owner, goal, day, subject, round, planned minutes, started at, paused at, paused seconds, ended at, added-by-hand minutes |
| `pokes` | from, to, day, which hit, what for, seen at; one per person per day |
| `plans` | owner, goal text, end day, most minutes per day, days of the week, starting level, sources, status, last updated |
| `plan_days` | plan, goal, day, topic, minutes |

### Rules for the builder

- **Timer:** store times, never a ticking count. Minutes earned = the smaller of planned minutes and (ended, paused or current time − started − paused seconds). Studying, on break and idle are all worked out from the same times.
- **Changing a goal:** end the old row today and add a new row starting tomorrow. Past days then never change.
- **Streak:** walk back from today. Skip days with nothing set, skip today if it's unfinished, and stop at the first missed day.
- **Permissions:** the server checks who is signed in on every change. People can only edit their own goals, check-ins and sessions.
- **AI plan:** a day's target comes from `plan_days` if there is one, otherwise from the goal. The AI returns a fixed format. The server checks dates, minutes and the daily limit before saving, and only ever writes days after today.
- **AI safety:** ask people not to type personal details into a goal. The AI never touches the database directly, because web pages it reads could contain misleading instructions. It gets the goal and that person's progress, not names or friends' data. The API keys stay on the server.
- **No made-up sources:** only show links that the search actually returned. Your chatbot's code notes that the model sometimes adds details that aren't in its data.
- **Desktop app:** an Electron window with no frame, always on top, at the top centre of the main screen. The notch's page, cat and seasons live in the app, and it talks to the site only about the timer.
- **Connecting it:** the notch makes a secret and opens `/connect` in your browser with only its hash. Allow sends a code back to this same computer. The code works once, within two minutes, and only with that secret. The notch then gets its own key, which works the timer, names your study goals, shows who hit you, and nothing else. It's kept in the computer's password store when there is one. Disconnect on your profile, or a password reset, cancels it.
- **App safety:** it only opens the site's own address, never sends its key anywhere else, and its page never sees the key.
- **Music wave:** the last choice on the season button. It follows the real sound the computer is playing (`notch/sound.js`), only while it is showing and a song plays, and the sound never leaves the computer. Ubuntu shows its microphone sign meanwhile. Where it can't listen, it moves in a made-up way.
- **Keeping in step:** the server holds the timer. The notch asks every 15 seconds while it runs, every 30 when nothing does, and every 5 for two minutes when Start had to open the site. With nothing running it offers Start new, which lists up to three of your study goals (the last studied first), and Resume previous, which carries on with the last one. It opens the Study page only for Other, or if you have no study goal yet. An open page asks every 10 while the clock runs. "Nothing's running" is answered from Vercel's cache (`website/lib/quiet.ts`), so the database can sleep: one kept awake all month would use up the free plan and take the site down.
- **Window test, 25 Dec 2026, Ubuntu GNOME 50 on Wayland:** an ordinary Electron 45 window gets pushed below the top bar, where it covers browser tabs. Starting with `--ozone-platform=x11` and marking the window "override redirect" (the flag menus use) before showing it puts it at the very top edge. The test uses a small Python helper for that flag; the real app needs a small native call instead.
- **Windows has no top bar,** and a Mac's holds its menus and often a camera, so on both it starts at the bottom, above the taskbar or Dock. Windows can cut the window to the notch like Linux. A Mac can't, so there it lets clicks through until the mouse is on the notch.
- **Music controls:** each system already knows what's playing, from an app or a browser tab. `notch/music.py` asks Linux (MPRIS), `music.ps1` asks Windows, `music-mac.js` asks a Mac. Tested with a real Chrome on all three (`test-music.js`), and with the real YouTube Music site on Ubuntu. The Mac way isn't official, so a macOS update could break it. The YouTube Music app in Ubuntu's store (a 2020 snap) isn't allowed to share its songs, so use the browser.
- **How dragging works:** the window covers the whole screen, but is cut down to just the notch, so clicks anywhere else reach the apps underneath. It's one pixel short of the screen so the desktop doesn't take it for a full-screen app. Check this with games, full-screen video and more than one screen.
- **Letting go must always work.** With tap-and-drag, a touchpad can keep "holding" after the finger lifts. So a pause of 0.7 seconds or any tap also ends a drag. Any part of the notch can be dragged, buttons included. While dragging, the window briefly covers the whole screen, so a stuck drag would block every click.
- **Give the window its full size before it's first shown.** If it grows afterwards, Ubuntu ignores the mouse outside the original area, so the notch can be seen but not touched on the right and bottom edges. Test real mouse input on every edge, on a desktop with a dock.
- **Don't trust the starting mouse position.** The desktop can report an old one. Only real movement may open the notch.
- **Battery:** the test uses about 10% of one processor core. Bring that down before release.
- **Full-screen apps:** hide the notch while something is full screen, except when a round ends or a hit lands. **(my call)** GNOME doesn't tell apps about each other's windows, but it drops docks below normal windows while something is full screen, so `full-screen.py` keeps an invisible pixel of each and watches which is on top. Tested on GNOME 50.
- **Installing:** without paid signing, Windows and Mac will warn that the app is from an unknown developer. Friends can allow it by hand. Skip paid signing for a friend group. **(my call)**
- **AI waiting time:** research can take a minute or more. Save progress in the database and show "researching", so closing the page doesn't lose the plan.
- **Sign-ups:** open to anyone. New ones pause for a while after 20 in an hour that never confirm their email.

## Build order

Each step ends with something you can try.

1. ✅ **Join and sign in.** Done: two people can join from the link with email or Google, sign back in, reset a password, and get locked out after five wrong tries. Real Google and real email still need your keys.
2. ✅ **Goals and check-ins.** Done: you can set goals by day and tick them off, a change to a goal starts tomorrow, and yesterday can still be filled in. A goal made today can still be fixed or removed today, and a new name shows right away. Study minutes are added by hand until the timer arrives in step 4.
3. ✅ **Streaks and the week view.** Done: automatic tests pass for rest days, missed days, an unfinished today, the 4am cutoff and changed goals.
4. **Study timer.** Done when time stays right through pausing, ending early, closing the page and forgetting about it, and Study ticks itself off at the target.
5. **Notch timer and cat.** Done when the timer shrinks into the notch on the page, on a phone and a computer, and the cat changes with study and breaks. We agree how the cat looks before this step.
6. **Friends right now, and hits.** Done when a second person's status shows up within 30 seconds, and a hit plays on their screen exactly once.
7. **Put it online.** Done when it works on a real phone. You try it first, then send the link to your friends.
8. **Desktop notch app.** Done when it sits inside the top bar by itself without covering tabs, opens on hover, shows all five seasons and the music wave, hides for full-screen apps, connects through the browser, and stays in step with the site.
9. **AI planner.** Done when a real goal turns into a sourced plan, accepting it fills in the coming days, a missed week gets reworked without touching past days, the limits hold, and a provider that allows a live site has been chosen.

The AI planner comes last so your friends can start using the site while it's being added. **(my call)**

## What I'd need from you

- For real Google sign-in: an OAuth client ID and secret from Google Cloud Console. For real emails: mail server (SMTP) settings, like SkillSwap's. You'd put both in `website/.env.local` yourself.
- A Vercel account to host it, and your OK before I create the project or database.
- For step 8, someone to try the app on each kind of computer your friends use.
- For step 9, an NVIDIA key for testing and a free Tavily key. You'd create both and add them to the site's private settings yourself.
- One or two friends to try it before you share it with everyone.
