#!/usr/bin/env bash
# Replaces a compose service without downtime: starts a new container next to the old one,
# waits until it is healthy, points the nginx upstream at it and reloads nginx, then stops
# the old one gracefully. nginx is the running container labelled `edge`.
# Usage: scripts/rollout.sh <service> <upstream> <port> [docker compose args...]
set -euo pipefail

service=$1
upstream=$2
port=$3
shift 3
compose=(docker compose "$@")
edge=$(docker ps -q --filter label=edge | head -n1)

point() {
    if [ -z "$edge" ]; then
        echo "$service: no nginx container labelled edge, not switching" >&2
        return
    fi
    echo "server $1 resolve;" | docker exec -i "$edge" sh -c \
        "cat > /etc/nginx/upstreams/$upstream.conf && nginx -t -q && nginx -s reload"
}

old=$("${compose[@]}" ps -q "$service")
count=$(wc -w <<<"$old")
"${compose[@]}" up -d --no-deps --no-recreate --scale "$service=$((count + 1))" "$service"
new=$("${compose[@]}" ps -q "$service" | grep -vxF "${old:-none}" || true)
if [ -z "$new" ]; then
    echo "$service: no new container was started" >&2
    exit 1
fi

status=starting
for _ in $(seq 1 90); do
    status=$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$new")
    case $status in
    healthy | unhealthy | exited | dead) break ;;
    esac
    sleep 2
done
if [ "$status" != healthy ]; then
    echo "$service: new container is $status, keeping the old one" >&2
    docker logs --tail 50 "$new" >&2 || true
    docker rm -f "$new" >/dev/null
    exit 1
fi

name=$(docker inspect -f '{{.Name}}' "$new")
point "${name#/}:$port"
for id in $old; do
    docker stop --time 30 "$id" >/dev/null
    docker rm "$id" >/dev/null
done
# Back to the service name, which now resolves only to the new container.
point "$service:$port"
echo "$service: rolled out ${name#/}"
