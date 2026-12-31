#!/data/data/com.termux/files/usr/bin/bash
# Cobalt Head Unit 2.2.1: one-time phone setup. Run it again any time to update.
# Paste in Termux:   bash <(curl -fsSL https://gregcarlson-dev.github.io/cobalt/setup.sh)
set -u
BASE="${COBALT_BASE:-https://gregcarlson-dev.github.io/cobalt/app}"
D="$HOME/cobalt"
say(){ printf '\n\033[1;34m%s\033[0m\n' "$1"; }
ok(){ printf '\033[1;32m  ✓ %s\033[0m\n' "$1"; }
note(){ printf '\033[1;33m  ! %s\033[0m\n' "$1"; }
fail(){ printf '\n\033[1;31m  ✗ %s\033[0m\n' "$1"; exit 1; }

say "1/4  Installing what the head unit needs (a few minutes the first time)"
if [ -z "${COBALT_SKIP_PKG:-}" ]; then
  yes | pkg update >/dev/null 2>&1
  pkg install -y python android-tools aapt termux-api curl >/dev/null 2>&1 || fail "The install didn't finish. Check the internet connection and run the line again."
fi
ok "Tools installed"

say "2/4  Downloading the head unit"
N="$D/new"; rm -rf "$N"; mkdir -p "$N"
curl -fsSL "$BASE/files.txt" -o "$N/files.txt" || fail "Download failed. Check the internet connection and run the line again."
while read -r f; do
  [ -z "$f" ] && continue
  mkdir -p "$N/$(dirname "$f")"; curl -fsSL "$BASE/$f" -o "$N/$f" || fail "Download failed: $f"
done < "$N/files.txt"
# Swap in the new version only after every file arrived.
rm -rf "$D/old"; [ -d "$D/www" ] && mkdir -p "$D/old" && mv "$D/www" "$D/helper.py" "$D/old/" 2>/dev/null
mv "$N/www" "$N/helper.py" "$D/" || fail "Couldn't install the files."; rm -rf "$N"
ok "Files installed"

cat > "$D/start.sh" <<'S'
#!/data/data/com.termux/files/usr/bin/bash
termux-wake-lock 2>/dev/null
pgrep -f "cobalt/run.sh" >/dev/null || nohup bash "$HOME/cobalt/run.sh" >/dev/null 2>&1 &
sleep 1; termux-open-url "http://127.0.0.1:8080/" 2>/dev/null
S
cat > "$D/run.sh" <<'R'
#!/data/data/com.termux/files/usr/bin/bash
# Keeps the helper running: if it ever stops, start it again.
while true; do tail -c 50000 "$HOME/cobalt/helper.log" > "$HOME/cobalt/helper.tmp" 2>/dev/null; mv "$HOME/cobalt/helper.tmp" "$HOME/cobalt/helper.log" 2>/dev/null; python "$HOME/cobalt/helper.py" >>"$HOME/cobalt/helper.log" 2>&1; sleep 3; done
R
# With the free Termux:Boot app installed, the head unit also starts by itself when the phone turns on.
mkdir -p "$HOME/.termux/boot"; printf '#!/data/data/com.termux/files/usr/bin/bash\nsleep 15; exec "$HOME/cobalt/start.sh"\n' > "$HOME/.termux/boot/cobalt.sh"
cat > "$D/pair.sh" <<'P'
#!/data/data/com.termux/files/usr/bin/bash
echo; echo "This lets the Apps and Music screens control this phone. Nothing leaves the phone."
echo "On the phone: Settings > Developer options > Wireless debugging (turn ON)."
echo "Tap 'Pair device with pairing code' and keep that box open (split screen helps)."
read -rp "Pairing port (the number after the colon): " PP </dev/tty
read -rp "Pairing code (6 digits): " PC </dev/tty
adb pair "127.0.0.1:$PP" "$PC" || { echo "Pairing failed. Try again."; exit 1; }
echo "Now look at the main Wireless debugging screen, under 'IP address & Port'."
read -rp "Port (the number after the colon): " CP </dev/tty
adb connect "127.0.0.1:$CP" | grep -q connected || { echo "Connect failed. Check the port."; exit 1; }
echo "Paired."
P
chmod +x "$D/start.sh" "$D/run.sh" "$D/pair.sh" "$HOME/.termux/boot/cobalt.sh"; touch "$HOME/.bashrc"
grep -q "cobalt/start.sh" "$HOME/.bashrc" || echo '[ -x ~/cobalt/start.sh ] && ~/cobalt/start.sh' >> "$HOME/.bashrc"
pkill -f "cobalt/run.sh" 2>/dev/null; pkill -f "cobalt/helper.py" 2>/dev/null; pkill -f "http.server 8080" 2>/dev/null; sleep 1

say "3/4  App and music control (optional)"
if adb devices 2>/dev/null | grep -q "device$"; then ok "Already paired"
else
  echo "  No Developer options? Settings > About phone > Software information, tap 'Build number' 7 times."
  read -rp "  Pair now? You can skip and do it later. [y/N] " A </dev/tty || A=n
  case "$A" in [Yy]*) bash "$D/pair.sh" || note "Skipped. Run this later:  bash ~/cobalt/pair.sh";; *) note "Skipped. Run this later:  bash ~/cobalt/pair.sh";; esac
fi

say "4/4  Starting"
"$D/start.sh"; sleep 2
curl -fs -H "X-Head-Unit: 1" http://127.0.0.1:8080/api/health >/dev/null && ok "Head unit is running" || fail "It didn't start. Details are in ~/cobalt/helper.log"
printf '\n\033[1;32mAll set.\033[0m The head unit opened in Chrome. Next time, just open Termux.\n'
