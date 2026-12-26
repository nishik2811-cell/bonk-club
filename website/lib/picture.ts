// Profile pictures: one small square photo each, kept in the database. The browser crops and shrinks it before sending.
import type { Query } from "./db.ts";

export const SIDE = 320, MOST_BYTES = 200_000;
// For any query with the users table as u. The key changes with every new picture, so browsers can keep each one for good.
export const PICTURE = "(select k.key from pictures k where k.user_id = u.id) as picture";

// Only a real JPEG of exactly the size our own page sends: a small file can still claim to be enormous and freeze whoever opens it.
export function isPicture(b: Uint8Array) {
  if (b.length > MOST_BYTES || b[0] !== 0xff || b[1] !== 0xd8) return false;
  for (let i = 2; i + 9 < b.length && b[i] === 0xff; i += 2 + b[i + 2] * 256 + b[i + 3])
    if (b[i + 1] >= 0xc0 && b[i + 1] <= 0xc2) return b[i + 5] * 256 + b[i + 6] === SIDE && b[i + 7] * 256 + b[i + 8] === SIDE;
  return false;
}
export const newKey = () => Buffer.from(crypto.getRandomValues(new Uint8Array(12))).toString("base64url");
export async function savePicture(q: Query, me: string, image: Uint8Array) {
  if (!isPicture(image)) return false;
  await q("insert into pictures (user_id, key, image) values ($1, $2, $3) on conflict (user_id) do update set key = excluded.key, image = excluded.image", [me, newKey(), image]);
  return true;
}
export const removePicture = (q: Query, me: string) => q("delete from pictures where user_id = $1", [me]);
export const pictureBy = async (q: Query, key: string): Promise<Uint8Array | undefined> => (await q<{ image: Uint8Array }>("select image from pictures where key = $1 union all select picture from study_groups where picture_key = $1", [key]))[0]?.image;
