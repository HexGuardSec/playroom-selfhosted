#!/bin/sh
# Stops Playroom (double-click this file; it looks next to itself, then in Applications).
for APP in "$(cd "$(dirname "$0")" && pwd)/Playroom.app" "/Applications/Playroom.app" "$HOME/Applications/Playroom.app"; do
  RES="$APP/Contents/Resources"
  if [ -x "$RES/runtime/node" ]; then
    "$RES/runtime/node" "$RES/app/portable/launcher.js" --stop
    exit $?
  fi
done
echo "Playroom.app not found next to this file or in Applications."
exit 1
