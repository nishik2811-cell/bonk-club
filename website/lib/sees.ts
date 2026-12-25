// Who may see something: everyone on the site, friends and people in the same study group, or only its owner. Checked in the database, in every query that can return someone else's things.
export const SEES = ["friends", "me", "everyone"] as const;
export type Sees = (typeof SEES)[number];
export const cleanSees = (s: unknown): Sees => (SEES.includes(s as Sees) ? (s as Sees) : "me"); // anything odd is kept private
export const may = (owner: string, sees: string, viewer: string) =>
  `(${owner} = ${viewer} or ${sees} = 'everyone' or (${sees} = 'friends' and exists (select 1 from close may where may.user_id = ${viewer} and may.other_id = ${owner})))`;
