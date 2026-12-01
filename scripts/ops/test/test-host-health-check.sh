#!/bin/bash
# Test für host-health-check.sh ohne root und ohne Netz nach außen.
# Aufruf: bash test-host-health-check.sh [pfad/zu/host-health-check.sh]
# Startet einen kleinen HTTP-Server (python3) auf 127.0.0.1, der Health-Antworten liefert und
# Benachrichtigungen sowie Heartbeats mitschreibt. logger und pm2 werden durch Attrappen ersetzt.
set -uo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
CHECK="${1:-$HERE/../host-health-check.sh}"
T="$(mktemp -d)"
trap 'kill "$SRV_PID" 2>/dev/null; rm -rf "$T"' EXIT
fails=0
ok()   { echo "ok    $1"; }
bad()  { echo "FEHLER $1"; fails=$((fails + 1)); }
expect()    { if grep -qF -- "$2" "$3"; then ok "$1"; else bad "$1 (erwartet: $2)"; echo "---- $3:"; cat "$3"; echo "----"; fi; }
expect_no() { if grep -qF -- "$2" "$3"; then bad "$1 (unerwartet: $2)"; echo "---- $3:"; cat "$3"; echo "----"; else ok "$1"; fi; }

PY=""
for c in python3 python; do "$c" -c 'import sys; sys.exit(0 if sys.version_info >= (3, 6) else 1)' 2>/dev/null && { PY="$c"; break; }; done
[ -n "$PY" ] || { echo "python3 fehlt"; exit 2; }

