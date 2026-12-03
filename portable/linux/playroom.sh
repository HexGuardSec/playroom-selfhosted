#!/bin/sh
# Starts Playroom on this computer only.
#   ./playroom.sh                start and open the browser
#   ./playroom.sh --stop         stop it
#   ./playroom.sh --autostart on|off   start with your session (no browser window)
DIR="$(cd "$(dirname "$(readlink -f "$0")")" && pwd)"
NODE="$DIR/runtime/node"
LAUNCHER="$DIR/app/portable/launcher.js"
ENTRY="${XDG_CONFIG_HOME:-$HOME/.config}/autostart/playroom.desktop"

case "$1" in
  --stop)
    exec "$NODE" "$LAUNCHER" --stop ;;
  --autostart)
    if [ "$2" = "on" ]; then
      mkdir -p "$(dirname "$ENTRY")"
      printf '[Desktop Entry]\nType=Application\nName=Playroom\nExec="%s/playroom.sh" --background\nTerminal=false\n' "$DIR" > "$ENTRY"
      echo "Playroom will start with your session"
    else
      rm -f "$ENTRY"
      echo "Playroom will not start with your session"
    fi ;;
  --background)
    nohup "$NODE" "$LAUNCHER" --background >/dev/null 2>&1 & ;;
  *)
    nohup "$NODE" "$LAUNCHER" >/dev/null 2>&1 & ;;
esac
