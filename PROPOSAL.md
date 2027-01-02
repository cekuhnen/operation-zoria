# Proposal: "Operation Zoria"

An original arcade-leaning jet sim for the browser, in the tradition of the
16-bit flight sims of around 1990. Built with HTML, TypeScript and three.js.

Zoria (зоря) is Ukrainian for "star" and "dawn". A quick web search found no game of this name, but a
trademark check is still needed before a public release.

## 1. What the references taught us

| Observation | Source | Design consequence |
|---|---|---|
| Sorties pair a primary and a secondary target, then a return to base | Reference pages | Clear goals and a full arc in every flight |
| Weapons are mostly fire-and-forget, flight model is simple | Reference pages | Tactics and timing matter more than procedures |
| Extra kills raise the score, which drives career progress | Reference pages | Risk/reward: go home, or push your luck? |
| Large flat-coloured shapes stay readable at very low resolution | Videos | Strict palette, strong silhouettes, no photo textures |
| Map, radar and target information are always in sight | Videos | No menus in combat |
| The debrief replays events along the flown route | Videos | Record the flight from day one, since it is cheap early and hard late |

Study limits: the videos were sampled at a few points, not watched in full. The
Vietnam video showed only an advert when sampled, so it contributed nothing.

## 2. What is shared and what is new

**Shared (genre):** quick sorties, flat-shaded polygons, real-world
regions, and the loop of briefing, arming, flying and debriefing.

**New (ours):** name, cockpit, 3D models, maps, missions, text, interface, music and
sound. No files, screens or text are taken from the older game. Real aircraft and real
terrain appear, but every model is built from scratch from published dimensions, with
no manufacturer or unit logos.

## 3. The game

**Premise.** Around 2030 you fly a Gripen E along Europe's northern and eastern edge,
wherever Russia threatens its neighbours. Ukraine is one theatre of several. Saab signed
a contract in 2026 for 16 aircraft for Ukraine, with deliveries planned for 2029 to 2030.

**Two kinds of theatre.** In Ukraine the war is real. There you defend, free occupied land, and attack
military targets that feed the attack, also inside Russia. Targets are invented and stand far from any house.
Everywhere else the crisis is invented: sorties start as air policing, meaning identify,
escort and warn, and may escalate from there.

**Tone.** The war in Ukraine still costs lives. There and elsewhere: no real units, real
people or re-created battles, and no civilian targets.

**Player aircraft.** Gripen E: single engine, cropped delta wing with canards, 15.2 m
long, 8.6 m span. It keeps the handling approved in the stage 1 playtest, although the
real aircraft has less thrust. The earlier fictional Kestrel is kept in the code, unused.
Its canards, wing flaps, rudder and air brakes move with the controls. Only the landing flaps affect the flight: they come out by themselves with
the gear below about 270 knots, add lift and a little drag, and lower the stall speed by about 5%.
The landing gear takes 6 seconds each way: the doors open, the legs swing, and in the body the doors shut over them. Its drag grows as it comes
out. Touching down before it is locked is a crash.

**Flags.** Every jet of ours carries the small flag of its country, and no unit markings. Your Gripens are Ukrainian over Ukraine and
Swedish everywhere else, because Norway, Finland and Latvia fly none; the jets in the rooms follow the map too. The other
groups keep their own flag wherever they fly: Falk Norwegian, Haukka Finnish, Korp Swedish, Yavir and Kalyna Ukrainian. The flight suit in
the locker always has the Ukrainian and the Swedish flag, for the two homes of this game. Rules in `src/sim/nation.ts`, drawn by `src/render/flags.ts`.

**Other aircraft (stage 3 on).** Friendly: F-16, MiG-29, Mirage 2000 in Ukraine; F-35 and
F/A-18 in the north. Enemy: Su-35S, Su-34, long-range bombers and patrol aircraft,
attack drones, cruise missiles, mobile air defences. "Accurate" means shape and
proportions in our low-poly style; sensors and weapons are simplified.

### Screens

1. **Intro** (built): "Before dawn" (`src/sim/intro.ts`), one alarm start of 82 seconds. A dark page waits for a key, because browsers allow no sound before one.
   Then a radar scope with the true coast and one unknown contact (`src/screens/scope.ts`), the shelter whose lamps come on row by row and whose doors slide apart on
   a snowy night, with white ground whatever the region's season (`film()` in `src/render/bay.ts`), the cockpit waking with your hand on the throttle, the take-off with the flame on the wet runway, and the
   climb into the cloud. Above it a Tu-95 in the last of the night with you coming up beside it, and the sunrise behind both, with the title on the loudest bar of
   the music, 42 seconds after the key. Every cut falls on a bar. It plays in full at every start, and a second key leaves at any time. With less motion wished
   for, it is a still picture.
   After it you stand in the **ready room** (built, `src/render/lobby.ts`), from which everything else is reached: a door to
   the lockers (pilot log), a door to operations (missions and campaigns), a television (the intro), a notice board (the
   controls) and the squadron's own simulator, built from the nose of a retired jet. It is an open
   cockpit section (`src/render/trainer.ts`): ejection seat, a refitted panel like the one you fly with, a head-up display, and the wiring in
   the open where the jet was cut. Its screen holds the menu for the lessons, the
   practice range and free flight, in the style of an old arcade machine; new players are called to it. Nobody is in the room. After a
   flight you still return to the map or the debrief, not to this room.
   The ready room, the lockers and the briefing room belong to one **alert building**: painted blockwork in two colours, washable floor, concrete
   ceiling with its pipes and cables, steel doors and windows. Every object has a job there: scramble phone, alert lamps, clocks in local and Zulu
   time, document safe, flying kit on an open frame. The furnishing is our own design, not a copy of a real base.
   All rooms and the shelter share one set of materials with fine relief and wear (`src/render/matter.ts`) and one finishing step
   (`src/render/film.ts`): soft shadows where things touch, a little glow round lamps, and light that comes back from the room's own walls.
   Outside the windows and the shelter door (`src/render/outdoors.ts`, `src/render/woods.ts`) stands a wood of the kinds that grow in that place:
   spruce, pine, birch or broad-leaved trees, bare or under snow in winter. The ground is a taxiway of cast slabs with grass or ploughed snow
   beside it, and at war a net of knotted cord and cut cloth hangs over the opening. The view has its own light, one for each sky.
2. **Pilot log** (built): create or resume a pilot; choose one of three difficulty levels. It is the changing room
   (`src/render/locker.ts`): each pilot has a locker with a name tag. The chosen pilot's stands open, with helmet, flying suit and
   a card that has one stroke for every completed mission. The log lies beside it on paper.
3. **Region select** (built): the operations room (`src/render/operations.ts`), with a relief model of Europe on the wall (`src/render/relief.ts`)
   and a lamp and a name for each region. Missions and menus lie on a clipboard beside it. The mountains are placed by hand, and no borders are shown.
   **Campaigns** (built): the camera walks to a terrain table in the same room (`src/render/table.ts`, shared with the briefing). The day's threats
   stand on the real ground and can be chosen there or on the paper. Behind the table, a calendar, a dial and model jets show
   the days flown, the state of what you defend and the jets left. The valley has seven days, the island six or seven missions. No people.
   The map and the table are two stations: the sign on the door to operations offers **Missions** and **Campaigns**, and tabs on both papers lead across.
   The table opens with all four campaigns and how far the pilot has come in each.
4. **Briefing** (built): a room in the alert building beside the runway, with a leaning terrain table (`src/render/briefing.ts`). The ground on it is the real height
   data, made up to eight times taller so that hills show. The mission's map is painted on it (`src/screens/map.ts`), names stand on pins, known aircraft
   are small models and unknown ones plain arrows, and glass domes show how far missiles reach. Country names are painted on their own side of the border.
   Your orders lie on a clipboard beside it, as ordinary sharp text. The window shows the mission's sky and your jet. No people.
5. **Armament** (built): a shelter in 3D with your jet seen from the front (`src/render/bay.ts`). Labels hang on its eight
   weapon stations and the sensor pod; the board below shows what the chosen station can carry, ready-made loads, fuel and wingman.
   Lifts that drive themselves bring each weapon and raise it, a boom under the roof plugs in the hose for full tanks, and the crew chief says one line by radio.
   Nobody is to be seen: simple figures looked wrong beside the jet. A dashed label means the work is still going on. This is only for show: you never wait for them, and your choice counts at once.
   The shelter is number three on the airfield, closed at the back, with doors that slide apart (`src/render/shelter.ts`); they are shut while the jet is armed. The shelter, its equipment and the place
   of the fuel connection are our own design. Each store is drawn on its card in its own outline, made from the same numbers
   as its 3D model (`src/render/forms.ts`) but up to 1.8 times as wide, because true missiles are too slim to read. Every store and the extra fuel cost ground crew time while the other side keeps coming.
   "Climb in" plays a shot of five seconds: up the ladder on the jet's right side, over the edge and into the seat,
   while the canopy stands open to the left. Any key, click or tap ends it, "Fly again" goes without it, and so does everybody
   who asked their device for less motion.
6. **Flight**: takeoff, ingress, attack, return, landing (auto-land optional).
7. **Debrief** (built): the briefing room after the flight. The terrain table replays the flight:
   every track stands in the air over the ground at the height flown (high flights are squeezed to
   fit), with small models that move along it. A slider, a Replay button and the numbered flight log
   choose the moment. Your jet stands outside the window as it came home, with the weapons left and
   torn skin where parts were hit; if it was lost, the place is empty. The clipboard has the result,
   what it changes in the campaign, the flight log and the details.

### Regions

| Region | Status | Character | Typical mission |
|---|---|---|---|
| Carpathians, Ukraine | Built, real elevation, roads, railways and buildings | Wooded ridges to 2,000 m | Stop drones and cruise missiles, dogfight, ground strike, radar hunt |
| Lofoten and northern Norway | Built, real elevation, roads and buildings | Steep fjords, skerries and open sea | Intercept bombers, stop one bomber or a formation with cruise missiles, clear a landing |
| Gotland and the central Baltic | Built, real elevation, roads and buildings | Low island, open sea, no cover | Stop landing ships, drone boats or an armoured column, hunt a submarine, escort a transport, guard a radar plane |
| Finnish Lapland | Built, real elevation, roads, forests, lakes and buildings | Snowy forest, frozen lakes, low fells | Intercept, dogfight, protect a defector, road base, the long night |
| Baltic states (northern Latvia, southern Estonia) | Built, real elevation, roads, railways and buildings | Flat farmland, forest and coast, the city of Riga | Air policing: intercept, with or without escorts; find a silent ship |
| Sumy and the Russian border | Built, real elevation, roads, railways, buildings and border line | Wide fields, woods and shallow river valleys on both sides of the border | Raids on a depot, a train and a command post |
| Odesa and the Black Sea coast | Built, real elevation, roads, railways and buildings | Open steppe, wide river mouths, the city of Odesa | Stop drones and drone boats coming in over the sea, dogfight, escort bombers |

The Aegean, Atacama and Hokkaido ideas are dropped, since they do not fit this setting.

Heights and coastlines are real. Forests, fields, meadows, scrub, bogs and bare rock follow their
real outlines where OpenStreetMap has them. Where it has nothing, land cover is estimated from
height and slope. Very large fields are divided into estimated plots, and colours, single trees and
hedges are typical ones, not recorded. Woods stand as single trees and as colour beyond them: the large trees thin out
between 3.2 and 5 km, the small ones between 1.8 and 3 km, each at a distance of its own, so that no line shows. Each 25 m square of wood has one large tree and three smaller ones (two in Lapland), so that woods are closed. They keep clear of roads, railways and
what stands on the ground in a mission (`src/render/clearings.ts`), or targets would be buried. Simple trees are standard. Finer ones are a trial that rests, because in flight they changed too close to the jet (`src/render/fineTrees.ts`): with boughs and leaves up to 400 m away, with fewer of them up to 1.2 km,
and of the kinds that grow in each region. Each shape grows inside the last one, so that nothing pops up. The notice board has a choice for them, *Scenery*:
on a computer *Automatic* goes back to simple trees while the picture is slow, on a tablet it always has simple ones, because fine ones have not been
measured there. The retro picture has simple trees as well. On an M4 Max fine trees take about 0.9 ms more for each picture over dense woods.
The launch sites in the valley stand on real open ground, two of the four behind ridges in campaigns begun since those were added (marked with a blue peak on the campaign map). Roads, bridges, places and buildings come from
OpenStreetMap: about 109,000 buildings in Lofoten, 53,000 on Gotland, 916,000 in the
Carpathians, 160,000 around Odesa, 448,000 in the Baltic region, 72,000 in Lapland and 296,000 around Sumy. Railways are
real too in the Carpathians, around Odesa and Sumy and in the Baltic region. Svolvær, Kabelvåg, Visby, Ivano-Frankivsk,
Odesa, Riga, Sodankylä and Sumy use real building outlines. Six landmarks are modelled by hand on their real
spots: Odesa's opera house and cathedral, and in Riga St Peter's church, the cathedral, the Academy of
Sciences and the National Library. Broadcast towers are left out. OpenStreetMap maps the
land cover of 64% of the land in the Baltic region and 8% in Lapland; ESA WorldCover fills the rest, also around Sumy. Visby's town wall follows its real line; its height and towers are estimated.
Heights that are not recorded are estimated, and colours are typical ones. The airfield and
the power station stay invented. Mapped military, energy and airport areas are left out, and
real towns are scenery, never targets. OpenStreetMap must be
credited, and a published game must offer the prepared map file under the same licence
(ODbL). Rivers and lakes are real too: wide rivers and larger lakes have their true outline,
smaller rivers are lines with an estimated width, and streams and ponds are left out. They are
drawn on the surveyed ground and do not change it. Short road
strips, which suit the Gripen, come with the missions.

### Missions

Generated from hand-written templates (strike, intercept, escort, recon, ship
hunt), with a seed so any mission can be replayed or shared. Each has a main
task, an optional task, and one complication such as a moving target, a weather
change or a late interceptor.

### Campaigns

Both are built, chosen on one screen, and saved side by side for each pilot.

**The valley.** You are a Ukrainian pilot, trained on the Gripen abroad and home to defend one valley.
New air defences arrive in seven days; until then the power station must keep running. Everything in
it is invented. It ends with the valley protected, not with the war.

Every day a situation map shows more threats than you can meet: tonight's raid, up to four
launch sites, and sometimes fighters watching the airfield. You fly against one, Two flies with you
or takes another alone, and the rest happens without you. What happens if nobody goes is written
under each threat, before you choose.

| What you do | What it changes |
|---|---|
| Destroy launchers | One drone fewer in every later raid for each; what you leave standing stays |
| Destroy an ammunition depot | Half the air defence missiles at every site from then on |
| Leave a raid unmet | Most drones hit; each costs 6, 8 or 9% of the power station, depending on the level |
| Leave the fighters alone | From their second evening they bomb the power station every evening, as hard as one drone. No delivery, slower ground crew, unmet raids hit harder, Two cannot go alone except against them |
| Drive the fighters off | No bombs and a delivery the same evening, and the guns can help against that night's raid again |
| Send Two alone | Two stops three drones, or 1 or 2 launchers, or perhaps the fighters; may be hit and miss a day, or be shot down and miss two |
| Launch weapons | They are gone from the store. Small deliveries each evening; plain bombs, rockets and cannon never run out |
| Crash | One of three jets is gone, with everything it carried. You take over Two's jet, and Two waits two days for a new one. The repair crew searches for you all night, so the power station is not repaired |

On two of the seven nights, day 3 or 4 and day 6 or 7, the raid is a **low raid**. It is as large as any other that
night, but one or two of the drones are cruise missiles (one at most for a Cadet). In raids of five or more one is a jet drone,
in place of the second cruise missile. One to three decoys come on top; they do no harm and are not counted. The map then shows only the circles
in which something was heard. It costs more to ignore: 80% get past the guns instead of 60%, and Two alone stops two
instead of three. While fighters are there everything gets past, and the gun team cannot help. Low raids have no
surprises. Valley campaigns begun before low raids were added never meet one and go on as they were.

On about half the days between the first and the last, the radio brings news in mid-mission. It is never
told beforehand, and it never decides the mission itself:

| News | If you act in time | If not |
|---|---|---|
| Raid: two more drones, heading for your weapons store | The store is safe | The delivery due that night is lost |
| Launch site: a truck is bringing a new launcher | The site stays as you left it | One launcher more there tomorrow |
| Fighters: a transport can land if the sky is clear within four minutes | An extra delivery | It turns back |

You can go yourself or send Two with J, except against the fighters' clock. The trucks drive over open fields, more than
500 m from the nearest mapped house. Single missions and the island have no surprises.

