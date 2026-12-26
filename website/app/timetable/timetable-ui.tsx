"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { readPhoto, saveTimetable, tellTimetable } from "../timetable-actions";
import { WEEKDAYS } from "@/lib/days";
import type { Class, Kind, Line } from "@/lib/timetable";

const LONGEST = 2000, MOST = 900_000; // the server turns away anything much bigger
const KINDS: Record<Kind, string> = { lecture: "Lecture", lab: "Lab", tutorial: "Tutorial", break: "Break", other: "Other" };
const clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const time = (s: FormDataEntryValue | null) => { const [h, m] = String(s).split(":").map(Number); return h * 60 + m; };
const ordered = (all: Class[]) => [...all].sort((a, b) => a.day - b.day || a.from - b.from || a.to - b.to);

// Drawn again smaller, which also leaves behind what a photo carries along, like where it was taken.
async function shrink(file: File) {
  const image = await createImageBitmap(file).catch(() => null);
  if (!image) return null;
  const canvas = document.createElement("canvas"), draw = canvas.getContext("2d")!;
  for (let long = LONGEST, quality = 0.88; long > 700; long *= 0.85, quality = Math.max(0.7, quality - 0.06)) {
    const k = Math.min(1, long / Math.max(image.width, image.height));
    canvas.width = Math.round(image.width * k); canvas.height = Math.round(image.height * k);
    draw.fillStyle = "#fff"; draw.fillRect(0, 0, canvas.width, canvas.height); draw.imageSmoothingQuality = "high"; draw.drawImage(image, 0, 0, canvas.width, canvas.height);
    const small = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", quality));
    if (small && small.size <= MOST) return small;
  }
  return null;
}

function Edit({ start, fresh, done, remove, close }: { start: Class; fresh: boolean; done: (c: Class) => void; remove: () => void; close: () => void }) {
  const box = useRef<HTMLDialogElement>(null), [kind, setKind] = useState<Kind>(start.kind), [problem, say] = useState("");
  useEffect(() => { box.current?.showModal(); }, []);
  return (
    <dialog ref={box} className="class-edit" aria-labelledby="class-title" onClose={close} onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <form className="goal-form" onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget), from = time(f.get("from")), to = time(f.get("to")), word = (k: string) => String(f.get(k) ?? "").trim();
        if (!(to > from)) return say("It has to end after it starts.");
        done({ day: Number(f.get("day")), from, to, kind, name: word("name") || "Break", teacher: word("teacher"), room: word("room") });
      }}>
        <h2 id="class-title">{fresh ? "Add a class" : "Change it"}</h2>
        <fieldset><legend>What is it?</legend><div className="choices">{(Object.keys(KINDS) as Kind[]).map((k) => <label key={k}><input type="radio" name="kind" checked={kind === k} onChange={() => setKind(k)} /><span>{KINDS[k]}</span></label>)}</div></fieldset>
        <label><span>{kind === "break" ? "Name (optional)" : "Subject"}</span><input name="name" required={kind !== "break"} maxLength={80} defaultValue={start.name} placeholder={kind === "break" ? "Lunch" : "Data Structures"} autoComplete="off" /></label>
        <fieldset><legend>Day</legend><div className="choices days">{WEEKDAYS.map((d, i) => <label key={d}><input type="radio" name="day" value={i} defaultChecked={i === start.day} aria-label={d} /><span aria-hidden="true">{d.slice(0, 3)}</span></label>)}</div></fieldset>
        <div className="pair"><label><span>Starts</span><input name="from" type="time" required defaultValue={clock(start.from)} /></label><label><span>Ends</span><input name="to" type="time" required defaultValue={clock(start.to)} /></label></div>
        <div className="pair" hidden={kind === "break"}><label><span>Classroom</span><input name="room" maxLength={40} defaultValue={start.room} autoComplete="off" /></label><label><span>Teacher or code</span><input name="teacher" maxLength={60} defaultValue={start.teacher} autoComplete="off" /></label></div>
        {problem && <p className="problem" role="alert">{problem}</p>}
        <div className="edit-more"><button>{fresh ? "Add" : "Done"}</button><span>{!fresh && <button type="button" className="plain warn" onClick={remove}>Remove</button>}<button type="button" className="plain" onClick={close}>Cancel</button></span></div>
      </form>
    </dialog>
  );
}

