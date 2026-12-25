# Tells the notch what's playing and passes on play/pause/next, using MPRIS, the
# desktop's own media-control system. Works with any player, and needs no accounts.
# Prints one JSON line per change; reads one command per line on stdin.
import json
import sys
import threading

from gi.repository import Gio, GLib

PREFIX = "org.mpris.MediaPlayer2"
PATH = "/org/mpris/MediaPlayer2"
PLAYER = PREFIX + ".Player"
COMMANDS = {"prev": "Previous", "toggle": "PlayPause", "next": "Next", "pause": "Pause", "play": "Play"}

bus = Gio.bus_get_sync(Gio.BusType.SESSION)
loop = GLib.MainLoop()
current = None  # bus name of the player being shown
shown = object()
queued = False


def call(name, path, interface, method, args=None):
    return bus.call_sync(name, path, interface, method, args, None, Gio.DBusCallFlags.NO_AUTO_START, 800, None).unpack()


def read(name):
    try:
        return call(name, PATH, "org.freedesktop.DBus.Properties", "GetAll", GLib.Variant("(s)", (PLAYER,)))[0]
    except GLib.Error:
        return None  # it closed or isn't answering


def refresh():
    global current, shown, queued
    queued = False
    names = call("org.freedesktop.DBus", "/org/freedesktop/DBus", "org.freedesktop.DBus", "ListNames")[0]
    players = {n: p for n in names if n.startswith(PREFIX + ".") and (p := read(n))}
    playing = [n for n, p in players.items() if p.get("PlaybackStatus") == "Playing"]
    if current not in playing:
        # Something playing wins, Spotify first; otherwise stay with the one that was paused.
        current = next(iter(sorted(playing, key=lambda n: "spotify" not in n)), current if current in players else None)
    info = None
    if current:
        p = players[current]
        meta = p.get("Metadata") or {}
        artist = meta.get("xesam:artist") or []
        info = {
            "title": str(meta.get("xesam:title") or "")[:200],
            "artist": (", ".join(artist) if isinstance(artist, list) else str(artist))[:200],
            "playing": p.get("PlaybackStatus") == "Playing",
            "next": bool(p.get("CanGoNext")),
            "prev": bool(p.get("CanGoPrevious")),
        }
        if not info["title"]:
            info = None
    if info != shown:
        shown = info
        print(json.dumps(info), flush=True)
    return False


def changed(*_):
    global queued
    if not queued:  # players send several changes at once
        queued = True
        GLib.timeout_add(120, refresh)


def command(word):
    if current and word in COMMANDS:
        bus.call(current, PATH, PLAYER, COMMANDS[word], None, None, Gio.DBusCallFlags.NO_AUTO_START, 800, None, None)
    return False


def listen():
    for line in sys.stdin:
        GLib.idle_add(command, line.strip())
    GLib.idle_add(loop.quit)  # the notch closed


bus.signal_subscribe(None, "org.freedesktop.DBus.Properties", "PropertiesChanged", PATH, None, Gio.DBusSignalFlags.NONE, changed)
bus.signal_subscribe("org.freedesktop.DBus", "org.freedesktop.DBus", "NameOwnerChanged", "/org/freedesktop/DBus",
                     PREFIX, Gio.DBusSignalFlags.MATCH_ARG0_NAMESPACE, changed)
threading.Thread(target=listen, daemon=True).start()
refresh()
loop.run()