# HTTP-Server: GET /ok, /spa, /err; POST schreibt Pfad, Kopfzeilen und Text nach requests.log
cat > "$T/server.py" <<'EOF'
import http.server, sys, os
LOG, PORTFILE = sys.argv[1], sys.argv[2]
class H(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        body, code = {"/ok": (b'{"status":"ok"}', 200), "/spa": (b"<html>app</html>", 200),
                      "/err": (b"kaputt", 500)}.get(self.path, (b"nicht da", 404))
        self.send_response(code); self.send_header("Content-Length", str(len(body))); self.end_headers()
        self.wfile.write(body)
    def do_POST(self):
        n = int(self.headers.get("Content-Length") or 0)
        data = self.rfile.read(n).decode("utf-8", "replace")
        with open(LOG, "a", encoding="utf-8") as f:
            f.write("POST %s | Title=%s | Priority=%s | Tags=%s | CT=%s\n%s\n" % (
                self.path, self.headers.get("Title"), self.headers.get("Priority"),
                self.headers.get("Tags"), self.headers.get("Content-Type"), data))
        self.send_response(200); self.send_header("Content-Length", "0"); self.end_headers()
s = http.server.HTTPServer(("127.0.0.1", 0), H)
open(PORTFILE, "w").write(str(s.server_address[1]))
s.serve_forever()
EOF
"$PY" "$T/server.py" "$T/requests.log" "$T/port" & SRV_PID=$!
for _ in $(seq 50); do [ -s "$T/port" ] && break; sleep 0.1; done
P="$(cat "$T/port")"; B="http://127.0.0.1:$P"
touch "$T/requests.log"

# Attrappen: logger schreibt in eine Datei, pm2 liefert keine Prozesse
mkdir -p "$T/bin"
printf '#!/bin/sh\nshift 2 2>/dev/null; echo "$*" >> "%s/journal.log"\n' "$T" > "$T/bin/logger"
printf '#!/bin/sh\necho "[]"\n' > "$T/bin/pm2"
printf '#!/bin/sh\necho "Filesystem 1024-blocks Used Available Capacity Mounted"\necho "/dev/x 100000000 10000000 90000000 10%% /"\n' > "$T/bin/df"
command -v node >/dev/null || printf '#!/bin/sh\ncat >/dev/null\n' > "$T/bin/node"
chmod +x "$T/bin/"*
export PATH="$T/bin:$PATH" STATE_DIR_HEALTH="$T/state" VEIT_HEALTH_CONF="$T/health.env"

conf() {  # $1 = HEALTH_URLS, $2 = EXTERNAL_CHECKS, $3 = ALERT_KIND, $4 = Webhook-Pfad
  cat > "$T/health.env" <<EOF
HOST_LABEL=testhost
DISK_PATHS=/
DISK_WARN_PCT=101
DISK_MIN_FREE_MB=0
HEALTH_URLS="$1"
EXTERNAL_CHECKS="$2"
EXTERNAL_FAIL_AFTER=2
HTTP_TIMEOUT=3
ALERT_KIND=${3:-auto}
ALERT_WEBHOOK_URL="$B${4:-/ntfy/topic}"
HEARTBEAT_URL="$B/hb/uuid"
EOF
}
run() { : > "$T/requests.log"; : > "$T/journal.log"; bash "$CHECK"; sleep 0.2; }

echo "== Lauf 1: nicht erreichbar, falscher Inhalt, HTTP 500, gute URL, externe Prüfung (1. Fehlversuch)"
conf "http://127.0.0.1:1/health $B/spa|status $B/err $B/ok|status" "$B/err"
run
expect    "nicht erreichbare URL meldet HTTP 000"         "nicht erreichbar (HTTP 000"  "$T/journal.log"
expect_no "kein doppeltes 000000"                         "000000"                      "$T/journal.log"
expect    "SPA ohne Suchtext wird erkannt"                "ohne „status“"               "$T/journal.log"
expect    "HTTP 500 wird gemeldet"                        "antwortet mit HTTP 500"      "$T/journal.log"
expect_no "gute URL mit Suchtext bleibt still"            "$B/ok"                       "$T/journal.log"
expect_no "externe Prüfung meldet nicht beim 1. Fehler"   "Extern $B/err"               "$T/journal.log"
expect    "ntfy: Benachrichtigung kommt an"               "POST /ntfy/topic"            "$T/requests.log"
expect    "ntfy: Titel ASCII, Priorität hoch, Tag"        "Title=testhost | Priority=4 | Tags=warning" "$T/requests.log"
expect    "Heartbeat kommt an"                            "POST /hb/uuid |"             "$T/requests.log"
expect    "Heartbeat enthält Zusammenfassung"             "testhost: 3 offene Probleme" "$T/requests.log"

echo "== Lauf 2: externe Prüfung (2. Fehlversuch), bekannte Probleme nicht erneut melden"
run
expect    "externe Prüfung meldet beim 2. Fehler"         "Extern $B/err antwortet mit HTTP 500" "$T/journal.log"
expect_no "bekanntes Problem nicht wiederholt"            "HTTP 000"                    "$T/journal.log"

echo "== Lauf 3: alles gut, Entwarnung als JSON-Webhook"
conf "$B/ok|status" "$B/ok" json /hook
run
expect    "Entwarnung im Journal"                         "wieder in Ordnung: Health http://127.0.0.1:1/health" "$T/journal.log"
expect_no "Entwarnung ohne doppeltes Schema"              "http:http://"                "$T/journal.log"
expect    "Entwarnung für externe Prüfung"                "wieder in Ordnung: Extern $B/err" "$T/journal.log"
expect    "JSON-Webhook mit Stufe ok"                     '"level":"ok"'                "$T/requests.log"
grep '^{' "$T/requests.log" | head -1 | "$PY" -c 'import json,sys; json.loads(sys.stdin.readline())' \
  && ok "JSON-Webhook ist gültiges JSON" || bad "JSON-Webhook ist kein gültiges JSON"
expect    "Heartbeat ohne Probleme"                       "testhost: 0 offene Probleme" "$T/requests.log"

echo "== Lauf 4: HEARTBEAT_FAIL_ON_PROBLEM=1 pingt /fail"
conf "$B/err" "" ntfy
echo "HEARTBEAT_FAIL_ON_PROBLEM=1" >> "$T/health.env"
run
expect    "Heartbeat an /fail"                            "POST /hb/uuid/fail"          "$T/requests.log"

echo "== Lauf 5: USV auf Akku (upsc-Attrappe), danach wieder Netz"
printf '#!/bin/sh\ncase "$2" in ups.status) cat "%s/ups.status" ;; battery.charge) echo 87 ;; esac\n' "$T" > "$T/bin/upsc"
chmod +x "$T/bin/upsc"; echo "OB DISCHRG" > "$T/ups.status"
conf "" "" ntfy; echo 'UPS_NAME=usv@localhost' >> "$T/health.env"
run
expect    "USV auf Akku wird gemeldet"                    "Stromausfall: USV läuft auf Akku (Ladung 87 %)" "$T/journal.log"
echo "OL CHRG" > "$T/ups.status"
run
expect    "USV wieder am Netz: Entwarnung"                "wieder in Ordnung: Strom wieder da, USV am Netz" "$T/journal.log"
rm -f "$T/bin/upsc"

echo "== --notify (wie von der USV)"
conf "" "" ntfy
: > "$T/requests.log"; bash "$CHECK" --notify "USV testhost" "Stromausfall, Akku 97 %" dringend; sleep 0.2
expect    "--notify sendet dringend"                      "Title=USV testhost | Priority=5 | Tags=rotating_light" "$T/requests.log"
expect    "--notify Text mit Umlauten"                    "Stromausfall, Akku 97 %"     "$T/requests.log"

echo
[ "$fails" -eq 0 ] && echo "ALLE TESTS BESTANDEN" || echo "$fails TEST(S) FEHLGESCHLAGEN"
exit "$fails"
