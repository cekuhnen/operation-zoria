# Cockpit art

Paint over `cockpit-blank.png`, using `cockpit-guide.png` as a layer on top. The design
should be your own. Then run `npm run dev`, open http://localhost:5199/editor.html, load
your panel, drag everything into place and press **Save to the game**.

The editor saves your panel as `cockpit-panel.png` and the positions in
`cockpit-layout.json`. Your blank panel is never changed. One earlier copy of each
replaced file is kept with `.backup` in its name.

## Optional extra images

Put any of these PNG files in this folder. Whatever is missing is drawn by the game.

| File | Size | Notes |
|---|---|---|
| `needle-fuel.png`, `needle-heat.png` | 200x200 | Pointing up, pivot at the exact centre |
| `lamp-1.png` to `lamp-4.png` | 92x44 | Lit lamps, in the order below |
| `cockpit-left.png`, `cockpit-right.png`, `cockpit-rear.png` | 1920x1080 | Side views, transparent where you see out |
| `cockpit-panel-glow.png`, and the same for `left`, `right`, `rear` | 1920x1080 | Only the lettering, in mint. It glows at night |
| `lever.png` | 360x460 | Throttle lever for the left view, its foot at 180,430 |

Looking back, leave the space above the seat and the side rails clear: the game shows the real
3D jet there. If you save your own front panel, the editor sets the old glowing lettering aside.

Lamps: 1 stall, 2 terrain, 3 gear, 4 fire.

## The cockpit in the game now

It is taken from the 3D cockpit (`src/cockpit/room.ts`), so both always have the same shapes.
After changing the 3D one, run `npm run dev`, open http://localhost:5199/painting.html and press
**Save to the game**. That replaces the four views, their glowing lettering and the lever, and
also a panel of your own, so keep a copy of that. The page also shows where the screens, mirrors
and lever ended up; those numbers belong in `cockpit-layout.json` and in `LEVER` in `cockpit.ts`.

The names below the four covered buttons (`names` in the layout) are unlit in the picture. The game
writes them on top, so that they light up as in the 3D cockpit.

The front view was last taken on 2026-12-31. The side views and the lever are older: the pilot's
eyes have moved since, so if you save those too, `LEVER` needs the new numbers from the page.

The earlier painting and its script are kept in `original/painted/`, and the first blank
template, with round dials and a curved display, in `original/`.

The two small side screens (`sides` in the layout) and the two mirrors must stay transparent too.
