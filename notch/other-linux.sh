#!/bin/bash
# Runs inside a throwaway Fedora or Arch: the all-Linux file, then the whole self-test, each on an invisible GNOME desktop.
set -e
if command -v dnf; then dnf -qy install gnome-shell xorg-x11-server-Xwayland xwininfo dbus-daemon python3-gobject gtk3 nss alsa-lib mesa-dri-drivers fuse3 util-linux
else pacman -Syu --noconfirm --needed gnome-shell xorg-xwayland xorg-xwininfo dbus python-gobject gtk3 nss alsa-lib mesa fuse3 >/dev/null; fi
useradd -m friend; cp -r /notch /home/friend/notch; chown -R friend /home/friend; . /etc/os-release
su friend -c 'cd ~/notch && chmod +x dist/Bonk-Club.AppImage && mkdir -p shots
timeout 90 ./desk.sh "$PWD/dist/Bonk-Club.AppImage" --password-store=basic --seconds=15 --try-hits > app.log 2>&1; code=$?; cat app.log
[ $code = 0 ] && grep -q barH app.log && ! grep -E "PAGE ERROR|Uncaught|go over the top bar" app.log && echo "the file opens on '"$ID"'"' || { echo "FAILED to open"; exit 1; }
su friend -c 'cd ~/notch && timeout 600 ./desk.sh node_modules/electron/dist/electron . --ozone-platform=x11 --shots=shots'
