# Ashvale — website edition (Phase 3)

The same game as the claude.ai version, as a static website. The website plays against the computer and includes the map editor. When it is hosted on Cloudflare (see below), it also has online rooms: host a game, send friends the room code, and they join. Players can join as guests or sign in with Google so the lobby shows their name. Everyone can browse and play maps from the shared **map library**; signed-in players can also publish maps from the editor and play on the **ranked ladder**.

In the map editor, **Object data** changes the numbers of any building, unit, hero, creep, research or ability for that map only (hit points, attack, costs, build time, ability mana and cooldown, …), and the **Select object** tool opens a placed start location, gold mine or camp to change its own settings (gold in a mine, camp difficulty). These are saved in the map code (format `A3`) and apply in every game on that map, online included.

- **Music and sound effects**: an adaptive soundtrack per faction and a sound for every game event, generated in the browser (no audio files).
- **Immersive 3D (Three.js, WebGPU with WebGL 2 fallback)**: drifting cloud shadows, sun shafts, swaying grass and trees, a forest beyond the map edge, glowing windows, crystals and staffs, chimney smoke and burning buildings. Attacks carry light: glowing bolts with trails that light the ground, weapon trails, hit sparks and spell flashes. Turn off *Glow and light effects* in Settings on slower tablets.
- **Easier to read battles**: spoken alerts (English / 繁體中文, from the browser's voices) and banners for attacks, enemies approaching, units ready, buildings done, level-ups and losses; click a banner or press Space to jump there. Your units are blue, allies teal, enemies red; coloured rings and badges show who is fighting, mining, chopping, building or idle, with counters you can click under the top bar.
- **Your rules**: pick computer difficulty (Easy to Insane) and starting gold and lumber before each game (or in the lobby); every key can be changed in Settings → Keyboard.
- **English and Traditional Chinese (繁體中文)**: pick the language on the title screen or in Settings. Browsers set to Chinese start in 繁體中文. Translations live in `public/js/i18n.js`; any missing entry falls back to English.

## What's in this folder

```
public/                 the website (static files, no build step)
  index.html
  js/                   game code (i18n.js holds the translations, cfroom.js the Cloudflare room client)
worker/index.js         Cloudflare Worker: serves public/ and routes /api/
worker/room.js          one Durable Object per online room
worker/auth.js          Google sign-in; users and sessions in D1
worker/maps.js          shared map library
worker/ladder.js        ranked ladder (ratings computed on the server)
worker/db.js            D1 schema, created on first use
wrangler.jsonc          Cloudflare settings
```

## Run it

The site is plain static files. Serve the `public/` folder with any static web server, for example:

```
npx serve public
```

To publish it, upload `public/` to any static host (GitHub Pages, Cloudflare Pages, Netlify…). It must be served over HTTPS.

### GitHub Pages (automatic)

`.github/workflows/pages.yml` publishes `public/` every time `main` changes. To turn it on once:

1. In the repository, open **Settings → Pages** and set **Source** to **GitHub Actions**.
2. Push or merge to `main`, or run the workflow by hand from the **Actions** tab.

The site appears at `https://<owner>.github.io/<repo>/`. GitHub Pages on a private repository needs a paid GitHub plan; on the free plan the repository must be public.

### Cloudflare

`wrangler.jsonc` serves `public/` and the online rooms from one Cloudflare Worker. Each room is a Durable Object that relays messages between players over WebSocket, so it works on school, office and mobile networks without a TURN server. Pick one:

- **From your computer**: `npx wrangler login`, then `npx wrangler deploy`. The site appears at `https://ashvale.<your-subdomain>.workers.dev`.
- **Automatic on every push**: in the Cloudflare dashboard open **Workers & Pages → Create → Import a repository**, choose this repository, and keep the deploy command `npx wrangler deploy`. Every push to `main` then redeploys.

Try it locally with `npx wrangler dev` (opens <http://localhost:8787>). GitHub Pages and Cloudflare can run side by side; on GitHub Pages the online buttons stay off because there is no room server there.

### Google sign-in (optional)

Without this the site works with guests only. To turn it on:

1. In the [Google Cloud console](https://console.cloud.google.com/), create a project, then open [Google Auth Platform](https://console.cloud.google.com/auth/overview). Choose **External** and fill in the app name and support email. Either add players under **Audience → Test users** (up to 100, no further setup), or publish the app: that needs the **Branding** page complete, with the home page `https://ashvale.<your-subdomain>.workers.dev/`, the privacy policy `https://ashvale.<your-subdomain>.workers.dev/privacy` (`public/privacy.html`) and the authorized domain `<your-subdomain>.workers.dev`.
2. Open **Credentials → Create credentials → OAuth client ID**, type **Web application**. Under **Authorized redirect URIs** add `https://ashvale.<your-subdomain>.workers.dev/api/auth/callback` (and the same path on any custom domain).
3. In the Cloudflare dashboard open **Workers & Pages → ashvale → Settings → Variables and Secrets** and add two variables of type **Secret**: `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. Never put them in `wrangler.jsonc` or commit them.

The D1 database `ashvale` is created automatically on the first deploy and the Worker creates its tables on first use. It stores each player's Google display name and picture URL, an opaque user id, and sign-in sessions. No email address is requested or stored.

For local testing, put fake values in a `.dev.vars` file (git-ignored) and run `npx wrangler dev`.

### Map library and ranked ladder

Both turn on together with Google sign-in.

- **Map library**: the server decodes and re-encodes every published map with the game's own map code, so only valid maps are stored and the listed name and size always match the map. Up to 20 maps per player per day; only the author can delete a map; play counts count each signed-in player once.
- **Ranked ladder**: tick *Ranked match* in the lobby (signed-in players only, no computers). When the game starts, the host registers the match and the server checks that every listed player is connected to that room. When it ends, each player reports the winner; once every report agrees, the server computes Elo (start 1200, K = 32, team averages, ±1 to ±48) and applies it once, in one transaction. Browsers never write ratings. Players who all collude can still agree on a fake result, and a player who quits before the end voids the match instead of losing it.

Room rules enforced by the server: at most 12 people per room, messages up to 64 KB, 150 messages per second per person, only one host per room code (another player can take over only after the host leaves), and connections that stop pinging for 30 seconds are dropped.

## Good to know

- **Fog of war is enforced on each player's screen.** In online games on claude.ai the host still sends the whole game to everyone, so a modified page could see through fog.

## Updating the game

Edit the files in `public/` and publish them again. The game code is shared with the claude.ai version, which uses `window.claude` when it's present and runs offline-only when it isn't.

Raise the last number of `VERSION` in `public/js/version.js` with every merge you publish (for example `1.2.0` → `1.2.1`). The title screen shows it, an open page tells the player when the site has a newer one, and online rooms only seat players on the same version, telling the others to refresh.

Background music (`public/music/`): by Kevin MacLeod (incompetech.com). “Galactic Rap”, “Sergio's Magic Dustbin” and “Vibing Over Venus” are licensed under Creative Commons: By Attribution 4.0 (https://creativecommons.org/licenses/by/4.0/); “The Britons” is from freepd.com (public domain). All four were converted to 64 kbps MP3, and “Vibing Over Venus” was shortened to 6 minutes. The same credit is shown in the game under How to play.

Instrument sounds (`public/sfx/`): single notes from the FluidR3 General MIDI soundfont by Frank Wen, as rendered to MP3 by the midi-js-soundfonts project (https://github.com/gleitz/midi-js-soundfonts), licensed under Creative Commons Attribution 3.0 (https://creativecommons.org/licenses/by/3.0/). Game cues such as orders, alerts, abilities and victory play these instruments; battle and nature noises are synthesized.
