#!/usr/bin/env bash
# Remote control for the test browser. Run ./app.sh up first, and ./browser.sh help for the commands.
set -euo pipefail
args=()
for a in "$@"; do args+=(--data-urlencode "a=$a"); done
[ ${#args[@]} -gt 0 ] || args=(--data-urlencode "a=help")
curl -s --fail-with-body -m 90 "${args[@]}" http://127.0.0.1:3997 && exit
[ $? = 22 ] || echo "no answer from the browser, is it running? (./app.sh up)" >&2 # 22: the command itself failed and said why
exit 1
