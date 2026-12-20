# Changelog

All notable changes to Playroom are listed here. Versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [2.2.4] - 2026-12-20

### Changed
- **Polls** are shown in French if your interface is in French, in English otherwise. Your language code is sent with the request for the list, only while polls are on

### Fixed
- **Outgoing connections** on servers without IPv6 or with a slow route no longer time out after 250 ms (Polls showed "nillume.com cannot be reached"; Steam, IGDB and update checks could fail the same way)

## [2.2.3] - 2026-12-18

### Added
- **Polls tab** (optional, off by default): answer yes or no on feature ideas chosen by Nillume, and suggest your own. One switch at setup and in Settings. While it is off, nothing is requested or sent. A vote sends a random id made on your server, the idea and yes or no, and nothing else. Suggesting an idea needs a free nillume.com account and a link key (Settings); suggestions are reviewed before they are public (#42)
- **Subscription badge**: games you marked as "Subscription" (PS Plus, Game Pass…) show a badge on the poster, in every language (#30)

### Fixed
- **Game cards**: the hours ("15 h") and the trophies count no longer break onto two lines; when the card is narrow, whole items move to the next line instead (#26).

## [2.2.1] - 2026-12-15

### Changed
- **New update signing key**: the previous private key was lost. Portable copies installed before 2.2.1 cannot update themselves to this version: download it once by hand, later updates work again.

## [2.2.0] - 2026-12-15

### Added
- **Genres and themes** from IGDB: filter any list by genre or theme (#8).
- **Windows, macOS, Linux** badges on Steam games, with a "Runs on Linux" filter (#9).
- **Steam Deck** verdict on Steam games (#10).
- **ProtonDB** rating on Steam games, optional and off by default (`STEAM_PROTONDB=true`). ProtonDB has no official API: results are cached 14 days and a failure never blocks a sync (#10).
- **Editable title**: rename any game from its rating form. The original title is kept; empty the field to restore it (#25).
- **PS4 / PS5** shown on PlayStation games instead of "PlayStation" (#26).

## [2.1.3] - 2026-12-09

### Added
- **Game format**: mark a game as a physical copy, digital, or a subscription game (PS Plus, Game Pass…) from its rating form. It shows as a tag on the game page, can be used as a filter in the Lists views, and is included in the JSON and CSV exports.
- **RomM games**: hours, last session and "finished" can be typed by hand from the rating form of a RomM game. They win over what RomM reports at every sync (and count in the totals and the exports); leave them empty to follow RomM again.
- **Wishlist**: each wish can now have a format, a price (free text, for example `59,99 €`) and a link to the store or a price page. Nothing is read from those sites.

## [2.1.2] - 2026-12-05

### Added
- **Lists** tab: your games by status (Playing, To play, Finished, Dropped), a wishlist and your own collections, requested by the community.
- **Wishlist**: games you do not own yet, added from an IGDB search (title, cover, release date) or by hand. They are split into coming soon, release date unknown and released, and tagged "In your collection" once the game shows up in your library.
- **Collections**: a list of games you make yourself and order as you like (a retro Zelda marathon, a saga…). Progress follows each game's status, the next game to play is shown, and you close the collection once it is finished (it moves to the archive and can be reopened). A game's page has a button to add it to a collection and shows the collections it belongs to.
- The JSON export, the backup and the restore include the wishlist and the collections (`wishlist.json`, `collections.json`).
- **Playtime for RomM games**, read from RomM's play sessions (RomM 4.9 or later): total hours, last session, and the days in the activity calendar.
- It needs the `roms.user.read` permission on the RomM token, plus `devices.read` since RomM 5.4 (both read only). Without them the sync works as before, without playtime, and Settings says so.

## [2.1.1] - 2026-12-03

### Added
- **Portable version for Windows and Linux**, for people without a server or a NAS: unzip, then double-click `Playroom.exe` (Windows) or run `./playroom.sh` (Linux). It includes the official Node.js runtime, checked against its published SHA-256 when the archive is built. See [portable/GUIDE.md](portable/GUIDE.md).
- It listens on this computer only (`127.0.0.1`), is private by default, and keeps the collection and the keys in `%LOCALAPPDATA%Playroom` or `~/.local/share/playroom`, outside the program folder.
- An icon near the clock (Windows) with Open, Start with Windows, Update and Quit. On Linux: `./playroom.sh --autostart on|off`.
- **One-click update**: the new archive is downloaded from the GitHub release and installed only if its Ed25519 signature is valid, its version is newer and its checksum matches. The collection is never touched, and the previous version is restored if the new one does not start.
- `SETUP_CODE` environment variable, used by the launcher so the setup code is already filled in.
- [Code signing policy](CODE_SIGNING_POLICY.md).

### Security
- Behind a reverse proxy, the failed-login counter now uses the address added by your proxy (the last `X-Forwarded-For` entry), so a client cannot pick its own; the counter is capped in size.
- When Playroom listens on this computer only, requests with another `Host` name are refused (DNS rebinding).
- A restored `settings.json` goes through the same format checks as the Settings page.
- The setup code is no longer written to the log when the portable launcher supplies it.
- Portable build: the SHA-256 of the Node.js archives is pinned in the repository. Updates refuse archives that contain links before extracting anything, and the download size is bounded. GitHub Actions are pinned by commit.

### Fixed
- The security policy listed 2.0.x as the supported version.

## [2.1.0] - 2026-12-01

### Added
- **Categories in the top bar**: Consoles (PlayStation, Xbox, Nintendo), PC (Steam and the Playnite stores) and Emulator (RomM) each open a menu of their platforms; links such as `#/pc/gog` open a category already filtered.
- **RomM**: shows the games of your RomM server in a new **Emulators** tab, with their covers and platforms, through a read-only Client API Token ([#6](https://github.com/HexGuardSec/playroom-selfhosted/issues/6)).
- **Playnite import**: brings in GOG, Epic, EA, Ubisoft and emulator games from a CSV or JSON export (Library Exporter Advanced), with playtime. They land in a new **PC** tab with the Steam games, filtered by store (Steam, GOG, Epic Games, EA app, Ubisoft Connect, itch.io, other); a game's page shows its store. Games already synced from Steam, PlayStation or Xbox can be left out.
- **Notifications** after each sync to Discord, ntfy, Gotify or any JSON webhook: new achievements and trophies, platinum trophies, 100% completions and sync failures. A test button checks the address.
- **Export** of the collection to JSON or CSV, with ratings and notes and without any API key.
- **Backup and restore** from Settings: one `.json.gz` file with the account, keys, notes, Nintendo games, Playnite import and history. Restoring asks for the current password and signs every device out.
- **Game type: "Solo and online" and "Co-op"**. Besides Solo and Online, a game can now be marked as both (a solo campaign plus online multiplayer, like Call of Duty) or as co-op, with a new **Co-op** filter in the lists. A "Solo and online" game counts in both the Solo and Online filters, and keeps its time to beat.
- New `.env` variables: `ROMM_URL`, `ROMM_TOKEN`, `WEBHOOK_TYPE`, `WEBHOOK_URL`, `WEBHOOK_EVENTS`.

### Improved
- On phones, the game art at the top of the home page is shown whole instead of cropped.
- With a mouse, the tab bar wraps to a second line instead of hiding tabs.
- Old links such as `#/steam`, `#/playstation` or `#/romm` open the right category, already filtered.
- The home page also shows platforms without playtime, such as RomM.
- Settings › RomM names the two permissions the token needs (`roms.read` and `platforms.read`), as suggested in [#6](https://github.com/HexGuardSec/playroom-selfhosted/issues/6).
- New README screenshots, and covers for the RomM games of the demo.

### Security
- CSV export neutralises cells that a spreadsheet would read as formulas.
- Discord messages cannot mention `@everyone` or roles; webhook requests do not follow redirects and time out after 10 seconds.
- RomM and webhook errors never include the server address or the token.

## [2.0.3] - 2026-11-28

### Added
- **New version notice.** Once a day, Playroom asks GitHub whether a newer release exists and shows a notice to the signed-in owner, with a link to the release notes and the update command. Visitors never see it. The request carries no data about you or your collection; turn it off with `UPDATE_CHECK=false`. Never active in demo mode.
- **Settings › About Playroom**: current version, update status, and links to nillume.com to get an email for each new version and to suggest or vote for features.

## [2.0.2] - 2026-11-20

### Privacy
- Fonts are now served by Playroom itself. The interface no longer contacts Google Fonts, and the Content Security Policy allows fonts from your own server only.

### Added
- Roadmap with target dates (`ROADMAP.md`).
- Privacy notice, legal notice, code of conduct, support guide and `CODEOWNERS`.
- Security policy: supported versions, response times, safe harbor.
- Contributing guide: rules for AI-assisted contributions and licensing of contributions.
- Unraid template and CasaOS compose file, with a 512 px app icon.

## [2.0.1] - 2026-11-16

### Added
- **Online demo** on GitHub Pages, rebuilt every week: https://hexguardsec.github.io/playroom-selfhosted/
- Animated tour and screenshots in the README.
- Multi-arch Docker image (amd64, arm64) published to `ghcr.io/hexguardsec/playroom-selfhosted`.

### Fixed
- Xbox: PC games that the Xbox Game Bar records (Steam, Epic, Riot...) no longer show up as Xbox games. A title now needs a console play, Xbox achievements or Gamerscore.
- Xbox: OpenXBL answers wrapped in `content` are read correctly; an unexpected answer now shows an error instead of an empty library.
- PlayStation: the profile name and avatar fall back to the older profile service, and failures are logged.
- Small phones: the top bar no longer pushes the language picker off screen.
- Nintendo games in the demo now have their covers.

### Security
- API errors send fixed messages instead of exception text (CodeQL `js/xss-through-exception`).

## [2.0.0] - 2026-11-16

First public release.

### Added
- One owner account per installation: password sign-in, guided setup protected by a one-time code printed in the server logs.
- API keys, site name and visibility (public or private) managed from the new **Settings** page; the `.env` file is now optional.
- Private collections, and a key-protected dashboard widget endpoint.
- 15 interface languages, English by default.
- Manual Nintendo games from the website: add, edit, delete, with cover search.
- Hide games (duplicates, demos, software) and show them again from the **Hidden** tab.
- Automated tests (`npm test`) and repository checks (`npm run check`).

### Changed
- PS4 and PS5 trophy lists of the same game are merged into a single entry.
- A cover picked by hand also sets the game's time to beat.

### Security
- scrypt password hashing, `HttpOnly` / `SameSite=Strict` session cookies, brute-force lockout, CSRF protection.
- Strict Content Security Policy and security headers.
- API keys are kept out of URLs, logs and error messages.
- Hardened Docker container: non-root user, read-only file system, no capabilities.

### Removed
- `ADMIN_TOKEN`, replaced by the owner account.
