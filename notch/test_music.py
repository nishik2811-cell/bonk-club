# Checks music.py against a pretend player. Run it on a private bus so it can't
# touch real music:  dbus-run-session -- python3 test_music.py
import json
import os
import queue
import subprocess
import sys
import threading

from gi.repository import Gio, GLib

XML = """<node><interface name="org.mpris.MediaPlayer2.Player">
<method name="PlayPause"/><method name="Pause"/><method name="Play"/><method name="Next"/><method name="Previous"/>
<property name="PlaybackStatus" type="s" access="read"/><property name="Metadata" type="a{sv}" access="read"/>
<property name="CanGoNext" type="b" access="read"/><property name="CanGoPrevious" type="b" access="read"/>
</interface></node>"""
songs, state = ["First song", "Second song"], {"i": 0, "status": "Playing"}
bus = Gio.bus_get_sync(Gio.BusType.SESSION)
assert not [n for n in bus.call_sync("org.freedesktop.DBus", "/", "org.freedesktop.DBus", "ListNames", None, None, 0, 800, None).unpack()[0]
            if n.startswith("org.mpris.")], "real players are here: use dbus-run-session"


def prop(_c, _s, _p, _i, name):
    return {
        "PlaybackStatus": GLib.Variant("s", state["status"]),
        "Metadata": GLib.Variant("a{sv}", {"xesam:title": GLib.Variant("s", songs[state["i"]]), "xesam:artist": GLib.Variant("as", ["Tester"])}),
        "CanGoNext": GLib.Variant("b", True), "CanGoPrevious": GLib.Variant("b", False),
    }[name]


def method(_c, _s, _p, _i, name, _a, inv):
    if name == "Next":
        state["i"] = 1
    elif name in ("PlayPause", "Pause", "Play"):
        state["status"] = "Paused" if name == "Pause" or (name == "PlayPause" and state["status"] == "Playing") else "Playing"
    inv.return_value(None)
    changed = {"PlaybackStatus": GLib.Variant("s", state["status"])}
    bus.emit_signal(None, "/org/mpris/MediaPlayer2", "org.freedesktop.DBus.Properties", "PropertiesChanged",
                    GLib.Variant("(sa{sv}as)", ("org.mpris.MediaPlayer2.Player", changed, [])))


bus.register_object("/org/mpris/MediaPlayer2", Gio.DBusNodeInfo.new_for_xml(XML).interfaces[0], method, prop, None)
owner = Gio.bus_own_name_on_connection(bus, "org.mpris.MediaPlayer2.pretend", 0, None, None)
loop = GLib.MainLoop()
threading.Thread(target=loop.run, daemon=True).start()

helper = subprocess.Popen([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), "music.py")],
                          stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
lines = queue.Queue()
threading.Thread(target=lambda: [lines.put(json.loads(x)) for x in helper.stdout], daemon=True).start()


def expect(check, sent=None):
    if sent:
        helper.stdin.write(sent + "\n")
        helper.stdin.flush()
    while True:
        got = lines.get(timeout=5)
        if check(got):
            return got


first = expect(lambda m: m and m["playing"])
assert (first["title"], first["artist"], first["next"], first["prev"]) == ("First song", "Tester", True, False)
expect(lambda m: m and not m["playing"], "toggle")
expect(lambda m: m and m["playing"], "play")
expect(lambda m: m and m["title"] == "Second song", "next")
Gio.bus_unown_name(owner)
expect(lambda m: m is None)  # the player closed
helper.stdin.close()
assert helper.wait(timeout=5) == 0, "it should stop when the notch closes"
print("music checks passed")
