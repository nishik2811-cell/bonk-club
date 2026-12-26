// Mac: tells the notch what's playing, from the same place as Control Centre, printing a line of JSON for every change.
// With a word (play, pause, toggle, next, prev) it presses that instead. Run it with: osascript -l JavaScript
// Since macOS 15.4 only Apple's own programs may ask, and osascript is one.
// ponytail: this isn't an official way in, so a macOS update can break it. Then the notch just shows no song.
ObjC.import("Foundation"); ObjC.import("unistd");
$.NSBundle.bundleWithPath("/System/Library/PrivateFrameworks/MediaRemote.framework").load;

function playing() {
  const now = $.NSClassFromString("MRNowPlayingRequest"), item = now.localNowPlayingItem;
  if (item.isNil()) return null;
  const info = item.nowPlayingInfo, get = (key) => { const v = info.valueForKey("kMRMediaRemoteNowPlayingInfo" + key); return v.isNil() ? "" : String(ObjC.unwrap(v)).slice(0, 200); };
  return get("Title") ? { title: get("Title"), artist: get("Artist"), playing: Boolean(now.localIsPlaying), next: true, prev: true } : null;
}

function run([word]) {
  if (word) {
    ObjC.bindFunction("MRMediaRemoteSendCommand", ["bool", ["int", "id"]]);
    $.MRMediaRemoteSendCommand({ play: 0, pause: 1, toggle: 2, next: 4, prev: 5 }[word], $());
    return delay(0.3); // it's sent in the background
  }
  const out = $.NSFileHandle.fileHandleWithStandardOutput, notch = $.getppid();
  for (let shown = ""; $.getppid() === notch; delay(1)) {
    let line = "null";
    try { line = JSON.stringify(playing()); } catch {}
    if (line !== shown) out.writeData($((shown = line) + "\n").dataUsingEncoding($.NSUTF8StringEncoding));
  }
}
