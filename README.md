# Ashvale — website edition (Phase 3)

The same game as the claude.ai version, plus:

- **Google sign-in** (Firebase Authentication)
- **Direct browser-to-browser play** (WebRTC). The host's browser is still the listen server, but game traffic goes straight between players instead of through a relay. Snapshots run at 10 per second instead of 6–7.
- **Map library**: publish maps from the editor; everyone signed in can browse, play and see play counts.
- **Music and sound effects**: an adaptive soundtrack per faction and a sound for every game event, generated in the browser (no audio files).
- **Immersive 3D (Three.js, WebGPU with WebGL 2 fallback)**: drifting cloud shadows, sun shafts, swaying grass and trees, a forest beyond the map edge, glowing windows, crystals and staffs, chimney smoke and burning buildings. Attacks carry light: glowing bolts with trails that light the ground, weapon trails, hit sparks and spell flashes. Turn off *Glow and light effects* in Settings on slower tablets.
- **Easier to read battles**: spoken alerts (English / 繁體中文, from the browser's voices) and banners for attacks, enemies approaching, units ready, buildings done, level-ups and losses; click a banner or press Space to jump there. Your units are blue, allies teal, enemies red; coloured rings and badges show who is fighting, mining, chopping, building or idle, with counters you can click under the top bar.
- **Your rules**: pick computer difficulty (Easy to Insane) and starting gold and lumber before each game (or in the lobby); every key can be changed in Settings → Keyboard.
- **English and Traditional Chinese (繁體中文)**: pick the language on the title screen or in Settings. Browsers set to Chinese start in 繁體中文. Translations live in `public/js/i18n.js`; any missing entry falls back to English.
- **Ranked ladder**: tick "Ranked match" in the lobby (players only, no computers). Everyone starts at 1200. A result only counts when every player in the match reports the same winner.

Playing the computer and the map editor work without signing in.

## What's in this folder

```
public/                 the website (static files, no build step)
  index.html
  firebase-config.js    ← you fill this in
  js/                   game code (web.js is the website layer, i18n.js the translations)
firebase.json           hosting + Firestore settings
firestore.rules         database security rules
firestore.indexes.json  (empty: no custom indexes needed)
.firebaserc             ← put your project ID here
```

## Set it up (about 15 minutes, free plan)

You need a computer with [Node.js](https://nodejs.org) installed.

1. **Create a Firebase project** at <https://console.firebase.google.com> → *Add project*. Google Analytics is not needed. The free *Spark* plan is enough.
2. **Add a web app**: Project settings (gear icon) → *General* → *Your apps* → the `</>` icon. Give it any name. You do not need Firebase Hosting setup on this screen.
   Copy the `apiKey`, `authDomain`, `projectId` and `appId` values into `public/firebase-config.js`.
3. **Turn on Google sign-in**: *Build → Authentication → Get started → Sign-in method → Google → Enable*. Choose a support email and save.
4. **Create the database**: *Build → Firestore Database → Create database*. Pick a location near your players (for Taiwan, `asia-east1`). Start in **production mode**; the rules in this folder will be deployed in step 6.
5. **Install the Firebase command-line tool** and log in:
   ```
   npm install -g firebase-tools
   firebase login
   ```
6. **Deploy** from this folder (replace `YOUR_PROJECT_ID` in `.firebaserc` first, or run `firebase use --add`):
   ```
   firebase deploy --only hosting,firestore
   ```
   The command prints your site address, for example `https://your-project.web.app`.

Open the address, click **Sign in with Google**, then **Host online game** and send friends the room code.

### Try it on your own computer first

```
firebase serve --only hosting
```

Then open <http://localhost:5000>. `localhost` is allowed for Google sign-in by default.

### Using your own domain

Use *Hosting → Add custom domain* in the console. Then add the same domain under *Authentication → Settings → Authorized domains*.

## If players can't connect

The lobby works through Firestore, but the game itself needs a direct WebRTC connection between browsers. Most home networks connect with the free STUN servers already in `firebase-config.js`. Some school, office and mobile networks block direct connections. For those, add a **TURN relay** to `iceServers` in `firebase-config.js`. You can use a hosted TURN service or run your own with coturn. If a connection fails, the game shows: "Could not connect directly to a player…".

## Good to know

- **Free plan limits.** Firestore's free tier allows 50,000 reads and 20,000 writes per day. Game traffic doesn't touch the database, only the lobby, connection setup, the library and the ladder do. Expect a few hundred operations per match.
- **Cleanup.** Lobby documents (`rooms/…`) are deleted when players leave, but crashed tabs can leave a few behind. They are ignored after a minute. You can delete old `rooms` from the Firestore console now and then.
- **Fog of war is enforced on each player's screen.** The host still sends the whole game to everyone, so a modified page could see through fog.
- **Ranked trust model.** Ratings change only when *every* player reports the same winner, and the database rules check that. Changes are bounded to ±48 per match and applied once per match. Players who all collude can still fake results, and a player who quits before the end voids the match instead of losing it.
- **Network privacy.** Like any peer-to-peer game, players in a match can see each other's IP addresses. To hide them, use a TURN relay and set `iceTransportPolicy: 'relay'` (one-line change in `js/web.js`, in `new RTCPeerConnection`).
- **Host leaving.** As on claude.ai, another player takes over hosting and a computer plays the old host's side.

## Updating the game

Edit the files in `public/` and run `firebase deploy --only hosting` again. The game code is shared with the claude.ai version, which uses `window.claude` when it's present and this website layer when it isn't.
