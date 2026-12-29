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
| `lamp-1.png` to `lamp-8.png` | 105x32 | Lit lamps, in the order below |
| `cockpit-left.png`, `cockpit-right.png`, `cockpit-rear.png` | 1920x1080 | Side views, transparent where you see out |

Lamps: 1 stall, 2 terrain, 3 gear, 4 fuel, 5 heat, 6 burner, 7 brake, 8 mute.
