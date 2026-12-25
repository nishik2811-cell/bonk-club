"use client";
import { useState, useTransition } from "react";
import { removePicture, savePicture } from "../friend-actions";
import { Face } from "../stories";

const SIDE = 320; // the same as in lib/picture.ts, which turns anything else away
// The middle square, made small. Drawing it again also leaves behind what a photo carries along, like where it was taken.
async function shrink(file: File) {
  const photo = await createImageBitmap(file), side = Math.min(photo.width, photo.height), c = document.createElement("canvas");
  c.width = c.height = SIDE;
  const draw = c.getContext("2d")!;
  draw.fillStyle = "#fff"; draw.fillRect(0, 0, SIDE, SIDE); draw.imageSmoothingQuality = "high";
  draw.drawImage(photo, (photo.width - side) / 2, (photo.height - side) / 2, side, side, 0, 0, SIDE, SIDE);
  return new Promise<Blob>((done, fail) => c.toBlob((b) => (b ? done(b) : fail()), "image/jpeg", 0.85));
}
export function Picture({ name, picture }: { name: string; picture: string | null }) {
  const [problem, say] = useState<string>(), [busy, go] = useTransition();
  const choose = (file?: File) => file && go(async () => {
    say(undefined);
    const small = await shrink(file).catch(() => null);
    if (!small) return say("That file won't open as a picture. Try a JPG or PNG.");
    const f = new FormData();
    f.set("picture", small);
    say(await savePicture(f).catch(() => "That didn't go through. Try again."));
  });
  return (
    <div className="picture">
      <label><Face name={name} picture={picture} /><span>{busy ? "Saving…" : picture ? "Change picture" : "Add a picture"}</span>
        <input className="sr" type="file" accept="image/*" disabled={busy} onChange={(e) => { choose(e.target.files?.[0]); e.target.value = ""; }} /></label>
      {picture && !busy && <button type="button" className="plain" onClick={() => go(async () => { say(await removePicture().then(() => undefined, () => "That didn't go through. Try again.")); })}>Remove</button>}
      <small role="status">{problem ?? (picture ? "" : "Anyone here can see it.")}</small>
    </div>
  );
}
