#!/usr/bin/env bash
# Replaces a compose service without downtime: starts a new container next to the
# old one, waits until it is healthy, then stops the old one gracefully.
# Usage: scripts/rollout.sh <service> [docker compose args...]
set -euo pipefail

service=$1
shift
compose=(docker compose "$@")

old=$("${compose[@]}" ps -q "$service")
if [ -z "$old" ]; then
    "${compose[@]}" up -d --no-deps "$service"
    exit 0
fi

count=$(wc -w <<<"$old")
"${compose[@]}" up -d --no-deps --no-recreate --scale "$service=$((count + 1))" "$service"
new=$("${compose[@]}" ps -q "$service" | grep -vxF "$old" || true)
if [ -z "$new" ]; then
    echo "$service: no new container was started" >&2
    exit 1
fi

status=starting
for _ in $(seq 1 90); do
    status=$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$new")
    case $status in
    healthy) break ;;
    unhealthy | exited | dead) break ;;
    esac
    sleep 2
done

if [ "$status" != healthy ]; then
    echo "$service: new container is $status, keeping the old one" >&2
    docker logs --tail 50 "$new" >&2 || true
    docker rm -f "$new" >/dev/null
    exit 1
fi

# Give nginx's DNS cache time to see the new container before the old one goes away.
sleep 6
for id in $old; do
    docker stop --time 30 "$id" >/dev/null
    docker rm "$id" >/dev/null
done
echo "$service: rolled out $(docker inspect -f '{{.Name}}' "$new")"
