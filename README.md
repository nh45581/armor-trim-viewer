# Armor Trim Viewer & Minecraft Tools

An interactive 3D preview of **every Minecraft armor trim** on **every armor set**, with every trim accent colour — plus two companion tools for **Bedrock Edition**: an enchanting-cost planner and a searchable potion-brewing flowchart.

**Live site:** https://nh45581.github.io/armor-trim-viewer/

No frameworks, no build step — plain HTML, CSS, ES modules and a locally vendored copy of Three.js. Runs entirely in the browser.

The site is split into three top-level tabs (also deep-linkable as `#enchanting` and `#potions`):

| Tab | What it does |
|---|---|
| **Viewer** | The original 3D armor-trim preview. |
| **Enchanting** | Pick an item and enchantments (or a preset) to get the cheapest Bedrock anvil order. |
| **Potions** | Every Bedrock-brewable potion as a searchable flowchart, from Water Bottle to tipped arrows. |

## Viewer

- **Whole-set masters** at the top: armor material, trim pattern and accent colour applied to all four pieces at once.
- **Per-piece controls** on either side:
  - Left — armor material for helmet, chestplate, leggings and boots.
  - Right — trim pattern and accent colour for each piece.
- **Type-to-filter dropdowns** everywhere (`dia` → Diamond, `sil` → Silence, `golden` → Gold). Arrow keys, Home/End, Enter and Escape all work.
- **Pattern thumbnails** in the trim dropdowns, rendered from the real trim textures in the selected accent.
- **Mixing sets and custom combos**: change one piece and the matching master switches to *Mixed*; pick a master value to apply it to the whole set again.
- **3D preview**: drag to spin, scroll to zoom, right-drag to pan, reset view, show/hide the mannequin body, and click a piece in 3D to jump to its rows.
- Responsive: on phones the viewer sits on top and the panels stack underneath.

### What's included

| | |
|---|---|
| Armor materials | Leather, Chainmail, Iron, Gold, Diamond, Netherite |
| Pieces | Helmet, Chestplate, Leggings, Boots |
| Trim patterns | None, Bolt, Coast, Dune, Eye, Flow, Host, Raiser, Rib, Sentry, Shaper, Silence, Snout, Spire, Tide, Vex, Ward, Wayfinder, Wild |
| Accent colours | Quartz, Iron, Netherite, Redstone, Copper, Gold, Emerald, Diamond, Lapis Lazuli, Amethyst |

### How the trims are rendered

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

## Enchanting planner (Bedrock Edition)

Choose an item, then tick enchantments or start from a preset. A showcase card at the top of the setup panel draws the selected tool or gear with its own vector artwork and updates as you switch items; the same icon marks the final result card. Every preset is a maxed loadout; ticking an enchantment that conflicts with a chosen one swaps the conflicting one out, matching how Bedrock applies a book with incompatible enchantments. Each row shows its value and either a one-line description or the enchantments it excludes. The cost and the step-by-step anvil order update instantly.

- **Scope:** 25 items — the four **Netherite armor** pieces (helmet, chestplate, leggings, boots), the six **Netherite tools** (sword, spear, axe, pickaxe, shovel, hoe), and 15 unique non-tiered items: mace, bow, crossbow, trident, shears, fishing rod, flint and steel, brush, shield, elytra, compass, recovery compass, carrot on a stick, warped fungus on a stick and carved pumpkin. Other material tiers, copper gear, wolf armor, turtle shell and Sweeping Edge are not included.
- **Enchantments:** the current Bedrock set (42) including Lunge, Density, Breach and Wind Burst, and excluding Java-only enchantments such as Sweeping Edge and wolf armor.
- **Compatibility:** conflict groups follow Bedrock. Protection, Fire Protection, Blast Protection and Projectile Protection are mutually exclusive; Sharpness / Smite / Bane of Arthropods conflict; Density / Breach / Smite / Bane of Arthropods are mutually exclusive on a mace; Depth Strider and Frost Walker, Silk Touch and Fortune, Infinity and Mending, Riptide and Loyalty/Channeling, and Multishot and Piercing cannot be combined. **Knockback and Fire Aspect are compatible** and appear together on the maxed sword and spear loadouts (Fire Aspect also applies to the mace). `npm test` asserts these rules, including that Knockback II + Fire Aspect II plans cleanly.
- **Cost model:** a fresh item plus one maxed enchanted book per desired enchantment. A plan is a binary anvil tree of book-to-book merges followed by book-to-item applications. Each Bedrock operation costs

  `priorWork(target) + priorWork(sacrifice) + Σ (finalLevel − initialLevel) × bookMultiplier`

  where prior work for operation-tree height *h* is `2^h − 1` (0, 1, 3, 7, 15, …) and every operation must stay at or below Survival's 39-level limit. The planner minimizes the **sum of all operations' costs** — the total XP levels you spend — and shows the breakdown, the maxed books needed with their individual values, and each operation's slots and arithmetic.
- **Exact solver:** `js/enchant.js` solves the book-subtree and item-application partitions with two dynamic programs, then `replayPlan()` re-runs the resulting order against the same rules as an independent check. The UI flags any set that cannot be done within 39 levels per operation.
- **Examples:** Netherite Boots maxed (Protection IV, Feather Falling IV, Depth Strider III, Soul Speed III, Thorns III, Unbreaking III, Mending) is the default and costs **66 levels**; Netherite Sword maxed costs **38**; a maxed Netherite Spear costs **46**; a maxed Trident costs **28**; a maxed Mace costs **31**; Netherite Helmet costs **45**.

## Potion flowchart (Bedrock Edition)

