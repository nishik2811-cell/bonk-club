// A topic with its exam in front, unless it says so already. On its own because pages in the browser use it too.
export const named = (t: { topic: string; exam?: string | null }) => (t.exam && !t.topic.toLowerCase().includes(t.exam.toLowerCase()) ? `${t.exam}: ${t.topic}` : t.topic);
// The study bots' usernames end like this, and only theirs.
// Why Classroom said no: its switch is off in the site's own Google project, or this account isn't let in. "failed" is anything else, and may pass.
export type Trouble = "off" | "blocked" | "failed";
export const TROUBLE: Record<Trouble, string> = {
  off: "Classroom isn't switched on for this site yet. Whoever runs the site has to turn on the Google Classroom API.",
  blocked: "Google says this account can't use Classroom here. If it was your own account, connect again with your college one. If it was your college one, only your college can allow it.",
  failed: "Classroom didn't answer. Try again in a bit.",
};
export const isBot = (username: string) => username.endsWith("_bot");
// The colours someone can give things in their calendar.
export const COLORS = ["orange", "pink", "yellow", "green", "blue", "purple", "grey"] as const;
export type Color = (typeof COLORS)[number];
export const cleanColor = (c: unknown, other: Color): Color => (COLORS.includes(c as Color) ? (c as Color) : other);
