# Release notes

## Version 2.2.2
*December 31, 2026*

**New**
- Repaint your own 3D model when its file names the paint.

**Fixed**
- Tires on your own models stay sharp at speed, and only the wheel inside them blurs.

## Version 2.2.1
*December 31, 2026*

**Fixed**
- Closing the head unit normally and opening it again no longer counts as a crash, so the engine sound doesn't start by itself.

## Version 2.2
*December 31, 2026*

**New**
- **Phone screen.** Read and send texts, see recent calls and contacts, and dial, all inside the head unit. Speak a message instead of typing it.
- **Calls and texts never cover the screen.** When someone calls or texts, the bottom menu becomes Answer and Decline, or Read aloud and Reply. During a call the Phone button shows the timer and Hang up sits at the end of the menu.
- Music and engine sound step aside for a call, then come back.
- **By voice:** "call Mom", "text Mom I'm on my way", "read my texts", "answer", "hang up".
- Settings can read new texts aloud and hide the phone's own pop-ups while the head unit is on screen.
- Messages, names and numbers stay on the phone. They are never saved by the app or put in a profile.

**Changed**
- Switching scenery takes a fraction of a second instead of up to three, and switching vehicles is several times faster.

**Not tested yet**
- Calls and texts were tested against a pretend phone, not a real one. Chats that use RCS arrive as pop-ups with the latest message, but the full history may only show regular texts.

## Version 2.1
*December 31, 2026*

**New**
- **Settings profiles.** Save the whole setup under a name and switch between them. Move them as a file, or sync them through a private folder in your own Google Drive once Google sign-in is set up. API keys, trips and places are never included.
- **Driver accessories:** a cigar with real smoke, a shotgun and a holstered pistol, each on or off for any driver.
- Drivers have sculpted faces, and their hands now hold the steering wheel or the grips.
- Settings shows the version number.

**Changed**
- Engine sound only by default. Wind noise is now a switch on the Tuner's Sound tab.

**Fixed**
- In the limo, the driver sat mid-car with a very long arm. Every driver now sits behind the wheel in every vehicle.
- Low cars no longer hide the driver below the window.
- Your own models with hundreds of small pieces are joined, so they run faster.

## Version 2.0
*December 31, 2026*

**New**
- **A sense of speed** in the Tuner, growing with how fast you go: motion blur on the road and scenery, wheels that smear into discs, streaks of air, a camera that widens and shakes, roadside posts and wind noise. A phone that can't keep up drops the blur by itself.
- **Five motorcycles:** Iron Pony cruiser, Longhorn chopper, Stub bobber, Coal Hauler bagger and Grand Lodge touring bike. All original designs.
- **Five more motorcycle engines:** Harley 114, Honda Gold Wing 1800 flat six, Triumph 1200 parallel twin, Ducati 90° twin and a Honda 520 single. Motorcycle engines now have their own group.
- **Add your own 3D vehicle.** Load any .glb model from your device. It finds the wheels, then gives them the same spin, blur and scenery. The file stays on your device.
- **Self-repair.** The head unit checks itself every second and restarts whatever stopped: engine sound, the 3D view, screen updates, location or the adapter. After a crash it reopens and picks up the same screen, engine, station and trip. Settings has a log of what it fixed.
- **Automatic adapter connection.** Connect once, and it reconnects at every start and after any drop.
- The phone helper restarts itself, reopens the head unit if the browser crashes, and starts with the phone if the free Termux:Boot app is installed.

**Fixed**
- Changing engines during a backfire or while cranking could silence the engine sound until a reload.
- Leaving the Tuner and coming back could leave the engine silent.
- Tires cut into the bodywork on seven vehicles. Every wheel opening now fits its tire at every ride height, and the suspension stops before they touch.
- Hats and elbows no longer poke through roofs and doors.
- A short loss of GPS, such as a tunnel, no longer turns location off.

## Version 1.9
*December 31, 2026*

**New**
- **Scenery to drive through:** mountains, desert, snow, volcano, off-road, mud, coast and city at night. It rolls by with your speed. Mud builds up on the paint, dust and snow kick up behind you, and rough ground works the suspension.
- **Eleven vehicles**, all original designs: Kestrel compact, Pepper hot hatch, Wayfarer wagon, Homestead minivan, Ridgeback SUV, Haybale pickup, Bruiser muscle car, Loaf micro van, Boulevard limo, Comet concept car and the Iron Pony motorcycle.
- **Drivers:** George Washington, an astronaut, a cowboy, a grandma, a robot or a gorilla. Choose sunglasses, and an arm out the window or on the wheel. They ride the motorcycle too.
- The default is now a black compact on plain steel wheels, driven by George Washington in the mountains.

**Changed**
- Buildings turn see-through while you navigate, so they never hide the road.
- Bus stops and parking lots no longer clutter the map.