// Say what's different and it changes. It works on what's on the page, so also on a photo that isn't saved yet.
function Talk({ classes, change }: { classes: Class[]; change: (next: Class[]) => void }) {
  const [said, add] = useState<(Line & { undo?: Class[] })[]>([]), [typed, type] = useState(""), [busy, go] = useTransition(), [problem, say] = useState(""), log = useRef<HTMLDivElement>(null);
  useEffect(() => { log.current!.scrollTop = log.current!.scrollHeight; }, [said.length, busy]);
  const send = () => {
    const text = typed.trim(); if (!text || busy) return;
    type(""); say(""); add([...said, { mine: true, text }]);
    go(async () => {
      const r = await tellTimetable(text, classes, said.map(({ mine, text }) => ({ mine, text }))).catch(() => "That didn't go through. Check your connection and try again.");
      if (typeof r === "string") { add(said); type((now) => now || text); return say(r); } // what they typed comes back
      add((all) => [...all.map(({ undo, ...l }) => l), { mine: false, text: r.say, undo: r.classes && classes }]);
      if (r.classes) change(r.classes);
    });
  };
  return (
    <section className="chat">
      <div className="said" role="log" aria-label="Chat about your timetable" tabIndex={0} ref={log}>
        <p>{classes.length ? "Something different this week, or did I read it wrong? Tell me and I'll change it." : "Tell me your classes and I'll put them in, like “Physics on Monday 9 to 10 in G1”."}</p>
        {said.map((s, i) => <p key={i} className={s.mine ? "mine" : undefined}><span className="sr">{s.mine ? "You: " : "Planner: "}</span>{s.text}{s.undo && !busy && <button type="button" className="plain" onClick={() => { change(s.undo!); add(said.map(({ undo, ...l }) => l)); }}>Undo</button>}</p>)}
        {busy && <div className="writing" role="status"><i aria-hidden="true" />Changing it…</div>}
      </div>
      <form onSubmit={(e) => { e.preventDefault(); send(); }}>
        <textarea rows={1} maxLength={1000} aria-label="Tell the planner what to change in your timetable" placeholder="Physics moved to 3 on Tuesday" value={typed} onChange={(e) => type(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
        <button disabled={busy || !typed.trim()}>Send</button>
      </form>
      {problem && <p className="problem" role="alert">{problem}</p>}
    </section>
  );
}

export function Timetable({ saved, today, reads }: { saved: Class[]; today: number; reads: boolean }) {
  const [classes, set] = useState(saved), [photo, setPhoto] = useState<string>(), [day, pick] = useState(today), [editing, edit] = useState<{ at: number; start: Class } | null>(null);
  const [problem, say] = useState(""), [reading, read] = useTransition(), [saving, save] = useTransition(), [clearing, clear] = useState(false), batch = useRef<HTMLInputElement>(null);
  const draft = Boolean(photo) && !reading, days = [0, 1, 2, 3, 4, 5, 6].filter((d) => d < 5 || classes.some((c) => c.day === d));
  const drop = () => { if (photo) URL.revokeObjectURL(photo); setPhoto(undefined); };
  const keep = (next: Class[]) => save(async () => { say(await saveTimetable(next).then(() => (drop(), ""), () => "That didn't save. Check your connection and try again.")); });
  const change = (next: Class[]) => { next = ordered(next); set(next); edit(null); if (!draft) keep(next); }; // from a photo, nothing is kept until it's been checked
  const choose = (file?: File) => file && read(async () => {
    say(""); drop();
    const small = await shrink(file);
    if (!small) return say("That file won't open as a picture. Try a JPG, a PNG or a screenshot.");
    const f = new FormData(); f.set("photo", small); f.set("batch", batch.current?.value ?? "");
    const found = await readPhoto(f).catch(() => "That didn't go through. Try again.");
    if (typeof found === "string") return say(found);
    setPhoto(URL.createObjectURL(small)); set(found); pick(found[0].day);
  });
  const add = (d: number) => { const last = classes.filter((c) => c.day === d).at(-1), from = Math.min(last?.to ?? 540, 1320); edit({ at: -1, start: { day: d, from, to: from + 60, name: "", kind: "lecture", teacher: "", room: "" } }); };
  if (reading) return <div className="writing" role="status"><i aria-hidden="true" />Reading your timetable. It can take a minute or two, so keep this page open.</div>;
  const upload = reads && !draft && (
    <div className="from-photo">
      <label><span>Your batch or section (optional)</span><input ref={batch} maxLength={60} placeholder="B4" autoComplete="off" /></label>
      <label className="button">{classes.length ? "Use a new photo" : "Upload a photo"}<input className="sr" type="file" accept="image/*" onChange={(e) => { choose(e.target.files?.[0]); e.target.value = ""; }} /></label>
      <small>The photo goes to an AI at NVIDIA to be read, and isn&apos;t kept here. Crop out anything private first.</small>
    </div>
  );
  return (
    <>
      {draft ? <div className="check-it"><p><b>Check it against your photo.</b> AI can misread small print. Tap anything to fix it.{saved.length > 0 && " Saving replaces the timetable you have now."}</p><a href={photo} target="_blank" rel="noopener"><img src={photo} alt="Your timetable photo. Opens larger." /></a>
        <div className="buttons"><button disabled={saving} onClick={() => keep(classes)}>{saving ? "Saving…" : "Save my timetable"}</button><button type="button" className="plain" onClick={() => { drop(); set(saved); }}>Throw it away</button></div></div>
        : !classes.length && <><p>{reads ? "Upload a photo or screenshot of your timetable and it fills itself in: times, classrooms, teachers and breaks. You can change anything after." : "Add your classes below. Reading them from a photo isn't switched on yet."}</p>{upload}</>}
      <p className="problem" role="alert">{problem}</p>
      <div className="timetable">
        <div className="choices days" role="group" aria-label="Day">{WEEKDAYS.map((d, i) => <label key={d}><input type="radio" name="shown" checked={day === i} onChange={() => pick(i)} aria-label={d} /><span aria-hidden="true">{d.slice(0, 3)}</span></label>)}</div>
        <div className="week-days" style={{ "--days": days.length } as React.CSSProperties}>
          {WEEKDAYS.map((name, d) => (days.includes(d) || d === day) && (
            <section key={name} data-shown={d === day || undefined} data-extra={!days.includes(d) || undefined}>
              <h2 className={d === today ? "tag" : "tag soft"}>{name}</h2>
              <ul>{classes.map((c, i) => c.day === d && <li key={i}><button type="button" className={c.kind === "break" ? "class rest" : "class"} onClick={() => edit({ at: i, start: c })}>
                <span>{clock(c.from)}–{clock(c.to)}</span><b>{c.name}</b>{c.kind !== "break" && <small>{[c.kind !== "lecture" && c.kind !== "other" && KINDS[c.kind], c.room, c.teacher].filter(Boolean).join(" · ")}</small>}</button></li>)}</ul>
              <button type="button" className="plain" onClick={() => add(d)}>+ Add<span className="sr"> to {name}</span></button>
            </section>
          ))}
        </div>
      </div>
      {reads && <><h2 className="tag soft">Change something</h2><Talk classes={classes} change={change} /><p className="quiet">Your classes and what you type go to an AI at NVIDIA to be changed.</p></>}
      {!draft && classes.length > 0 && <>{upload}{clearing ? <div className="sure"><p>Remove the whole timetable?</p><button type="button" className="small danger" onClick={() => { clear(false); change([]); }}>Remove it</button><button type="button" className="plain" autoFocus onClick={() => clear(false)}>Keep it</button></div> : <button type="button" className="plain" onClick={() => clear(true)}>Remove timetable</button>}</>}
      {editing && createPortal(<Edit start={editing.start} fresh={editing.at < 0} close={() => edit(null)} remove={() => change(classes.filter((_, i) => i !== editing.at))} done={(c) => change(editing.at < 0 ? [...classes, c] : classes.map((x, i) => (i === editing.at ? c : x)))} />, document.body)}
    </>
  );
}
