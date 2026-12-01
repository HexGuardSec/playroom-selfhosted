#!/bin/sh
# Starts Playroom on this computer only. "./playroom.sh --stop" stops it.
DIR="$(cd "$(dirname "$(readlink -f "$0")")" && pwd)"
if [ "$1" = "--stop" ]; then
  exec "$DIR/runtime/node" "$DIR/app/portable/launcher.js" --stop
fi
nohup "$DIR/runtime/node" "$DIR/app/portable/launcher.js" >/dev/null 2>&1 &
