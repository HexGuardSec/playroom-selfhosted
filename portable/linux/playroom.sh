#!/bin/sh
# Starts Playroom on this computer only.
#   ./playroom.sh                start and open the browser
#   ./playroom.sh --stop         stop it
#   ./playroom.sh --autostart on|off   start with your session (no browser window)
DIR="$(cd "$(dirname "$(readlink -f "$0")")" && pwd)"
NODE="$DIR/runtime/node"
LAUNCHER="$DIR/app/portable/launcher.js"
ENTRY="${XDG_CONFIG_HOME:-$HOME/.config}/autostart/playroom.desktop"

# A crash in the middle of an update leaves the previous version in app.old: put it back
[ ! -d "$DIR/app" ] && [ -d "$DIR/app.old" ] && mv "$DIR/app.old" "$DIR/app"

case "$1" in
  --stop)
    exec "$NODE" "$LAUNCHER" --stop ;;
  --autostart)
    if [ "$2" = "on" ]; then
      mkdir -p "$(dirname "$ENTRY")"
      # Desktop Entry quoting: inside double quotes, \ " $ and backtick get a backslash, and % is doubled
      QUOTED=$(printf '%s' "$DIR" | sed -e 's/[\\"$`]/\\&/g' -e 's/%/%%/g')
      printf '[Desktop Entry]\nType=Application\nName=Playroom\nExec="%s/playroom.sh" --background\nTerminal=false\n' "$QUOTED" > "$ENTRY"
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
