"use client";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import cloud from "./art/cloud.jpg";
import { Badge } from "./badge";
import { sawStory, unshare } from "./friend-actions";
import type { Ring } from "@/lib/profile";

const SHOW = 6000; // ms each story stays up
const ago = (at: number, now: number) => { const m = Math.max(0, Math.round((now - at) / 60e3)); return m < 1 ? "just now" : m < 60 ? `${m} min ago` : `${Math.floor(m / 60)}h ago`; };
// Someone's picture, or their first letter until they add one (and while it loads).
export const Face = ({ name, picture, ring }: { name: string; picture?: string | null; ring?: "fresh" | "seen" }) => <span className={`face ${ring ?? ""}`} aria-hidden="true">{[...name][0]?.toUpperCase()}{picture && <img key={picture} src={`/pfp/${picture}`} alt="" loading="lazy" />}</span>;

// The row of rings, and the full-screen viewer that opens from it.
export function Stories({ rings, now }: { rings: Ring[]; now: number }) {
  const [at, go] = useState<{ ring: number; story: number } | null>(null), [playing] = useState(() => ({ rings: [] as Ring[] }));
  const router = useRouter(), box = useRef<HTMLDialogElement>(null);
  const ring = at && playing.rings[at.ring], story = ring && ring.stories[at.story];
  const open = (i: number) => { playing.rings = rings; const fresh = rings[i].stories.findIndex((s) => !s.seen); go({ ring: i, story: rings[i].mine ? 0 : Math.max(0, fresh) }); };
  const close = () => { go(null); router.refresh(); };
  const next = () => { if (!at || !ring) return; if (at.story + 1 < ring.stories.length) go({ ...at, story: at.story + 1 }); else if (!ring.mine && at.ring + 1 < playing.rings.length) go({ ring: at.ring + 1, story: 0 }); else close(); };
  const back = () => { if (!at) return; if (at.story) go({ ...at, story: at.story - 1 }); else if (at.ring && !playing.rings[at.ring - 1].mine) go({ ring: at.ring - 1, story: playing.rings[at.ring - 1].stories.length - 1 }); };

  useEffect(() => { if (story && !box.current?.open) box.current?.showModal(); if (!story && box.current?.open) box.current.close(); }, [story]);
  useEffect(() => {
    if (!story || !ring) return;
    if (!ring.mine && !story.seen) sawStory(story.id);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return; // then it waits for a press
    const t = setTimeout(next, SHOW);
    return () => clearTimeout(t);
  }, [story?.id]);

  return (
    <>
      {rings.length > 0 && <ul className="stories">{rings.map((r, i) => <li key={r.id}><button type="button" className="plain" onClick={() => open(i)}><Face name={r.name} picture={r.picture} ring={r.fresh ? "fresh" : "seen"} /><span>{r.mine ? "You" : r.name}</span><span className="sr">{r.fresh ? ", new story" : ", story"}</span></button></li>)}</ul>}
      <dialog ref={box} className="story on-art" onClose={() => at && close()} onKeyDown={(e) => { if (e.key === "ArrowRight") next(); if (e.key === "ArrowLeft") back(); }}>
        {ring && story && <>
          <Image className="art" src={cloud} alt="" fill sizes="(max-width: 520px) 100vw, 460px" placeholder="blur" />
          <button type="button" className="turn left" aria-label="Back" onClick={back} /><button type="button" className="turn right" aria-label="Next" onClick={next} autoFocus />
          <div className="ticks" aria-hidden="true">{ring.stories.map((s, i) => <i key={s.id} className={i < at.story ? "past" : i === at.story ? "now" : ""}><b key={story.id} style={{ animationDuration: `${SHOW}ms` }} /></i>)}</div>
          <div className="who"><Face name={ring.name} picture={ring.picture} /><Link href={ring.mine ? "/profile" : `/u/${ring.username}`} onClick={() => go(null)}>{ring.mine ? "You" : ring.name}</Link><small>{ago(story.at, now)}</small><button type="button" className="plain" onClick={close}>Close</button></div>
          <div className="what" aria-live="polite">{story.title.startsWith("Earned") && <Badge badge={story.kind} />}<h2>{story.title}</h2>{story.caption && <p>{story.caption}</p>}</div>
          {ring.mine && <div className="mine"><small>{story.by.length ? `Seen by ${story.by.join(", ")}` : "Nobody has seen this yet"}</small><button type="button" className="plain" onClick={async () => { await unshare(story.id); close(); }}>Take it down</button></div>}
        </>}
      </dialog>
    </>
  );
}
