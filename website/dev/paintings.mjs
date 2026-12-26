// Fetches the paintings in app/art again from Wikimedia Commons: node dev/paintings.mjs [name...]
import sharp from "sharp";
const ids = { today: 59561617, week: 23841185, goals: 37742899, friends: 125330667, planner: 51133167, calendar: 180789290, cat: 57395623, todo: 18870273, profile: 73795299, timetable: 21576003 };
const frame = { calendar: [0.125, 0.16, 0.755, 0.69], cat: [0.022, 0.03, 0.95, 0.94], todo: [0.08, 0.111, 0.845, 0.78], timetable: [0.078, 0.055, 0.785, 0.835] }; // photographed in its frame: left, top, width and height of the picture itself
const h = { headers: { "user-agent": "study-site-art/1.0" } }, only = process.argv.slice(2);
for (const [name, id] of Object.entries(ids)) {
  if (only.length && !only.includes(name)) continue;
  const p = (await (await fetch(`https://commons.wikimedia.org/w/api.php?action=query&format=json&pageids=${id}&prop=imageinfo&iiprop=url|size&iiurlwidth=1920`, h)).json()).query.pages[id].imageinfo[0];
  const r = await fetch(p.width > 4100 ? p.thumburl : p.url, h);
  if (!r.ok) { console.log(name, "not fetched:", r.status, r.headers.get("retry-after") ?? ""); continue; }
  const b = Buffer.from(await r.arrayBuffer()), m = await sharp(b).metadata(), [x, y, w, t] = frame[name] ?? [0.02, 0.02, 0.96, 0.96]; // trims a sliver of frame or wall round the photograph
  await sharp(b).extract({ left: Math.round(m.width * x), top: Math.round(m.height * y), width: Math.round(m.width * w), height: Math.round(m.height * t) })
    .resize({ width: 2200, withoutEnlargement: true }).jpeg({ quality: 82 }).toFile(`app/art/${name}.jpg`);
  console.log(name, "saved");
}