## Version 1.8
*December 31, 2026*

**New**
- **Full navigation inside the app.** Search, review the route and its alternatives, add, reorder or remove stops, then drive with turn-by-turn directions, lane arrows, voice, arrival time and automatic rerouting.
- **Place cards.** Tap a place on the map for its hours, a call button, its website and directions. Press and hold to drop a pin.
- **Along the way.** Gas, food, coffee, things to do, rest areas, EV charging and hotels about 5 minutes, 30 minutes, 1, 2 or 3 hours down the road, before you leave or while driving.
- **Gas advice.** Tells you when to fill up from the car's fuel level, or the level you pick.
- **Find me** button at the bottom right of the map.

**Good to know**
- Arrival times don't include live traffic. No free source offers it without an account.
- Place hours and phone numbers come from OpenStreetMap, so some places won't have them.

**Not tested yet**
- Turn-by-turn on a real drive with GPS.

## Version 1.7
*December 31, 2026*

**New**
- **Seven speedometer styles.** Digital, classic dials, white face, sport tach, glow arc, 1960s ribbon and 1980s LCD. Tap the speed on Drive to change it.
- **Running engine widget** for the Drive screen. It shows your Tuner engine, vehicle or both in 3D, at the car's real rpm.
- **Cobalt SS 2.0 turbo** in the Tuner. It uses the 2.2's simulated sound with a turbo added.

## Version 1.6
*December 31, 2026*

**New**
- **New vehicles:** compact, minivan, SUV and pickup, all built from the detailed concept car, with glass, headlights, panel gaps and an interior. They replace the hand-shaped ones.
- **Realistic fire and smoke.** Exhaust flames, smoke and the burn inside each cylinder now come from a 3D gas simulation. You can see each cylinder light and burn out.

**Changed**
- The natural voice now runs on the graphics chip, because the processor alone was too slow. The one-time download is about 160 MB.

**Fixed**
- Dragging the vehicle turned the engine instead. Each one now turns when you drag it.

## Version 1.5
*December 31, 2026*

**New**
- **Toy box** in Settings. Fireworks, a fireplace, hyperspace, a light show, a sketch pad, a magic answer ball and a whoopee cushion. Switches for rainbow revs, a red scanner, horse hooves, silly speed units, googly eyes, disco paint, and green screen or neon themes. Everything is off to start.
- **Better voice.** The head unit now picks the most natural voice on the device, or you can choose one. There's also a natural AI voice that runs on the device after a one-time download of about 90 MB.
- **Copilot personality.** Pirate, cowboy or movie trailer. Warnings always stay plain.
- **Real app icons** on the Apps page, from the app itself or its store listing.

**Not tested yet**
- The natural voice on a phone. Slower phones may take a few seconds per sentence.

## Version 1.4
*December 31, 2026*

**New**
- **Engine sounds rebuilt.** 15 real engines, from the 2.2 Ecotec to an LS V8, a Ferrari V8 and a Harley. Each was run through a physics simulation of that engine, then blended live by rpm and throttle. They start, idle, rev, shift, pop and bounce off the rev limiter.
- **A running 3D engine.** Every engine is drawn from its real layout and firing order, with pistons, valves, combustion and exhaust gas moving together. The metal glows as it heats up near redline.
- **3D vehicles.** A detailed concept car, plus sedan, coupe, hatchback, muscle car, wedge, SUV, pickup and van, with paint, wheels and stance to choose.
- **Rev, Drive or My car.** Rev in neutral, drive through the gears with paddles or automatic, or follow the real car.
- **Minimize any widget** to a round icon at the top. Tap it to open, X to remove. It keeps updating.
- **Music player widget** for the Drive screen.

**Changed**
- Adding a widget now asks where it should go, and an empty spot on Drive searches the whole library.
- The edge glow at high revs is off unless you turn it on.
- The daily space photo falls back to NASA's photo library when the main server is busy.

**Fixed**
- A radio stream that drops is retried twice, then the next station in the same category takes over.
- Dragging the small player with a mouse picked up the album art instead. A drag now moves it and a tap opens it.

**Not tested yet**
- The 3D view and engine sound on a real phone, and against a real car.

## Version 1.3
*December 31, 2026*

**New**
- **Layouts.** Several Drive layouts to swipe between, widgets you can pin and unpin, and simple layout choices for most other tabs.
- **Split view.** Two screens side by side from the dock. Drag the divider, or expand either side.
- **Mini player** that floats over other screens, with skip, genre and surprise me.
- Radio volume, saved songs, live sports, stations near you, and cover art for the song on air.
- 3D buildings on the map.

**Changed**
- The rev counter warms from green to yellow, orange and red as revs climb, on every tab.
- The night map is easier to read.
- The layout scales to any screen size, wide or tall.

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
