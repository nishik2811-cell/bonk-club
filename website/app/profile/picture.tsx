"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { removePicture, savePicture } from "../friend-actions";
import { Face } from "../stories";

const SIDE = 320, CLOSEST = 4; // SIDE is the same as in lib/picture.ts, which turns anything else away
type Photo = { image: ImageBitmap; x: number; y: number; zoom: number }; // x and y: the photo's middle, away from the square's

// What's drawn here is exactly what gets saved. Drawing it again also leaves behind what a photo carries along, like where it was taken.
function Crop({ photo, busy, done, cancel }: { photo: Photo; busy: boolean; done: (small: Blob | null) => void; cancel: () => void }) {
  const [at, set] = useState(photo), canvas = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDialogElement>(null);
  const move = (by: Partial<Record<"x" | "y", number>>, zoom?: number) => set((p) => {
    const z = zoom ?? p.zoom, fit = SIDE / Math.min(p.image.width, p.image.height), grown = z / p.zoom; // zooming keeps the middle in place
    const keep = (v: number, long: number) => { const most = (long * fit * z - SIDE) / 2; return Math.max(-most, Math.min(most, v)); }; // no empty edges
    return { ...p, zoom: z, x: keep(p.x * grown + (by.x ?? 0), p.image.width), y: keep(p.y * grown + (by.y ?? 0), p.image.height) };
  });
  useEffect(() => { box.current?.showModal(); }, []);
  useEffect(() => {
    const draw = canvas.current!.getContext("2d")!, { image, x, y, zoom } = at, scale = (SIDE / Math.min(image.width, image.height)) * zoom, w = image.width * scale, h = image.height * scale;
    draw.fillStyle = "#fff"; draw.fillRect(0, 0, SIDE, SIDE); draw.imageSmoothingQuality = "high";
    draw.drawImage(image, (SIDE - w) / 2 + x, (SIDE - h) / 2 + y, w, h);
  }, [at]);
  const arrows: Record<string, { x?: number; y?: number }> = { ArrowLeft: { x: -8 }, ArrowRight: { x: 8 }, ArrowUp: { y: -8 }, ArrowDown: { y: 8 } };
  return (
    <dialog ref={box} className="crop" aria-labelledby="crop-title" onCancel={(e) => { e.preventDefault(); if (!busy) cancel(); }}>
      <h2 id="crop-title">Move it into place</h2>
      <canvas ref={canvas} width={SIDE} height={SIDE} tabIndex={0} role="img" aria-label="Your picture. Drag it, or use the arrow keys."
        onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
        onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) { const real = SIDE / e.currentTarget.clientWidth; move({ x: e.movementX * real, y: e.movementY * real }); } }}
        onKeyDown={(e) => { if (arrows[e.key]) { e.preventDefault(); move(arrows[e.key]); } }} />
      <label>Zoom<input type="range" min={1} max={CLOSEST} step={0.01} value={at.zoom} onChange={(e) => move({}, Number(e.target.value))} /></label>
      <div className="buttons"><button type="button" disabled={busy} onClick={() => canvas.current!.toBlob(done, "image/jpeg", 0.85)}>{busy ? "Saving…" : "Save"}</button><button type="button" className="plain" disabled={busy} onClick={cancel}>Cancel</button></div>
    </dialog>
  );
}
export function Picture({ name, picture, save: send = savePicture, remove = removePicture, note = "Anyone here can see it." }: { name: string; picture: string | null; save?: (f: FormData) => Promise<string | undefined>; remove?: () => Promise<unknown>; note?: string }) {
  const [problem, say] = useState<string>(), [photo, setPhoto] = useState<Photo | null>(null), [busy, go] = useTransition();
  const choose = async (file?: File) => {
    if (!file) return;
    say(undefined);
    const image = await createImageBitmap(file).catch(() => null);
    if (image) setPhoto({ image, x: 0, y: 0, zoom: 1 }); else say("That file won't open as a picture. Try a JPG or PNG.");
  };
  const save = (small: Blob | null) => go(async () => {
    const f = new FormData();
    if (small) f.set("picture", small);
    say(await send(f).catch(() => "That didn't go through. Try again."));
    setPhoto(null);
  });
  return (
    <div className="picture">
      <label><Face name={name} picture={picture} /><span>{busy ? "Saving…" : picture ? "Change picture" : "Add a picture"}</span>
        <input className="sr" type="file" accept="image/*" disabled={busy} onChange={(e) => { choose(e.target.files?.[0]); e.target.value = ""; }} /></label>
      {picture && !busy && <button type="button" className="plain" onClick={() => go(async () => { say(await remove().then(() => undefined, () => "That didn't go through. Try again.")); })}>Remove</button>}
      <small role="status">{problem ?? (picture ? "" : note)}</small>
      {photo && createPortal(<Crop photo={photo} busy={busy} done={save} cancel={() => setPhoto(null)} />, document.body)}
    </div>
  );
}
