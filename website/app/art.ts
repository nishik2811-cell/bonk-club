import calendar from "./art/calendar.jpg";
import cat from "./art/cat.jpg";
import cloud from "./art/cloud.jpg";
import friends from "./art/friends.jpg";
import goals from "./art/goals.jpg";
import planner from "./art/planner.jpg";
import profile from "./art/profile.jpg";
import today from "./art/today.jpg";
import week from "./art/week.jpg";

// Every place has its own painting, all by the painter of "The Pink Cloud" and all out of copyright. dev/paintings.mjs says where they come from.
// "top" is the part to keep in view in the strip at the top of the page.
const by = (title: string) => `${title}, Henri-Edmond Cross`;
export const PLACES = {
  study: { name: "Study", href: "/study", src: cloud, top: "50% 14%", by: by("The Pink Cloud") },
  today: { name: "Today", href: "/today", src: today, top: "50% 45%", by: by("Sunset over the Sea") },
  calendar: { name: "Calendar", href: "/calendar", src: calendar, top: "50% 45%", by: `${by("Almond Trees in Blossom")}. Photo: Francesco Bini, CC BY-SA 4.0` },
  week: { name: "Week", href: "/week", src: week, top: "50% 55%", by: by("The Beach at Saint-Clair") },
  goals: { name: "Goals", href: "/goals", src: goals, top: "50% 40%", by: by("Around My House") },
  friends: { name: "Friends", href: "/friends", src: friends, top: "50% 85%", by: by("Coastal View with Cypress Trees") },
  planner: { name: "Planner", href: "/planner", src: planner, top: "50% 45%", by: by("Coast near Antibes") },
  cat: { name: "Desk Cat", href: "/notch", src: cat, top: "50% 45%", by: by("Pines Along the Shore") },
  profile: { name: "You", href: "/profile", src: profile, top: "40% 40%", by: by("The Pink Cloud") },
};
export type Place = keyof typeof PLACES;
