"use client";
import { TROUBLE } from "@/lib/named";
import { createContext, use, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { postedLectures } from "../classroom-actions";
import { fromDrive, getReady, type DriveKeys } from "@/lib/drive";
import { MOST_LECTURES, readLecture, type Lecture } from "@/lib/lectures";

export const DriveContext = createContext<DriveKeys>(null);

// The buttons that add lecture files, and the ones added so far.
export function useLectures() {
  const [list, set] = useState<Lecture[]>([]), [reading, read] = useState(0), [problem, say] = useState(""), [opening, open] = useState(false), [classes, showClasses] = useState(false), [asked, ask] = useState<string[]>(), keys = use(DriveContext);
  const take = async (f: File | string) => {
    const l = typeof f === "string" ? f : await readLecture(f);
    if (typeof l === "string") say(l); else set((now) => { const rest = now.filter((x) => x.name !== l.name); if (rest.length >= MOST_LECTURES) { say(`That's ${MOST_LECTURES} lectures, which is the most for one plan.`); return now; } return [...rest, l]; });
    read((n) => n - 1);
  };
  const add = async (files: File[]) => {
    say(""); read(files.length);
    for (const f of files) await take(f);
  };
  // What was asked of Google stays until it's here or they leave it out, so a plan is never written without it by accident.
  const drive = (only: string[] = []) => {
    say(""); open(true); ask(only);
    fromDrive(keys!, read, take, only.length ? only : undefined).then((n) => { if (n || !only.length) ask(undefined); if (n && n < only.length) say(`Google only gave ${n} of the ${only.length} you ticked. In its window, click every one before Select.`); }, (e) => say(e instanceof Error ? e.message : "Google didn't answer. Try again.")).finally(() => { open(false); read(0); });
  };
  return {
    list, reading: reading > 0 || Boolean(asked), clear: () => set([]), problem,
    button: (words: string) => <label className="files">{reading ? (words === "+" ? "…" : "Reading…") : words}<input className="sr" type="file" aria-label="Add lecture files" multiple accept=".pdf,.ppt,.pptx" disabled={reading > 0} onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ""; if (files.length) add(files); }} /></label>,
    drive: (words: string) => keys && <button type="button" className="files" disabled={opening || reading > 0} onPointerEnter={() => { getReady().catch(() => {}); }} onFocus={() => { getReady().catch(() => {}); }} onClick={() => drive(asked)}>{opening && !reading ? "Opening…" : words}</button>,
    classroom: (words: string) => keys && <button type="button" className="files" disabled={opening || reading > 0} onClick={() => showClasses(true)}>{words}</button>,
    classes: classes && <Classes most={MOST_LECTURES - list.length} close={() => showClasses(false)} choose={drive} />,
    chosen: <>{asked && reading === 0 && <div className="connect" role="status"><div><b>{asked.length ? `${asked.length} ${asked.length === 1 ? "file isn't" : "files aren't"} added yet` : "Nothing from Google Drive is added yet"}</b><small>{opening ? "Google's window has opened. Pick your college account, then click the files and Select." : "Still to be picked in Google's window."}</small></div><span className="adds">{!opening && <button type="button" className="small" onClick={() => drive(asked)}>Open Google&apos;s window</button>}<button type="button" className="plain" onClick={() => { ask(undefined); say(""); }}>Leave out</button></span></div>}{list.length > 0 && <ul className="chosen">{list.map((l) => <li key={l.name}><span>{l.name}</span><small>{l.pages} {l.pages === 1 ? "page" : "pages"}{l.text ? `, ${l.words.toLocaleString("en")} words read` : ". It's only pictures, so the planner can't see what's in it"}</small><button type="button" className="plain" aria-label={`Remove ${l.name}`} onClick={() => set(list.filter((x) => x !== l))}>Remove</button></li>)}</ul>}</>,
  };
}
// What the teachers posted, by class. It sits outside the page's form, so Enter in the search box doesn't send that.
// React still passes its events up to that form, so sending the one in here has to stop here.
function Classes({ most, close, choose }: { most: number; close: () => void; choose: (ids: string[]) => void }) {
  const box = useRef<HTMLDialogElement>(null), [got, set] = useState<Awaited<ReturnType<typeof postedLectures>>>(), [ticked, tick] = useState<string[]>([]), [find, look] = useState("");
  useEffect(() => { box.current!.showModal(); getReady().catch(() => {}); postedLectures().then(set, () => set("failed")); }, []);
  const list = Array.isArray(got) ? got : [], has = list.filter((c) => c.files.length), none = list.filter((c) => !c.files.length), count = has.reduce((n, c) => n + c.files.length, 0), seek = find.trim().toLowerCase();
  const found = has.map((c) => ({ ...c, all: c.files.length, files: c.name.toLowerCase().includes(seek) ? c.files : c.files.filter((f) => `${f.title} ${f.post}`.toLowerCase().includes(seek)) })).filter((c) => c.files.length);
  const flip = (id: string) => tick(ticked.includes(id) ? ticked.filter((x) => x !== id) : [...ticked, id]), date = (at: number) => at > 0 && new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  return createPortal(
    <dialog ref={box} className="posted" aria-labelledby="classes-title" onSubmit={(e) => e.stopPropagation()} onClose={close} onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <header><h2 id="classes-title">Pick from Classroom</h2><button type="button" className="plain" onClick={close}>Close</button></header>
      {!got && <p role="status">Looking through your classes…</p>}
      {(got === "failed" || got === "off" || got === "blocked") && <><p className="problem" role="alert">{TROUBLE[got]}</p><p>You can still add the files from your device, or with Google Drive.</p></>}
      {got === "blocked" && <form action="/auth/classroom" method="post"><input type="hidden" name="to" value="planner" /><button>Connect again</button></form>}
      {(got === "connect" || got === "again") && <form action="/auth/classroom" method="post"><input type="hidden" name="to" value="planner" /><p>{got === "connect" ? "Connect Classroom with your college account to see what your teachers posted, class by class." : "Connect Classroom once more, so it can also show what your teachers posted."} Tick every box Google shows. It can only read.</p><p>Do this before you fill in the plan: the page opens fresh afterwards.</p><button>{got === "connect" ? "Connect Classroom" : "Connect again"}</button></form>}
      {Array.isArray(got) && <>
        <p>{count ? `${count} ${count === 1 ? "file" : "files"} from your teachers in ${has.length} ${has.length === 1 ? "class" : "classes"}, newest first.` : "Your teachers haven't posted any files that can be read here."}</p>
        {count > 0 && <input type="search" aria-label="Find a lecture" placeholder="Find by name, topic or class" value={find} onChange={(e) => look(e.target.value)} />}
        <div className="by-class">
          {found.map((c) => <details key={`${c.id}${seek && "?"}`} open={Boolean(seek) || has.length === 1}><summary><b>{c.name}</b><small>{seek ? `${c.files.length} of ${c.all}` : c.all}</small></summary>
            <ul>{c.files.map((f) => <li key={f.id}><label><input type="checkbox" checked={ticked.includes(f.id)} disabled={!ticked.includes(f.id) && ticked.length >= most} onChange={() => flip(f.id)} /><span>{f.title}<small>{[f.post !== f.title && f.post, date(f.at)].filter(Boolean).join(" · ")}</small></span></label></li>)}</ul>
            {c.other > 0 && <small>{c.other} more can&apos;t be read here: pictures, videos and so on.</small>}
          </details>)}
          {seek && !found.length && <p>Nothing called that.</p>}
          {!seek && none.length > 0 && <p><small>Nothing to read in {none.map((c) => c.name).join(", ")}.</small></p>}
          {list.some((c) => c.failed) && <p className="problem" role="alert">Some of {list.filter((c) => c.failed).map((c) => c.name).join(", ")} couldn&apos;t be read.</p>}
        </div>
        {count > 0 && <footer><small>{ticked.length >= most ? `That's the most for one plan.` : "Google asks next: use the same college account, then click the same files there."}</small><button type="button" disabled={!ticked.length} onClick={() => { close(); choose(ticked); }}>{ticked.length ? `Add ${ticked.length}` : "Add"}</button></footer>}
      </>}
    </dialog>, document.body);
}
export function LectureBox({ files }: { files: ReturnType<typeof useLectures> }) {
  return (
    <fieldset><legend>Your lectures (optional)</legend>
      {files.chosen}<div className="adds">{files.button(files.list.length ? "Add more" : "Add PDFs or PowerPoints")}{files.classroom("Pick from Classroom")}{files.drive("Google Drive")}</div>{files.classes}
      <input type="hidden" name="lectures" value={JSON.stringify(files.list)} />
      {files.problem && <p className="problem" role="alert">{files.problem}</p>}
      <small>Long and hard ones get more of your time. The files stay on your device. The words on their pages go to the AI, so it can plan from them.</small>
    </fieldset>
  );
}
