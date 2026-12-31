# Release notes

## Version 1.2
*December 31, 2026*

**New**
- **Pick who answers.** Switch between the head unit, Claude, Grok and Muse from the voice panel, in Settings, or by saying "switch to Grok." Car commands keep working whichever one is on.
- Say "ask Claude" and a question to use one agent just once, or "talk to Muse" to open it for a live conversation.
- It uses the apps already on the phone, or their websites, so there are no API keys and no added cost.

**Changed**
- Removed the Florida Man widget. The library now has 109 widgets.

**Not tested yet**
- Handing a question to each app on a real phone. If an app won't take the text, the head unit opens it with the question already copied.

## Version 1.1
*December 31, 2026*

**New**
- **110 widgets, up from 41.** New categories for sports, games, food, recalls and alerts, quotes and facts, and art and books.
- Look up any trouble code, see what common repairs cost, check crash test ratings, and find EV chargers and accessible restrooms.
- Tides, sunset and golden hour, asteroids, solar activity, wildfires, fossils, and the rock under the road.
- Live scores, your team's next game, free games, song previews, tonight's TV, recipes, inflation, gold and a currency converter.

**Changed**
- Lighter on the phone. Widgets refresh only while you can see them, and half the library loads only when it's needed.
- **Check all sources** in Settings runs five at a time.

**Fixed**
- Repair costs and crash ratings no longer fail when a source leaves a value blank.

**Not tested yet**
- Widgets that need the phone install: US fuel prices, Parts prices, Traffic cameras, Hurricanes and tropical storms, Planes overhead, Hockey scores, xkcd comic, Top charts.

## Version 1.0
*December 31, 2026*

The first working version. Before this, the project was a design mockup with sample numbers.

**New**
- **API widget library.** 41 free widgets in 10 categories. Browse, search, preview with live data, then add, resize, rearrange, or pin to the Drive screen.
- **Build your own widget** from any JSON address.
- **Real OBD-II engine** for Bluetooth, Bluetooth LE, WiFi and USB adapters, with a simulated car for the demo.
- **Drive screen** with a sweeping tachometer, gear estimate, live MPG and trip computer.
- **Tuner Mode.** Seven engines synthesized from firing order and exhaust physics, three listening positions, an animated cutaway, and a car with paint, wheels, stance and body choices.
- **Map** with search, route preview and rain radar.
- **Music** controls for the phone, plus internet radio.
- **Car screen** with trouble codes, emissions readiness, live graphs and trip export.
- **Voice commands** with spoken answers, and spoken warnings for coolant, voltage and severe weather.
- **Day and night colors** that follow the sun where you are.
- **Offline use.** The app opens with no signal and widgets keep their last good data.

**Changed**
- New design, drawn for a 1024×600 screen and readable on a phone held either way.
- Every app on the phone is available at any time. The old parked-only lock is gone.
- Phone setup now finishes even if you skip app pairing, and running it again updates everything.

**Safer**
- The phone helper now refuses requests from other websites. The earlier test build accepted them.

**Not done yet**
- Testing with a real adapter in the car.
