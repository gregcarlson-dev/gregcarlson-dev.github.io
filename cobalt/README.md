# Car Head Unit

A 7-inch car dashboard that runs from an Android phone. It reads the engine over OBD-II, puts widgets from free web APIs on screen, plays internet radio, takes voice commands, and generates engine sound from physics.

**[Try the demo](https://gregcarlson-dev.github.io/cobalt/app/www/)** · [Project page](https://gregcarlson-dev.github.io/cobalt/) · [Release notes](CHANGELOG.md)

![Drive screen](drive.jpg)

## What's in it

| Screen | What it does |
|---|---|
| Drive | Sweeping tachometer, speed, gear, live MPG, engine vitals, and any two widgets you pin |
| Map | Free vector map, place search, route preview, rain radar, and a handoff to Google Maps or Waze for turn-by-turn |
| Music | Controls what's playing on the phone, plus free internet radio with favorites |
| Widgets | Your board, and a library to browse by category with a live preview before adding |
| Tuner | Seven engines, synthesized with no recordings, with an animated cutaway and a car you can customize |
| Car | Adapter setup, trouble codes in plain English, emissions readiness, live data graphs, trip history with CSV export |
| Apps | Every app on the phone, with search, pins and recents |

## The API widget library

41 widgets, all free: 39 fed by web APIs, and 2 fed by the car itself.

| Category | Widgets |
|---|---|
| Weather | Now, rain in 2 hours, alerts, 7-day forecast, air quality, radar |
| Night sky | Space station flyover, bright satellites, stargazing outlook, northern lights, next launch, space photo |
| Road and fuel | US fuel prices, gas near you, find the nearest, drive time, elevation, flood zone |
| Your car | Engine vitals, trip, recalls, common problems, VIN lookup, parts prices |
| Around you | Where am I, landmarks, earthquakes |
| Nature and water | Wildlife seen nearby, most-seen species, river levels |
| Events and dates | Ticketmaster, SeatGeek, next holiday, on this day |
| Radio, news, money | Stations by genre, tech and space news, jokes, trivia, crypto, exchange rates |

**Build your own** turns any JSON address into a widget: paste it, tap a value, name it.

### Starting list and what fit

The library started from a list of APIs picked for other projects.

| On the list | Here | Why |
|---|---|---|
| Open-Meteo, National Weather Service, CelesTrak, iNaturalist, USGS elevation, FEMA flood zones | Yes | Free, no key |
| Ticketmaster, SeatGeek, eBay Browse | Yes, with your own free key | Written to each API's documentation, not yet run with a live key. SeatGeek reviews new accounts |
| Google Solar | No | Needs a billing account |
| Printful | No | Order fulfillment, nothing to show on a dashboard |
| Light-pollution tiles | No | No free, openly licensed API found |

## How it works

```
OBD-II adapter ──Bluetooth / BLE / USB──▶ browser app ◀──▶ free web APIs
               ──WiFi──▶ phone helper ──▶     ▲
Android apps and music ◀──▶ phone helper ─────┘
```

- **`app/www/js/obd.js`**: ELM327 driver. Joins multi-frame CAN replies, asks for up to six readings per request, reads often-changing values more often, and falls back for older protocols. Read-only by design.
- **`app/www/js/sim.js`**: a virtual car behind a virtual ELM327. It answers in adapter text, so the demo runs through the real decoder.
- **`app/www/js/catalog.js`**: the widget catalog. Adding a source is one entry: address, refresh time, and how to read the reply.
- **`app/www/js/widgets.js`**: fetching with retries, caching, offline fallback, the board and the library.
- **`app/www/js/dsp.js`**: engine sound. Each cylinder fires at its crank angle into its bank's exhaust pipe model, inside an AudioWorklet.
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
| Engine sound: firing frequency for all seven engines, levels, V8 burble | 9 automated tests |
| Phone helper: apps, music, security rules, WiFi adapter | 9 automated tests with a stand-in phone |
| Key-free web sources | 32 of 33 answered from the published page on December 31, 2026. NASA's photo service was returning errors. You can rerun this in Settings. VIN lookup uses the same NHTSA service family but wasn't run live |
| Map, search and routing | Checked in desktop Chrome from the published page |
| US fuel prices | The source blocks web pages, so it needs the phone helper. Not yet confirmed on a phone |
| Real phone, real adapter, real car | Not tested yet |

Gear and MPG are estimates. The gear uses typical ratios for this car and should be checked on the road.

## Phone setup

1. Install [Termux](https://f-droid.org/packages/com.termux/) and [Termux:API](https://f-droid.org/packages/com.termux.api/) from F-Droid.
2. Open Termux and paste this. Run it again any time to update.

```
bash <(curl -fsSL https://gregcarlson-dev.github.io/cobalt/setup.sh)
```

## Credits

Maps © OpenStreetMap contributors, tiles by OpenFreeMap. Radar by RainViewer. Prices by CoinGecko. Uses MapLibre GL JS (BSD-3-Clause), satellite.js (MIT), and the B612 and Saira typefaces (SIL Open Font License). The car drawings are original illustrations.
