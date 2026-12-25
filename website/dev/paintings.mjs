// Fetches the paintings in app/art again from Wikimedia Commons: node dev/paintings.mjs [name...]
import sharp from "sharp";
const ids = { today: 59561617, week: 23841185, goals: 37742899, friends: 125330667, planner: 51133167 };
const h = { headers: { "user-agent": "study-site-art/1.0" } }, only = process.argv.slice(2);
for (const [name, id] of Object.entries(ids)) {
  if (only.length && !only.includes(name)) continue;
  const p = (await (await fetch(`https://commons.wikimedia.org/w/api.php?action=query&format=json&pageids=${id}&prop=imageinfo&iiprop=url|size&iiurlwidth=1920`, h)).json()).query.pages[id].imageinfo[0];
  const r = await fetch(p.width > 4100 ? p.thumburl : p.url, h);
  if (!r.ok) { console.log(name, "not fetched:", r.status, r.headers.get("retry-after") ?? ""); continue; }
  const b = Buffer.from(await r.arrayBuffer()), m = await sharp(b).metadata(), c = 0.02; // trims a sliver of frame or wall round the photograph
  await sharp(b).extract({ left: Math.round(m.width * c), top: Math.round(m.height * c), width: Math.round(m.width * (1 - 2 * c)), height: Math.round(m.height * (1 - 2 * c)) })
    .resize({ width: 2200, withoutEnlargement: true }).jpeg({ quality: 82 }).toFile(`app/art/${name}.jpg`);
  console.log(name, "saved");
}