Two goes alone at most every other day. On any task alone Two can be hit: by debris in a raid (12%), by the air defence at
a launch site (35%), or by the fighters (50%). Four hits in ten bring the jet down. Two always ejects unhurt and waits two
days for a new jet. Days saved before this rule, before the fighters dropped bombs, or before a crash cost Two the jet or the station its repairs, keep the result they had. The campaign is lost when the third jet is gone or the power
station reaches 0%. Leaving a mission before it ends costs nothing. Progress is saved with the pilot,
at the level the campaign was started with. Valley campaigns begun before the situation map keep
their old list of missions and can still be finished.
Single missions stay available and keep their own best scores.

**The island.** An invented crisis: you are a Swedish pilot on Gotland. Intercept with escorts,
submarine hunt, first landing, dogfight, second submarine hunt, main landing, and one last wave
if the main landing gets through. The two unarmed kinds of mission stay unarmed.

| What you do | What it changes |
|---|---|
| Turn the aircraft away on the first watch | Ground crew 20 seconds quicker |
| Let the submarine get away | The next ships are 60 seconds closer |
| Let a landing ship through | Island defence 20% lower; below 60% the crew is 30 seconds slower |
| Sink the warship | Half the missiles on the next one |
| Lose the dogfight | Ground crew 45 seconds slower |
| Crash | One of three jets is gone |

It never lands twice on the same beach or hides the submarine twice in the same waters.

### Cockpit

One wide flat display across the panel, as in the Gripen E. A single map in daylight colours fills it, dimmed at night, with
a compass ring around the jet and an amber mark that shows where to turn. Three windows lie on the map: the sensor page
on the left, steering at the upper right, and the target camera below it while you steer to a target. The player can
rearrange them (see below). Two small side screens show fuel and engine temperature on the left and a backup horizon on the right. The warning
lamps are the lit keys of the block in the middle of the shield, one row of four: STALL, TERRAIN, GEAR and FIRE. They stay nearly dark until
something is wrong, except GEAR: green when the gear is down, blinking amber while it moves, dark when it is in, and red when it is still down but you climb away or fly too fast for it. The outside views say it in words at the bottom. Low fuel and a hot engine only turn their bars red. Colours are amber and mint on charcoal. The head-up display is a
minimal arc-based design, not vertical tapes.

**Arranging the display** (`src/cockpit/windows.ts`, `src/screens/arrange.ts`). Pause and choose "Arrange the display". Each window
can be dragged anywhere, resized by its edges and corners, or hidden, with mouse, finger or keyboard; the others make room or
change sides. Windows never cover each other or get too small to read, and there is always a map, with the jet in the middle of
its largest free part. There are four layouts: standard, large camera, large radar and large map. Z goes through them in flight, each keeps
the player's changes, and each can be reset. A click on the camera picture switches to the large camera and back. In the cockpit
only the inner edges can be dragged, so that nothing moves by accident. A hidden sensor page still comes up for a missile,
after a bad hit, and for ten seconds when you ask for a page. On the approach the camera's window shows the ILS needles.

**Pages of the sensor window.** Six tabs along its lower edge, also on the keys 6 to 0; F goes through them (`src/cockpit/pages.ts`).

| Tab | Shows |
|---|---|
| AIR | Radar fan for aircraft: chosen target with height, closing or not, and your weapon's near and far reach |
| GND | The same for ground and sea, over a radar picture of the land. Slopes facing you are bright; what a hill hides is dark |
| THR | You in the middle: each missile with its way to you, seconds to impact and what to do; a radar that sees you, and how far it shoots. Comes up by itself when a missile is fired |
| WPN | What hangs on which station, in the outline of each weapon, what is left, each weapon's reach, and why it can or cannot be launched |
| JET | Damage, fuel, fuel flow, time left, distance home and the fuel that takes, Mach, G |
| FWD | The ground ahead from the side, 5 km, further from high up. Height and distance share one scale, so slopes, the nose of the white jet and the dashed line, where you are really flying, have their true angles. SAFE and the grey line, marked with its distance, look 15 km ahead |

- **Fuel** (`src/sim/fuel.ts`). Full tanks hold 3,400 kg, the figure usually given for a real Gripen E's internal fuel. You roll out with
  2,000 kg unless you choose full tanks, which take the ground crew 45 seconds more. On Cadet the tanks are always full at no cost. Ground control calls once
  when you have just enough left to get home; the bar and the JET page turn red at the same moment. Standing still after a landing refuels you,
  about 30 kg a second, together with rearming. The 2,000 kg, the times and the reserve are our own choices.
- **Weight and drag** (`src/sim/burden.ts`). A jet with nothing under it and the normal 2,000 kg of fuel flies exactly as approved. Everything that hangs under it adds weight and drag:
  it speeds up and climbs more slowly, needs more speed to take off and land, and may pull fewer G (9 when empty, the limit Saab gives; full stick reaches it at any bank). What is launched
  or dropped no longer counts, and what the ground crew fits does again. The arming screen and the WPN page show it. Two and the Su-35s follow the same
  rule with what they carry; an Su-35 is far heavier, so its few missiles matter less. The weights are those of comparable real weapons,
  the drag figures our own estimates. Fuel weighs too: full tanks make the jet 14% heavier, and it gets lighter as it burns, but never pulls more than 9 G.
  Two starts with as much fuel as you. The Su-35s start with about half of what fits in, which is what their approved handling stands for, and
  burn it on the way; how much they burn is our own estimate. Training and free flight are flown without any of this.
- **Choosing a target.** Tap its mark on AIR, GND, THR or the map; Y takes the one nearest the nose; Q goes through them all: first what lies ahead (60 degrees to each side), then to the side, then behind. While AIR is open Q keeps to aircraft, while GND is open to targets on the ground or at sea; on any other page it takes both. When the game chooses, a target behind you counts as up to 2.2 times as far away, but the goal of the mission still comes first. Your own choice stays when you fly past it. A target on the ground behind you reads KNOWN instead of VISUAL, and TURN BACK instead of TOO FAR.
- **Radar range.** The pilot sets it: + and -, the wheel, or - KM and + KM on the page (AIR starts at 90 km, GND at 40). Only a target the pilot has chosen (Q, Y, a tap) fits the range to itself, marked AUTO, until the range is changed by hand or the target is another one. A target the game chose never changes it.
- **After a launch** the weapons stay on the same target. The next one comes with Q, or by itself when the target is gone.
  EXP (or the same key again) looks closely at the area round the target, to tell apart vehicles that stand together. Tapping a crowd again takes the next one.
- **Who sees it.** A solid mark is held by your own radar. A hollow one comes from your eyes, the camera or a report. The idea is Saab's
  "transparent fusion": the pilot sees which sensor a track comes from.
- **Searching.** Full stop, or a tap on [WIDE], goes through three ways (`src/sim/radar.ts`). The beam always moves at the same speed.
  The beam and the narrow strip stay level while the jet rolls and pitches. The antenna's limits, 60 degrees to each side and 35 up and down, belong to the jet and roll with it.

  | Search | Covers | One pass | Reach | Others hear it |
  |---|---|---|---|---|
  | Wide | 60 degrees each way | 2.4 s | As before | Yes |
  | Narrow | 20 degrees each way, round the target | 0.8 s | 25% further | Yes |
  | Silent | 60 degrees each way, by infrared | 2.4 s | A fighter: 17 km from ahead, 35 km from behind; drones and vehicles about a third of that | No |

  Infrared gives an exact direction, but the distance may be 15% wrong. It does not see through a closed layer of cloud. Heat seekers
  work with it, radar missiles need the radar until 8 km from the target. If the radar is broken, infrared still works; without electrics neither does.
- **Being heard.** Su-35s notice a working radar within 26 km. With it silent they must see you (4 km) or find you with their own radar (13 km, ahead of
  them), and forget you 10 s after losing you. On Pilot and Veteran, a radar missile locking on from beyond 6 km makes them turn across your beam and dive for 7 s: with the ground behind
  them they drown in echoes beyond 9 km. FIGHTER RADAR and LOCKED ON YOU warn you of theirs. Radars on the ground search for themselves, so silence does not hide you from them.
- **Real and ours.** Saab describes the infrared sensor as passive, tracking targets in the air, on the ground and at sea without giving the jet away. It says nothing
  about cloud, distance or range, so those numbers are ours. Many modern radars can track without a clear lock warning; here a lock always warns, because it makes the choice matter.
- **What is known and what is ours.** Public sources confirm one large touch display, tracks merged from all sensors, and on the F-35 windows
  for radar, tactical situation, engine and fuel. They do not show the exact symbols or steps for choosing a target, so those are our own design.
- **Tactical view** (V, after the view from behind): the camera stands beyond your jet, so that the missile or target is in the picture too, as in F-15 Strike Eagle II. When the target is destroyed, the view follows the wreck down and stays 3 seconds at the impact; with another target waiting, it moves on after 3 seconds.
  There it followed the target only; showing the incoming missile is ours.
- **Weapon view** (V after a launch): the camera flies a little behind and above your missile, bomb or rocket. At the end it draws back, stays 4 seconds at the explosion, or 1.5 seconds where a weapon ended without one, and then puts you back in the cockpit. V or 1 leaves it early. You still fly your jet meanwhile, so the ground and stall alarm sounds here too.

**3D cockpit.** The cockpit is a real 3D space around the pilot, built in code in
`src/cockpit/room.ts`; its measurements are in `src/cockpit/seat.ts`. The displays, mirrors and target
camera appear on its surfaces, and the sun throws real shadows in it. The head turns smoothly between
the views, turns anywhere while you drag and glides back, and leans to see past the seat (`src/cockpit/head.ts`). The throttle on the left console
stands where the power is set, and the stick between the knees moves with your controls. I switches
to the painted cockpit, which the retro picture always uses.

**Over the shoulder.** The pilot is strapped in and cannot look straight back. Looking behind turns the head 140 degrees, and the
head slides towards the canopy, so you see the wing, the fin and the canopy frame, with the seat only at the edge. It is the left shoulder,
or the right one if you were already looking right. Dragging and following a target stop at 150 degrees; for the rest there are the mirrors, or a turn.
Changing shoulders swings past the nose. The painted cockpit still looks straight back.

**Eyes on the target.** 5 (EYES on a touch screen, direction pad up) is a switch, so that in a dogfight there is one key to think of. While it is
on, the head turns to the chosen target by itself and goes on to the next one; with none it looks ahead and waits (`src/cockpit/eyes.ts`). Within 10 degrees
of the nose the pilot looks ahead through the head-up display, to aim, and the head turns again beyond 16. The eyes stop at the edge of the canopy, never down in the cockpit;
with the target underneath the floor the pilot looks ahead. Targets beyond 20 km and places to fly to
are followed only if they were there when it was switched on. Looking elsewhere is a glance; 1 looks ahead and switches it off. EYES on the displays shows that it is on.

**The pilot's body.** Looking down (comma key, LOOK DOWN on a touch screen, direction pad down, or dragging) shows your legs, boots, arms
and gloves (`src/cockpit/body.ts`). The hands hold the stick and the throttle and move with them, the boots push the pedals, and a finger
pulls the trigger when the cannon fires. Nothing of it shows in the forward view. The helmet marks switch off while you look down into the cockpit.

**The helmet sight.** After the Targo helmet of the Gripen E, as Elbit's Targo-II brochure draws it: a cross, the heading along the top, speed and height in boxes.
A preference on the notice board, *Helmet sight*, shows the look of the head-up display instead, with its dials, its places for weapons and flares, and its ring for the lock (`likeHud` in `src/cockpit/cockpit.ts`).
Q or Y chooses the target nearest to the cross (within 35 degrees). A heat seeker locks up to 60 degrees from the nose while you look within 12 degrees of the target, and then
holds it alone (`HELMET` in `src/sim/weapons.ts`). The shot is flown ahead of time, and TOO TIGHT says that the missile would not come round. Enemy fighters fire up to 25 degrees (Pilot)
or 32 degrees (Veteran) from the nose within 4 km, on Cadet 18 as before, and in the big battles with bombers (*Wild geese*, *Northwester*, *The long night*, *Road base*) always 18:
with more, *Northwester* became too hard, and *The long night* is to stay as it is. The real angles are wider or secret; these numbers are ours.
The body has the proportions of a person of about 1.78 m, and no joint bends further than a person's can, wherever the controls are.
To make that possible the seat cushion, the pedals, the stick and the throttle were moved to where a seated pilot reaches them.
The model is made by scripts in Blender 5.3: `tools/pilot/build.sh` shapes the gloves around the real grips, lets cloth fall over the arms and
legs, and writes `public/pilot/`. The pose is in `src/cockpit/pilot.json`, for the game and the scripts alike. After changing it, or the
place of the throttle, run the script again; `tests/body.test.ts` fails until you do.
The right forearm lies over the thigh: the stick stands on a post between the legs, the pedals are far enough away for the knees to stay low,
and the elbow lifts a little where the stick would push the arm into the leg. The stick's travel is short, as in a jet flown by wire.

**Looking through the pilot's own eyes.** The body stays strapped in, so the eye only goes where the neck takes it (`lean` in
`src/cockpit/head.ts`): it turns round a point in the neck, and the headrest stops it. The further the head is turned, the less far down it can
look: 75 degrees ahead, 50 to the side, 8 over the shoulder. So the pilot never sees the collar with no head in it. Only looking back over a
shoulder also leans the upper body. Tests check the neck, and the arm against the thigh, with the real points of the model.

**Looking around with your own head (a trial).** The switch is in the pause menu, and off at every start. The front camera follows how the player's
head is turned and where it is; eyes are not followed, because they jump about. 16 degrees at the tablet are about 45 in the cockpit, so that
the player keeps seeing the screen, and the first 2.5 degrees do nothing (`src/cockpit/away.ts`). Going on after a pause sets the middle again. Without a face
the head glides back. MediaPipe's Face Landmarker does the finding in a worker (`src/input/face.ts`), and its model is in `public/face`.
Camera pictures stay on the device. The library would also report its use to Google; `src/input/faceGuard.ts` lets it fetch only the game's own files.
*Statistics* in the preferences shows its speed and the speed of the picture; off is standard. Safari gives the camera to an https page only: `npm run ipad` builds the game and serves it that way.

**Looking around with a gamepad.** Every button is taken, so the direction pad does it while held: left, right, down at your hands and legs,
up to switch eyes on the target on and off. Down together with left or right looks over that shoulder (`src/input/pad.ts`). In the painted cockpit, which has
no view down, down alone looks behind.

