#!/bin/bash
# Runs inside a throwaway Fedora or Arch: opens the all-Linux file, then does the whole self-test, each on an invisible screen.
set -e
if command -v dnf; then dnf -qy install xorg-x11-server-Xvfb xwininfo xrandr dbus-daemon python3-gobject gtk3 nss alsa-lib mesa-dri-drivers fuse3 util-linux >/dev/null 2>&1
else pacman -Syu --noconfirm --needed xorg-server-xvfb xorg-xwininfo xorg-xrandr dbus python-gobject gtk3 nss alsa-lib mesa fuse3 >/dev/null 2>&1; fi
useradd -m friend; cp -r /notch /home/friend/notch; chown -R friend /home/friend; . /etc/os-release
cat > /desk <<'D'
#!/bin/bash
Xvfb :7 -screen 0 1280x1024x24 >/tmp/screen.log 2>&1 & X=$!; sleep 2; DISPLAY=:7 dbus-run-session -- "$@"; code=$?; kill $X; wait $X 2>/dev/null; exit $code
D
chmod +x /desk; echo "$PRETTY_NAME"
# Arch's test screen says it's 1024 tall whatever you ask for, and a notch below the real edge rightly stops drawing: so ask for 1024.
Xvfb :8 -screen 0 1280x800x24 >/dev/null 2>&1 & sleep 2; echo "asked for 800: really $(DISPLAY=:8 xwininfo -root | grep Height), says $(DISPLAY=:8 xrandr | grep -oE "current [0-9]+ x [0-9]+|connected.*[0-9]+x[0-9]+[^ ]*" | xargs)"; kill %1
export ID; mkdir -p /notch/shots; chmod 777 /notch/shots; ln -s /notch/shots /shots
su friend -c 'cd ~/notch && chmod +x dist/Bonk-Club.AppImage && mkdir -p shots
timeout 90 /desk "$PWD/dist/Bonk-Club.AppImage" --ozone-platform=x11 --password-store=basic --seconds=15 --try-hits > app.log 2>&1; code=$?; grep -v dbus-daemon app.log
[ $code = 0 ] && grep -q barH app.log && ! grep -E "PAGE ERROR|Uncaught|go over the top bar" app.log && echo "the file opens" || { echo "FAILED to open: $code"; exit 1; }
timeout 600 /desk node_modules/electron/dist/electron . --no-sandbox --ozone-platform=x11 --shots=shots; code=$?; tail -5 /tmp/screen.log; for f in shots/f-*.png; do cp $f /shots/$ID-${f#shots/}; done; exit $code'
