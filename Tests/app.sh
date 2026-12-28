#!/usr/bin/env bash
# Runs a throwaway copy of NurseO with its own database, for the test agent. See README.md.
#   ./app.sh up         start it with fresh test data
#   ./app.sh sync       copy your latest code changes into it
#   ./app.sh sql "..."  run SQL on its database
#   ./app.sh log        show the last lines of the server log
#   ./app.sh down       stop it and delete its data
set -euo pipefail

TESTS="$(cd "$(dirname "$0")" && pwd)"
SRC="$TESTS/../NurseO"
# The app runs from a copy, so your folder, .env and any "npm run dev" you have open are left alone
WORK="${NURSEO_TEST_DIR:-$HOME/.cache/nurseo-e2e}"
APP="$WORK/app"
PORT=3998
DB_PORT=33998
DB=nurseo-test-db
BROWSER=nurseo-test-browser
PW=1.56.1

# Set here so nothing in your shell or in a .env can point the tests at a real database
export DATABASE_URL="mysql://root:test@127.0.0.1:$DB_PORT/NurseO"
export NEXTAUTH_SECRET=test NEXTAUTH_URL="http://localhost:$PORT/nurseo/api/auth"
export Google_CLIENT_ID=test Google_CLIENT_SECRET=test TEST_ENV=true Demo_Mode=false
export NEXT_PUBLIC_domain="http://localhost:$PORT" NEXT_PUBLIC_basePath=nurseo NEXT_TELEMETRY_DISABLED=1
URL="http://localhost:$PORT/nurseo/"

say() { echo "[app] $*"; }
sql() { docker exec -i "$DB" mariadb -h127.0.0.1 -uroot -ptest NurseO "$@"; }
app_running() { [ -f "$WORK/app.pid" ] && kill -0 "$(cat "$WORK/app.pid")" 2>/dev/null; }
need_app() { app_running || { say "not running, start it with ./app.sh up"; exit 2; }; }
sync_code() { mkdir -p "$APP"; node "$TESTS/support/sync.mjs" "$SRC" "$APP"; }

install_packages() {
    local want have
    want="$(cat "$SRC/package.json" "$SRC/package-lock.json" "$SRC/prisma/schema.prisma" | cksum)"
    have="$(cat "$WORK/packages.sum" 2>/dev/null || true)"
    if [ "$want" != "$have" ] || [ ! -d "$APP/node_modules" ]; then
        rm -rf "$APP/node_modules" "$APP/.next" "$WORK/packages.sum"
        if [ -d "$SRC/node_modules" ]; then
            say "copying node_modules (first run or packages changed)"
            cp -R "$SRC/node_modules" "$APP/node_modules"
        else
            say "installing packages (first run or packages changed)"
            (cd "$APP" && npm install --no-audit --no-fund --ignore-scripts)
        fi
        (cd "$APP" && npx prisma generate >/dev/null)
        echo "$want" > "$WORK/packages.sum"
    fi
}

start_browser() {
    say "starting browser"
    mkdir -p "$WORK/browser" "$TESTS/reports"
    rm -f "$WORK/browser/browser.mjs" # may belong to another user, which would block the copy
    cp "$TESTS/support/browser.mjs" "$WORK/browser/"
    [ -d "$WORK/browser/node_modules/playwright" ] || (cd "$WORK/browser" && npm install --prefix . --no-audit --no-fund "playwright@$PW" >/dev/null)
    # With normal (not rootless) Docker this keeps the screenshots owned by you
    local user=()
    docker info -f '{{.SecurityOptions}}' | grep -q rootless || user=(--user "$(id -u):$(id -g)")
    docker run -d --name "$BROWSER" --network host --ipc=host ${user[@]+"${user[@]}"} -e HOME=/tmp -e APP_URL="$URL" \
        -e SHOTS_ON_HOST="$TESTS/reports/screenshots" -v "$WORK/browser:/browser" -v "$TESTS/reports:/reports" -w /browser \
        "mcr.microsoft.com/playwright:v$PW-noble" node browser.mjs >/dev/null
    for _ in $(seq 30); do curl -s -o /dev/null http://127.0.0.1:3997 && return; sleep 1; done
    say "the browser did not start:"; docker logs "$BROWSER" | tail; exit 2
}

stop_all() {
    if app_running; then
        local pid; pid="$(cat "$WORK/app.pid")"
        kill "$pid" 2>/dev/null || true
        for _ in $(seq 10); do kill -0 "$pid" 2>/dev/null || break; sleep 1; done
    fi
    rm -f "$WORK/app.pid"
    docker rm -f "$DB" "$BROWSER" >/dev/null 2>&1 || true
}

up() {
    docker info >/dev/null 2>&1 || { say "Docker is not running"; exit 2; }
    if app_running; then say "already running at ${URL}nurseo_admin since $(date -r "$WORK/app.pid" "+%H:%M") (./app.sh down first for fresh data)"; exit 0; fi
    if (exec 3<>"/dev/tcp/127.0.0.1/$PORT") 2>/dev/null; then say "port $PORT is used by another program"; exit 2; fi
    trap 'stop_all; say "NOT RUNNING, the start failed. See the error above"' EXIT
    stop_all
    sync_code
    install_packages

    say "starting database"
    docker run -d --name "$DB" -e MARIADB_ROOT_PASSWORD=test -e MARIADB_DATABASE=NurseO \
        --tmpfs /var/lib/mysql -p "127.0.0.1:$DB_PORT:3306" mariadb:lts >/dev/null
    for _ in $(seq 60); do sql -e "select 1" >/dev/null 2>&1 && break; sleep 1; done
    (cd "$APP" && npx prisma db push --skip-generate >"$WORK/prisma.log" 2>&1) || { cat "$WORK/prisma.log"; exit 2; }
    sql < "$SRC/prisma/medSeeds.sql"
    sql < "$SRC/prisma/reportsSeed.sql"
    sql < "$TESTS/seed.sql"

    say "starting app"
    (cd "$APP" && exec nohup node node_modules/next/dist/bin/next dev -p "$PORT" -H 127.0.0.1) >"$WORK/app.log" 2>&1 </dev/null &
    echo $! > "$WORK/app.pid"
    local ready=
    for _ in $(seq 90); do
        app_running || break
        curl -sf -m 60 -o /dev/null "${URL}nurseo_admin" && { ready=1; break; }
        sleep 1
    done
    [ -n "$ready" ] || { say "the app did not start:"; tail -30 "$WORK/app.log"; exit 2; }
    start_browser
    trap - EXIT
    say "ready at ${URL}nurseo_admin"
}

case "${1:-}" in
    up) up ;;
    sync) need_app; sync_code; say "synced"
        [ "$(cat "$SRC/package.json" "$SRC/package-lock.json" "$SRC/prisma/schema.prisma" | cksum)" = "$(cat "$WORK/packages.sum")" ] \
            || say "packages or the database schema changed: run ./app.sh down and ./app.sh up" ;;
    sql) need_app; sql -t -e "$2" ;;
    log) tail -"${2:-40}" "$WORK/app.log" ;;
    down) stop_all; say "stopped" ;;
    *) sed -n '2,8p' "$0"; exit 1 ;;
esac
