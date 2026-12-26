import calendar from "./art/calendar.jpg";
import cat from "./art/cat.jpg";
import cloud from "./art/cloud.jpg";
import friends from "./art/friends.jpg";
import goals from "./art/goals.jpg";
import planner from "./art/planner.jpg";
import profile from "./art/profile.jpg";
import timetable from "./art/timetable.jpg";
import today from "./art/today.jpg";
import todo from "./art/todo.jpg";
import week from "./art/week.jpg";

// Every place has its own painting, all by the painter of "The Pink Cloud" and all out of copyright. dev/paintings.mjs says where they come from.
// "top" is the part to keep in view in the strip at the top of the page, and "words" are what the cursor says over it.
const by = (title: string) => `${title}, Henri-Edmond Cross`;
export const PLACES = {
  study: { name: "Focus", href: "/study", src: cloud, top: "50% 20%", words: "HEAD IN THE CLOUDS, EYES ON THE PAGE", by: by("The Pink Cloud") },
  today: { name: "Today", href: "/today", src: today, top: "50% 62%", words: "BEFORE THE SUN GOES DOWN", by: by("Sunset over the Sea") },
  todo: { name: "To do", href: "/todo", src: todo, top: "50% 60%", words: "ONE LESS THING TO CARRY", by: by("The Farm, Evening") },
  calendar: { name: "Calendar", href: "/calendar", src: calendar, top: "50% 60%", words: "GOOD THINGS BLOOM ON TIME", by: `${by("Almond Trees in Blossom")}. Photo: Francesco Bini, CC BY-SA 4.0` },
  timetable: { name: "Timetable", href: "/timetable", src: timetable, top: "50% 45%", words: "NEXT CLASS, SAME TREES", by: by("The Cypresses at Cagnes") },
  week: { name: "Week", href: "/week", src: week, top: "50% 62%", words: "THE BEACH CAN WAIT", by: by("The Beach at Saint-Clair") },
  goals: { name: "Goals", href: "/goals", src: goals, top: "50% 35%", words: "BIG TREES START SMALL", by: by("Around My House") },
  friends: { name: "Friends", href: "/friends", src: friends, top: "50% 60%", words: "BONK RESPONSIBLY", by: by("Coastal View with Cypress Trees") },
  planner: { name: "Planner", href: "/planner", src: planner, top: "50% 60%", words: "SMOOTH SAILING FROM HERE", by: by("Coast near Antibes") },
  cat: { name: "Desk Cat", href: "/notch", src: cat, top: "50% 45%", words: "PSPSPSPS", by: by("Pines Along the Shore") },
  profile: { name: "You", href: "/profile", src: profile, top: "50% 50%", words: "MAIN CHARACTER", by: by("La Chaîne des Maures") },
};
export type Place = keyof typeof PLACES;
