#!/usr/bin/env bash
set -euo pipefail

chrome_path="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
test_file="$(cd "$(dirname "$0")" && pwd)/ui-browser.test.html"
profile_dir="$(mktemp -d)"
trap 'rm -rf "$profile_dir"' EXIT
dom_output="$profile_dir/result.html"
chrome_log="$profile_dir/chrome.log"

if [[ ! -x "$chrome_path" ]]; then
  echo "Google Chrome no está instalado en la ruta esperada." >&2
  exit 1
fi

if ! "$chrome_path" \
  --headless \
  --disable-gpu \
  --no-first-run \
  --allow-file-access-from-files \
  --user-data-dir="$profile_dir" \
  --virtual-time-budget=7000 \
  --dump-dom \
  "file://$test_file" >"$dom_output" 2>"$chrome_log"; then
  cat "$chrome_log" >&2
  exit 1
fi

result="$(<"$dom_output")"

if [[ "$result" != *'data-status="passed"'* ]]; then
  echo "$result" | sed -n '/<pre id="result">/,/<\/pre>/p' >&2
  exit 1
fi

echo "PASS: agregar nombres → sortear → abrir invitación → revelar → ocultar"
