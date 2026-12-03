# Playroom portable

Your video game collection on your own computer. No server, no NAS, no Docker.
Your data and API keys stay on this computer: Nillume hosts nothing and receives nothing.

## Start
1. Unzip the whole folder somewhere you will keep it.
2. **Windows**: double-click `Playroom.exe`. **Linux**: run `./playroom.sh`.
3. Your browser opens. Choose a user name and a password (the setup code is already filled in).
4. Add your API keys; each field links to the explanation.

Run it again to reopen Playroom. To stop it: the icon near the clock ("Quit Playroom") or `./playroom.sh --stop`.

## Windows warning
Playroom has no paid signing certificate, so Windows may say it protected your PC.
Check that you downloaded the archive from the official GitHub releases page, then choose *More info* and *Run anyway*.

## Your data
- Windows: `%LOCALAPPDATA%\Playroom`
- Linux: `~/.local/share/playroom`

It is outside the program folder: replacing the program folder keeps your collection.
To back it up, use *Settings*, or copy that folder. It contains your API keys: keep it private.

## Update
Stop Playroom, delete the old program folder, unzip the new one.

## Start with the computer
Off by default. If you turn it on, Windows gets one entry named `Playroom` in your user startup list (registry `Run` key), Linux a file in `~/.config/autostart`.

## Uninstall
1. Turn off "Start with Windows" in the icon menu (Linux: `./playroom.sh --autostart off`), then quit Playroom.
2. Delete the program folder.
3. To erase your collection and keys too, delete the data folder above.

## Problem?
Read `playroom.log` in the data folder. Remove keys and codes before sharing it.
