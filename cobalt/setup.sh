#!/data/data/com.termux/files/usr/bin/bash
# Cobalt head unit: one-time Termux setup (v0.1, first-run test build).
# Paste in Termux:   bash <(curl -fsSL https://gregcarlson-dev.github.io/cobalt/setup.sh)
set -u
BASE="https://gregcarlson-dev.github.io/cobalt/app"
say(){ printf '\n\033[1;36m==> %s\033[0m\n' "$1"; }
ok(){ printf '\033[1;32m  ✓ %s\033[0m\n' "$1"; }
fail(){ printf '\n\033[1;31m  ✗ %s\033[0m\n  Send a screenshot of this to Claude.\n' "$1"; exit 1; }

say "1/5  Installing what the head unit needs (a few minutes)"
yes | pkg update >/dev/null 2>&1
pkg install -y python android-tools aapt termux-api curl >/dev/null 2>&1 || fail "Package install failed. Check the phone's internet and run the line again."
ok "Packages installed"

say "2/5  Downloading the head unit"
mkdir -p ~/cobalt/www
for f in helper.py www/index.html www/apps.html; do curl -fsSL "$BASE/$f" -o ~/cobalt/$f || fail "Download failed: $f"; done
ok "Files downloaded"

say "3/5  Writing the start and pairing scripts"
cat > ~/cobalt/start.sh <<'S'
#!/data/data/com.termux/files/usr/bin/bash
termux-wake-lock 2>/dev/null
pgrep -f "cobalt/helper.py" >/dev/null || nohup python ~/cobalt/helper.py >/dev/null 2>&1 &
pgrep -f "http.server 8080" >/dev/null || nohup python -m http.server 8080 --bind 127.0.0.1 -d ~/cobalt/www >/dev/null 2>&1 &
sleep 1; termux-open-url "http://127.0.0.1:8080/" 2>/dev/null
S
cat > ~/cobalt/pair.sh <<'P'
#!/data/data/com.termux/files/usr/bin/bash
echo
echo "On the phone: Settings > Developer options > Wireless debugging (turn ON)"
echo "Tap 'Pair device with pairing code'. Keep that box open (use split screen if needed)."
read -rp "Pairing port (the number after the colon): " PP </dev/tty
read -rp "Pairing code (6 digits): " PC </dev/tty
adb pair "127.0.0.1:$PP" "$PC" || { echo "Pairing failed. Try again."; exit 1; }
echo "Now look at the main Wireless debugging screen: 'IP address & Port'."
read -rp "Port (the number after the colon): " CP </dev/tty
adb connect "127.0.0.1:$CP" | grep -q connected || { echo "Connect failed. Check the port."; exit 1; }
echo "Paired. The Apps tab can now list and open your apps."
P
chmod +x ~/cobalt/start.sh ~/cobalt/pair.sh
grep -q "cobalt/start.sh" ~/.bashrc 2>/dev/null || echo '[ -x ~/cobalt/start.sh ] && ~/cobalt/start.sh' >> ~/.bashrc
ok "Head unit starts automatically whenever Termux opens"

say "4/5  Pairing for the Apps tab (one time)"
echo "  If you don't see Developer options: Settings > About phone > Software information,"
echo "  then tap 'Build number' 7 times."
bash ~/cobalt/pair.sh || fail "Pairing didn't finish. Run:  bash ~/cobalt/pair.sh"

say "5/5  Starting and checking"
~/cobalt/start.sh; sleep 3
curl -fs http://127.0.0.1:8080/ >/dev/null && ok "Screen server running" || fail "Screen server didn't start"
H=$(curl -fs http://127.0.0.1:8081/health) && ok "App helper running" || fail "App helper didn't start"
echo "$H" | grep -q '"adb": true' && ok "Wireless debugging connected" || fail "Wireless debugging not connected. Run: bash ~/cobalt/pair.sh"
N=$(curl -fs http://127.0.0.1:8081/apps | grep -o '"pkg"' | wc -l); [ "$N" -gt 0 ] && ok "Found $N apps" || fail "Couldn't read the app list"
printf '\n\033[1;32mAll set.\033[0m The head unit opened in Chrome. Next time, just open Termux.\n'
