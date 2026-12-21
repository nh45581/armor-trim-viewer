# Armor Trim Viewer

An interactive 3D preview of **every Minecraft armor trim** on **every armor set**, with every trim accent colour.

**Live site:** https://nh45581.github.io/armor-trim-viewer/

No frameworks, no build step — plain HTML, CSS, ES modules and a locally vendored copy of Three.js. Runs entirely in the browser.

## Features

- **Whole-set masters** at the top: armor material, trim pattern and accent colour applied to all four pieces at once.
- **Per-piece controls** on either side:
  - Left — armor material for helmet, chestplate, leggings and boots.
  - Right — trim pattern and accent colour for each piece.
- **Type-to-filter dropdowns** everywhere (`dia` → Diamond, `sil` → Silence, `golden` → Gold). Arrow keys, Home/End, Enter and Escape all work.
- **Pattern thumbnails** in the trim dropdowns, rendered from the real trim textures in the selected accent.
- **Mixing sets and custom combos**: change one piece and the matching master switches to *Mixed*; pick a master value to apply it to the whole set again.
- **3D preview**: drag to spin, scroll to zoom, right-drag to pan, reset view, show/hide the mannequin body, and click a piece in 3D to jump to its rows.
- Responsive: on phones the viewer sits on top and the panels stack underneath.

## What's included

| | |
|---|---|
| Armor materials | Leather, Chainmail, Iron, Gold, Diamond, Netherite |
| Pieces | Helmet, Chestplate, Leggings, Boots |
| Trim patterns | None, Bolt, Coast, Dune, Eye, Flow, Host, Raiser, Rib, Sentry, Shaper, Silence, Snout, Spire, Tide, Vex, Ward, Wayfinder, Wild |
| Accent colours | Quartz, Iron, Netherite, Redstone, Copper, Gold, Emerald, Diamond, Lapis Lazuli, Amethyst |

## How the trims are rendered

Everything is built from the vanilla **Java Edition 1.21.1** textures in `assets/`:

- `armor/*_layer_1.png` and `_layer_2.png` — base armor (64×32).
- `trims/*.png` and `*_leggings.png` — greyscale trim stencils.
- `palettes/*.png` — 8-colour palettes per accent, plus the `_darker` variants.

For each piece, `js/textures.js` bakes a 64×32 canvas:

1. Draw the armor texture.
2. If the material is leather, multiply it by vanilla's default dye colour (`#A06540`).
3. If a trim is selected, map every opaque trim pixel through the accent's palette. The mapping matches vanilla's `paletted_permutations`: the eight greys in the trim stencil are matched against `trim_palette.png`, and grey `0xE0` (the lightest shade) becomes palette slot 0.

Palette overrides follow `data/minecraft/trim_material/*.json`, so gold trim on gold armor uses `gold_darker`, diamond on diamond uses `diamond_darker`, and so on.

Geometry (`js/model.js`) uses vanilla's humanoid armor boxes on the standard 64×32 UV layout: layer 1 inflated by 1px (helmet, chestplate, boots), layer 2 by 0.5px (leggings), with left limbs reusing the right limb regions mirrored.

**Not in vanilla:** leather armor cannot take trims in-game. Every combination is still selectable here, and the trim row shows a small *not trimmable in vanilla* note when you pick one.

## Project layout

```
index.html            page shell + import map
styles.css            all styling
favicon.svg
js/data.js            armor, pattern and accent tables (names, colours, aliases)
js/textures.js        asset loading, canvas compositing, pattern thumbnails
js/model.js           armor boxes, vanilla box UVs, mannequin
js/viewer.js          Three.js scene, lights, orbit controls, picking
js/combobox.js        accessible searchable dropdown
js/app.js             state, masters, panels, wiring
vendor/               three.module.js, three.core.js, OrbitControls.js (r188)
assets/               vanilla textures + manifest.json
tools/                asset fetcher and browser checks (dev only)
```

## Local development

```sh
npm install                 # dev tooling only (Playwright, pngjs)
npm run serve               # http://127.0.0.1:4173
npm run assets              # re-download the vanilla textures
npm test                    # browser checks (needs the server running + `npx playwright install chromium`)
```

`tools/fetch-assets.mjs` reads from the [InventivetalentDev/minecraft-assets](https://github.com/InventivetalentDev/minecraft-assets) mirror. `tools/shot.mjs` and `tools/drive.mjs` take screenshots, `tools/interact.mjs` exercises the UI, and `tools/sweep.mjs` composites every pattern × accent combination.

## Credits

- Minecraft textures and trim data are © Mojang Studios. This is a non-commercial fan project, not affiliated with or endorsed by Mojang or Microsoft.
- Texture mirror: [InventivetalentDev/minecraft-assets](https://github.com/InventivetalentDev/minecraft-assets).
- 3D rendering: [Three.js](https://threejs.org/) (MIT).
