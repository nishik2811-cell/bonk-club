# Drags the notch all round an invisible desktop with a real mouse, then checks that everything beside it still clicks.
# Usage: SHELL_MORE=--unsafe-mode SIZE=1920x1080 ./desk.sh python3 test-clicks.py   (unsafe-mode only lets the test ask GNOME what opened)
import json, os, signal, subprocess, sys, time, urllib.request
from gi.repository import Gio, GLib

HERE, PORT = os.path.dirname(os.path.abspath(__file__)), "9377"
bus = Gio.bus_get_sync(Gio.BusType.SESSION)
def call(name, path, iface, m, args=None): return bus.call_sync(name, path, iface, m, args, None, 0, 8000, None).unpack()
def shell(code):
    ok, r = call("org.gnome.Shell", "/org/gnome/Shell", "org.gnome.Shell", "Eval", GLib.Variant("(s)", (code,)))
    assert ok, r
    return json.loads(r) if r else None
RD = "org.gnome.Mutter.RemoteDesktop"
mouse, = call(RD, "/org/gnome/Mutter/RemoteDesktop", RD, "CreateSession")
call(RD, mouse, RD + ".Session", "Start")
def nudge(x, y): call(RD, mouse, RD + ".Session", "NotifyPointerMotionRelative", GLib.Variant("(dd)", (x, y)))
def press(down): call(RD, mouse, RD + ".Session", "NotifyPointerButton", GLib.Variant("(ib)", (0x110, down)))
def move(x, y):
    for _ in range(4):
        px, py, _m = shell("global.get_pointer()")
        if [px, py] == [x, y]: return
        nudge(x - px, y - py); time.sleep(.1)
def click(x, y): move(x, y); time.sleep(.1); press(True); time.sleep(.06); press(False); time.sleep(.5)
def drag(a, b, hold=.5):
    move(*a); time.sleep(.3); press(True); time.sleep(.15)
    for i in range(1, 13): move(int(a[0] + (b[0] - a[0]) * i / 12), int(a[1] + (b[1] - a[1]) * i / 12))
    time.sleep(hold); press(False); time.sleep(1.5)

