// A topic with its exam in front, unless it says so already. On its own because pages in the browser use it too.
export const named = (t: { topic: string; exam?: string | null }) => (t.exam && !t.topic.toLowerCase().includes(t.exam.toLowerCase()) ? `${t.exam}: ${t.topic}` : t.topic);
// The study bots' usernames end like this, and only theirs.
export const isBot = (username: string) => username.endsWith("_bot");
// The colours someone can give things in their calendar.
export const COLORS = ["orange", "pink", "yellow", "green", "blue", "purple", "grey"] as const;
export type Color = (typeof COLORS)[number];
export const cleanColor = (c: unknown, other: Color): Color => (COLORS.includes(c as Color) ? (c as Color) : other);
