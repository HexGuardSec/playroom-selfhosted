# Playroom portable

Your video game collection on your own computer. No server, no NAS, no Docker.
Your data and API keys stay on this computer: Nillume hosts nothing and receives nothing.

## Start
1. Unzip the whole folder somewhere you will keep it.
2. **Windows**: double-click `Playroom.exe`. **Mac**: open `Playroom.app` (see below the first time). **Linux**: run `./playroom.sh`.
3. Your browser opens. Choose a user name and a password (the setup code is already filled in).
4. Add your API keys; each field links to the explanation.

Run it again to reopen Playroom. To stop it: the icon near the clock ("Quit Playroom"), `./playroom.sh --stop` on Linux, or `Stop Playroom.command` on Mac.

## Windows warning
Playroom has no paid signing certificate, so Windows may say it protected your PC.
Check that you downloaded the archive from the official GitHub releases page, then choose *More info* and *Run anyway*.

## Mac: the first time
Take the archive that matches your Mac: `macos-arm64` for Apple Silicon (M1 and later), `macos-x64` for an Intel Mac (Apple menu > About This Mac tells which).
Playroom has no paid Apple signing, so macOS blocks the first opening ("cannot be opened" or "unidentified developer").
Check that you downloaded the archive from the official GitHub releases page, then:
1. Control-click (or right-click) `Playroom.app` and choose *Open*, then *Open* again.
2. If there is no *Open* button: *System Settings > Privacy & Security*, scroll down, *Open Anyway*.
You only do this once. You can move `Playroom.app` to Applications; Playroom has no update button on Mac yet: to update, replace `Playroom.app` with the new one.

## Your data
- Mac: `~/Library/Application Support/Playroom`
- Windows: `%LOCALAPPDATA%\Playroom`
- Linux: `~/.local/share/playroom`

It is outside the program folder: replacing the program folder keeps your collection.
To back it up, use *Settings*, or copy that folder. It contains your API keys: keep it private.

## Update
Stop Playroom, delete the old program folder, unzip the new one.

## Start with the computer
Off by default. If you turn it on, Windows gets one entry named `Playroom` in your user startup list (registry `Run` key), Linux a file in `~/.config/autostart`.

## Uninstall
Mac: quit Playroom with `Stop Playroom.command`, delete `Playroom.app`, and the data folder above if you want to erase your collection.

1. Turn off "Start with Windows" in the icon menu (Linux: `./playroom.sh --autostart off`), then quit Playroom.
2. Delete the program folder.
3. To erase your collection and keys too, delete the data folder above.

## Problem?
Read `playroom.log` in the data folder. Remove keys and codes before sharing it.