quiet = dict(stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
app = subprocess.Popen([HERE + "/node_modules/electron/dist/electron", HERE, "--ozone-platform=x11", "--season=spring", "--remote-debugging-port=" + PORT], **quiet)
other = subprocess.Popen([sys.executable, "-c", """import gi; gi.require_version('Gtk', '3.0'); from gi.repository import Gtk
w = Gtk.Window(title='behind'); b = Gtk.Button(label='x'); w.add(b); w.maximize(); b.connect('clicked', lambda *_: w.set_title(w.get_title() + '+')); w.show_all(); Gtk.main()"""], env={**os.environ, "GDK_BACKEND": "wayland"}, **quiet)
def page(code):
    url = json.load(urllib.request.urlopen(f"http://127.0.0.1:{PORT}/json"))[0]["webSocketDebuggerUrl"]
    ask = "const w = new WebSocket(process.argv[1]); w.onopen = () => w.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: process.argv[2], returnByValue: true } })); w.onmessage = (m) => { console.log(JSON.stringify(JSON.parse(m.data).result.result.value)); process.exit(); }"
    return json.loads(subprocess.run(["node", "-e", ask, url, code], capture_output=True, text=True).stdout)

BAR = "Main.panel.statusArea."
def middle(what): return shell(f"(() => {{ const a = {BAR}{what}, [x, y] = a.get_transformed_position(); return [Math.round(x + a.width / 2), Math.round(y + a.height / 2)]; }})()")
def close(): shell(f"{BAR}dateMenu.menu.close(); {BAR}quickSettings.menu.close(); Main.overview.hide(); 1"); time.sleep(.5)
def behind(): return shell("global.get_window_actors().map((a) => a.meta_window.title).find((t) => t?.startsWith('behind'))")
bad = 0
def check(label):
    global bad
    dead, box = [], page("(() => { const b = box.getBoundingClientRect(); return [b.x, b.y, b.right, b.bottom]; })()")
    for name, what, opened in (("date", "dateMenu", BAR + "dateMenu.menu.isOpen"), ("activities", "activities", "Main.overview.visible"), ("system", "quickSettings", BAR + "quickSettings.menu.isOpen")):
        x, y = middle(what)
        if box[0] <= x <= box[2] and box[1] <= y <= box[3]: continue
        close(); click(x, y)
        if not shell(opened): dead.append(name)
    close(); was = behind(); click(300, 700)
    if behind() == was: dead.append("the window behind")
    bad += len(dead); print(label + ":", "these don't click: " + ", ".join(dead) if dead else "everything clicks", flush=True)
def hover(x, y, label):
    global bad
    move(x, y)
    for i in range(12): nudge(3 if i % 2 else 5, 0); time.sleep(.05)
    time.sleep(.9); opened = page("open"); move(900, 600); time.sleep(1.2); shut = page("!open")
    bad += not (opened and shut); print(label + ":", "opens and closes" if opened and shut else f"opened {opened}, closed {shut}", flush=True)
def buttons(x, y, label):  # the notch's own buttons, in its opened part, and nothing behind them
    global bad
    move(x, y)
    for i in range(12): nudge(3 if i % 2 else 5, 0); time.sleep(.05)
    time.sleep(.9); page("window.got ??= (addEventListener('click', (e) => got.push(e.target.closest('button')?.id), true), []), got.length = 0, 1")
    was, spots = behind(), page("['season', 'link'].map((id) => { const b = $(id).getBoundingClientRect(); return [id, Math.round(b.x + b.width / 2), Math.round(b.y + b.height / 2)]; })")
    page("$('link').onclick = null, 1")  # don't open the site
    dead = []
    for name, bx, by in spots:
        move(bx, by); time.sleep(.3); click(bx, by)
        if name not in page("got"): dead.append(name)
    if behind() != was: dead.append("(the window behind got the click)")
    move(900, 600); time.sleep(1.2)
    bad += len(dead); print(label + ":", "its buttons don't click: " + ", ".join(dead) if dead else "its buttons click", flush=True)
def pin(x, y):
    global bad
    def press_pin():
        move(x, y)
        for i in range(12): nudge(3 if i % 2 else 5, 0); time.sleep(.05)
        time.sleep(.9); click(*page("(() => { const b = $('pin').getBoundingClientRect(); return [Math.round(b.x + b.width / 2), Math.round(b.y + b.height / 2)]; })()")); move(900, 600); time.sleep(1.2)
    press_pin(); stays = page("open"); check("pinned"); drag((x, 8), (1400, 8)); carried = page("open && box.offsetHeight === OPEN_H"); check("pinned and moved")
    page("location.reload(), 1"); time.sleep(1.5); again = page("open"); page("reach(), 1"); x = 1400; press_pin(); shut = page("!open")
    ok = stays and carried and again and shut; bad += not ok
    print("pin:", "stays open, also after moving and restarting, and folds up once unpinned" if ok else [stays, carried, again, shut], flush=True)
try:
    time.sleep(5)
    shell("Main.layoutManager.modalDialogGroup.get_children().filter((x) => x.visible).forEach((x) => x.close ? x.close() : x.destroy()); 1")  # the keyring's question
    close(); buttons(760, 8, "at the start"); check("at the start")
    drag((760, 8), (300, 8)); check("pulled left"); hover(300, 8, "hover"); buttons(300, 8, "pulled left")
    drag((300, 8), (1400, 8), 0); check("pulled right and let go at once")
    drag((1400, 8), (500, 8), 2); check("held long after it settled")
    drag((500, 8), (1915, 540)); check("to the right side"); hover(1905, 540, "hover"); buttons(1905, 540, "on the right side")
    drag((1908, 540), (960, 1070)); check("to the bottom")
    drag((960, 1066), (500, 8)); check("back to the top"); buttons(500, 8, "back to the top"); pin(500, 8)
finally:
    for p in (app, other):
        try: os.killpg(p.pid, signal.SIGTERM)
        except ProcessLookupError: pass
print("clicks FAILED" if bad else "clicks passed"); sys.exit(bool(bad))
