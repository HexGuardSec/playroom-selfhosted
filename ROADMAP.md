# Roadmap

This is the plan for the next releases. Dates are targets, not promises: Playroom is a side project maintained in spare time. Ideas and votes are welcome in the issues, with the **feature request** template.

Each release is tracked by a GitHub milestone of the same name.

## 2.0.2 — privacy and housekeeping (released November 2026)

- **Self-host the fonts** (done). Chakra Petch and Barlow ship with Playroom, and the CSP no longer allows any font service.
- **Project policies**: privacy notice, legal notice, code of conduct, support guide (done in this release).
- **Repository protections** (done): no force push or deletion on `main`, protected release tags, secret scanning with push protection.

## 2.1 — notifications and data portability (released 1 December 2026)

- **Notifications by webhook** (Discord, ntfy, Gotify or any URL): new trophy or achievement, platinum or 100 %, game finished, sync failure. Webhook URLs are stored like API keys: never logged, never returned by the API.
- **Export** the whole collection to JSON and CSV from the Settings page: your data must stay yours.
- **Backup and restore** of the `data/` folder from the Settings page, with a clear warning that the archive contains API keys.
- **Import from Playnite**: read the file produced by Playnite's library exporter (titles, platforms, playtime, completion status). Covers are fetched by Playroom from IGDB or Steam, never copied from Playnite. Playroom stays independent from Playnite.
- **RomM connector** ([#6](https://github.com/HexGuardSec/playroom-selfhosted/issues/6), requested by the community): enter your RomM URL and a read-only Client API Token in Settings, and Playroom syncs your RomM games and platforms with their covers, with a manual "Sync" button and a clear message when the connection fails. The token is stored like the other API keys. Shipped in 2.1.

## 2.2 — the collection itself (shipped on 15 December 2026, version 2.2.1)

- **Game status** (done in 2.1.2 by the Lists tab; [#11](https://github.com/HexGuardSec/playroom-selfhosted/issues/11), requested by the community): a view or filter listing every game you marked Playing, Finished, To play or Dropped, separate from the 100 % achievements count. Shipped early, in 2.1.2, in the new **Lists** tab.
- **Genres and themes** (done) ([#8](https://github.com/HexGuardSec/playroom-selfhosted/issues/8)): filter by genre (action, RPG, strategy…) and theme (horror, science fiction…), taken from IGDB.
- **Windows, macOS and Linux badges** (done) on Steam games ([#9](https://github.com/HexGuardSec/playroom-selfhosted/issues/9)), from the Steam store data, with a "plays on Linux" filter.
- **ProtonDB rating and Steam Deck status** (done; ProtonDB is optional) for Steam games ([#10](https://github.com/HexGuardSec/playroom-selfhosted/issues/10)): how well each game runs on Linux through Proton (platinum to borked) and Valve's Steam Deck verdict. ProtonDB has no official API, so this stays optional, cached, and the rest of Playroom keeps working if it stops answering.
- **Editable title** ([#25](https://github.com/HexGuardSec/playroom-selfhosted/issues/25), from the community) and **PS4 / PS5 badges** ([#26](https://github.com/HexGuardSec/playroom-selfhosted/issues/26)) (done).

## 2.3 — more platforms and the museum (January 2027)

- **One game, every platform** ([#7](https://github.com/HexGuardSec/playroom-selfhosted/issues/7)): the same game owned on several platforms gets a single card and page (for example "Minecraft"), with one row per version (Xbox 360, Bedrock, Java, Android) showing its own playtime and achievements, and the totals on top. Versions are grouped through IGDB, with a "group with…" button to fix mistakes. A "Mobile / other" section, filled by hand like Nintendo, covers versions that have no API.
- **RetroAchievements**, through its official public API.
- **GOG and Epic Games connectors** ([#12](https://github.com/HexGuardSec/playroom-selfhosted/issues/12)), optional: sync the library directly, through the unofficial APIs their own launchers use (GOG first). Until then, the Playnite import covers them.
- **Physical copies**: box, cartridge or disc, edition, condition, where it is stored. Fits the "museum" idea.
- **Wishlist** (shipped early, in 2.1.2, with hand-made **collections** such as a retro Zelda marathon). Still to come: games of the wishlist inside a collection, and a "next up" list for the backlog.
- From the community: **ownership state and dates** ([#27](https://github.com/HexGuardSec/playroom-selfhosted/issues/27)), a **customizable home** ([#28](https://github.com/HexGuardSec/playroom-selfhosted/issues/28)), **OpenCritic scores** ([#29](https://github.com/HexGuardSec/playroom-selfhosted/issues/29)) and a **subscription badge** on the poster ([#30](https://github.com/HexGuardSec/playroom-selfhosted/issues/30)).
- **Year in review** page: hours played, games finished, most played platform, best month.
- Better search and filters (platform, rating, time to beat).
- **Steam Deck and other emulators**: playtime entered by hand or imported.

## 3.0 — sharing and single sign-on (spring 2027)

- **Several profiles** on one installation (family, roommates), each with its own collection and visibility.
- **Single sign-on with OpenID Connect** (Authelia, Authentik, Keycloak), as an option next to the password.
- **Public share pages** for one game or one list, with an image preview for social networks.
- A documented, versioned **read-only API**.

## All the time

- Security fixes come first and can ship in any patch release (see [SECURITY.md](SECURITY.md)).
- Dependabot updates for GitHub Actions and the Docker base image, reviewed every week.
- CodeQL and the test suite run on every pull request.
- Translations: corrections from native speakers are always welcome.

## Out of scope

- **No piracy features**: no ROM or ISO downloads, no links to them, no DRM circumvention.
- **No scraping behind sign-ins** that the platforms forbid, beyond the APIs already used and documented in [LEGAL.md](LEGAL.md).
- **No telemetry or analytics.** Playroom never phones home.