**Gripen E reference.** The shapes follow a video of Saab's Gripen E mock-up (https://www.youtube.com/watch?v=iC1YC_AyqeY):
a light grey panel with raised shoulders, a black display frame with small green lit keys, a thin black shield, green lettering on black
labels, covered yellow and black switches, an air grille and a centre stick. The keys and switches are shapes only and add nothing to manage.
The bow, the mirrors, the shield and the head-up glass follow photos of a Gripen E cockpit, since the video shows no mirrors.
The windscreen and the canopy each have a round hoop that rises from the canopy rail; the mirrors lie between the
hoops and follow their curve. The shield is one folded black sheet with a flat top and sloping shoulders. Its side plates sweep down and back and go on
without a break as the side panels (`LINER`), past the pilot to behind the seat, inside the canopy rail and lower than it. Ahead of the panel the sheet runs on into the nose. The walls and their rail close in
beside it, so the panel stands free in the cockpit, with open space on both sides. The two small screens stand on pedestals nearer to the pilot, and the side consoles start at the foot of these pedestals, low beside the thighs. Above each small screen is a small panel, as in the real jet: two covered buttons on the left, POWER and ENGINE, that switch the jet on and off, a covered fire extinguisher button (FIRE EXT) and WEAPONS, which switches all weapons on and off, on the right. The screens all face the same way. The head-up glass has no frame, only two
thin grey posts that lean outwards a little (about 6 degrees as the pilot sees them). All its symbols fit on that glass, and are cut off at its edge when the head turns. Beside the display are a column of keys (left) and a slotted vent (right). On the left stand a key block, the throttle and the lights;
on the right a narrow strip and a second panel tipped towards the pilot; behind, a black seat box with upright ribbed cushions.
An F-35 simulator (https://www.youtube.com/watch?v=JSy8DcLaRDo) was a second source, for how windows share one glass.

**How the cockpit sits in the jet.** The cockpit and the model of the jet share one shape. The pilot's eye is where the head of the pilot
is in the model (`EYE` in `src/cockpit/seat.ts`), under the canopy. Behind the shoulders the walls close in (`TAIL`) until they meet the hoop at the end
of the canopy (`HOOP`), where the spine begins, so that looking back you see the cockpit narrow into the fuselage. The canopy has no frame between the
windscreen bow and that hoop. A test checks that the skin of the jet covers the cockpit from the rail down, so that only the canopy frame shows. Each mirror sees from where it hangs, so it looks past the spine.

**Sitting back.** The pilot normally sits back, with a wider view (about 64 instead of 50 degrees): the whole panel with
sky and ground around it. Pressing 1 while already looking ahead leans forward, 1 again sits back, and the game remembers the choice. The idea comes from TFX (1993), whose 3D cockpit
shows more of the world around a smaller panel. Some text grows a little to stay readable, and messages move below the main display.
It needs the 3D cockpit, and has no button on the touch screen yet. The numbers are `BACK` in `src/cockpit/seat.ts`.

**Artwork.** The painted cockpit is taken from the 3D one with `/painting.html` (while the game is running), so both have the same shapes. It takes the
general arrangement of the Gripen E from published photos, but traces no real panel. It is
kept simple on purpose. The owner can still replace it with an own painting, using
the files in `cockpit-template/`. Layers, back to front:

1. 3D world
2. Map, sensor and target displays, drawn by code
3. Painted panel, with transparent canopy, mirror and display openings
4. Head-up display, drawn by code
5. Needles and lit warning lamps, moved or switched by code
6. Optional glass reflections

| Art file | Format |
|---|---|
| Main panel | 1920x1080 PNG with transparent openings |
| Needles (2) | Only for a layout with round dials: 200x200 PNG each, pointing up |
| Lit lamps (4) | 92x44 PNG each; the panel shows them unlit |
| Side and rear views | Same as the panel, 1920x1080 PNG each |
| Glowing lettering (4) | 1920x1080 PNG for each view, shown at night |
| Throttle lever | 360x460 PNG, for the left view |

Positions live in `cockpit-template/cockpit-layout.json`, so art can change without
code changes. The alignment editor (`/editor.html` while the game is running) loads a
panel image and lets the owner drag displays, dials and lamps into place. File names
are listed in `cockpit-template/README.md`. The painted cockpit has fixed views, since
a flat painting cannot give true 3D parallax.

**Detail.** Realism comes from material and shape, never from extra controls: bolts, seals,
padding, cables, rods, seat straps, gas cylinders and an oxygen hose. Knobs and switches
on the side consoles are scenery. Three things are live: the throttle lever in the left view
stands where the power is set, the lettering glows at night, and looking back shows the real
3D jet with its moving rudder and wing flaps.

### Weapons and threats

**Identify before firing.** In the dogfight every contact starts as UNKNOWN, and one of your own Gripens flies home through the same sky (`src/sim/identity.ts`).
Amber is unknown, red hostile, green a friend. There is no extra key: your radar asks every contact it holds, and looks closer at the one you have chosen.

| How | From | Needs |
|---|---|---|
| It answers your radar's question | Wherever your radar holds it | A working transponder. Broken on half the flights on Pilot and three in four on Veteran, never on Cadet |
| The radar reads its engines | 15 km, narrow search 24 km | It flies towards you or away, not across |
| Target camera | 8 km, sensor pod 14 km | A clear view |
| Eyes, yours or Two's | 2.5 km | A clear view |
| It locks its radar on you or fires | | |

- **No answer proves nothing.** An enemy and a friend with a broken transponder look the same until you look closer. A silent radar asks nobody.
- **Your decision.** The first press on something unknown only warns; the second one fires. It costs 10 points each time, 20 at most. Hitting your own costs 25, and shooting it down ends the mission; its pilot ejects.
- **After that** a friend is no longer a target. A radar missile already on its way to it is called off; a heat seeker cannot be.
- **Balance.** With heat seekers a careful simulated pilot wins as often as before. With radar missiles one who fires blind wins a little more often (29 against 24 of 40 on Pilot), but shoots down their own Gripen on 3 of 40 flights and loses points on most.
- **Real and ours.** That only friends can answer, that a friend may stay silent, and that other sensors have to help is public knowledge. The distances and times are ours. The enemy fighters ignore your own Gripen, to keep the fight clear.

**Missile energy.** Heat seekers, radar missiles and everything fired at you fly on their speed once the motor is out (`src/sim/weapons.ts`).
Thick air, turns and climbs use it up; below 280 m/s a missile destroys itself. The radar missile's second motor holds its speed for the first 12 seconds.
Ground missiles, radar hunters, anti-ship missiles and bombs fly as before, since their targets do not run.

**Seeing the anti-ship missile go.** It drops clear of the wing, then flies almost level ahead of you for 5 seconds on a booster with a flame and white smoke.
Only then does it come down to the waves, leaving a thin exhaust. If the ship is close and you are high, it dives sooner.
Its top speed is about 545 knots, so launch at 430 knots or less to watch it pull ahead; faster than 545 you overtake it. The numbers are ours (`SKIM` in `src/sim/weapons.ts`).

- **Sure and far.** From near the target the shot is LOCK: turning round and running does not help. Further out it is LONG SHOT. The AIR page fills the sure part of the reach.
  Bombers, drones and cruise missiles cannot run, so for them only their present speed counts: a heat seeker behind a Tu-95 is sure from about 6.5 km, not 4.3 km.
  The word at the target names the missile (RDR LOCK, IR LONG SHOT), because the game can change from one to the other by itself and they reach differently far.
- **Which missile the game picks.** With a bomber or a cruise missile it stays with the radar missile down to 2 km. With a fighter it changes to the heat seeker once that one is sure, so LOCK never turns into LONG SHOT on the way in.
  Without a radar track, with a silent radar, or when a jammer keeps the radar missile from reaching, the heat seeker comes as soon as it can reach. The pilot's own choice with U always stays.
  Launched at 450 knots at 3,000 m, against a fighter at the same speed:

  | Missile | It comes at you: sure, far | It flies away: sure, far |
  |---|---|---|
  | Heat seeker | 5.6 km, 8 km | 3.7 km, 5.1 km |
  | Radar missile | 16 km, 30 km | 14 km, 17 km |

- **They do it too.** Su-35s on Pilot and Veteran run from a radar missile they can outrun, once warned. They also fire at you from up to 6.5 km, and THR says RUN FROM IT when you can get away.
- **Balance.** A simulated pilot who waits for LOCK won 37, 13 and 7 of 40 dogfights on Cadet, Pilot and Veteran (37, 14 and 5 before missiles lost energy). One who fires at once won 34, 3 and 3.
- **Real and ours.** The no-escape zone is real, and the Meteor's ramjet is why Saab claims a large one. The numbers are ours, far shorter than real ranges, to suit the size of the maps.

Built. The game uses generic names; the third column is the kind of real weapon each one stands for.

| In the game | Used against | Real counterpart on the Gripen |
| --- | --- | --- |
| Cannon, 120 rounds | Everything close | 27 mm BK-27 |
| Heat-seeking missile (IR) | Aircraft, drones, to 8 km; less if they run | IRIS-T |
| Radar missile (RDR) | Aircraft to 30 km, less if they run; drones to 12 km | Meteor |
| Ground missile (AG) | Vehicles and ships, to 6 km | AGM-65 Maverick, carried by earlier Gripens |
| Radar hunter (ARM) | Air defence radars, to 16 km | Planned for the Gripen E, not in service |
| Guided bomb (GBU) | Ground targets and ships | GBU-49, Paveway types |
| Glide bombs, rack of 4 (SDB) | The same, from much further | GBU-39 |
| Plain bombs, pair (MK) | The same, aimed with a cross | Mk 82 |
| Rockets, pod of 19 (FFAR) | Vehicles, boats and ships, best from 1 to 2 km, aimed with a cross | 70 mm folding-fin rockets |
| Anti-ship missile (ASM) | Ships, 3 to 25 km | RBS 15 |

- Ranges, damage and numbers are simplified for play and are not the real figures.
- The jet offers a fitting weapon for each target. One key (U) goes through everything on board, and that choice stays; a weapon that does not fit the target says so at launch. Loads cost ground
  crew time only, so the handling stays as approved.
- A radar hunter makes the radar switch off while it flies, so bombs can be dropped from height. It remembers the place: fired from
  within about 6 km it always hits, and only on longer flights may it miss. After the last hunter the crew stays silent for ten
  more seconds, and you are told when the radar is on again (`HUNTED` in `src/sim/groundFire.ts`).
  It may still miss a silent radar. A warship or air defence can shoot down slow weapons.
- Rockets are not listed for the Gripen E. They are in because they are fun. Hold X to fire a stream;
  they fly where the nose points, from left and right in turn, scatter a little, and do little to tanks and large ships.
  The motor burns for 2.4 s, so the smoke marks about the first 2 km. After photos of an F-16 and an A-10 firing them,
  the smoke is half a metre wide behind the rocket, spreads to 2 m and more, and is soft and see-through, with a white flame in front.
- Each kind of missile leaves its own smoke, sized from launch photos: heat seekers and radar hunters a long flame and little smoke,
  the ground missile a haze a metre wide, the radar missile a white cloud up to 8 m wide, shoulder-fired ones dense white smoke, and air defence
  missiles a broad cloud with a long flame. Once the motor is out only a thin haze is left, so that you can still find the missile.
- Toss bombing: hold X with a plain bomb, fly low at the target and pull up on the cue. The jet lets go when
  the bomb would reach the target, up to about 4 km away, so you can turn round before the guns.
  X (or the middle mouse button) only has to be held for 3 seconds (`TOSS.keep` in `src/sim/toss.ts`). Then the head-up display says BOMB SET
  and the hand is free to fly. Letting go sooner, pressing again, choosing another target or switching the weapons off cancels it.
- Left out: the long-range cruise missile, because no mission suits it.
- Threats: patrol fighters, interceptors, radar sites, mobile launchers, gun
  batteries, patrol boats.
- Flares and chaff leave together on one key (H) with one count: flares against heat seekers, chaff against radar missiles.
- Flares look like the real ones on film: a flickering point of white fire with thin rays, a golden glow close behind it, and a lumpy tan rope of smoke that hangs in the air for 11 seconds. The air brakes them very hard, so they drop behind the aircraft and their path bends down, to about 55 degrees as they burn out. The same for every aircraft. How well they fool a missile does not depend on their path.
- Radar jammer (O), in the ground strike, warship, column and radar hunt missions: runs 12 s, then cools for 25 s. The radar aims at
  70% speed, and each radar missile has a 35% chance of losing you. No use within 3 km of the radar, or against
  heat seekers and guns. Damaged electrics double the cooling, failed ones end it. The numbers are ours, not real figures.
  It pays off when switched on as the radar starts aiming; flying low stays the better defence.
  The gamepad has no free button for it.
- Defence: flares, chaff, terrain masking, and a heat-signature mechanic where
  afterburner makes you easier to find.

### Three more regions (built)

Each started with two missions of kinds that existed already, with its own briefing, usual sky and best scores.

- **Odesa.** Drones come in low over the Black Sea towards an invented power station near your airfield, or
  two fighters come for the airfield.
- **Baltic states.** Invented crisis: an unknown large aircraft comes in from the Baltic Sea, alone or with
  two fighters beside it. You identify it and escort it out, unarmed as in Norway.
- **Finnish Lapland.** Invented crisis in winter: snow on the ground and ice on the lakes. An
  unknown aircraft crosses the border, or two fighters come for the airfield.

Odesa has since got the low raid, the drone boats and the bomber escort. These regions have no campaign and no ground strike or submarine missions yet.

### Drones over houses (built)

In the drone raid and the low raid you answer for where a drone comes down. Five or more homes within 300 m of it count as a civilian area.

| What happens | Points |
|---|---|
| You shoot one down over houses, decoys included | -5 each |
| A civilian building is destroyed, by your weapons or by the falling wreck | -5 each |
| A civilian building is damaged | -2 each |
| One of your own side's buildings or vehicles is destroyed | -5 each |

- The wreck really falls on what stands below. With its warhead it destroys a family house, and damages a large building.
- Within 5 km a warning says that there are houses below your target, and for how many seconds. On the real maps that is 12 to 21% of the way in the Carpathians and at Odesa.
- What your wingman or the gun team shoots down costs you nothing. The score never falls below zero.

### Low raid (built)

A single mission in the Carpathians and near Odesa, and part of the valley campaign. It is inspired by the way Ukraine
finds low drones with microphones where radar has gaps. All posts, routes and the gun team are invented.

- **Hiding.** Six drones fly about 50 m above the ground, along real valleys where there are any. From above, your radar
  loses them against the ground until 6 to 11 km (level Pilot), and contacts come and go. From as low as they are,
  they stand out against the sky, but hills can hide them.
- **Listening posts.** Nobody gives you exact positions. A post hears a group and the map shows a circle that always
  holds it, and grows until the next report. Radar, target camera (4 km, 6.5 km with the pod) or your eyes must find
  the target before a missile can lock. Q goes through the contacts and the circles. Two needs a contact as well.
- **Decoys.** Some of the six drones carry nothing. On radar and to the listening posts they are drones like any other.
  The target camera tells them apart from 2.5 km (4.5 km with the pod), your eyes from 1.5 km: they are smaller, pale
  foam with dark tape. They do no damage, but cost a missile or the gun team's only shot if nobody looks first. Once
  recognised, Q, Two and the gun team leave them alone. When only decoys are left, the mission is done.
- **Jet drones.** One is reported after a minute and a half, with more than five minutes to go. At 194 knots it is
  twice as fast as the others, and the gun team cannot stop it.
- **Cruise missiles.** They come once half the drones and the jet drone are gone, or after seven minutes: 380 knots, 60 m above the
  ground, one turn on the way, about three minutes of warning.
- **Gun team.** One gun beside the power station may stop one slow drone, never a jet drone or a cruise missile.

| Level | Decoys among the six | Jet drones | Cruise missiles | Circle at first | Flares | Gun team hits |
|---|---|---|---|---|---|---|
| Cadet | 1 | 1 | 1 | 800 m | No | Always |
| Pilot | 2 | 1 | 2 | 1,400 m | No | 8 in 10 |
| Veteran | 3 | 1 | 2 | 2,200 m | Yes | 5 in 10 |

A simulated pilot that knows only what the displays show wins, with part-by-part damage (52 missions each, single and
campaign): Pilot 46 alone and 50 with Two, Veteran 26 alone and 38 with Two. Cadet was won every time.

### Missions at sea (built)

Both are invented crises off Gotland, flown as single missions or in the island campaign.

- **Ship strike.** Three landing ships sail to an empty beach, guarded by a warship with radar,
  missiles and guns. Stop them before they land. The only cover is flying low over the waves.
  Sinking the warship is optional and takes one anti-ship missile or two smaller ones.
- **Submarine hunt.** You are the eyes for two navy helicopters. Mark a spot on the water and one
  of them drops a listening buoy there. Each shows only its distance to the submarine, as a
  circle on the map; three that are not in one line give the place. Mark the
  submarine and they drop warning charges until it surfaces; photograph it low and close, and
  land. Nobody shoots or is hurt. X marks, Q switches between buoys and charges, and Two can
  suggest two good spots.

The ships, helicopters and submarine are generic designs, not real classes. Your jet carries only
a camera pod here, because a real Gripen has no sonar buoys or depth charges.

### Drone boats (built)

A single mission near Odesa and off Gotland, not in a campaign yet. Fast boats without a crew, full of explosives,
race in two groups towards one ship. You stop them, mainly with the cannon. Near Odesa it is a cargo ship on its way
to load grain; off Gotland it is an invented crisis and a supply ferry without passengers.

- **Finding them.** The map shows a circle per group that always holds it. Look for white wakes, or use the radar and
  the target camera (6.5 km, 10 km with the pod). Two attacks only boats that somebody has found.
- **Stopping them.** 43 knots, 7 m long. They swing left and right when you come close. One missile stops one; the
  standard load has two missiles for seven boats. Boats are made of parts: the warhead blows up, a boat without an engine
  lies still, one without steering loses its way, and one with a holed hull sinks. One round never stops one.
- **Missile boats.** They look like the others until the camera or your eyes tell them apart. Their heat-seekers come
  without a warning before the launch, reach 3 km, or 4.2 km with the afterburner lit, and flares help. One hit hurts
  less than a large missile.
- **The end.** The mission is won when every boat is stopped and you have landed.

| Level | Boats | Missile boats | Missiles on each | Radar sees them from | Circle at first |
|---|---|---|---|---|---|
| Cadet | 6 | 1 | 1 | 11 km | 700 m |
| Pilot | 7 | 1 | 2 | 8 km | 1,100 m |
| Veteran | 8 | 2 | 2 | 6.5 km | 1,600 m |

A simulated pilot that aims well won, of 24 missions each: Cadet and Pilot 24, alone or with Two; Veteran 9 alone,
17 with Two, and 24 with Two and four missiles. A person will miss more. With the cannon alone on Pilot, Two is needed.

### Armoured column (built)

A single mission on Gotland, not in a campaign yet. In this invented crisis troops have landed on an empty beach in the
night. Tanks, armoured carriers and supply trucks drive along a real forest road 25 km east of the airfield. The road is
7.7 km long and stays 700 m or more away from every mapped house. The vehicles are invented types.

- **What stops them.** A truck takes a short burst, a carrier four to seven good cannon hits. A tank ignores the cannon,
  except on its engine from behind. A missile or bomb stops anything, but a tank needs two small glide bombs. The
  suggested target follows this: tanks while you have missiles or bombs, carriers when only the cannon is left.
- **The leader.** When the vehicle in front is lost, the others leave the road to both sides and stand still for 45
  seconds. Then they drive on past the wreck. In open fields they spread out further than between trees.
- **High or low.** High up, a vehicle with a radar guides missiles at you. Low down, a pickup fires shoulder-fired heat
  seekers. They give no radar warning, only a smoke trail and a shout from Two. They reach 3 km, or 4.2 km with the
  afterburner lit, and flares help. One hit usually breaks a part and never brings down an undamaged jet.
- **The end.** Won when every tank and carrier is stopped and you have landed; one may get through, not two. Trucks and
  escorts only count for the score.

| Level | Tanks | Carriers | Trucks | Anti-aircraft guns | Radar vehicle | Shoulder-fired missiles |
|---|---|---|---|---|---|---|
| Cadet | 1 | 4 | 2 | 1 | 1 | 1 |
| Pilot | 2 | 4 | 3 | 1 | 1 | 2 |
| Veteran | 2 | 4 | 3 | 2 | 1 | 2 |

A simulated pilot with the standard load of four ground missiles won, of 24 missions each: Cadet and Pilot 24, alone or
with Two; Veteran 11 alone and 16 with Two. On Pilot with other loads, alone and with Two: a radar hunter and guided bombs
22 and 23, glide bombs 15 and 17, missiles and plain bombs 8 and 21. With the cannon alone it never won. A person will miss
more. The rules are in `src/sim/column.ts`.

### Radar hunt (built)

A single mission in the Carpathians, not in a campaign yet. Invading troops have put two or three air defence radars on
high meadows in the Gorgany mountains. Two rescue helicopters with medicine for a village that is cut off cannot fly until
every radar is out. There are four groups of meadows, 20 to 37 km from the airfield. The meadows are real open ground, 700 m
or more away from every mapped house. What stands there is invented.

- **They cover each other.** Only one radar is on at a time. Three seconds after you fire a missile at it, it switches off,
  folds its antenna and drives to another place on its meadow. Another radar takes over a few seconds later. On Pilot and
  Veteran they also take turns by themselves, and when one is lost, a radar that is standing by moves.
- **You start with an area only.** On the runway nothing is chosen, and STEER leads to AREA. The game never picks a target: Q does,
  also from memory.
- **Listening.** The warning receiver hears a radar that is on, up to 45 km away, if no mountain is in between. It gives a direction,
  drawn as a narrow beam on the map, and never a distance. The outline of where the radar can be shrinks as directions cross
  (`src/sim/listening.ts`). It always holds the radar.
- **Memory.** What you have found stays on the map as an outline with its age. A radar's outline fades and grows while it may have
  moved, guns and the pickup stay where they were seen. In the head-up display a chosen memory is a dashed ring with name, rough
  distance and age, never the bracket of something you see.
- **Safe ground.** Blue on the map: ground where the radars you know of would not see you at your present height above it. It uses the
  places you believe in, so it is only as good as your marks. Marks more than 1.2 km uncertain are left out.
- **Finding a silent one.** Your eyes find it from 2.5 km, the target camera from 4 km, or 8 km with the sensor pod.
- **Radio.** Two or the ground says which radar is on and in which direction from you, never where.
- **Weapons.** A radar hunter only needs to hear its target, and may lose it on a long flight, once it has switched off. From
  within about 6 km it always hits. It always misses a radar that has driven away. Ground missiles, bombs and the cannon need the exact place.
- **High or low.** Low down or behind a mountain the radars lose you. Low down, guns guard the meadows, and a pickup fires
  shoulder-fired heat seekers, as in the column mission. Guns and the pickup only count for the score.

| Level | Radars | Guns | Shoulder-fired missiles | Another radar takes over after | Folds its antenna in |
|---|---|---|---|---|---|
| Cadet | 2 | 1 | 1 | 8 s | 10 s |
| Pilot | 3 | 2 | 2 | 5 s | 6 s |
| Veteran | 3 | 3 | 2 | 4 s | 4 s |

A simulated pilot who knows only what the displays show, with two radar hunters and two ground missiles, won of 24 missions each:
Cadet 24, alone or with Two; Pilot 21 alone and 22 with Two; Veteran 11 alone and 20 with Two. On Pilot with other loads, of 12
each, alone and with Two: four radar hunters 9 and 10, radar hunters and guided bombs 9 and 11, four ground missiles 8 and 10, the
cannon alone 1 and 7. There is no time limit any more. A person will miss more. The rules are in `src/sim/radarHunt.ts`.

### Bomber escort (built)

Two Su-24 bombers pass over your airfield, fly 57 km out over the Black Sea, launch cruise missiles at landing ships
that gather there, and come back. The ships are never seen: this mission is about the bombers. They do not wait for you, so every store
you load costs time beside them. Odesa was chosen because the way leads over open sea with nothing civilian below, the enemy
already comes from there, and no hill hides the fight. The setting stays defensive: the ships prepare a landing.

- **Fighters** want the bombers, not you. One or two meet them on the way out, and one or two more come from the south on the way
  back. Within 4.5 km, or with you close behind it, a fighter turns on you. After 16 seconds it goes back to
  the bombers unless you stay behind it.
- **Bombers** break part by part like every aircraft. They drop flares but cannot turn hard. A badly damaged one
  turns for home and flies slower. One may be lost, none on Veteran, and the crew always ejects in time.
- **Displays**: STEER leads to the bombers until fighters are known. The bombers are green on every display.
- **Balance** with a simple autopilot, 12 seeds each: Cadet 12 won, Pilot 7 alone and 11 with Two, Veteran 8 with Two. Whoever
  stays over the airfield loses the bombers every time.

### Transport escort (built)

The second escort, off Gotland, in an invented crisis. One Tp 84 Hercules comes from the mainland, passes your airfield, drops five pallets
by parachute 32 km away in the north-east, and flies home. It has a crew of five and no passengers. The drop zone is dry open meadow, 1 km from
the nearest mapped house. It shares its rules with the bomber escort: `src/sim/escort.ts` holds them, `src/sim/transport.ts` only what differs.

- **Slow and alone.** 270 knots, against 430 for the bombers, and 380 m above the ground for the drop. There is no second one: losing it loses the mission on every level.
- **Tough.** Badly hit, it flies on to the drop zone, only slower. Its four engines count in pairs, left and right.
- **Fighters**: one on Cadet, otherwise two, come in from the sea before the drop, the second 8 km behind the first. Another comes from the south-east on the way back.
  Two at the same moment could not be beaten alone (1 of 24 won), so they arrive one after the other.
- **Balance** with the same autopilot, 24 seeds each: Cadet 24 won, Pilot 13 alone and 18 with Two, Veteran 13 with Two. Staying over the airfield: 1 of 48.

### The defector (built)

In Finnish Lapland, in an invented crisis. A Russian pilot has turned west, alone in a two-seat MiG-31, and wants to land at your airfield.
MiG-29s are sent to stop him. On the radio he is called Guest. `src/sim/defection.ts` holds the mission, on the rules of the escorts.
Changed on 27 December 2026: before, other MiG-31s hunted him with long-range missiles, and you had to find out who was who while they already fired. That was too hard and too short.

- **Find him.** He is the only contact, 150 km out, and STEER leads to him. Radar only reads that he flies a MiG-31. He carries no missiles under the belly and rocks his
  wings when you come within 12 km. The camera sees that from 8 km (14 km with the pod), your eyes from 2.5 km. Nobody shoots yet.
- **Escort him.** You have 45 seconds beside him. Then the first group comes from one side, 23 km away: two MiG-29s, one on Cadet. If nobody finds him, they come when he is 60 km from home.
- **Fight.** MiG-29s from a base near the border, with heat seekers and a cannon only: a short-range fighter, which a MiG-31 is not. The second group comes from the other side 35 seconds
  after the first one is beaten, or when he is 38 km from home: two, one on Cadet and three on Veteran. A fighter with you behind it, or near it, turns on you. He has flares, but no weapons.
- **Bring him home** until he is 14 km from the airfield, about nine minutes after take-off. Then he is covered.
- **Russian MiG-29**: the model of the Ukrainian one in darker grey-green, with a plain red star and four heat seekers.
- **He lands first**, rolls out, leaves the runway and parks. Then you land. If you shoot him down, the mission is lost. He always ejects safely.
- **How the MiG-29s fight** (changed after the first test flights: they were faster than a loaded Gripen, yet radar missiles picked them off from 10 km). They travel without afterburner,
  about 950 km/h against 1,140 for the loaded Gripen, and light it only in a fight or to get away from a missile. The first of a group goes for you, the others for him. A jammer lets radar missiles
  lock only from about 9 km (15 km on Cadet, 8 km on Veteran), until their electrics are hit. They also turn harder and dodge better than the fighters of other missions.
- **Balance** with a simulated pilot that flies the real controls and steers with keys, all or nothing and a quarter of a second late, with the gun aiming help and Two, 24 seeds each:
  Cadet 23 won, Pilot 16, Veteran 14. Most losses are lost dogfights. With smooth steering and Two it still wins 12 of 12 on Pilot and Veteran; alone 11 and 5.

### Stop the bomber (built)

Over Lofoten, in an invented crisis. Russia has sent a Tu-95 with four cruise missiles against your airfield, with two Su-35s to protect it (one on Cadet).
`src/sim/bearHunt.ts` holds the mission, on the rules of the dogfight.

- **The clock is a place**, not a countdown: the bomber launches 45 km from your airfield, about 7 to 9 minutes after the alarm. Loading uses the same time:
  six missiles take 90 seconds, two take 30. Every engine you stop slows the bomber and moves the launch back.
- **The bomber** has parts like every other aircraft, and four engines. Two to four missiles usually bring it down, never one alone. Heat seekers go for the engines, but flares can fool them.
  It jams, so a radar missile locks only from about 15 km. One good cannon pass costs it about a third of its fuselage. The tail gun covers 34 degrees to each side behind it, out to 1.4 km.
  Its gunner needs one to two seconds to find you before the first burst, and again if you were out of its sight for more than a second, so a quick pass from behind can work.
- **The fighters** need not be shot down. One comes to meet you if your radar gives you away, the other stays with the bomber until you are near. They fire radar missiles
  at whoever flies straight in, and go back to the bomber if you draw them far away.
- **Last chance**: it launches one missile after another. Stopping the bomber stops the rest, and stopping all of them still wins, for fewer points.
- **Balance** with a simulated pilot that flies the real controls, 40 seeds each. Straight for the bomber: Cadet 40 won, Pilot 28 alone and 37 with Two, Veteran 20 with or without Two.
  With a silent radar and from the side: Cadet 39, Pilot 28, Veteran 32. Only two missiles and the cannon: 27, 17 and 1. Fighters first: 30, 0 and 0. Staying over the airfield: 0.

### Clear the way (built)

An invented crisis in Lofoten: a landing on an empty shore, protected by radar-guided air defences. Two Norwegian F-35s, call sign Falk, take the
radars out, and you and Two bomb the supplies behind them. The first mission with a second friendly group; the plan for more is in `CAMPAIGNS.md`.
Rules in `src/sim/corridor.ts`, the F-35s in `src/sim/pair.ts`, their model in `src/render/f35.ts`.

- **Meeting**: STEER leads to MEET. Falk waits there for 90 seconds, then goes in without you. Loading takes time, and they do not wait for that either.
- **How high the friendly groups fly** follows from their job. Falk works at 5,200 m: radars hardly see an F-35, and hunters reach further from up there. Fighters on
  patrol fly at 5,200 m or higher too. Low, at about 2,600 m, fly Yavir, because radars see a MiG-29 from far away, and Korp in *Four from two fields*, because that attack is a surprise.
  The high ones leave condensation trails; the low ones are found with Shift+Q, on AIR and on the map. Balance of Falk at 3,200 and then 5,200 m, 72 seeds: Pilot 68 won and 68, Veteran 49 and 46.
- **Corridor**: once no radar works, height is safe for 7, 5.5 or 4.5 minutes by level. Then Falk goes home and a new radar arrives. On Pilot and Veteran
  a hidden radar switches on earlier. Two keeps the bombs until the corridor is open, unless Falk has given up.
- **Falk can fail or be lost**: four radar hunters between them, which may miss a silent radar. Radars see an F-35 only from close by, or for a while after it opens
  its weapon doors. They are hit, damaged and shot down by the same rules as Two. The distances are our own estimates, not published figures.
- **Task**: all supply dumps. Falk never attacks them, so staying at home never wins. The landing ship is extra.
- **Places**: three real shores, chosen by the seed. Supplies lie more than 1.2 km from every mapped house, radars more than 700 m.
- **Balance** with a simulated pilot that flies the real controls, 24 seeds each: with Falk: Cadet 24 won, Pilot 23, Veteran 20.
  Without Falk: 23, 13 and 10.
- **Speed**: the rules take about 0.025 ms of the 16.7 ms a frame has. The things on the shore are drawn from 30 km. Not yet measured on an iPad.

### No time limits against air defences (29 December 2026)

Hunting radars and using the hills takes time, and a countdown turned that into an arcade game. So the clock is gone from *Ground strike*, *Radar hunt*, *Clear the way*, *Four from two fields*,
*The depot*, *The command post*, *The airfield*, *Cover the advance*, *Hornets* and *Open door*. Fuel, weapons and the defences are the limits; landing for more and going back is allowed.

- **Still timed, because something is really on its way**: landing ships, the column, the train, the convoys at *The bridge*, the searchers in *Bring them home*, and everything that flies.
- **Still there, but it does not end the mission**: friends wait 90 seconds at MEET, a new radar closes the corridor or the door, and an alarm brings up fighters.
- **Balance** without the clocks, simulated pilot, 12 seeds each, so only a rough picture:

| Mission | Pilot | Veteran |
|---|---|---|
| Clear the way | 12 won | 9 |
| Depot | 12 | 8 |
| Command post | 11 | 7 |
| Airfield | 12 | 6 |
| Cover the advance | 8 | 7 |
| Hornets | 8 | 7 |
| Hornets, landing the helicopters whenever fighters are near | 11 | 4 |

### Searching in the ground strike (31 December 2026)

The launchers and the depot were known exactly on the runway, so they were on the radar page before the radar could see them. Now the
scouts only name an area (a circle of 2 km, up to 1.3 km wrong), and STEER leads there. The radar finds a vehicle from 15 km in front of the
nose with no hill in between, eyes from 9 km, or 12 km with the pod. What was found stays, and is called KNOWN instead of REPORTED.
The late truck is watched by the scouts, so STEER leads to it, but it shows as a contact only once found. The three sites behind ridges
keep an exact place to steer to, because plain bombs are thrown there unseen; it is no contact either. The ship strike is unchanged.
Balance on Pilot, 24 seeds each: low attacks won 21 before and after, high ones 9 before and 8 after.

### Raids across the border (built)

Three single missions north of Sumy, step 2 of the plan in `CAMPAIGNS.md`. Everything attacked is invented; the land, the railway and the border are real.
Shared rules in `src/sim/border.ts`, models in `src/render/freight.ts` and `src/render/earthworks.ts`.

- **Knowing before bombing.** Nothing is marked for you. The target camera tells what something is from 6 km, or 10 km with the sensor pod; your eyes from 2.3 km.
  Two attacks only what you have recognised. Bombs on the wrong target cost points.
- **The depot** (`src/sim/depot.ts`): a temporary one, hidden along the real edge of a wood. 6, 8 or 10 bays behind walls of earth, of which 2 or 3 are full. Dirt tracks join them to the nearest real road.
  The map shows only a circle. First you find the bays, then the target camera has to rest on one for 3 seconds to tell full (stacks under a net) from empty (the net is down), and only then are your weapons released for it. A lorry alone proves nothing on Pilot and Veteran.
  Places and tracks are in `src/sim/depotPlaces.ts`, models in `src/render/earthworks.ts`, tracks in `src/render/dirtTracks.ts`. *Open door* still has concrete bunkers.
  One heavy bomb is enough, thrown from low down or dropped. Shells then go off for 24 seconds, hurt anyone too close, and may set off the next full bay.
- **The train** (`src/sim/train.ts`): it runs at 54 km/h on one of two real lines and is out of bounds once it reaches the town. Without its engine it stops; a destroyed wagon holds up
  those behind it, while the front rolls on. Then a second engine comes. Pilot and Veteran have wooden tanks among the real ones.
  In the single mission one or two helicopters fly beside it. They come to meet you, fire heat seekers (one each, two on Veteran) and turn back before they lose the train. They are no part of the job,
  but every load brings heat seekers of your own. The campaign has no helicopters.
- **The ghost train** (`src/sim/ghost.ts`): a second train mission, where you have to find the train, and then one wagon on it. Partisans broke the rails, so it cannot leave, but it may be on either of two lines.
  An old sighting is a circle on the map; it may be an old empty train on the other line. High up you hear the real one on the radio every two minutes or so, but then you are seen as well.
  One of the covered wagons hides a missile launcher, the others only lorries. The camera tells them apart from 3.5 km (6 km with the sensor pod), your eyes from 1.8 km. Only the launcher counts, and lorries hit by mistake cost points.
  It creeps and stands in turns, always 500 m or more from any house. The Pantsir on one of its wagons keeps its radar off until somebody is close. Whoever searches for too long is reported, sooner when flying high, and one or two fighters come. Two can search from the other end (J, 8).
- **The command post** (`src/sim/command.ts`): radio vans and a tent under nets, backed into the real edge of a wood. You know only a circle 6 km wide and search along the trees and the dirt tracks (`src/sim/campPlaces.ts`).
  You search with the camera in your own hands (Shift+F, `src/sim/searchCamera.ts`) while the jet holds a level circle (Shift+O, `src/sim/circleHold.ts`), and mark spots with Space. Nothing is pointed out to you.
  The heat picture is honest: generator and engines bright, vans lukewarm, nets and deserted camps cool. Rocks, deer and burnt-out trucks are warm too (1, 2 and 3 of them by level). Leaves hide everything unless you look from the open side or steeply down. The woods are dense enough that the picture agrees: from behind, the post shows only from about 35 degrees.
  On Pilot one and on Veteran two abandoned camps look alike from far away, and a few tracks lead to nothing. Its radio narrows the circle, but only if you are high enough to hear it, and from far away the circle stays wide.
  Whatever you find stays on the map: CAMP? until you have looked, then POST or EMPTY. It is soft: one plain bomb or a burst of rockets. The job ends only when you have looked at it again after the smoke.
- **Places**: depots lie more than 1.9 km and camps more than 1.2 km from every mapped house, the stretch of railway and the radars about 500 m. All targets are on the Russian side.
- **Balance** with a simulated pilot that flies the real controls, 24 seeds each, standard load. It knows the rules and does not hesitate, so people will win less often.

| Raid | Cadet | Pilot | Veteran | Pilot, without Two |
|---|---|---|---|---|
| Depot | 24 won | 24 | 14 | 20 |
| Train | 24 | 24 | 16 | 22 |
| Command post | 24 | 23 | 21 | 22 |

The command post was counted before the search camera. Since then the simulated pilot marks what it can see after three seconds, and still meets the limits in `tests/commandFlown.test.ts`; the table has not been counted again.
The table shows the train as it was before the helicopters. Since they came (12 seeds each, standard load) it is won 12, 11 and 7 times; without the helicopters 12, 12 and 6. The weakest loads on Veteran are won only 1 to 3 times out of 12.
The ghost train is won 12 times out of 12 on Cadet and Pilot and 11 on Veteran, but a person has to recognise the train and the wagon, which the simulated pilot does at once.

### The airfield and the glide bombers (built)

Two single missions north of Sumy, step 3 of the plan in `CAMPAIGNS.md`. In both, a Ukrainian pair from another field meets you and goes in with you, or without you
after 90 seconds. The pair flies, breaks and can be lost by the same rules as Two. The situations and the airfield are invented.

- **The airfield** (`src/sim/airfield.ts`, scenery in `src/render/field.ts`): the Su-34s that attack Sumy are parked there. Two MiG-29s ("Yavir") take the radars with four hunters,
  you and Two take the bombers. Pilot has two and Veteran three wooden jets among them: flat sides, no wheels, no bombs. Two attacks only jets you have looked at.
  - *Alarm*: once a radar has followed you for five seconds, or something burns, Su-35s take off. Burn them on the ground first, or cut the runway with a heavy bomb:
    nobody takes off then.
  - *Fuel store*: its fire spreads to the two jets beside it.
  - *Places*: three level fields in Russia, more than 1.8 km from every mapped house. No airfield stands there in reality.
- **The glide bombers** (`src/sim/glideHunt.ts`): Su-34s come in at 9,000 m and drop from 46 km. The troops can stand one drop, not two. Two F-16s ("Kalyna") take on the Su-35s with four missiles.
  Since 2027-01-01 the ground radars give only an area for each wave: a dashed circle on the map with REPORTED, how many, how high and how long ago. It is renewed every 20 seconds and grows from about 5 to 12 km in between.
  The radar page stays empty and no target is chosen until your own radar or eyes find them. STEER leads to MEET, then to AREA. A contact you lose stays as your own mark for 30 seconds, then the circle returns. The second wave is a new report by radio.
  The F-16s read types with their radars from 70 km, tell you once, and only then go for the fighters. The radar page shows the names beside the marks. Dropped glide bombs fly for about three minutes, show on your radar from 18 km, and can be shot down. A drop counts only when a bomb hits.
  - *Turning them away counts*: a bomber turns from your missile or your lock and comes back. After 60 seconds of that on Cadet, 90 on Pilot and Veteran, it gives up.
  - *Our air defence* near the border has two or three missiles left, for a fighter that follows you there.
- **New models**: Su-34, MiG-29, F-16, wooden Su-34, fuel store, and the airfield. Parked jets stand on their wheels, and a burnt one lies there black.
- **Balance** with a simulated pilot that flies the real controls, 24 seeds each, standard load. People will win less often.

| Mission | Cadet | Pilot | Veteran | Pilot, without Two |
|---|---|---|---|---|
| Airfield | 24 won | 24 | 17 | 8 with guided bombs, 24 with glide bombs |
| Glide bombers | 24 | 23 | 15 | 20 |

Staying at home in the glide bomber mission lost all 24 on Pilot. Speed on an iPad has not been measured.

### Cover the advance (built)

Step 4 of the plan in `CAMPAIGNS.md`, rules in `src/sim/advance.ts`, models in `src/render/gunship.ts`. Ukrainian troops cross 4.6 km of open fields in occupied land; at least four vehicles have to get through.

- *Three lines* of dug-in tanks and carriers lie under nets. The troops mark a line when they are near and stop until it is silent. Their own fire destroys armour only while you are within 17 km, so waiting at home never wins. The cannon does nothing to a dug-in tank.
- *Helicopters* stop 3.6 km away and guide their missiles all the way: one that has to run, or falls, misses. A bomber comes in low and drops once.
- *Places*: four in Ukraine, more than 1.5 km from every mapped house.
- *The fight on the ground* looks like tanks and carriers, not bombs: a flash and smoke at the muzzle, a tracer, bursts of seven rounds from carriers, a spurt of earth or sparks where they land. From far away it is drawn at most three times its size; it used to grow with the distance, to 450 m seen from the airfield. Nobody shoots before the troops set off.
- *Soldiers on foot* with shoulder-fired missiles hide 380 to 800 m beside a line (`ADVANCE.team`, model in `src/render/ambush.ts`): one team with one missile on Cadet, one with two on Pilot, two with one each on Veteran. They follow heat, reach 3 km from behind (4.2 km with the afterburner lit) but only 40% of that from ahead, and must see you for 20, 17 or 14.5 seconds in all. They forget slowly, so one fast pass is safe and a second is not.
  Only the smoke gives them away, or a look from within 700 m. After that they can be chosen, and Two protects you from them on request. Troops that pass them take them prisoner. They have dice of their own, so a seed is otherwise the same as before.
- *Balance with the soldiers*, simulated pilot: Cadet 22 of 24 won, Pilot 23 of 24, Veteran 48 of 96. The same battles without them: 23, 23 and 45. With two missiles each on Veteran it was 36.
- **Balance**, simulated pilot, 24 seeds, soldiers included: Cadet 23 won, Pilot 19 (8 without Two), Veteran 15. Staying at home lost all 24 on every level.
- The enemy guns hit the troops less often on Cadet (20%) than on Pilot and Veteran (24%). It used to be 30% on Cadet by mistake.

### The Border campaign (built)

Ten days on a situation map like the valley's, rules in `src/sim/strip.ts`. A strip 12 km deep is half free. The story and the strip are invented.

- *Each day* offers up to five tasks: advance, glide bombers, depot, train, command post, airfield, and on some days the bridge or a rescue. You fly one, Two may take another, the rest happens without you.
- *The front* moves 2 km forward when an advance succeeds; the troops then rest a day. Glide bombs that nobody stops push it back every second evening.
- *What lasts*: the depot stops glide bombs for two evenings and leaves air defence short of missiles; the command post takes away helicopters and radars for two days; trains (days 2, 4 and 7) add
  a dug-in vehicle, or take one away if stopped; burnt bombers and lost MiG-29s and F-16s do not come back.
- *The bridge* is offered on days 2, 5 and 8, unless a pilot needs rescue that day. While it is cut, for two days, at most two glide bombers come, they cannot push the troops back, no tanks arrive, and air defence is short of missiles. Two can try it alone.
- *A rescue* is offered the day after an allied group lost a jet, and once between days 4 and 6 for a MiG-29 pilot. It lasts one day and needs you. Success gives the group a jet back, if it has lost one, and the troops stand firm through one evening of glide bombs.
- *The end*: a last attack near the border, at the latest on day 10, with whatever MiG-29s are left. After day 10 the mud stops everybody. It never claims to win the war.
- **Balance**, 200 simulated campaigns: a good pilot who plans ahead wins about 7 of 10, a fair one 3 of 10. Only raiding or only defending wins about 4 of 10 even for a good pilot. The chances per mission in this simulation are estimates based on the mission balance.

### The bridge and Bring them home (built)

Both are flown over the Sumy border. Models in `src/render/pontoon.ts`.

- *The bridge* (`src/sim/bridge.ts`): an invented floating army bridge at one of three real places on the Seim, more than 2 km from every mapped house. Two convoys cross it, with quiet minutes between them. Two heavy bombs that hit cut it; once the second convoy arrives, it is too late. A convoy that loses a vehicle stops for 40 seconds, two minutes at most.
- *Bring them home* (`src/sim/rescue.ts`): a pilot hides in one of three real fields in Ukraine, more than 2.5 km from every mapped house. The rescue helicopter, Leleka, goes in only when you are there and stops in front of guns that it knows of. Searchers drive towards the pilot, one gun may be hidden, and attack helicopters come for Leleka. One that has to run from your missile misses.
- *Attack helicopters* here and in *Cover the advance* share their rules in `src/sim/flyers.ts`. The pilot is shown only by a parachute and white smoke.
- **Balance**, simulated pilot, 24 seeds: *The bridge* Cadet 24 won, Pilot 24, Veteran 17; *Bring them home* Cadet 24, Pilot 18, Veteran 11. Staying at home loses both. Ignoring the attack helicopters won 3 of 16 on Pilot.

### Hornets (built)

A single mission over the Sumy border (`src/sim/hornets.ts`, model in `src/render/hind.ts`). It is not in the campaign yet. Four of our own Mi-24s, Shershen, destroy air defence radars one after the other. You keep the fighters away.

- *The ground*: three sets of real open land. Radars stand 2.2 km or more from every mapped house. The helicopters fly 18 m high on ways where radars see them for a few hundred metres at most; tests check both.
- *Circles*: each radar guides missiles inside 8.5 km. The fighters wait in there between attacks when you are near. A circle goes with its radar.
- *Fighters*: two Su-35s on Cadet, three otherwise, never more than two at a time on the helicopters, and announced more than 40 seconds before the first shot. They attack in passes, turn on you within 8 km, and go home after five minutes or without missiles.
- *J*: a short press orders Two, holding it tells Shershen to land or to go on. On the ground they are hard to find. Two does not follow fighters into a circle.
- *Hidden gun* on Pilot and Veteran, beside the last part of the way: destroy it, or they need about 40 seconds to find a way round.
- *Without missiles* the helicopters leave the remaining radars to you.
- *Won* when every radar is down and two helicopters are back.
- *Changed from the plan*: Veteran has three fighters instead of four, because with four the simulated pilot won only about 1 in 5.
- **Balance**, simulated pilot, 24 seeds: Cadet 23 won, Pilot 17 (15 without Two), Veteran 9. Staying at home won 2, 0 and 2. With crude, late key presses: Cadet 15, Pilot 2. The same hands won 8 and 6 of 12 in *Wild geese* and 1 of 12 in *Road base* on Pilot, so Pilot is hard on a keyboard.

### Rooks (built)

A single mission over the Sumy border (`src/sim/rooks.ts`, model in `src/render/su25.ts`). It is not in the campaign. Su-25s come low to bomb our troops. You get a rough area and a direction, go there and search. Two of them are a pair, and often a second pair comes from elsewhere.

- *Different each time*: three of six positions on real open land, 2.5 km or more from every mapped house; a bearing between 15 and 68 degrees, always starting on the Russian side, with a bend on the way; the time; a second pair from another side for another position. The second pair is heard one to two and a half minutes after the first, or 20 seconds after the first is dealt with. The seed decides all of it, so a restart repeats the same attack.
- *Reports*: a circle on the map that always contains the pair, and grows until somebody hears them again. Some reports are old and say so. The first one comes 30 to 60 seconds after rolling with the usual load.
- *Search*: with the ground behind them, radar finds them only from 5.5 to 14 km (by level) and eyes from 2.3 km. Against the sky it is 24 and 5.2 km. Hills hide them. In the simulated flights, searching at 250 m found them earlier than at 900 m.
- *Two* searches where you do not (8 on J, or J alone while nothing is found), changes to a new area when one is reported, says what it finds, and stays behind it until you order the attack.
- *The Su-25* swerves low when it sees you, hears your lock or has a missile near, and drops flares. The one you do not chase may turn on you with heat seekers and cannon. Armour weakens hits. One that is badly hit, or chased for 80 seconds in all, drops its bombs in a field and goes home, which counts as stopped. For the last 5.5 km it no longer turns away.
- *Veteran*: one of our own Su-25s may be about, sometimes with a broken transponder. The radar cannot tell the two apart. Shooting it down loses the mission.
- *Won* when nobody comes any more and the troops were bombed once at most.
- *Speed*: they come in at 195 m/s (700 km/h) with bombs. It was 215, which left hardly any time between finding them and the bombs.
- **Balance**, simulated pilot, 48 seeds, flights won, and in brackets those without a single bomb on the troops: Pilot 48 (42), Veteran 47 (38). A slow pilot, 35 seconds late and never sending Two: Cadet 48 (48), Pilot 44 (36), Veteran 38 (29). At the old speed: Pilot 45 (33), Veteran 39 (31), slow pilot 38 (27) and 35 (26). Staying at home never won on Pilot. `ROOKS='pilot|plan' SEEDS=24 OUT=file npx vitest run tests/rooksBalance.test.ts` repeats this.

### The owl (built)

A single mission off Gotland, in an invented crisis (`src/sim/owl.ts`, models in `src/render/globaleye.ts`). It is not in a campaign. **This section gives the surprise away.**
A Swedish S 106 GlobalEye, call sign Uggla (owl), circles 62 km north-east of the airfield at 8,500 m and sees every aircraft from the Gulf of Finland to Kaliningrad. You and Two guard it.
Saab gives the radar a range of 650 km. The model's proportions were worked out from six photographs, two of them on [Saab's page](https://www.saab.com/products/globaleye).

- *Flying on its eyes*: with your own radar silent, what Uggla sees is on your displays, marked UGGLA, and it guides your radar missiles (`told` in `src/sim/weapons.ts`). Nobody hears you coming. If its radar goes off, you need your own again.
- *The enemy's problem*: nobody can take off unseen, and jamming and decoys protect Uggla from missiles fired from far away. So somebody has to come close, and hide in plain sight.
- *The surprise*: Cargo 71, a civil flight that Uggla knows and lets pass, comes through as every day. Two Su-35s (one on Cadet, three on Veteran) fly close below it, in its echo. Two fighters from the south-east (one on Cadet) are only the bait: they come, turn away before you reach them, and return.
- *Clues*: the cargo flight is early, two extra trails hang below it, and on Cadet and Pilot Uggla mentions an echo larger than yesterday.
- *Finding them early*: fly there and look (3.5 km by eye, 7 km with the camera, 12 with the pod, 24 km with the narrow radar search), or send Two (J, then 8). Then they break away far from Uggla, and the bait goes home, because without the surprise the plan is worth nothing.
- *Finding them late*: 14 km from Uggla they break out. After a few seconds it switches its radar off and dives for home. Hold them off until all are 40 km away, and it climbs back to its post.
- *Ends*: Uggla on its post again is full success. Uggla home safely, but its post lost, is a smaller one. Losing Uggla, never joining it, or shooting down the cargo flight loses the mission. Everybody aboard always gets out.
- *No clock*: the enemy waits until you have joined Uggla, for seven minutes at most.
- **Balance**: simulated pilot with Two, 12 seeds each. The first number is Uggla back on its post, the second Uggla saved in any way.

  | | Cadet | Pilot | Veteran |
  |---|---|---|---|
  | Looks at the cargo flight | 12, 12 | 12, 12 | 9, 9 |
  | Sends Two to look | 12, 12 | 11, 12 | 10, 10 |
  | Stays with Uggla | 12, 12 | 7, 10 | 4, 11 |
  | Chases the bait | 3, 12 | 5, 8 | 2, 3 |
  | Stays at home | 0, 0 | 0, 0 | 0, 0 |

  With crude, late key presses: looking 12, 12 and 6 on the post, sending Two 12, 8 and 2, staying with Uggla 7, 2 and 0. Veteran is hard on a keyboard.

A wingman sent to look at something far away used to creep up on it at formation speed and never arrived if it was coming the other way. Beyond 9 km Two now flies straight there (`approach` in `src/sim/wingman.ts`), in every mission.

### Wild geese and The long night (built)

Step 5 of the plan in `CAMPAIGNS.md`. Both are defences in an invented crisis. Shared rules in `src/sim/heavies.ts` and `src/sim/tu95.ts`.

- *Wild geese* (Lofoten, `src/sim/geese.ts`): four to six Tu-95s in two waves, with three to five Su-35s ahead of them. You have two wingmen: Two stands to your left on the runway and Three to your right. They roll when you roll and climb with you (`PAIRED` in `src/sim/wingman.ts`; Two does this on every mission). You meet two Norwegian F-35s, Falk. They go ahead while STEER holds you at HOLD. When they are near the fighters, Falk calls you closer: HOLD then moves along 14 km behind the dogfight (`stand` in `geese.ts`), so the fight is ahead of you and the bombers behind it. Falk calls when the fighters are gone, or two minutes before the launch, 45 km out, at the latest. Then you, Two and Three take the bombers. Q ends the waiting at any time. Away from the enemy the F-35s turn at about 3 G, building up over two seconds (`cruise` in `src/sim/pair.ts`); hard turns are for the fight.
- *Between the waves* the radio tells you to land and rearm if you have fewer than four missiles left and at least 150 seconds until the next launch (`rearm` and `advise` in `geese.ts`). It comes once for each later wave, also when you have chosen a target yourself. Whoever chases the second wave with the last missiles is too far out to protect the airfield.
- *Two wingmen*: `crews` in `src/sim/sortie.ts` says who flies. An order on J goes to both; 9 in that menu chooses Two only, Three only or both. They choose different targets, and enemies treat both like you. Without a jet for a wingman, neither flies.
- *Their cannon* (`CANNON` and `strafe` in `src/sim/wingman.ts`): a wingman without missiles can still shoot down cruise missiles, here and in every other mission that has them. It flies in 400 m behind one, low, and fires short bursts from 800 m. 120 rounds are enough for about two to four. It does nothing against bombers, fighters or drones. A wingman on your wing with empty rails offers it once on the radio; J sends it.
- *The dogfight* (`src/sim/sweep.ts`): the F-35s fly by the same rules of lift and speed as the Su-35s. Missiles that were seen coming from far away are shaken off by both sides 85 times in 100, and nobody fires the cannon head-on, so they have to turn in behind each other. The Su-35s aim worse at an F-35, because their radar hardly holds it. Damage by parts decides, and Falk can lose. The fight is drawn to a moving place ahead of the bombers (`arena` and `herd` in `geese.ts`), except while somebody has a shot, is being chased or evades. Measured: usually 9 to 16 km ahead of the bombers and behind them 0 to 4% of the time (19 to 37% before), about 2 km below them, and 15 to 21 km from you while you wait.
- *The long night* (Lapland, `src/sim/longNight.ts`): drones and decoys, then cruise missiles, then bombers. Two Finnish F-35s, Haukka, come for the bombers' fighters. Landing in between rearms you.
- *Bombers*: one hit by any missile, or one that the cannon costs an engine or damages badly, drops its missiles into nothing and goes home. A message says whose missile hit and what it did. They jam, drop flares that work best from ahead, and have a tail gun.
- *Decoys* look like drones until somebody is 2.5 km away. The *radar station* stands in a clearing on a hill; without it, reports from the ground come rarely.
- **Balance**, simulated pilot, 24 seeds, since one missile hit is enough for a bomber: *Wild geese*, 48 seeds: Cadet 48 won, Pilot 43, Veteran 33 since the wingmen use the cannon on cruise missiles (48, 33 and 24 with the same rules without it). Before that: Cadet 48, Pilot 42, Veteran 23, by a pilot who follows the call to rearm between the waves (48, 38 and 13 without the call, by one who chases the second wave); *The long night* 24, 24 and 19 (24, 16 and 13 before); *Road base* 24, 23 and 7 (24, 24 and 12 before). Fewer bombers launch on Pilot and Veteran. In *Wild geese* the one-hit rule itself does not make Veteran harder: measured before the dogfight moved ahead of the bombers, a pilot who always went home after the first wave won 27 of 48 with it and 26 without it. The losses came from chasing the second wave with the last missiles; keeping out of the tail guns did not help. In *Road base*, with some habits of the simulated pilot corrected for both rules, Veteran is 8 against 10. Staying at home lost every mission measured in the two first ones.

### Northwester (built as a single mission)

A large air battle over Lofoten (`src/sim/northwester.ts`). Falk holds the left, Haukka the right, Korp the coast, and you and Two stop two waves of Tu-95s in the middle. Rules, numbers and what is still planned are in `CAMPAIGNS.md`.

### Four from two fields and Road base (built)

- *Four from two fields* (Lofoten, `src/sim/four.ts`): two landing sites under one air defence, which cannot look at both groups at once. Two Swedish Gripens, Korp, meet you and wait 90 seconds. They go for the second site when you are 16 km from yours, or alone after two and a half minutes. There is no time limit (removed on 2026-12-29: it left no time to hunt the radars and use the hills): the supplies stay, also after the first hit, and you may land for more weapons and fuel and go back. Only the loss of your jet ends the mission. What Korp misses you may finish. Rules shared with *Clear the way* are in `src/sim/beachhead.ts`.
- *Road base* (Lapland, `src/sim/roadBase.ts`): bombers in two waves. Soon after take-off your runway is hit, and a 2.5 km straight of a real road, 28 m wide, becomes your base: STEER, landing guidance, tower and ground crew move there. A drone looks for the road; once it has found it, every third missile goes there. If the road is lost, half of the runway at home opens again.
- *The road strip* (`ROAD` in `src/sim/terrain.ts`, `src/render/roadStrip.ts`) can be used in free flight too.
- **Balance**, simulated pilot, 24 seeds: *Four* Cadet 24 won, Pilot 18, Veteran 11; *Road base* Cadet 24, Pilot 24 (20 without Two), Veteran 12, before one missile hit was enough for a bomber (newer numbers under *Wild geese*). Staying at home lost every mission measured. Without Korp, *Four* was not won in 12 tries. Since its time limit is gone, 24 seeds each: Cadet 24, Pilot 24, Veteran 15, and every loss is a jet shot down.
- On Pilot the first wave of *Road base* is one bomber, not two. With late, key-like steering that raised the wins from 14 to 29 of 32.

### The North campaign (built)

Ten days over Lofoten, Lapland and Gotland, rules in `src/sim/north.ts`. The table shows the region of the chosen task; the list has all of them. Nobody here attacks Russia.

- *Goal*: drive out both landings in Lofoten and any on Gotland. From day 5 on, once none is left, the long night comes. Winning it wins the campaign. After day 10 a second fleet arrives.
- *Each day* offers up to five tasks: bombers, landing ships, a landing site in Lofoten, a column on Gotland, fighters over Lapland, or a transport. Unmet bombers cost the airfields 40%, unmet ships land on Gotland.
- *What lasts*: the other side has twelve bombers, and every one stopped is missing later, up to the long night. Only one Finnish F-35 comes while fighters control Lapland. Norwegian and Finnish F-35s have four jets each. A transport lets Gotland stop one landing alone and brings weapons.
- *Both landings at once*: from day 3, if you have left both sites alone and nobody is on Gotland, you can fly *Four from two fields* and clear Lofoten in one day. If either Swedish jet is lost, they do not come again.
- *Bombers over Lapland* on days 5, 7 and 9 lead to *Road base*. Staying away costs nothing, but bombers stopped there are missing later. Losing the field costs 25%.
- *Two and your jets* follow the same rules as in the other campaigns. In the long night Two always stays with you, and so in the two missions above.
- **Balance**, 200 simulated campaigns: a good pilot who plans ahead wins about 8 of 10, a fair one about 1 in 3. Waiting for the Swedish jets works about equally well. Only fighting bombers never wins, choosing at random about half. The chances per mission are estimates from the mission balance.

### Silent ship (built)

A single, unarmed mission over the Gulf of Riga; a Baltic campaign may follow later. The idea comes from TFX. In this
invented crisis one cargo ship has switched off its identity signal and is heading for a power cable on the sea bed.

- **Finding it.** Ships that send a signal are green on the map, with their names. The others are amber once your radar
  finds them. Eyes and camera tell a fishing boat from a cargo ship; only the stern tells which cargo ship it is.
- **Proving it.** X takes a picture: below 1,300 feet and within 700 m, or 1,300 m with the sensor pod. The right ship has
  a painted-over name on its stern and its anchor in the water at the bow. One picture from behind and one from ahead
  are needed. Close behind or ahead of a ship, the target camera looks at that end of it.
- **Two** can look at a ship for you, twice.
- **The end.** Won when both pictures are taken and you have landed; the ship then stops. Lost when it reaches the cable.
  Nobody shoots. Flying closer than 60 m to any ship costs points.

| Level | Silent cargo ships | Silent fishing boats | Ships with a signal | Time until the cable | Radar finds ships from |
|---|---|---|---|---|---|
| Cadet | 2 | 1 | 4 | 18 min | 24 km |
| Pilot | 3 | 1 | 5 | 15 min | 20 km |
| Veteran | 4 | 2 | 5 | 13 min | 15 km |

A simulated pilot won all 24 missions on each level, with and without the pod. It usually had 10 minutes left on Cadet, 6 to 7 on
Pilot and 4 to 5 on Veteran. A person will need longer. The rules are in `src/sim/silent.ts`.

### Time of day and weather (built)

Mountains, clouds, trees, houses and aircraft throw shadows. The shadows of the mountains follow
from the real heights, and every cloud shadow on the ground belongs to a cloud you can see. Fair
weather has loose clouds above all peaks and thin ice clouds high up; low cloud is a closed layer
with soft bulges. If a computer cannot keep up, the game drops only the fine shadows close by, and
brings them back once it can. Fine trees go before them.

Evening, clear day, night and low cloud, chosen in the briefing, or for free flights in the simulator. Each mission
has a usual one, and a campaign goes through all four. At night windows and street lamps light up
on the real buildings; in Ukraine most stay dark, as in wartime. Under low cloud you break out
about 420 m above the airfield, so the ILS matters. Skies change only what you see: radars,
seekers and enemies work the same in all of them.

### Damage (built)

There is no percentage. An aircraft is made of parts, and a round damages what lies in its path: the first
part it meets, and a little of the next. A missile's warhead hurts what is near the side it goes off on.
Each part works, is damaged, or has failed.

| Part | Damaged | Failed |
| --- | --- | --- |
| Engine | No afterburner, 70% power, smoke | 45% power, may catch fire |
| Left or right wing | Slower roll, slow fuel leak | Turns less, pulls to that side; past that it breaks off |
| Fuel tank | Leak | Fast leak, may catch fire |
| Hydraulics | One circuit lost: no airbrake in flight | Weak controls |
| Electrics | Missiles lock slowly | No radar, no infrared sensor, no missile lock; the cannon still works |
| Radar | Still works | Infrared sensor and ground reports only |
| Fin | Weak rudder | No rudder, slower roll |
| Fuselage | Turn less hard | Close to breaking; past that the jet is lost |

- An undamaged, empty jet flies exactly as approved. Only damage and the load change that, and a badly damaged jet stays controllable.
- Fire: throttle back below 40% for four seconds to put it out. After 30 seconds it reaches the tanks. One extinguisher bottle holds the fire down for eight seconds, and then one second of low power is enough. Backspace, the JET page or the covered FIRE EXT button empties it. We found no source on whether the real Gripen has one.
- Leaking fuel is a broad, yellowish spray that streams from the hit wing along the path flown. Close behind the wing its curve is drawn stronger than true (`BEND` in `src/sim/trail.ts`), because the real one is too slight to see from behind the jet.
- Hard turns show in damp air (`src/sim/vapour.ts`): fine white lines from both wing tips from 5 G, fullest at 9 G, and mist over the wings above 7 G. Strongest low over the sea and beside clouds, gone in the dry air high up. The same rule holds for you, wingmen and enemy fighters. No streaks from the canards.
- A jet that goes through the speed of sound stands in a bell of cloud with a flat back edge (`src/sim/barrier.ts`, `src/render/cone.ts`), after photographs. It builds up from Mach 0.985, is fullest at Mach 1 and tears off 4 to 6.5 seconds later, even if the jet gets no faster. Half of it is left in dry air, where a real one would often be missing. The Mach number is the one on the JET page. You hear a double bang at that moment, once until you have slowed below Mach 0.97: in full from outside, as a deep thud in the cockpit, where a real pilot would hear nothing. In the fly-by view it comes when the shock reaches the camera, at every new place. Other fighters follow the same rule, the MiG-31 included, though here it never flies that fast. Su-35s and MiG-29s pass Mach 1 at full power above about 2 km. Their boom reaches you when their shock front does, softer and duller from further off, and not beyond 9 km.
- High up, jets, Bears and transports leave white condensation trails (`src/sim/contrails.ts`): from 4 km, fullest from 5 km, for 90 seconds. They bend with the turn, spread, and show a distant dogfight as circles in the sky. A Bear leaves four that join into two. Real ones often need 8 km; the lower limit is a choice, so that the fights show them. They change only what you see: no radar, missile or pilot uses them.
- A leak always leaves a last reserve. The ground crew repairs everything and refuels the jet.
- The JET page of the left display shows damage: the Gripen from above, amber for damaged and red for failed. It shows for
  five seconds after a hit that breaks something, and F selects it. The head-up display names the worst fault.
- **Heat seekers and enemy fighters** (`exhaust` in `src/sim/airframe.ts`, `DUEL.heat` in `src/sim/duel.ts`). A heat seeker goes off at the exhaust of the nearest engine that still runs and always stops it. Most fighters then break up; the others burn or limp home on one engine.
  Every missile that hits a fighter is seen to go off, also when the fighter flies on, and by both players in co-op. A radar missile still hurts whatever it goes off beside. Su-34s, Su-25s, your own jet, Two and allies keep the older rule for both kinds.
  Balance, 384 simulated dogfights each: Pilot 133 won before and after, Veteran 67 before and 58 after, which is within chance. A jet on one engine leaves slowly and keeps you busy, so the break-up had to be made likelier to keep the fights as hard as they were.
- Su-35s have two engines and can lose one. A few hits on a wing leave them trailing fuel and turning worse.
  They go home when something important fails, when two parts are damaged or when too much fuel is gone. One that burns blows up a little later.
- Two, the wingman, has the same jet with the same parts. With light damage Two goes on, slower or losing fuel, and says so
  by radio. Two goes home with a fire, a failed important part, two damaged parts, or too much fuel lost. If a wing or the
  fuselage breaks, or a fire wins (one in three do), Two is shot down and ejects; the jet falls and a parachute stays
  behind. About one missile hit in three does this. The damage page names Two's worst fault, and the debriefing lists the damage.
- Wingmen gain and lose speed by the same thrust, drag and lift as you (`src/sim/engine.ts`), and light the afterburner to catch up. Before, they could gain 300 km/h in 1.5 seconds
- The other friendly jets, the Su-25s, the Su-34s, the Su-57 in the fjords and the Su-35s beside a bomber fly by the same rules, each with the published weight, wing and thrust of its type (`PLANTS` in `src/sim/engine.ts`). An Su-34 turns gently once it gets slow, and goes lower to fly home on a hit engine
- Drones and cruise missiles have a warhead, guidance, engine, tank, wings and body. One cannon round does not stop one,
  about three do. A damaged engine or wing makes it slower, a leak stops its engine later, and with damaged guidance it
  misses the power station. Decoys are foam and break at the first hit. One missile still brings any of them down.
- Whatever is shot down counts at once, but nothing stops in the air: it keeps its speed and falls the way real ones do in videos.
  Without its engine a drone burns and holds level for a few seconds, then slants down at about 40 degrees. With a broken wing it
  rolls over and dives nose first. Without guidance it curves down under power. The target camera follows it for a few seconds.
- Drones come apart (`src/sim/breakup.ts`, `src/render/dronePieces.ts`, `src/render/debris.ts`). The cannon cuts off the wing it hit, or the tail with the engine. A missile takes a wing
  and usually the tail as well, and a warhead that goes off throws all pieces out of its fireball. The wreck rolls towards the missing wing, and without its tail it goes head over heels.
  A drone whose engine is hit loses its propeller, one without guidance a fin. Wings sail down in circles, engines drop fast, and burning pieces trail smoke.
  At the impact the remaining pieces jump out of the fire, bounce, burn for a while and stay on the ground, up to 90 of them. They hurt nobody and pass through houses.
  Cruise missiles come apart in the same way: the cannon cuts off a wing, or the tail with its tailplanes and the engine pod; a missile takes both; a hit engine drops off. Without its tail the rest goes over more slowly than a drone.
- Explosions follow the same videos: a white flash, a ball of fire that flies on with the target, burning pieces that fall in arcs,
  and dark smoke that stays. On the ground they throw up earth and go on burning for about 20 seconds.
  Seen in: https://www.youtube.com/shorts/CkIH7tQtjUw (burning drone), https://www.youtube.com/shorts/rs8Y_FvPQTo (drone hit by gunfire),
  https://www.youtube.com/shorts/SXH4HreDgUs (missile hit), https://www.youtube.com/shorts/HZnhz7PmMTY (cruise missile).
- Every cannon round shows where it lands. On land there is a flash, sparks that fly onwards, a spurt of earth and dust that
  drifts off; rock gives more sparks and snow a white spurt. On the sea, lakes and rivers a white fountain rises and sinks back into
  foam and mist. Rounds past the cannon's range hurt nobody, but fly on and land too. Hits on vehicles, ships and depots spark.
  Enemy rounds that come down leave the same marks. From afar the marks are drawn larger, so you can correct your aim by them.
- Vehicles fail when any important part does. Before that a damaged radar aims more slowly, a damaged gun fires less and a
  damaged truck drives at half speed. Ships lose their guns, radar or engine one by one, and sink when the hull gives way.
  A landing ship without its engine never reaches the beach, so it counts as stopped.
- Hits on every other aircraft flash too, on the first part in the round's way (`skin` in `src/sim/airframe.ts`, `glance` in `src/sim/weapons.ts`): fighters, bombers, transports, helicopters, drones and cruise missiles.
- **Missiles and the Tu-95** (`HOMING` in `src/sim/weapons.ts`, `batter` in `src/sim/tu95.ts`). Missiles do not fly at its middle. A radar missile follows an echo from one place on it, a different one each time,
  and its proximity fuse sets it off about 3.5 m from the first skin it comes near. Its splinters fly out on all sides: what is near catches most, what lies behind something else little, and they leave up to 14 holes.
  The blast strains the wing or the body, whichever caught the most. A heat seeker flies on to the exhaust of an engine that still runs, breaks it, and strains that wing instead of the fuselage. Every burst is seen, also when the bomber flies on.
  Of 400 bombers shot at from all sides, a radar missile used to break the fuselage of every one; now it is about 220, and a wing of the rest. They still need 2.8 radar missiles on average, or three heat seekers.
- The Tu-95 is hit where it is drawn (`src/sim/outline.ts`), from its wingtips to its tail gun. Each round flashes on its skin and throws off splinters.
  Holes stay, broken wings and fins lose whole sheets down to the spars, dead engines stand still and the dead tail gun hangs (`src/render/tu95Damage.ts`).
  A torn wing makes it hang to that side and slows it, a damaged tail makes it wander, without hydraulics it answers slowly, and without electrics its jammer is dead.
  After losing 2500 kg of fuel it turns back. A damaged tail gun fires half as often. Its nose radar has no use yet, so losing it only shows.
  Pieces come off it (`src/render/debris.ts`): every shell throws scraps of skin, a hit fin loses its rudder and then its tip, a wing its flaps, and a broken wing or tail falls as one piece.
  A fire burns where the hit was, not always on the outer left engine. Shot down with the cannon it bursts only where it breaks, 4 to 15 m across; a warhead makes that larger.
  The gun help goes for the part you point at (`SPOT` in `src/sim/weapons.ts`), and the lead circle shows which: an engine, a wing, the fin or the body. It stays there until you clearly point at another one.
  Balance of that, 40 seeds each, simulated pilot that always aims at the middle: straight for the bomber as before (39, 30, 18), silent from the side 39, 27 and 15 (before 39, 22, 15).
  With the cannon alone on Cadet it wins 4 instead of 22: the bomber falls about 7 seconds later, just after its first launch.
  Wings and body feel only 0.6 of a round (`frail`), so the cannon alone still takes about 90 to 120 rounds.
- Balance, same seeds before and after: 80 drone raids, 132 low raids, 192 strikes and 120 dogfights with Two were won equally often.
- Sources for the idea: hit location and internal systems as in DCS World, parts as in War Thunder, failures as in Falcon BMS,
  and Saab's own account of the Gripen, which flies well with six of seven control surfaces and stays controllable with five. The numbers are ours.

### What stays on the ground (built)

- `src/sim/scars.ts` keeps every impact for the rest of the mission, `src/render/scars.ts` draws it. A crashed aircraft leaves burnt ground, broken parts
  and a column of smoke: it burns fiercely for 2 to 10 minutes by size, then smoulders until you leave. Far away the smoke is drawn up to three times larger.
- Bombs leave craters: 10 m across for a 230 kg bomb, 7 m for a small glide bomb. They smoke for a minute and a half. The blast fells the trees around it, over four times the radius of the hole, so that you can look into the crater in a dense wood. Burnt stumps stay close to the hole, and broken trunks lie further out, pointing away from it (`src/render/timber.ts`). An aircraft that crashes in a wood does the same, and throws the trunks the way it was going.
- An enemy aircraft with a crew always leaves a wreck, even if it blows up in the air. A drone or cruise missile whose warhead goes off leaves only its scattered pieces.
- The sea and lakes close over everything. Not more than 80 marks are kept; craters go first.
- Large aircraft fall slowly and heavily: a Tu-95 without a wing rolls at about 25 degrees a second, a small drone at nearly 200 (`NIMBLE` in `src/sim/wreck.ts`).

### Blackout and redout (built)

- `src/sim/strain.ts` follows the blood in the pilot's head, `src/screens/sight.ts` draws it, in every view. Up to 6.5 G you can hold on.
  At 9 G the colours fade after about four seconds, the dark closes in from the edges, and after 14 seconds you faint.
- Fainted, you see nothing, hear little and let go of the stick for 5 seconds; the jet flies on by itself. After that your hands need
  3 seconds to get their strength back. Easing the pull early costs nothing: from half dark, sight is back in 2 to 3 seconds at 1 G.
- Pushing below -1.3 G turns the picture red. The jet allows no more than about -2 G, so that never makes you faint.
- Enemy fighter pilots and Two tire by the same rules, but ease off in time. The numbers are ours.

### Wingman and radio (built)

A second Gripen, "Two", can fly beside you in every mission. It stands to your left on the runway, rolls when you roll and comes up with you, also when you stay low and turn away at once. After a landing to rearm, Two circles over the airfield until you are back in the air. J opens a list of orders while the flight goes on
(on a tablet TWO, on a gamepad Back). A number gives an order; J again gives the marked one, which is attack, or
come back while Two is busy. So J twice does what J once did before. The list closes after 8 seconds or with Esc:

1. **Attack at will**: Two chooses, and leaves your target to you.
2. **Attack my target**: that one only. If nobody knows who it is, Two looks first and never fires at our own.
3. **Identify my target**: Two flies up to it and reports: friend or enemy, drone or decoy, missile boat, hidden
   vehicle, or the bomber in Norway. The wing signal there stays yours.
4. **Protect me**: Two stays on your wing and goes for whoever attacks you within 11 km: fighters, or a radar or gun
   its weapons fit. An attacker that Two comes close to turns on Two.
5. **Wait here**, 6. **Come back to me**, 7. **Fly home** (Two circles over the airfield and can be called back).

8 asks Two for help in the submarine hunt and with the silent ship, and 9 speaks to the helicopters in Hornets.
What a mission has no use for is left out, and what is impossible now is grey and says why.
What Two carries depends on the mission (`WING_LOADS` in `src/sim/loadout.ts`): radar missiles and heat seekers against aircraft, radar hunters with ground missiles or guided bombs against defended targets, anti-ship missiles against ships. Two takes whichever fits the target, a radar hunter first, and fires radar missiles only at what is certainly an enemy, from about 8 km. The night and Northwester stay at two heat seekers: the night is to stay as hard as it is, and in Northwester radar missiles won no more flights. In *Bring them home* Two shoots at helicopters only on your word. Nobody rearms Two on the way. Two says in short on-screen radio calls what is happening. Two also calls out missiles aimed at you, and
ground control gives the first bearing. Two is drawn in green on the map and head-up display.
Enemies shoot back at Two: serious damage sends Two home, and in the campaign Two then misses the next
mission. Two can also be shot down, always ejects unhurt, and then waits two missions for a new jet. In Norway Two is unarmed, like you.

All calls are text, and on devices that have the voice Daniel (Macs and iPads) he reads them aloud (`src/audio/speaker.ts`), first the name of the speaker ("This is Tower"), then the message. You are Lead, or Two when you fly with a friend who leads. Your own requests and orders are read too, before the answer, and nobody cuts into them (`Sortie.speak`). He is part of the device: the game holds no recordings
and sends nothing anywhere. Height and speed of the voice tell the speakers apart, directions are read digit by digit, and a call waits until the last one is finished unless it is
urgent. The notice board switches him off; without him the calls stay text. Around the words you hear the radio: the button, a faint hiss while they talk, and a burst as the other side lets go.
Jets sound clean, troops and helicopters rough, and of your own calls you hear only the button (`src/audio/radio.ts`). Calls close together are only a click.

### Two players (built for Dogfight and Wild geese)

A friend on another computer flies the second Gripen in place of the computer's Two, with their own cockpit, radar, weapons and load. Lead chooses the
mission, the level and the sky, and gets a room code of six signs and a link. Both read the orders, load their jets and press "I am ready"; both roll out together.

- **Who decides what**: each computer flies its own jet and judges what is fired at it. Lead's computer flies everybody else, and the other one shows them from
  reports 20 times a second (`src/sim/together.ts`). On a good line both see the same aircraft within about 10 metres. Your own hits count at once for both.
- **What you share**: identifications, damage, losses and radio calls. You give no orders to a friend, but Lead can still send Three.
- **Losing your jet** does not end the flight: you watch your friend from outside. The mission is lost when both are down.
- **Pausing** holds both flights, and there is no fast speed. Only Lead can start the flight again.
- **When the line breaks** or somebody leaves, the computer takes over the other jet and you fly on.
- Both need the same version of the game; it is checked when they meet. Everything that comes in is checked before it is used.

The other missions can follow once this plays well: each needs its own list of what to report. Campaigns stay for one pilot.

### The plan in flight (built)

With several friendly groups in the air it was hard to remember who does what. Enter opens the page PLN on the
radar window, and Enter again goes back. It shows the steps of the mission with the present one marked, the time
that is running out, what Two, the other groups and the enemy are doing now, and the last radio call.
A missile still brings up the threat page by itself. When a new step begins, a short line says so.
Pausing shows the same plan with its orders in full and the last eight radio calls, also those an urgent call cut short.
On the map, friendly groups and the meeting point carry their names; the meeting point is amber, not red.
Missions without other groups have a shorter plan from their briefing. `src/sim/plan.ts` works it all out from the
mission itself, so it cannot disagree with it. This is our own design, not a page of the real Gripen.

### Starting in the shelter, and driving back in (built)

- You begin in shelter 3 (`src/sim/shelter.ts`): the doors open with the engine, L asks to taxi, L again at the yellow bars asks for the take-off. It takes about a minute.
- Two begins in shelter 2 and Three in shelter 1 (`src/sim/taxi.ts`). They come out behind you, keep their distance, wait at the bars until you point north on the runway, and stand beside you.
- The mission stands still until everybody is lined up (`Sortie.holding`), or until you take off without waiting, or for one minute at most. So no mission is harder than before. Shift+L, a key during the climb and "Fly again" go straight to the runway.
- After landing you and the wingmen drive back into your own shelters. The doors open for a jet that comes near and shut when its engine is off. A yellow line in the middle of the runway shortens the way.
- Buildings stop a jet on the ground (`WALLS`): below 6 m/s it only stops, faster ends the flight. After a flight it ends only above 15 m/s, so that no mission is lost at the doors of the shelter.
- Two players: Lead has shelter 3 and the friend shelter 2, on the way out and on the way back (`berthOf`). The friend lines up on the left side of the runway. Lead's computer starts the clock for both: it waits for the friend without a limit, or begins when either of you takes off. Each goes to the debriefing on their own, after parking.
- The opening film shows the same shelter, whose doors slide apart on the night with snow.

### Control tower and game speed (built)

You ask the tower with one key (L): for take-off on the runway, for landing within 30 km. It answers
after a moment by radio. Nothing stops you from flying without asking, but the tower complains and the
flight log and debrief mention it; it costs no points. A reminder of the key appears when it is time to
ask, and training teaches both calls. After every stop on the ground the next take-off needs a new permission.

Once you are cleared to land, the tower leads you in (`src/sim/talkdown.ts`): heading, height, speed and wheels, one short
call at a time. Too near, you first fly out beside the runway, clear of the hills, then turn in and join the line from below
the 3 degree path. On the way down it calls what to correct, and sends you around if the wheels, line, height or speed are
wrong 1.5 km before touchdown. The orders stay at the top left, and the steering mark follows them. L repeats them. An order you
do not follow is repeated less and less often. In training the lesson leads instead. It also works for the road base.

Tab switches the game between normal speed, x2 and x4. It returns to normal by itself when a missile
comes, you are hit, stall or fly towards the ground, and when the mission changes.

### Controls

Keyboard first, plus gamepad and optional mouse. All keys can be remapped.

**Mouse.** It has either the stick or the pointer, never both (`src/input/mouse.ts`). A right click gives it the stick, another
one or Esc gives the pointer back for displays, mirrors and looking around. While it flies, the left button is the cannon, the
left hand keeps W, S, A, D and X, and an arrow key goes before the mouse. The middle button is the same as X, held or clicked,
also while the mouse has the pointer, except over the radar page, where the wheel changes the range. The mouse works like a joystick without a spring, so a small square
beside the head-up display shows where the stick stands. Pausing frees the pointer; going on takes the stick again.

On a tablet such as an iPad the controls lie on the screen. They appear at the first touch and go away when
a key is pressed. Two rules decide where something goes: what you need without looking is a button under a
thumb, and what you can see in the cockpit you touch there.

- Left thumb: throttle with the afterburner above FULL, flares and chaff, launch, cannon and brake.
- Right thumb: the stick, which stands wherever the thumb lands. Above it target, weapon, wingman and gear.
- Displays: tap a tab or a mark on the radar window, a target or the map for its range, the steering window for the next waypoint,
  and the camera picture for a large one. Tap a mirror to look behind, drag to look around.
- Buttons without a use on this flight are hidden. Texts name the buttons instead of keys (`src/input/wording.ts`).
- When the picture is slow for a while, a tablet draws it with fewer lines.

## 4. Technology

| Area | Choice | Why |
|---|---|---|
| Rendering | three.js 0.188, `WebGLRenderer` | The WebGPU renderer is still described as experimental, and flat shading does not need it |
| Language, build | TypeScript, Vite 8 | Typed simulation code, static output |
| Menus and briefing UI | HTML and CSS over the canvas | Crisp text, accessible, quick to change |
| Cockpit displays | Canvas 2D drawn to textures | Cheap at low resolution |
| Audio | Web Audio | No sound files: `src/audio/kit.ts` calculates each sound of the jet once, `src/audio/engine.ts` mixes them live. `/sounds.html` plays them one by one |
| Saves | IndexedDB | No server or account |
| Tests | Vitest and Playwright | Physics and missions headless, screens in a browser |

**Look.** Flat shading and a fixed palette per region. At the owner's request the picture is
smooth by default: 1080 to 1440 lines depending on the screen, with softened edges and even
sky and haze. The K key switches to the original retro picture (480x270 pixels, dithered sky,
stepped haze), and the game remembers the choice.

**Ground.** Light and colour of the land come from maps of the whole region (`src/render/ground.ts`), not from its triangles, so mountains have no facets and nothing
changes where the triangles get larger. A repeating pattern adds gullies, cracks, stones and grass, rows on the fields and a clear edge to the snow, and fades out with
distance. The land keeps every measured height up to 32 km away, before that only up to 13 km. It is paint: heights, and with them crashes, hits and radar, are as
before. In flight the picture jumps less where detail changes. The retro picture keeps its plain triangles. Making the maps takes about 0.1 s when a region loads. On an M4 Max
the ground costs 0.3 to 0.8 ms more for each picture, on an iPad Pro M2 nothing that could be measured.

**Sea.** One flat sheet: the waves are painted by a shader (`src/render/sea.ts`), not built from geometry. Each pixel works
out which triangle of a low-poly swell it lies on and how that triangle leans, then mirrors the sky and the sun or moon.
Triangles grow with distance and fade into plain colour, so the far sea does not shimmer. Swell, gusts and white caps
follow the same wind as the clouds. Ships, wakes and shores can still count on a flat surface at height 0.
At coasts the bottom shows through and surf rolls in, strongest where the shore faces the wind. When a region loads,
`src/render/shore.ts` measures how far each point is from the visible edge of the land, on the land's own triangles. How
far out the shallows reach, and their colour, is set for each region. Lagoons and river mouths get no surf.
Lakes and rivers lie on the land, but use the same shader in a calm form: ripples, no swell or foam, a greener colour and a
clearer mirror. Lagoons level with the sea belong to the sheet, which turns calm where `calmMap` in `src/render/shore.ts`
finds a mapped lake of at least 4 km² nearby and land on most sides. In winter lakes and rivers are ice, drawn as ground.
Speed on an iPad has not been measured.

**Speed on a tablet.** On an iPad Pro M2 the game ran at 20 pictures a second. The cause was the painted displays, not the scenery: without them it reached 80. The main display
now draws heights, waters, roads and railways once on a sheet a little larger than the glass and then only moves it; the sheet for the helmet's marks is left alone while it is
empty; and on a tablet the displays are kept in ordinary memory, from where they are sent faster, and take turns, so that each is painted in every second picture. The view
outside and the head-up display still move in every picture. The owner measured 56 pictures a second with it. Each full sheet that is touched costs time whatever its size, so
moving the head-up display into the 3D picture would be the next step.

**Little memory on a tablet.** Safari allows only so much memory for painted pictures, and may leave one empty beyond that. So on a tablet the rooms of the menus are
given up when a flight starts and built again afterwards (81 MB in flight instead of 200, `src/render/release.ts`). Every two seconds the game looks whether the map, the
main display or its picture on the screen is empty, and renews it (`src/cockpit/watch.ts`). The pause card shows the version, the memory and what was found.

**Large distances.** Maps are about 200 km across. Two measures prevent jitter and
flicker: keep the camera near the origin and move the world around it, and use
three.js's reversed depth buffer. That needs the `EXT_clip_control` extension;
where it is missing we fall back to the slower logarithmic depth buffer.

**Cockpit light and mirrors.** Sunlight falls through the canopy onto the panel and moves as you turn. Two
mirrors on the canopy frame show what is behind you. Both are redrawn in every picture. A computer that cannot
keep up redraws them in turn until it can. Neither needs a control.

**Terrain.** Copernicus GLO-90 elevation, resampled by `tools/build-terrain.mjs` to a
156 m grid covering 200 x 200 km. The licence allows adaptation and distribution free of
charge. It requires a credit line and a liability notice, both shown in the start menu.

**Simulation.** Fixed 60 Hz step, separate from rendering and from three.js. That
makes it testable without a browser. Same seed and inputs should give the same
flight, which is what makes debrief replays small.

**Flight model.** Arcade-plausible: thrust, drag, lift, stall, G limits and energy
loss in turns, with assists that scale by difficulty. Inverted with the stick centred, the jet sinks.

**Enemy cannon.** Su-35s and MiG-29s fire along the nose: no round leaves more than 1.5° from it (`DUEL.gun.fixed`).
Before, rounds followed you to the side during a burst. Few fights end differently because of it.

**Cannon.** You aim yourself. Near the lead mark, rounds bend only part of the way to it: three quarters
of the error on Cadet, half on Pilot, a quarter on Veteran. The ring in the head-up display shows how
close is close enough, so it shrinks with distance, and FIRE appears only when rounds would hit.

Against aircraft and drones there is more help, because a keyboard has no fine stick (`src/sim/gunAim.ts`). Hold the
cannon key within 2 km and near the lead mark: the flight computer rolls, pulls and uses the rudder to bring the nose onto
it, within the limits of the jet. AIMING shows, and the cannon waits up to 1.5 seconds in range until rounds would hit. You
still have to get behind the target and near the mark. It lets go when you release the key, within 160 m of the target, or too near the ground.

| Level | Starts this far off the mark | Share of the stick |
|---|---|---|
| Cadet | 18 degrees | 95% |
| Pilot | 14 degrees | 85% |
| Veteran | 8 degrees | 70% |

Vehicles, ships and friends get no steering.

*Aim assist* on the notice board and the pause card switches all of this off, also in the middle of a flight (`unaided` in `src/sim/weapons.ts`):
no steering, no waiting cannon, and rounds and thrown bombs do not bend. The ring and FIRE then show only what hits without help.

**Models.** Built in code at a few thousand to about 25,000 triangles each, and checked against published
dimensions by a test.

**Houses.** Within 1.2 km of you, houses get eaves, windows, doors, chimneys and porches in the style of their
region (`src/render/houses.ts`). The shapes are typical ones, not records of single houses. Further out only the
plain houses are drawn.

### Proposed structure

```
src/
  sim/       flight, weapons, sensors, AI, damage (no three.js)
  missions/  templates, generator, scoring
  render/    scene, terrain, models, effects, retro pass
  cockpit/   displays, dials, head-up display
  screens/   intro, log, regions, briefing, arming, debrief
  audio/  input/  save/
data/        regions, weapons, units
tools/       terrain preparation
tests/
```

## 5. Build order

Each stage ends with something playable or viewable.

| Stage | Result | Done when |
|---|---|---|
| 1. Flight slice | Fly the K-2 over one region in the retro look | Flying feels good; 60 fps on a mid-range laptop |
| 2. Cockpit | Painted panel, alignment editor, displays, dials, head-up display, outside views | A pilot can navigate by instruments alone |
| 3. Combat | Weapons, sensors, fighters, ground threats | A dogfight and a ground attack are both fun |
| 4. Full loop | All seven screens around one mission type | Intro to debrief with no dead ends |
| 5. Content | Seven regions, five mission types, career | Every seed tested can be completed |
| 6. Polish | Music, sound, balance, remapping, tutorial | A newcomer finishes a sortie unaided |

**Status, 25 December 2026:** stages 1 and 2 are built, and the handling is approved and
fixed. The setting then moved to Europe's northern and eastern edge: the Gripen E
flies over real Carpathian and Lofoten terrain. Stage 3 (combat) is under way: in
the Norway intercept you find a Tu-95 on radar, identify it, signal it with your wings,
escort it out and land. A harder version adds two Su-35S escorts: one shadows from
behind while the other crowds you wingtip to wingtip, then they swap. In the Carpathian
drone raid you defend an invented power station against six attack drones with a cannon
and four short-range missiles; landing rearms the jet. The drones do not shoot back.
The dogfight does: one or two Su-35s, depending on the level, attack with cannon and
heat-seeking missiles. They must roll to turn and lose speed when they pull, dodge your
missiles, drop flares, and leave when damaged. They notice a heat seeker within 5 km and a radar missile within 8 km: first
across its way and down, then a hard break towards it in the last three seconds. Flares work better the longer they have
turned, so a shot from close up is the surer one. Damaged ones evade too (`evade` in `src/sim/duel.ts`). Your jet has 20 flares with chaff and a missile warning.
A radar that sees you is a slow tick and an amber arrow; the tick gets faster and the arrow fills until it
fires. Missiles are red arrows, with HIGH or LOW beside the nearest and a smaller arrow for a second one.
Heat-seekers send nothing out, so there is no warning before their launch, as in reality.
Damage goes part by part, for you and for them (see "Damage" below). Landing
at home repairs and rearms. The Norway intercepts stay unarmed.
In the ground strike you destroy three drone launchers on open Carpathian farmland, and an ammunition depot if you dare. A radar guides missiles at you and guns cover the
targets; flying low or behind hills hides you. Three of the eight launch sites stand behind
ridges of 110 to 320 m. Each has a valley the radar cannot see into, drawn in blue on the terrain table
and the cockpit map, and it ends where a plain bomb can be thrown over the ridge. The targets are invented and stand at least
1.1 km from any mapped building. Guided missiles, guided, gliding and plain bombs
and radar hunters are available for this.
You can look left, right and back, or follow the target with your eyes, and the speed, target
and warnings stay visible in every view.
A wingman can fly with you in all missions, with a list of orders on one key and short radio calls.
Off Gotland you stop landing ships before they reach a beach, or lead navy helicopters
to a submarine and force it to the surface. There and near Odesa you also stop drone boats before they reach a ship.
On the island you stop an armoured column on a forest road. In the Carpathians you hunt radars that switch off and move.
Near Odesa you escort two bombers out over the sea and back, on Gotland a slow transport to its drop zone.
In Lapland you find a defecting pilot among his hunters and protect him until he lands.
From the Sumy border you raid an ammunition depot, a military train, a hidden command post and an airfield in Russia, cut a supply bridge, hunt glide bombers, cover Ukrainian troops who free occupied land, and protect the rescue of a pilot.
With Norwegian and Finnish F-35s you meet a formation of bombers, and defend an airfield in Lapland through one long night. With two Swedish Gripens you hit two landings at once, and when your runway is lost you fly from a road in the forest.
All the kinds of mission run from briefing through arming to debriefing, one at a time or linked in
four campaigns. Loads cost ground
crew time, weight and drag; the jet without a load keeps the approved handling. The frame around them is built too: an intro
flight with an original theme, a pilot log saved in the browser with three difficulty
levels, and a map of Europe for choosing a region. Basic training follows the
intro until some of it has been flown: take-off and landing, weapons, defence and the displays, each a short flight, or all in one
(about 13 minutes). One instruction shows at a time and the next comes when it is done. In the weapons flight you shoot at
drones with a missile and the cannon, then sink old empty ships, always on open water, with a guided missile and a plain bomb.
In the defence flight a practice radar and
practice missiles teach hiding low, the jammer, chaff, running from a distant missile, and flares. A hard turn alone does not shake
off a radar missile fired from ahead, so the lesson says so. Practice hits break nothing. The same screen offers a practice range over Gotland: choose MiG-29s, drones, bombers, ships, tanks,
bombing or air defence, and J changes the targets in flight. Weapons, fuel and flares never run out, hits and crashes cost nothing, and new targets keep coming. Landings have ILS guidance: flight-director
bars that move separately and turn green separately, localizer and glideslope scales, and an angle of attack scale
that shows only while you come in to land. Near the stall a small red number takes its place, and GEAR reminds you when the wheels are still down at speed. The sensor zone switches between radar and ground ahead. While you steer to a target, the
camera window shows the target: a zoomed picture, in colour by day and as grey heat at night, with the
zoom and the weapon lock. It needs no key; Shift+Z or its corner label changes between colour and heat. It sees no more than you could: not beyond 20 km (less for small
things), not behind you, not through hills or closed cloud, and it then says which. After a hit it stays on
the spot for 2.5 seconds.

Stage 1 comes first because flight feel is the largest risk: if it is not fun, no
amount of content fixes it.

## 6. Main risks

- **Flight feel**: tune early with live sliders and real playtests.
- **AI quality**: begin with simple state machines and add behaviour only where
  playtests show a gap.
- **Names**: "Gripen" and "Saab" need a trademark check before any public or paid release.
- **Flat terrain**: much of Ukraine and the Baltic region offers little cover, so missions there need other tension.
- **Scope**: regions and mission types can be cut without breaking the loop.

## 7. Open decisions

1. **Name**: decided, Operation Zoria. The trademark check is still open.
2. **What next**: the agreed list (views and ground strike, campaign, wingman, Gotland) is built, and so are the full weapon set and time of day and weather.
   Rivers and lakes, the training flight and the valley's situation map are built, and so is the more
   detailed ground: fields and forests, shadows and clouds. Surprises in the air are built for the valley. Drone boats,
   the armoured column and the radar hunt are built as single missions. Agreed for later: adding them to campaigns once
   they play well. Open ideas: scouting flights,
   the situation map for the island as well, and a campaign or more kinds of mission in the three new regions.

## 8. Useful material from you

No more images or footage of the older game are needed. These would help:

- Notes on what you remember enjoying most, such as landings or low-level runs.
- Your original cockpit art, painted over `cockpit-template/cockpit-blank.png`.
- Your own sketches or moodboards for the jet.
- The computer, browser and any gamepad or joystick you plan to play with.

## Sources

- https://www.saab.com/globalassets/markets/canada/gripen-for-canada/saab_gripen_e_297x210_3mm_factsheet_b.pdf (stations and air-to-air loads)
- https://www.saab.com/markets/india/gripen-for-india/gripen-for-india/gripen-e-features-high-weapon-flexibility (weapons)
- https://turdef.com/article/sweden-to-equip-the-gripen-e-with-anti-radar-missiles (radar-hunting missile is planned)
- https://www.yahoo.com/news/articles/saab-looking-arm-gripen-fighter-000801396.html (guided rockets only being explored)
- https://download.geofabrik.de (OpenStreetMap country and district files for Odesa, the Baltic region, Lapland and the Sumy border)
- https://esa-worldcover.org (land cover 2021, where OpenStreetMap has none)
- https://en.wikipedia.org/wiki/HESA_Shahed_136 (drone size and speed)
- https://united24media.com/war-in-ukraine/sky-fortress-ukraines-acoustic-detection-system-that-tracks-drones-cheap-and-fast-9451 (listening posts)
- https://newsukraine.rbc.ua/news/russian-shahed-drones-fly-as-low-as-10-meters-1780394143.html (very low drones)
- https://mod.gov.ua/en/news/russia-modified-kh-101-missiles-four-times-to-strengthen-its-aerial-terror-campaign-ukraine-still-intercepts-88 (cruise missile flares)
- https://isis-online.org/isis-reports/detail/russian-decoy-drones-that-depend-on-western-parts-pose-a-great-challenge (decoys)
- https://kyivindependent.com/russia-trying-to-overload-ukraines-air-defense-with-decoy-drones-made-of-plywood-foreign-parts-ukrainian-intelligence-says/ (decoys)
- https://spectrum.ieee.org/jet-powered-shahed-drone (jet drones)
- https://united24media.com/war-in-ukraine/why-russias-new-jet-powered-drones-are-harder-to-stop-22666 (jet drones)
- https://en.wikipedia.org/wiki/IRIS-T (missile size and speed)
- https://en.wikipedia.org/wiki/Sukhoi_Su-35 (escort dimensions)
- https://en.wikipedia.org/wiki/Tupolev_Tu-95 (bomber dimensions and speeds)
- https://breakingdefense.com/2026/07/ukraine-signs-2-5-billion-contract-with-sweden-for-gripen-e-deliveries-by-2029/
- https://en.wikipedia.org/wiki/Saab_JAS_39_Gripen
- https://www.digitalcombatsimulator.com/en/news/2020-11-06/ (damage by location, DCS World)
- https://warthunder.com/en/news/158/current (damage by parts, War Thunder)
- https://www.cse.chalmers.se/edu/year/2012/course/EDA122/lectures-2012/lecture16-2012%20(Lars%20Holmlund).pdf (Gripen flight controls after failures)
- https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM
- https://en.wikipedia.org/wiki/F-15_Strike_Eagle_II
- https://www.myabandonware.com/game/f-15-strike-eagle-ii-n6
- https://www.youtube.com/watch?v=1-FxDc-mxU4
- https://www.youtube.com/watch?v=85YrY6xbm5k
- https://www.youtube.com/watch?v=Qs6ZbRPZNPE (TFX, its 3D cockpit from 3:44)
- https://www.bestoldgames.net/tfx/extras/dos-manual (TFX manual)
- https://threejs.org/docs/pages/WebGLRenderer.html
- https://threejs.org/manual/en/webgpurenderer
