#!/usr/bin/env bash
set -euo pipefail
tmp=$(mktemp -d)
pid=''
trap 'if [[ -n "$pid" ]]; then kill "$pid" 2>/dev/null || true; wait "$pid" 2>/dev/null || true; fi; rm -rf "$tmp"' EXIT
mkdir "$tmp/db"
# Local signature exercises the real engine deterministically, not its public malware corpus.
hex=$(printf '%s' 'SBACADEMY-CI-TEST-SIGNATURE-ONLY' | od -An -v -tx1 | tr -d ' \n')
printf 'SB.Academy.CI.Test:0:*:%s\n' "$hex" > "$tmp/db/test.ndb"
cat > "$tmp/clamd.conf" <<EOF
DatabaseDirectory $tmp/db
LocalSocket $tmp/clamd.sock
Foreground yes
MaxThreads 2
MaxScanSize 20M
MaxFileSize 2M
EOF
clamd --config-file="$tmp/clamd.conf" > "$tmp/daemon.log" 2>&1 &
pid=$!
for i in $(seq 1 100); do
 if [[ -S "$tmp/clamd.sock" ]]; then break; fi
 if ! kill -0 "$pid" 2>/dev/null; then cat "$tmp/daemon.log"; exit 1; fi
 sleep 0.1
done
[[ -S "$tmp/clamd.sock" ]] || { cat "$tmp/daemon.log"; exit 1; }
EXAM_CLAMD_CONFIG="$tmp/clamd.conf" python -m unittest discover -s services/exam-scanner -p 'test_clam_integration.py' -v
