# Privacy

Playroom is software you run on your own server. The project has no servers, no accounts and no analytics: the maintainers never receive your data.

## What your installation stores

Everything lives in the `data/` folder on your server:

- the owner account: user name, scrypt password hash, session hashes;
- the API keys and tokens you enter in **Settings** (Steam, OpenXBL, PlayStation NPSSO, IGDB, RomM, webhook address);
- your game library, playtime, achievements and trophies, ratings, notes, hidden games and manual Nintendo games;
- the activity history built from each sync;
- the games of your last Playnite import, if you made one;
- if you take part in Nillume polls: your yes/no answers (`polls.json`), a random id made on your server (in `settings.json`) and the link key you may paste in Settings.

Nothing is sent anywhere else by Playroom itself. Back up and protect this folder: it contains secrets. The same goes for the backup file downloaded from **Settings › Your data**: it contains your API keys. The JSON and CSV exports do not.

## Portable version

On Windows and Linux, the portable version runs on your computer only (`127.0.0.1`, never the network). Your data is in `%LOCALAPPDATA%Playroom` (Windows) or `~/.local/share/playroom` (Linux), outside the program folder, so an update never touches it. **Update** downloads a release from `github.com` and checks its signature before installing; it sends nothing about you.

## Who your installation talks to

Your server contacts these services only to fetch **your own** data, with the keys you provided:

| Service | Why | Address |
|---|---|---|
| ProtonDB | Linux rating of your Steam games (optional, off by default); only game ids are sent | `www.protondb.com` |
| Steam (Valve) | library, playtime, achievements, covers | `api.steampowered.com`, `store.steampowered.com`, `steamcommunity.com`, Steam CDNs |
| PlayStation Network (Sony) | trophies and profile, through the NPSSO token | `ca.account.sony.com`, `m.np.playstation.com`, `us-prof.np.community.playstation.net` |
| OpenXBL | Xbox history and achievements | `xbl.io` |
| IGDB (Twitch) | covers, time to beat, genres and themes | `api.igdb.com`, `id.twitch.tv`, `images.igdb.com` |
| RomM (your own server) | your ROM list, covers and play sessions, only if you set it up | the address you enter |
| Notification service | the messages you turned on (Discord, ntfy, Gotify or your own webhook), only if you set it up | the address you enter |
| Nillume polls (nillume.com) | **optional, off by default** (a switch at setup and in Settings). The list of ideas is fetched in the language of your interface (only the language code is sent), and each answer sends a random id made on your server (not linked to you, your games or your accounts), the idea and your yes or no. Suggesting an idea also sends the text you wrote and your link key. Nothing else, Votes are not stored with an IP address; like any request to a website, the request itself appears in the nillume.com server log, which [its privacy page](https://nillume.com/privacy) describes. While the switch is off, nothing is requested or sent | `nillume.com` |
| GitHub | once a day, check whether a newer Playroom release exists (no data about you or your collection is sent; turn it off with `UPDATE_CHECK=false`) | `api.github.com` |

Each of these services applies its own privacy policy to those requests. A notification contains game names, achievement counts and the name of a platform that failed to sync, never a key.

## What visitors' browsers load

- Pages, scripts, styles and covers proxied by your server.
- Some covers directly from the Steam and IGDB image servers.
- Nothing else. Links to nillume.com (Settings › About) open only when you click them, and carry `?ref=playroom` so the site can count visits coming from Playroom. Since version 2.0.2 the fonts (Chakra Petch and Barlow, SIL Open Font License) are served by your own server. No request goes to Google or any font service.

Playroom sets a single cookie: the owner's `HttpOnly`, `SameSite=Strict` session cookie, only after sign-in. There are no tracking or advertising cookies, so no cookie banner is needed.

## Public collections

If you set your collection to **public** in Settings, anyone who can reach your server can see your games, playtime, achievements, ratings, notes and activity. API keys and tokens are never shown. Choose **private** if you do not want that.

## The online demo

The demo at `hexguardsec.github.io/playroom-selfhosted` is a static snapshot with a fake collection, hosted by GitHub Pages. GitHub may log visitors' IP addresses under the [GitHub privacy statement](https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement). The demo has no backend and collects nothing.

## You are the data controller

When you host Playroom for other people (family, friends), you are responsible for their data under the laws that apply to you, such as the GDPR. The project gives you the tools: private mode, export to JSON or CSV, and deletion of the `data/` folder.
