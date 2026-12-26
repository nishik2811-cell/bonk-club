// Picking lectures from Google Drive, all in the browser. Google's own window shows the files, and the site can only open the
// ones picked in it ("drive.file"). The key Google gives for that stays in this tab and stops working after an hour.
import { MOST_FILE, MOST_LECTURES } from "./lectures.ts";
export type DriveKeys = { client: string; key: string } | null;
const SCOPE = "https://www.googleapis.com/auth/drive.file", API = "https://www.googleapis.com/drive/v3/files/";
const PDF = "application/pdf", PPT = "application/vnd.ms-powerpoint", PPTX = "application/vnd.openxmlformats-officedocument.presentationml.presentation", SLIDES = "application/vnd.google-apps.presentation", DOC = "application/vnd.google-apps.document";
const g = () => (globalThis as any).google, once = new Map<string, Promise<void>>();
const script = (src: string) => {
  if (!once.has(src)) once.set(src, new Promise<void>((ok, no) => { const s = document.createElement("script"); s.src = src; s.onload = () => ok(); s.onerror = () => { once.delete(src); s.remove(); no(new Error("Google didn't load")); }; document.head.append(s); }));
  return once.get(src)!;
};
// Called as soon as someone reaches for the button: a browser only lets a window open right after the click.
export const getReady = () => Promise.all([script("https://accounts.google.com/gsi/client"), script("https://apis.google.com/js/api.js").then(() => new Promise<void>((callback, onerror) => (globalThis as any).gapi.load("picker", { callback, onerror })))]);

let token: { value: string; until: number } | undefined;
const allow = (client: string) => token && token.until > Date.now() ? Promise.resolve(token.value) : new Promise<string | null>((ok, no) => {
  if (navigator.userActivation?.isActive === false) return no(new Error("Google took a while to get ready. Press Open Google's window to carry on.")); // the click is too old, so the browser would block it
  g().accounts.oauth2.initTokenClient({ client_id: client, scope: SCOPE, include_granted_scopes: false, prompt: "select_account",
    callback: (r: any) => { if (!r.access_token) return ok(null); token = { value: r.access_token, until: Date.now() + (Number(r.expires_in) - 120) * 1000 }; ok(token.value); },
    error_callback: (e: any) => (e?.type === "popup_closed" ? ok(null) : no(new Error(e?.type === "popup_failed_to_open" ? "A pop-up blocker stopped Google's window. If you have an ad or pop-up blocking extension, pause it for this site. If not, allow pop-ups for this site in your browser's settings. Then press Open Google's window." : "Google didn't answer. Try again."))) }).requestAccessToken();
});
const pick = ({ client, key }: NonNullable<DriveKeys>, access: string, only?: string[]) => new Promise<{ id: string; resourceKey?: string }[]>((ok) => {
  const p = g().picker, view = (mine?: boolean) => { const v = new p.DocsView(p.ViewId.DOCS).setMimeTypes([PDF, PPTX, PPT, SLIDES, DOC].join(",")).setMode(p.DocsViewMode.LIST); return mine === undefined ? v : v.setOwnedByMe(mine).setLabel("Shared with me"); };
  const build = new p.PickerBuilder().setAppId(client.split("-")[0]).setDeveloperKey(key).setOAuthToken(access).setOrigin(location.origin).setTitle(only ? (only.length > 1 ? "Click all of these, then Select" : "Click it, then Select") : "Pick your lectures") // the app's number is the start of its client id
    .enableFeature(p.Feature.MULTISELECT_ENABLED).setMaxItems(MOST_LECTURES)
    .setCallback((r: any) => { if (r.action === p.Action.PICKED) ok(r.docs ?? []); else if (r.action === p.Action.CANCEL) ok([]); });
  (only ? build.addView(new p.DocsView(p.ViewId.DOCS).setFileIds(only.join(",")).setMode(p.DocsViewMode.LIST)) : build.addView(view()).addView(view(false))).build().setVisible(true);
});

// One picked file, or what's wrong with it. Google's own slides and documents come as a PDF.
export async function openFile(doc: { id: string; resourceKey?: string }, access: string): Promise<File | string> {
  const at = API + encodeURIComponent(doc.id), headers: Record<string, string> = { Authorization: `Bearer ${access}`, ...(doc.resourceKey ? { "X-Goog-Drive-Resource-Keys": `${doc.id}/${doc.resourceKey}` } : {}) };
  let name = "That file";
  try {
    const about = await fetch(`${at}?fields=name,mimeType,size,capabilities/canDownload&supportsAllDrives=true`, { headers });
    if (!about.ok) { console.error("Drive answered", about.status); return "Google wouldn't open one of those files. Download it and add it here instead."; }
    const f = await about.json(), own = f.mimeType === SLIDES || f.mimeType === DOC; name = String(f.name);
    if (f.capabilities?.canDownload === false) return `Whoever shared ${name} has turned off downloading, so it can't be read here.`;
    if (Number(f.size) > MOST_FILE) return `${name} is too big.`;
    const r = await fetch(own ? `${at}/export?mimeType=${encodeURIComponent(PDF)}` : `${at}?alt=media&supportsAllDrives=true`, { headers });
    if (!r.ok) { console.error("Drive answered", r.status); return `Google wouldn't open ${name}. Download it and add it here instead.`; }
    const end = f.mimeType === PPTX ? ".pptx" : f.mimeType === PPT ? ".ppt" : ".pdf";
    return new File([await r.blob()], name.toLowerCase().endsWith(end) ? name : name + end);
  } catch { return `${name} didn't arrive. Check your internet and try again.`; }
}
// Opens Google's window and brings back what was picked, one at a time. Says how many that was. "only" shows just those files: Google still wants them clicked there.
export async function fromDrive(keys: NonNullable<DriveKeys>, start: (count: number) => void, each: (file: File | string) => Promise<void>, only?: string[]): Promise<number> {
  await getReady();
  const access = await allow(keys.client); if (!access) return 0;
  const docs = await pick(keys, access, only); start(docs.length);
  for (const d of docs) await each(await openFile(d, access));
  return docs.length;
}
