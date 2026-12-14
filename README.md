# XSPD SENSI GENERATOR

A free Free Fire sensitivity generator. Pick your phone brand, your model and a sensi style (Low / Mid / High), press **GENERATE**, and get a full set: General, Red Dot, 2x, 4x, Sniper, Free Look, plus DPI.

It is a Progressive Web App (PWA): a plain static site (HTML + CSS + vanilla JS) that you can add to the iPhone or Android home screen, where it opens full-screen with its own icon and works offline.

- No framework, no build step, no backend, no database.
- No analytics, trackers, cookies or API keys. The only external link is the Discord button.
- Fully offline after the first visit (service worker).

## Files

```
index.html          page markup
styles.css          design
app.js              generator logic + UI (ranges are at the top)
data/devices.json   phone models (edit freely)
manifest.json       PWA settings (name, colors, icons)
sw.js               service worker (offline cache)
icons/              icon.svg + PNGs (180, 192, 512, 512 maskable)
fonts/              Space Grotesk (self-hosted, SIL Open Font License)
```

## Editing the phone list (`data/devices.json`)

Each brand is a list of models, newest first. The app shows them in the same order.

```json
"Samsung": [
  { "name": "Galaxy S25 Ultra", "tier": "high" },
  { "name": "Galaxy A16", "tier": "low" }
]
```

- `name`: what the user sees and searches.
- `tier`: `low`, `mid` or `high` (rough phone power). Low-end phones get all values shifted down by 1–5, mid by 0–2, high by 0.
- Keys starting with `_` (like `_comment`) are ignored.
- To add a model, add a line at the top of its brand. Watch the commas: every line except the last in a list ends with `,`. You can check the file at any JSON validator.
- The four brand keys (`iPhone`, `Samsung`, `Huawei`, `Xiaomi`) must stay as they are, because the brand cards use them.

## Editing the ranges

Open `app.js`. At the top:

- `RANGES`: min and max for each value per level (`HIGH`, `MID`, `LOW`), inclusive, 0–200.
- `DPI`: DPI ranges and maximums for iPhone (`ios`) and Android (`android`), plus the note text under the DPI value.
- `TIER_SHIFT`: how much low / mid / high tier phones are shifted down.

Keep each level's ranges so that General ≥ Red Dot ≥ 2x ≥ 4x ≥ Sniper is possible (the app re-rolls until this order holds).

## Changing the Discord link

In `index.html`, find `id="premiumLink"` and replace the `href="https://discord.gg/..."` value with your new invite.

## After any change

Open `sw.js` and bump `CACHE_VERSION` (for example `xspd-v1` → `xspd-v2`). Otherwise phones that already installed the app may keep showing the old cached version. (The device list is loaded network-first, so it updates even without a bump while online.)

## Run it locally

Any static server works. From this folder:

```powershell
python -m http.server 8080
```

Then open http://localhost:8080. (Opening `index.html` directly as a file will not load the device list or the service worker.)

## Deploy free on GitHub Pages

1. Create a GitHub account if needed. In **Settings → Emails**, tick **Keep my email addresses private** so your real email never appears in commits, and note the `...@users.noreply.github.com` address shown there.
2. Create a new **public** repository, for example `xspd-sensi`. Do not add a README (this folder has one).
3. In this folder, run (use a nickname and the noreply address so no personal info lands in the commit history):

   ```powershell
   git init
   git config user.name "xspd"
   git config user.email "YOUR-ID+USERNAME@users.noreply.github.com"
   git add .
   git commit -m "Initial release"
   git branch -M main
   git remote add origin https://github.com/YOUR-USERNAME/xspd-sensi.git
   git push -u origin main
   ```

   Alternative without git: on the empty repo page click **uploading an existing file** and drag in everything from this folder (keep the `data`, `fonts` and `icons` folders).
4. In the repository: **Settings → Pages → Build and deployment → Source: Deploy from a branch**, Branch: `main`, folder `/ (root)`, **Save**.
5. Wait 1–2 minutes. Your site is live at:

   `https://YOUR-USERNAME.github.io/xspd-sensi/`

   (If you name the repo exactly `YOUR-USERNAME.github.io`, the URL becomes `https://YOUR-USERNAME.github.io/`.)

All paths in the app are relative, so it works in a sub-folder like `/xspd-sensi/` with no changes. GitHub Pages serves HTTPS, which the service worker and install require.

## Add to the iPhone home screen

1. Open the site in **Safari** (it must be Safari).
2. Tap the **Share** button (square with an arrow).
3. Scroll down and tap **Add to Home Screen**, then **Add**.
4. Open it from the new **XSPD SENSI** icon: it runs full-screen, without the Safari bars, and works offline.

A small hint banner shows this on first visit in Safari; it can be closed and won't come back.

## Android (Chrome)

Open the site in Chrome. Tap **Install app** when it appears, or menu (⋮) → **Add to Home screen / Install app**.

## Credits

Font: Space Grotesk, SIL Open Font License 1.1 (see `fonts/OFL-LICENSE.txt`).
