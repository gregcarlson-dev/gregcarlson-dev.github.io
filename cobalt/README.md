# Car Head Unit

A 7-inch car dashboard that runs from an Android phone. It reads the engine over OBD-II, puts widgets from free web APIs on screen, plays internet radio, takes voice commands, and runs 20 simulated real engines in sound and 3D.

**[Try the demo](https://gregcarlson-dev.github.io/cobalt/app/www/)** · [Project page](https://gregcarlson-dev.github.io/cobalt/) · [Release notes](CHANGELOG.md)

![Drive screen](drive.jpg)

## What's in it

| Screen | What it does |
|---|---|
| Drive | Sweeping tachometer, speed, gear, live MPG, engine vitals, seven speedometer styles, and any widgets you pin |
| Map | Full in-app navigation with voice, stops, place cards, gas advice and places along the way. 3D buildings and weather radar |
| Phone | Texts, recent calls, contacts and a keypad. A ringing call or new text takes over the bottom menu, so nothing covers the screen |
| Music | Controls what's playing on the phone, plus free internet radio with favorites |
| Widgets | Your board, and a library to browse by category with a live preview before adding |
| Tuner | 20 real engines you can hear and see running in 3D, ten cars and trucks, five motorcycles, or your own 3D model, with drivers, scenery and motion blur. Rev it, drive it, or follow your own car |
| Car | Adapter setup, trouble codes in plain English, emissions readiness, live data graphs, trip history with CSV export |
| Voice | Car commands, plus a switch for who answers everything else: the head unit, Claude, Grok or Muse. It opens the app you have, so no API keys |
| Apps | Every app on the phone, with search, pins and recents |

## The API widget library

111 widgets in 16 categories, all free: 107 fed by web APIs, 3 fed by the car, and a music player.

| Category | Count | Widgets |
|---|---|---|
| Weather | 8 | Weather now, Rain in the next 2 hours, Weather alerts, 7-day forecast, Air quality, Rain radar, Sunset and golden hour, Tides and waves |
| Night sky | 11 | Space station flyover, Bright satellites tonight, Is tonight worth it, Northern lights, Next rocket launch, Space photo of the day, Next moon phases, People in space, Asteroids passing today, Solar activity, NASA photo library |
| Road and fuel | 9 | US fuel prices, Gas near you, Find the nearest…, Drive time to a place, Elevation, Flood zone, EV charging near you, Accessible restrooms, Traffic cameras |
| Your car | 10 | Running engine, Engine vitals, This trip, Recalls, Common problems, VIN lookup, Parts prices, What does this code mean, Repair cost ranges, Crash test ratings |
| Around you | 9 | Where am I, What’s that place, Earthquakes, Photos from around here, Travel guide, National parks, Bike share, Planes overhead, ZIP code lookup |
| Nature and water | 6 | Wildlife seen near here, Most-seen species, River and creek levels, What’s under the road, Fossils found near here, Animal photos |
| Recalls and alerts | 5 | Hurricanes and tropical storms, Wildfires near you, Product recalls, Medicine recalls, Disaster declarations |
| Sports | 6 | My team, League: next and last game, Live scores, Baseball today, Hockey scores, Formula 1 standings |
| Events and dates | 6 | Concerts and games, Live events, Next holiday, On this day, What today is, Shabbat times |
| Music, radio and TV | 6 | Music player, Internet radio, On TV tonight, Songs by an artist, DJ mixes, Top charts |
| Games | 6 | Road trip trivia, PC game deals, Free games right now, Chess puzzle of the day, xkcd comic, Random Magic card |
| Food | 2 | What’s for dinner, Food recalls |
| Quotes and facts | 10 | Dad joke, Random advice, Bible verse, Fact of the day, Cat fact, Puns, Conversation starters, Yes or no, Corporate buzzwords, Word lookup |
| Art and books | 3 | Museum piece, Books people are reading, Latest Nobel Prizes |
| News and tech | 6 | Tech headlines, Space news, My internet connection, Trending on GitHub, Developer articles, New federal rules |
| Money | 8 | Crypto prices, Exchange rates, Gold and silver, US inflation, US national debt, Currency converter, Crypto mood, Bitcoin network fees |

**Build your own** turns any JSON address into a widget: paste it, tap a value, name it.

### Where the sources came from

The library was picked from a spreadsheet of 2,996 public APIs, plus a shorter list made for other projects. 92 widgets use a source on those lists. The rest fill gaps with other free sources.

To make the cut, a source had to be free, show something worth reading at a glance, and send a small reply. Most of the spreadsheet doesn't fit that: developer tools, email checkers, test data, paid services, and APIs that need a server.

| Left out | Why |
|---|---|
| World fuel prices, Mars weather, Pokémon, the daily food recall feed | Replies of 340 KB to 1.7 MB each |
| Google Solar | Needs a billing account |
| Printful | Order fulfillment, nothing to show on a dashboard |
| About 80 others tested | No answer to a web page, a sign-up needed, or the address is gone |

### Staying light

- Half the catalog is a separate file, about 18 KB compressed, fetched the first time the library opens or the board needs it.
- Only widgets you've added fetch anything, and only while they're on screen. Weather and its alerts keep running so warnings still speak.
- Every reply is saved and reused until it's due for a refresh, from two minutes for planes to a month for crash ratings.

## How it works

```
OBD-II adapter ──Bluetooth / BLE / USB──▶ browser app ◀──▶ free web APIs
               ──WiFi──▶ phone helper ──▶     ▲
Android apps and music ◀──▶ phone helper ─────┘
```

- **`app/www/js/obd.js`**: ELM327 driver. Joins multi-frame CAN replies, asks for up to six readings per request, reads often-changing values more often, and falls back for older protocols. Read-only by design.
- **`app/www/js/sim.js`**: a virtual car behind a virtual ELM327. It answers in adapter text, so the demo runs through the real decoder.
- **`app/www/js/catalog.js`**: the widget catalog, with the second half in `more.js`. Adding a source is one entry: address, refresh time, and how to read the reply.
- **`app/www/js/widgets.js`**: fetching with retries, caching, offline fallback, the board and the library.
- **`app/www/js/dsp.js`**: engine sound. Blends loops of the chosen engine by crank angle, rpm and load inside an AudioWorklet. The loops in `snd/` were rendered offline with Engine Sim.
- **`app/www/js/engine.js`**: the engines, and the rev limiter, gearbox and heat behind them.
- **`app/www/js/scene3d.js`**: the 3D engine and vehicles, drawn with three.js. `speed.js` adds per-pixel motion blur, `bikes.js` the motorcycles, and `own.js` loads your own model.
- **`app/www/js/profiles.js`**: named settings profiles, with optional sync to the user's own Google Drive app folder. No server and no secret keys.
- **`app/www/js/phone.js`**: calls and texts, through Termux:API and the paired app control on the phone.
- **`app/www/js/guard.js`**: the watchdog. It restarts any part that stops and restores the session after a crash.
- **`app/www/js/agents.js`**: works out which AI app a question is for and hands it over.
- **`app/helper.py`**: runs in Termux on the phone. It listens only on the phone itself, rejects requests from other websites, fetches only from the sources in its list, and blocks OBD commands that clear or control anything.

No build step and no tracking. Keys you enter stay in your browser. Location is off until you turn it on, and coordinates go only to the sources that need them.

## Testing

```
node --test cobalt/tests/*.mjs
python3 cobalt/tests/test_helper.py
```

| Part | Status |
|---|---|
| Decoding, fuel use, gear estimate, codes, readiness, VIN | 13 automated tests |
| Engine sound and drivetrain: pitch, levels, rev limiter, shifting | Automated tests |
| Self-repair: lost audio, lost graphics, frozen screen, dropped adapter, crash and resume | Forced failures in a desktop browser. Not yet tested on a phone |
| Phone helper: apps, music, security rules, WiFi adapter | 10 automated tests with a stand-in phone |
| Key-free web sources | 89 of 96 answered in one run from the published page on December 31, 2026. Of the 7 misses, 5 were busy or down services, and 2 were faults since fixed. Rerun it in Settings, or open `tests/check.html`. VIN lookup uses the same NHTSA service family but wasn't run live |
| Map, search and routing | Checked in desktop Chrome from the published page |
| Widgets that need the phone install: fuel prices, traffic cameras, hurricanes, planes overhead, hockey, xkcd, top charts | These sources block web pages, so they go through the phone helper. Not yet confirmed on a phone |
| Library | 2 automated tests: every widget is complete, and every address is on the helper's list |
| Handing questions to Claude, Grok and Muse | Phrases and web links checked in a browser, and the phone handoff with a stand-in phone. Not yet confirmed with the real apps |
| Real phone, real adapter, real car | Not tested yet |

Gear and MPG are estimates. The gear uses typical ratios for this car and should be checked on the road.

## Phone setup

1. Install [Termux](https://f-droid.org/packages/com.termux/) and [Termux:API](https://f-droid.org/packages/com.termux.api/) from F-Droid. Add [Termux:Boot](https://f-droid.org/packages/com.termux.boot/) and open it once if you want the head unit to start with the phone.
2. Open Termux and paste this. Run it again any time to update.

```
bash <(curl -fsSL https://gregcarlson-dev.github.io/cobalt/setup.sh)
```

## Credits

Engine loops were rendered with [Engine Sim](https://github.com/ange-yaghi/engine-sim) by Ange Yaghi (MIT). The detailed car is [Car Concept](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept) by Eric Chadwick, Darmstadt Graphics Group and Unity Fan ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)), simplified here with logos removed, and reshaped into the other cars. 3D by three.js (MIT). The optional natural voice is Kokoro (Apache-2.0) through kokoro-js. App icons come from the installed apps or their store listings and belong to their owners. Engine and vehicle names are only used to say what was simulated. This project isn't affiliated with their makers.

Maps © OpenStreetMap contributors, tiles by OpenFreeMap. Radar by RainViewer. Prices by CoinGecko. Uses MapLibre GL JS (BSD-3-Clause), satellite.js (MIT), and the B612 and Saira typefaces (SIL Open Font License). The engine models are original work, and the fire and smoke were simulated for this project.
