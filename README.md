# Operation Zoria

A jet sim for the browser in the tradition of the flight sims of around 1990. You fly a Gripen E along
Europe's northern and eastern edge: air policing, interceptions, escorts, raids and three campaigns, over
real terrain from Lofoten to Odesa. Built with TypeScript, [three.js](https://threejs.org) and Vite.

**About this project.** Operation Zoria is a research project by Claas Kuhnen. It explores how a flight simulation
can be created entirely with Anthropic's Claude Opus 5.6: code, game planning, visuals, 3D models, animations and
sound. Claas Kuhnen directs, tests and judges the work. The insights also apply to other 3D web applications.
Map data and libraries from others are listed under [Data and credits](#data-and-credits).

An independent game, not made or endorsed by Saab, Anthropic or any armed force. Not for navigation.

![The ready room, where every flight starts: lockers, notice board, television, operations and the simulator](docs/pictures/1-ready-room.webp)

![The briefing for Northwester: a map table with both bomber waves and your own groups, and the orders beside it](docs/pictures/2-briefing.webp)

![The cockpit over Gotland, with a ground missile on its way to an armoured vehicle](docs/pictures/3-cockpit.webp)

## Play

Use a current desktop browser with a keyboard, a gamepad or a tablet. Each region loads its map the first
time you fly there, between about 5 and 30 MB. The tablet in the ready room holds the pilot manual. It explains take-off, displays, radar, bombs, missiles and landing with pictures, and lists all controls.
Somebody has just made coffee.
The notice board there holds the preferences: 3D or painted cockpit, sharpness, scenery and shadows for slower devices, statistics about the speed of the picture, head tracking, eyes on the target, the stick, aim assist, the sound and the radio voice.

On devices that have the voice Daniel (Macs and iPads), he reads the radio calls aloud, each with the name of the speaker first ("This is Tower"). He speaks for you too: what you ask the tower, and the orders you give. If you hear another voice, quit the browser completely and open it again. The text always stays on the screen, and elsewhere the calls are text only.

Pilots, logs and campaigns are saved in your own browser only. On the notice board you can save them to a file and load it on another device.
In Chrome or Edge on a computer, the game can also save them after every flight to a folder you choose, for example one that Google Drive keeps in step.

Head tracking is optional and off until you switch it on. After that it starts again with your first flight.
The cockpit stays still while you move only a little. Turn your head to look around, lean forward, back or to the side, and tilt your head to tilt the view.
**Fine tracking** switches leaning and tilting off, so that only turning your head counts. **Calibrate** measures how far you turn your head comfortably and fits the view to it. Both are on the notice board and on the pause card.
With several cameras, choose one on the notice board, where a small picture shows what it sees. An iPhone used as the camera of a Mac films with its back. The camera picture never leaves your device.

### With a friend

**Dogfight** and **Wild geese** can be flown by two people, each on their own computer. Open the briefing and
choose **Fly with a friend**: you get a room code and a link. Your friend types the code in Operations, under
**Join a friend**, and flies as Two with their own cockpit, radar and weapons.

The two browsers talk to each other directly (WebRTC), so each can see the other's internet address. The free
service of [PeerJS](https://peerjs.com) brings them together and sees both addresses too; if no direct way can be found, it may also
pass the data on. Nothing is sent before you open or join a room. Some company networks and
mobile networks block such connections.

## Run it yourself

You need Node 26.

```bash
npm ci
npm run dev
```

Then open http://localhost:5199. `npm run build` writes the finished game to `dist/`, and
`npm run ipad` serves it to a tablet in the same Wi-Fi.

| Command | What it does |
|---|---|
| `npx tsc --noEmit` | Checks the types |
| `npx vitest run --exclude 'tests/*Flown*'` | The quick tests, which GitHub runs too |
| `npx vitest run` | All tests, with whole missions flown by a computer pilot |

## Put it online

`.github/workflows/pages.yml` checks every push to `main` and publishes it with GitHub Pages. Switch
Pages on once: **Settings > Pages > Source: GitHub Actions**.

## Where things are

| Folder | Contents |
|---|---|
| `src/sim` | Flight, weapons, missions and campaigns. Needs no browser, so tests can fly it |
| `src/render` | The 3D world, aircraft and rooms |
| `src/net` | The connection between two players |
| `src/cockpit`, `src/screens`, `src/input`, `src/audio` | Displays, menus, controls and sound |
| `public/terrain` | Prepared terrain and maps, made with `tools/` |
| `tests` | Tests |
| `docs/pictures` | The pictures on this page |

The design is described in [PROPOSAL.md](PROPOSAL.md) and [CAMPAIGNS.md](CAMPAIGNS.md).

## Data and credits

- Terrain: produced using Copernicus WorldDEM-90 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH
  2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. The organisations
  in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of it.
- Roads, railways, water, places and buildings: ©
  [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), Open Database License. The prepared
  files `public/terrain/*-map.json`, `*-houses.bin`, `*-water.json` and `*-cover.bin` are under the same licence.
- Land cover where OpenStreetMap has none: © ESA WorldCover project 2021, contains modified Copernicus Sentinel
  data (2021) processed by the ESA WorldCover consortium, CC BY 4.0.
- 3D graphics: [three.js](https://threejs.org), MIT licence.
- Connection for two players: [PeerJS](https://peerjs.com), MIT licence.
- Head tracking: [MediaPipe](https://github.com/google-ai-edge/mediapipe) and its Face Landmarker model, Apache 2.0.
