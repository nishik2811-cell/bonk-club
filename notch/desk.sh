#!/bin/bash
# An invisible, separate Ubuntu desktop for tests, with its own settings, folders and message bus, so nothing appears on
# your screen. Usage: ./desk.sh COMMAND... (needs GNOME)
export R=$(mktemp -d); mkdir -p $R/{run,config,data,cache,state}; chmod 700 $R/run
export HOME=$R XDG_RUNTIME_DIR=$R/run XDG_CONFIG_HOME=$R/config XDG_DATA_HOME=$R/data XDG_CACHE_HOME=$R/cache XDG_STATE_HOME=$R/state GSETTINGS_BACKEND=memory
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY
trap 'fusermount3 -u "$R/run/doc" 2>/dev/null; rm -rf "$R"' EXIT
dbus-run-session -- bash -c '
gnome-shell --headless $SHELL_MORE --wayland-display=desk-0 --virtual-monitor ${SIZE:-1280x800} >$R/shell.log 2>&1 & G=$!
for i in $(seq 60); do [ -S $R/run/desk-0 ] && break; sleep .25; done
sleep 2
export WAYLAND_DISPLAY=desk-0 DISPLAY=$(grep -oE "public X11 display :[0-9]+" $R/shell.log | grep -oE ":[0-9]+") XAUTHORITY=$(ls $R/run/.mutter-Xwaylandauth* 2>/dev/null | head -1)
[ -n "$DISPLAY" ] || { echo "no display"; tail -5 $R/shell.log; kill $G; exit 1; }
"$@"; code=$?
kill $G; wait $G 2>/dev/null; exit $code' desk "$@"
