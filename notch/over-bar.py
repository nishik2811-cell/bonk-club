# Marks a not-yet-shown X11 window "override redirect", the flag menus use, so
# GNOME neither moves it below the top bar nor draws the bar over it.
# ponytail: a small Python helper, which every Ubuntu desktop can run; a native call would drop the need for it.
import ctypes as c
import sys


class Attrs(c.Structure):  # XSetWindowAttributes
    _fields_ = [
        ("background_pixmap", c.c_ulong), ("background_pixel", c.c_ulong),
        ("border_pixmap", c.c_ulong), ("border_pixel", c.c_ulong),
        ("bit_gravity", c.c_int), ("win_gravity", c.c_int), ("backing_store", c.c_int),
        ("backing_planes", c.c_ulong), ("backing_pixel", c.c_ulong), ("save_under", c.c_int),
        ("event_mask", c.c_long), ("do_not_propagate_mask", c.c_long),
        ("override_redirect", c.c_int), ("colormap", c.c_ulong), ("cursor", c.c_ulong),
    ]


x = c.CDLL("libX11.so.6")
x.XOpenDisplay.restype = c.c_void_p
x.XChangeWindowAttributes.argtypes = [c.c_void_p, c.c_ulong, c.c_ulong, c.POINTER(Attrs)]
x.XSync.argtypes = [c.c_void_p, c.c_int]
x.XCloseDisplay.argtypes = [c.c_void_p]

display = x.XOpenDisplay(None)
if not display:
    sys.exit("no X11 display")
CW_OVERRIDE_REDIRECT = 1 << 9
x.XChangeWindowAttributes(display, int(sys.argv[1]), CW_OVERRIDE_REDIRECT, c.byref(Attrs(override_redirect=1)))
x.XSync(display, 0)
x.XCloseDisplay(display)
