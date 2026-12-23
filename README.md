# SaudaLabs (`saudalabs.github.io`)

Fabrice's site: browser extensions, small games, psychology things, and a robot radio host who froze the page. English and Portuguese.

No build step and no dependencies: plain HTML, CSS and JavaScript.

## Structure
- `index.html`: the whole site, with the English text. Works without JavaScript
- `css/site.css`: three looks (minimalist, medieval, sci-fi), each light and dark
- `css/intro.css`, `js/intro.js`: the gate, the 30-second game and the VELA duel
- `js/ground.js`: the rubber grid and the neurons in the margins (sci-fi) and the runes hidden on the sky (medieval)
- `js/flags.js`: the flags on the castles
- `js/golem.js`: who shows up when three quarters of the page is burned or frozen
- `js/pets.js`: who lives behind the site (golems you befriended, the slingshot boss, whatever the neurons, the runes and the sheep turned into)
- `js/eggs.js`: the easter egg list at the bottom of the page, with instructions
- `img/logo/`: the logo cut in its four pieces
- `js/card-physics.js`: burn, freeze and slingshot (waves, powers and the boss)
- `js/cards.js`: the little animations and toys inside the cards
- `js/fx.js`: fire, bricks, ice and robots, on one small canvas that follows the action
- `js/audio.js`, `js/music.js`: sound effects and the electronic track, synthesised in the browser
- `js/i18n.js`: Portuguese text and the language switch
- `js/site.js`: tabs, looks and demo videos
- `conjectures/`: a copy of the Claude Conjectures map

## Language
A choice the visitor made before wins. Then the browser language: Portuguese gets Portuguese. Then the time zone: Portuguese-speaking countries get Portuguese. Everyone else gets English. Nothing is sent anywhere.

## Adding a demo clip
1. Save a short silent clip as `media/demos/<id>.mp4`.
2. Add the id to `READY_DEMOS` in `js/site.js`. The clip replaces the drawing on the card.

Ids: `ai-chat-exporter`, `full-page-capture`, `youtube-transcript-exporter`, `x-bookmarks`, `instagram-top-posts`, `own-your-data-toolkit`.

## Running locally
`py -m http.server 8080`, then open http://localhost:8080 (if the page comes up half dead, reload: that server drops requests when many arrive at once). To see the gate again, clear the site's local storage.

## Photo credit
`img/about/ufsc.webp`: Stella Dauer, [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/), cropped from [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Planetarioufsc.jpg).