An interactive, searchable left-to-right brewing flowchart: **Water Bottle → Awkward Potion → effect potion** (for example Rabbit's Foot → Leaping), with every upgrade branching off to the right — Redstone (Extended), Glowstone (Enhanced/II), splash, lingering and tipped arrows. 183 parent → child connectors form the main tree (one per potion) with an ingredient badge on every edge (Nether Wart, Rabbit's Foot, Redstone, Glowstone, Gunpowder, Dragon's Breath, Arrow…); the 14 alternate recipes are drawn as dashed connectors, hidden until you hover either end or select the target so the tree stays readable. Nodes are positioned inside a single scrollable canvas; SVG paths and badges are two layers over/under the cards.

- **Coverage:** 184 craftable potions across 8 columns (depth 7) and 197 recipes — four base potions (drinkable, splash, lingering for each) and 20 effect families with only the strength variants that exist. Includes the 1.21+ Oozing, Weaving, Infestation and Wind Charging potions, and the **Potion of Freezing** added with the Deep Freeze drop (Bedrock 26.60) in normal and extended forms plus its splash, lingering and tipped-arrow versions.
- **Excluded:** Decay and Luck (not brewable at a stand) and Uncraftable Potions.
- **Search** narrows the chart live by name, effect, ingredient, delivery or modifier — multiple words can be typed in any order (`splash healing`, `dragon breath`, `cobweb`). While a search is active the chart rebuilds around **only** what is needed: the matches plus their route from the Water Bottle and their upgrade/delivery descendants (so `potion of swiftness` shows the 14 Swiftness/Water/Awkward nodes and hides the other 170), with every unrelated node, connector and ingredient badge removed and the compact layout tightened to fit. The same selection rules apply as before: the shallowest match is selected for the detail panel and the chart scrolls to it. Press **Enter** to select the shallowest match, **Escape** to clear and restore the full tree.
- **Category filters** (All / Bases / Positive / Negative / Mixed) combine with search and show live counts. With a search active they narrow the matches while still hiding everything outside the route; on their own they highlight matches on the full tree and dim unrelated potions. Ancestors of highlighted potions stay visible even if they belong to another category.
- **Details panel:** click any node to see its bottle, effect, Bedrock duration, every step of its brewing path from the Water Bottle, the full ingredient list, alternative recipes (for example, Weakness straight from Water or corrupted from Strength), what it can be brewed into next, and edition notes. The recipe chain is highlighted in the chart while other connectors dim.
- **Durations** follow Bedrock values (for example, extended Regeneration is 2:00, extended Poison is 2:00, Poison II is 0:22, extended Freezing is 1:30 — the data lives in `js/potion-data.js`). Splash potions last as long as the drinkable potion on Bedrock, lingering potions last 1/4 as long, and tipped arrows apply 1/8 of the drinkable duration.
- **Bedrock-only recipes** shown in the graph include Weakness from Water, Awkward, Mundane or Thick potions, any Strength potion corrupting to regular Weakness, and direct splash brewing.

## Project layout

```
index.html            page shell, tab bar and the three tab panels
styles.css            all styling
favicon.svg
js/data.js            armor, pattern and accent tables (names, colours, aliases)
js/textures.js        asset loading, canvas compositing, pattern thumbnails
js/model.js           armor boxes, vanilla box UVs, mannequin
js/viewer.js          Three.js scene, lights, orbit controls, picking
js/combobox.js        accessible searchable dropdown
js/app.js             viewer state, masters, panels, tab switching, wiring
js/dom.js             tiny DOM helper shared by the tool views
js/enchant-data.js    Bedrock enchantments, items, presets and conflicts
js/enchant.js         exact anvil-cost optimizer + replay verifier
js/enchant-art.js     vector artwork for every enchantable item
js/enchant-ui.js      Enchanting tab UI (item showcase, presets, plan)
js/potion-data.js     brewing bases, effect families, durations and recipe graph (plus tree edges, layout helpers and search closures)
js/potion-ui.js       Potions tab: flowchart layout, SVG connectors + ingredient badges, search, filters, detail panel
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

`npm test` runs, in order:

- `tools/interact.mjs` — viewer comboboxes, masters/per-piece sync, body toggle, orbit, picking and reset.
- `tools/sweep.mjs` — composites every pattern × accent combination and checks the bakes.
- `tools/tools.mjs` — tabs, enchanting presets/toggles/costs (including replaying every item preset through the independent verifier, the Knockback + Fire Aspect compatibility audit and item artwork) and the potion chart, search-only view, filters, durations, details, deep links and return to the viewer.

`tools/fetch-assets.mjs` reads from the [InventivetalentDev/minecraft-assets](https://github.com/InventivetalentDev/minecraft-assets) mirror. `tools/shot.mjs` and `tools/drive.mjs` take screenshots, and `tools/live.mjs` smoke-tests the deployed site. Add `?debug=1` to expose `window.__atv` (`state`, `viewer`, `select`, `switchTab`, `enchant`, `potions`).

## Sources

- Anvil mechanics, enchanting applicability and Bedrock costs: Minecraft Wiki (Anvil mechanics, Enchanting, individual enchantment pages).
- Brewing recipes, durations and Bedrock-exclusive recipes: Minecraft Wiki (Brewing, Potion, Tipped Arrow, and the effect pages for Oozing, Weaving, Infestation, Wind Charging and Freezing).

## Credits

- Minecraft textures, enchantment and brewing data are © Mojang Studios. This is a non-commercial fan project, not affiliated with or endorsed by Mojang or Microsoft.
- Texture mirror: [InventivetalentDev/minecraft-assets](https://github.com/InventivetalentDev/minecraft-assets).
- 3D rendering: [Three.js](https://threejs.org/) (MIT).
