# Says "1" when something goes full screen on the notch's monitor, and "0" when that's over.
# GNOME doesn't tell apps about each other's windows. But it drops docks below normal windows while anything is full
# screen, so this keeps one invisible pixel of each kind and watches which is on top. It learns nothing else.
import ctypes as c
import signal
import sys

c.CDLL(None).prctl(1, signal.SIGTERM)  # never outlives the notch
x = c.CDLL("libX11.so.6")
P, UL, I, U = c.c_void_p, c.c_ulong, c.c_int, c.c_uint
x.XOpenDisplay.restype = P
x.XDefaultRootWindow.argtypes, x.XDefaultRootWindow.restype = [P], UL
x.XInternAtom.argtypes, x.XInternAtom.restype = [P, c.c_char_p, I], UL
x.XCreateSimpleWindow.argtypes, x.XCreateSimpleWindow.restype = [P, UL, I, I, U, U, U, UL, UL], UL
x.XChangeProperty.argtypes = [P, UL, UL, UL, I, I, P, I]
x.XGetWindowProperty.argtypes = [P, UL, UL, c.c_long, c.c_long, I, UL, P, P, P, P, P]
x.XTranslateCoordinates.argtypes = [P, UL, UL, I, I, P, P, P]
x.XSelectInput.argtypes = [P, UL, c.c_long]
x.XMapWindow.argtypes = [P, UL]
x.XNextEvent.argtypes = [P, P]
x.XFree.argtypes = [P]

d = x.XOpenDisplay(None)
if not d:
    sys.exit("no X11 display")
root = x.XDefaultRootWindow(d)
atom = lambda name: x.XInternAtom(d, name.encode(), 0)
ATOM, CARDINAL, WINDOW, HINTS = 4, 6, 33, 35


def put(w, name, kind, *values):
    x.XChangeProperty(d, w, atom(name), kind, 32, 0, (UL * len(values))(*values), len(values))


def pixel(kind, px, py):
    w = x.XCreateSimpleWindow(d, root, px, py, 1, 1, 0, 0, 0)
    put(w, "_NET_WM_WINDOW_TYPE", ATOM, atom("_NET_WM_WINDOW_TYPE_" + kind))
    put(w, "_NET_WM_STATE", ATOM, *map(atom, ("_NET_WM_STATE_SKIP_TASKBAR", "_NET_WM_STATE_SKIP_PAGER", "_NET_WM_STATE_STICKY")))
    put(w, "_NET_WM_DESKTOP", CARDINAL, 0xFFFFFFFF)
    put(w, "_NET_WM_WINDOW_OPACITY", CARDINAL, 0)
    put(w, "_NET_WM_USER_TIME", CARDINAL, 0)  # don't take the keyboard when it appears
    put(w, "WM_HINTS", HINTS, 1, 0, 0, 0, 0, 0, 0, 0, 0)  # never wants the keyboard
    put(w, "WM_NORMAL_HINTS", 41, 5, px, py, *[0] * 15)  # stay exactly there
    x.XMapWindow(d, w)
    return w


px, py, child = I(), I(), UL()
if len(sys.argv) > 1:  # the notch's window: on whichever monitor that is
    x.XTranslateCoordinates(d, int(sys.argv[1]), root, 0, 0, c.byref(px), c.byref(py), c.byref(child))
STACK = atom("_NET_CLIENT_LIST_STACKING")
x.XSelectInput(d, root, 1 << 22)  # changes to the desktop's own notes
dock, plain = pixel("DOCK", px.value, py.value), pixel("UTILITY", px.value, py.value + 1)


def order():  # bottom to top
    kind, fmt, n, left, data = UL(), I(), UL(), UL(), P()
    x.XGetWindowProperty(d, root, STACK, 0, 4096, 0, WINDOW, *map(c.byref, (kind, fmt, n, left, data)))
    ids = c.cast(data, c.POINTER(UL))[: n.value] if data else []
    if data:
        x.XFree(data)
    return ids


was, event = None, (c.c_long * 24)()
while True:
    ids = order()
    if dock in ids and plain in ids:
        full = ids.index(dock) < ids.index(plain)
        if full != was:
            was = full
            print(int(full), flush=True)
    x.XNextEvent(d, event)
