# SaudaLabs — Official Studio Hub (`saudalabs.github.io`)

**100% Free, Local, Zero-Tracking & Open Source — Pay only to support voluntarily or commission custom work.**

This repository hosts the umbrella landing page for **SaudaLabs**, linking:
- **Privacy-First Browser Extensions (MIT):** Firefox Add-ons suite + **Own Your Data Modular Toolkit (Chromium MV3)**
- **VELA · 10:** Flagship atmospheric instrumental radio, interactive site, and `$0+` WAV + MIDI packs
- **Voluntary Support & Commissions:** Ko-fi & Gumroad custom instrumental music (`$20+`) and open-source feature prioritization
- **Studio Roadmap:** Chrome Web Store / Edge Add-ons rollout, bilingual comedy music channels, and free 3D printable models

## Structure
No build step and no dependencies: plain HTML, CSS and JavaScript.

- `index.html` — the whole site (English text; everything works without JavaScript)
- `css/site.css` — three looks (normal, medieval, sci-fi), each light and dark
- `css/intro.css`, `js/intro.js` — "play game to unlock website": the gate and the 30-second game
- `js/fx.js` — fire, bricks, ice and robots, on one small canvas that follows the action
- `js/audio.js`, `js/music.js` — sound effects and the electronic track, synthesised in the browser
- `js/i18n.js` — Portuguese text and the language switch
- `js/site.js` — tabs, looks and demo videos
- `js/card-physics.js` — burn, freeze and slingshot for the cards

## Adding a demo video
1. Save it as `media/demos/<id>.mp4`. Captions are optional: `<id>.en.vtt` and `<id>.pt.vtt`.
2. Add the id to `READY_DEMOS` in `js/site.js`. The card shows its play button from then on.

Ids already wired to cards: `full-page-capture`, `own-your-data-toolkit`, `ai-chat-exporter`, `youtube-transcript-exporter`, `x-bookmarks`, `instagram-top-posts`.

## Running locally
`py -m http.server 8080`, then open http://localhost:8080. To see the gate again, clear the site's local storage.

## Deploying to GitHub Pages
Push this repository's `main` branch to `https://github.com/saudalabs/saudalabs.github.io`.
