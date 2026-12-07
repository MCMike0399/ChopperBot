#!/bin/sh
# Retry an existing MinIO deployment after a Docker boot-time port bind failure.
# Do not recreate the container or network, change port exposure, or touch data.
set -eu

container=$1
network=$2
health_url=$3

healthy() {
   curl --noproxy '*' --fail --silent --max-time 2 --output /dev/null "$health_url"
}

healthy && exit 0

mode=$(docker inspect --type container --format '{{.HostConfig.NetworkMode}}' "$container")
if [ "$mode" != "$network" ]; then
   echo "MinIO recovery: $container is not configured for $network" >&2
   exit 1
fi

# The console is published on a specific IPv4 address rather than all interfaces.
# Do not repeat the boot-time bind attempt before that address is present.
console_ip=$(docker inspect --type container --format '{{range index .HostConfig.PortBindings "9001/tcp"}}{{println .HostIp}}{{end}}' "$container")
if [ -z "$console_ip" ] || ! ip -4 -o address show | awk -v want="$console_ip" '
   { split($4, addr, "/"); if (addr[1] == want) found = 1 }
   END { exit !found }
'; then
   echo "MinIO recovery: waiting for the configured console address" >&2
   exit 1
fi

state=$(docker inspect --type container --format '{{.State.Status}}' "$container")
case "$state" in
   exited|created) docker start "$container" ;;
   running) ;;
   *) echo "MinIO recovery: waiting for $container (state $state)" >&2; exit 1 ;;
esac

# After the boot-time bind error, Docker may start MinIO without its original
# endpoint. Reattaching the existing bridge reinstates the configured ports.
networks=$(docker inspect --type container --format '{{range $name, $net := .NetworkSettings.Networks}}{{if $net.EndpointID}}{{println $name}}{{end}}{{end}}' "$container")
if ! printf '%s\n' "$networks" | grep -Fxq -- "$network"; then
   docker network connect --alias "$container" "$network" "$container"
fi

if ! healthy; then
   echo "MinIO recovery: waiting for the local health endpoint" >&2
   exit 1
fi
