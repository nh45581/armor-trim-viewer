// Bedrock Edition brewing data: bases, effect families, every craftable form,
// and the directed recipe graph the flowchart renders.
//
// Durations are in seconds for the drinkable potion. Modifiers and deliveries:
//   Redstone Dust  -> extended duration (when the effect supports it)
//   Glowstone Dust -> enhanced level    (when the effect supports it)
//   Gunpowder      -> splash potion     (same duration as drinkable on Bedrock)
//   Dragon's Breath-> lingering potion  (1/4 duration)
//   Arrow          -> 8 tipped arrows   (1/8 duration)

export const CATEGORIES = {
  base: { id: "base", label: "Base", color: "#7f93a8" },
  positive: { id: "positive", label: "Positive", color: "#63d2c4" },
  mixed: { id: "mixed", label: "Mixed", color: "#c79bff" },
  negative: { id: "negative", label: "Negative", color: "#e8837f" },
};

export const DELIVERIES = {
  drinkable: { id: "drinkable", label: "Drinkable", prefix: "", column: null },
  splash: { id: "splash", label: "Splash", prefix: "Splash ", column: 4 },
  lingering: { id: "lingering", label: "Lingering", prefix: "Lingering ", column: 5 },
  arrow: { id: "arrow", label: "Tipped arrow", prefix: "Arrow of ", column: 6 },
};

export const COLUMNS = [
  { id: "water", title: "Water", sub: "bottle" },
  { id: "base", title: "Base", sub: "potions" },
  { id: "drinkable", title: "Potion", sub: "drinkable" },
  { id: "modified", title: "Modified", sub: "redstone / glowstone" },
  { id: "splash", title: "Splash", sub: "gunpowder" },
  { id: "lingering", title: "Lingering", sub: "dragon's breath" },
  { id: "arrow", title: "Tipped arrows", sub: "arrow × lingering" },
];

const BASES = [
  {
    id: "water",
    name: "Water Bottle",
    short: "Water",
    ingredient: "Water source + Glass Bottle",
    effect: "No effect",
    description: "The starting point for every potion. Fill a Glass Bottle from a water source or cauldron.",
    color: "#3f8fe8",
    notes: ["Water Bottles can be turned into Mundane or Thick Potions, or corrupted straight into Weakness."],
  },
  {
    id: "awkward",
    name: "Awkward Potion",
    short: "Awkward",
    ingredient: "Nether Wart",
    effect: "No effect",
    description: "The base for almost every effect potion. Add a Nether Wart to a Water Bottle.",
    color: "#b065d6",
    notes: [],
  },
  {
    id: "mundane",
    name: "Mundane Potion",
    short: "Mundane",
    ingredient: "Redstone Dust (or most effect ingredients)",
    effect: "No effect",
    description: "A potion with no effect. Adding most effect ingredients straight to a Water Bottle makes a Mundane Potion instead.",
    color: "#8fa1b3",
    notes: ["Bedrock: a Fermented Spider Eye turns a Mundane Potion into a Potion of Weakness."],
  },
  {
    id: "thick",
    name: "Thick Potion",
    short: "Thick",
    ingredient: "Glowstone Dust",
    effect: "No effect",
    description: "A potion with no effect, brewed by adding Glowstone Dust to a Water Bottle.",
    color: "#b9a36a",
    notes: ["Bedrock: a Fermented Spider Eye turns a Thick Potion into a Potion of Weakness."],
  },
];

const variant = (duration, effectText, extra = {}) => ({ duration, effectText, ...extra });

const FAMILIES = [
  // ── Positive ────────────────────────────────────────────────────────
  {
    id: "healing",
    name: "Healing",
    ingredient: "Glistering Melon Slice",
    category: "positive",
    color: "#f0453f",
    effect: "Instant Health",
    description: "Instantly restores health. Level II restores twice as much.",
    versions: {
      normal: variant(null, "Instant Health", { levelLabel: "" }),
      enhanced: variant(null, "Instant Health II", { levelLabel: "II" }),
    },
    notes: ["Instant effects have no duration, so Redstone Dust has no effect on them."],
  },
  {
    id: "regeneration",
    name: "Regeneration",
    ingredient: "Ghast Tear",
    category: "positive",
    color: "#d46fb8",
    effect: "Regeneration",
    description: "Restores health over time; level II heals faster.",
    versions: {
      normal: variant(45, "Regeneration"),
      extended: variant(120, "Regeneration"),
      enhanced: variant(22, "Regeneration II", { levelLabel: "II" }),
    },
    notes: ["Bedrock: extended Regeneration lasts 2:00 (Java: 1:30)."],
  },
  {
    id: "fire_resistance",
    name: "Fire Resistance",
    ingredient: "Magma Cream",
    category: "positive",
    color: "#e69b42",
    effect: "Fire Resistance",
    description: "Grants immunity to fire, lava, magma and blaze fireballs.",
    versions: {
      normal: variant(180, "Fire Resistance"),
      extended: variant(480, "Fire Resistance"),
    },
    notes: [],
  },
  {
    id: "strength",
    name: "Strength",
    ingredient: "Blaze Powder",
    category: "positive",
    color: "#b23a2f",
    effect: "Strength",
    description: "Increases melee attack damage; level II is stronger.",
    versions: {
      normal: variant(180, "Strength"),
      extended: variant(480, "Strength"),
      enhanced: variant(90, "Strength II", { levelLabel: "II" }),
    },
    notes: ["Bedrock: any Strength potion — including Strength II — corrupts into a regular Potion of Weakness with a Fermented Spider Eye."],
  },
  {
    id: "swiftness",
    name: "Swiftness",
    ingredient: "Sugar",
    category: "positive",
    color: "#7fb2d9",
    effect: "Speed",
    description: "Increases movement speed by 20% (level II: 40%).",
    versions: {
      normal: variant(180, "Speed"),
      extended: variant(480, "Speed"),
      enhanced: variant(90, "Speed II", { levelLabel: "II" }),
    },
    notes: ["Enhanced Swiftness cannot be corrupted into Slowness."],
  },
  {
    id: "leaping",
    name: "Leaping",
    ingredient: "Rabbit's Foot",
    category: "positive",
    color: "#5fe07a",
    effect: "Jump Boost",
    description: "Increases jump height (level II jumps much higher).",
    versions: {
      normal: variant(180, "Jump Boost"),
      extended: variant(480, "Jump Boost"),
      enhanced: variant(90, "Jump Boost II", { levelLabel: "II" }),
    },
    notes: ["Enhanced Leaping cannot be corrupted into Slowness."],
  },
  {
    id: "night_vision",
    name: "Night Vision",
    ingredient: "Golden Carrot",
    category: "positive",
    color: "#c8f06a",
    effect: "Night Vision",
    description: "Makes everything appear brightly lit.",
    versions: {
      normal: variant(180, "Night Vision"),
      extended: variant(480, "Night Vision"),
    },
    notes: ["Corrupt Night Vision (normal or extended) with a Fermented Spider Eye to brew Invisibility."],
  },
  {
    id: "invisibility",
    name: "Invisibility",
    ingredient: "Fermented Spider Eye",
    category: "positive",
    color: "#9196ab",
    effect: "Invisibility",
    description: "Renders the player invisible. Held and worn items stay visible.",
    versions: {
      normal: variant(180, "Invisibility"),
      extended: variant(480, "Invisibility"),
    },
    corruptFrom: [{ family: "night_vision", variants: ["normal", "extended"] }],
    notes: ["Brewed by corrupting Night Vision, not from an Awkward Potion."],
  },
  {
    id: "water_breathing",
    name: "Water Breathing",
    ingredient: "Pufferfish",
    category: "positive",
    color: "#3d7fd6",
    effect: "Water Breathing",
    description: "Prevents the oxygen bar from depleting underwater.",
    versions: {
      normal: variant(180, "Water Breathing"),
      extended: variant(480, "Water Breathing"),
    },
    notes: [],
  },
  {
    id: "slow_falling",
    name: "Slow Falling",
    ingredient: "Phantom Membrane",
    category: "positive",
    color: "#e9e6c9",
    effect: "Slow Falling",
    description: "Greatly slows falling and negates fall damage.",
    versions: {
      normal: variant(90, "Slow Falling"),
      extended: variant(240, "Slow Falling"),
    },
    notes: [],
  },
  // ── Mixed ───────────────────────────────────────────────────────────
  {
    id: "turtle_master",
    name: "Turtle Master",
    ingredient: "Turtle Shell",
    category: "mixed",
    color: "#b56a55",
    effect: "Slowness + Resistance",
    description: "Greatly reduces damage taken while slowing movement. Level II is even stronger.",
    versions: {
      normal: variant(20, "Slowness IV + Resistance III", { levelLabel: "" }),
      extended: variant(40, "Slowness IV + Resistance III", { levelLabel: "" }),
      enhanced: variant(20, "Slowness VI + Resistance IV", { levelLabel: "II" }),
    },
    notes: ["Turtle Master can be both extended (Redstone Dust) and enhanced (Glowstone Dust)."],
  },
  // ── Negative ────────────────────────────────────────────────────────
  {
    id: "poison",
    name: "Poison",
    ingredient: "Spider Eye",
    category: "negative",
    color: "#6ab84a",
    effect: "Poison",
    description: "Drains health over time, leaving at least 1 HP (faster at level II).",
    versions: {
      normal: variant(45, "Poison"),
      extended: variant(120, "Poison"),
      enhanced: variant(22, "Poison II", { levelLabel: "II" }),
    },
    notes: ["Bedrock: extended Poison lasts 2:00 and Poison II lasts 0:22.", "Poison (normal or II) can be corrupted into Harming."],
  },
  {
    id: "harming",
    name: "Harming",
    ingredient: "Fermented Spider Eye",
    category: "negative",
    color: "#7b2d2c",
    effect: "Instant Damage",
    description: "Instantly deals damage. Level II deals twice as much.",
    versions: {
      normal: variant(null, "Instant Damage", { levelLabel: "" }),
      enhanced: variant(null, "Instant Damage II", { levelLabel: "II" }),
    },
    corruptFrom: [
      { family: "healing", variants: ["normal", "enhanced"] },
      { family: "poison", variants: ["normal", "enhanced"] },
      // Extended Poison has no extended Harming counterpart, so it corrupts to regular Harming.
      { family: "poison", variants: ["extended"], toVariant: "normal" },
    ],
    notes: ["Brewed by corrupting Healing or Poison. Enhanced inputs give Harming II; extended Poison becomes regular Harming."],
  },
  {
    id: "weakness",
    name: "Weakness",
    ingredient: "Fermented Spider Eye",
    category: "negative",
    color: "#8a8f8a",
    effect: "Weakness",
    description: "Reduces melee attack damage. Useful for curing zombie villagers.",
    versions: {
      normal: variant(90, "Weakness"),
      extended: variant(240, "Weakness"),
    },
    corruptFrom: [
      { family: "strength", variants: ["normal", "extended", "enhanced"], onlyBedrock: true, toVariant: "normal" },
    ],
    notes: [
      "Brewed straight from a Water Bottle with a Fermented Spider Eye.",
      "Bedrock: Fermented Spider Eye also turns Awkward, Mundane or Thick Potions — and any Strength potion — into regular Weakness.",
    ],
  },
  {
    id: "slowness",
    name: "Slowness",
    ingredient: "Fermented Spider Eye",
    category: "negative",
    color: "#6e8299",
    effect: "Slowness",
    description: "Reduces movement speed. Level IV is much stronger.",
    versions: {
      normal: variant(90, "Slowness"),
      extended: variant(240, "Slowness"),
      enhanced: variant(20, "Slowness IV", { levelLabel: "IV" }),
    },
    corruptFrom: [
      { family: "swiftness", variants: ["normal", "extended"] },
      { family: "leaping", variants: ["normal", "extended"] },
    ],
    notes: [
      "Extended Swiftness or Leaping becomes extended Slowness. Enhanced Swiftness and Leaping cannot be corrupted.",
      "Bedrock: Slowness IV lasts 0:20.",
    ],
  },
  {
    id: "oozing",
    name: "Oozing",
    ingredient: "Slime Block",
    category: "negative",
    color: "#8ed14f",
    effect: "Oozing",
    description: "Spawns two medium slimes nearby when the affected mob dies.",
    versions: {
      normal: variant(180, "Oozing"),
    },
    notes: ["Added in 1.21. Cannot be extended or enhanced."],
  },
  {
    id: "weaving",
    name: "Weaving",
    ingredient: "Cobweb",
    category: "negative",
    color: "#9aa7a1",
    effect: "Weaving",
    description: "Spawns 2–3 cobwebs nearby when the affected mob dies; doubles walking speed through cobwebs.",
    versions: {
      normal: variant(180, "Weaving"),
    },
    notes: ["Added in 1.21. Cannot be extended or enhanced."],
  },
  {
    id: "infestation",
    name: "Infestation",
    ingredient: "Stone",
    category: "negative",
    color: "#9c9f8e",
    effect: "Infested",
    description: "Gives a 10% chance to spawn 1–2 silverfish when the affected mob is hit.",
    versions: {
      normal: variant(180, "Infested"),
    },
    notes: ["Added in 1.21. Cannot be extended or enhanced."],
  },
  {
    id: "wind_charging",
    name: "Wind Charging",
    ingredient: "Breeze Rod",
    category: "negative",
    color: "#b9c6ff",
    effect: "Wind Charged",
    description: "The affected mob emits a wind burst when it dies.",
    versions: {
      normal: variant(180, "Wind Charged"),
    },
    notes: ["Added in 1.21. Cannot be extended or enhanced."],
  },
  {
    id: "freezing",
    name: "Freezing",
    ingredient: "Ice Ball",
    category: "negative",
    color: "#86c5e8",
    effect: "Freezing",
    description: "Gradually slows the affected mob and deals freeze damage over time. Leather armor nullifies the effect.",
    versions: {
      normal: variant(45, "Freezing"),
      extended: variant(90, "Freezing"),
    },
    notes: ["Added in the Deep Freeze drop (Bedrock 26.60). Can be extended with Redstone Dust, but not enhanced."],
  },
];

export const POTION_BASES = BASES;
export const POTION_FAMILIES = FAMILIES;
export const FAMILY_BY_ID = new Map(FAMILIES.map((family) => [family.id, family]));

export const VARIANT_ORDER = ["normal", "extended", "enhanced"];
export const DELIVERY_ORDER = ["drinkable", "splash", "lingering", "arrow"];

export function formatDuration(seconds) {
  if (seconds == null) return "Instant";
  const total = Math.floor(seconds);
  const minutes = Math.floor(total / 60);
  return `${minutes}:${String(total % 60).padStart(2, "0")}`;
}

export function deliveryDuration(baseSeconds, delivery) {
  if (baseSeconds == null) return null;
  if (delivery === "drinkable" || delivery === "splash") return baseSeconds;
  if (delivery === "lingering") return Math.floor(baseSeconds / 4);
  return Math.floor(baseSeconds / 8);
}

// ── Build every craftable node ──────────────────────────────────────────

export const ROWS = [];
export const NODES = [];
export const NODE_BY_ID = new Map();

function addRow(row) {
  row.index = ROWS.length;
  ROWS.push(row);
  return row;
}

function addNode(node) {
  NODE_BY_ID.set(node.id, node);
  NODES.push(node);
  node.row.cells.push(node);
  return node;
}

// Base rows ─────────────────────────────────────────────────────────────
for (const base of BASES) {
  const row = addRow({ id: `base:${base.id}`, kind: "base", family: null, baseId: base.id, title: base.name, sub: base.ingredient, category: "base", color: base.color, cells: [] });
  const startCol = base.id === "water" ? 0 : 1;
  addNode({
    id: `b:${base.id}:drinkable`,
    kind: "base",
    baseId: base.id,
    variantKey: "normal",
    delivery: "drinkable",
    col: startCol,
    row,
    title: base.short,
    sub: base.id === "water" ? "Start" : "Base",
    fullName: base.name,
    effectName: base.effect,
    duration: null,
    durationLabel: "—",
    color: base.color,
    category: "base",
    description: base.description,
    notes: base.notes,
    searchText: [base.name, base.short, base.ingredient, "base potion", "water bottle", "glass bottle"].join(" "),
  });
  for (const delivery of ["splash", "lingering"]) {
    const deliveryTitle = delivery === "splash" ? "Splash" : "Lingering";
    const durationLabel = delivery === "splash" ? "Same duration" : "1/4 duration";
    addNode({
      id: `b:${base.id}:${delivery}`,
      kind: "base",
      baseId: base.id,
      variantKey: "normal",
      delivery,
      col: delivery === "splash" ? 4 : 5,
      row,
      title: deliveryTitle,
      sub: base.short,
      fullName: `${deliveryTitle} ${base.name}`,
      effectName: "No effect",
      duration: null,
      durationLabel: "No effect",
      color: base.color,
      category: "base",
      description: `${deliveryTitle} ${base.name.toLowerCase()} — a base potion with no effect, made with ${delivery === "splash" ? "Gunpowder" : "Dragon's Breath"}.`,
      notes: base.notes,
      searchText: [deliveryTitle, base.name, base.short, "base potion", delivery, delivery === "splash" ? "gunpowder" : "dragon's breath dragon breath"].join(" "),
    });
  }
}

// Effect family rows ────────────────────────────────────────────────────
for (const family of FAMILIES) {
  const row = addRow({
    id: `family:${family.id}`,
    kind: "effect",
    family: family.id,
    title: family.name,
    sub: family.ingredient,
    category: family.category,
    color: family.color,
    cells: [],
  });

  const variantKeys = VARIANT_ORDER.filter((key) => family.versions[key]);
  const potionBaseName = `Potion of ${family.name === "Turtle Master" ? "the Turtle Master" : family.name}`;

  for (const variantKey of variantKeys) {
    const info = family.versions[variantKey];
    const levelLabel = info.levelLabel ?? "";
    const drinkableBase = variantKey === "normal" ? potionBaseName : variantKey === "extended" ? `${potionBaseName} (Extended)` : `${potionBaseName} ${levelLabel}`;
    const familyFull = variantKey === "enhanced" ? `${family.name} ${levelLabel}` : family.name;

    for (const delivery of DELIVERY_ORDER) {
      const col =
        delivery === "drinkable" ? (variantKey === "normal" ? 2 : 3) : DELIVERIES[delivery].column;
      const seconds = deliveryDuration(info.duration, delivery);
      const durationLabel = formatDuration(seconds);
      let title;
      let fullName;
      if (delivery === "drinkable") {
        title = variantKey === "normal" ? family.name : variantKey === "extended" ? "Extended" : familyFull;
        fullName = drinkableBase;
      } else if (delivery === "splash") {
        title = variantKey === "normal" ? "Regular" : variantKey === "extended" ? "Extended" : `Level ${levelLabel}`;
        fullName = variantKey === "normal"
          ? `${potionBaseName.replace("Potion of", "Splash Potion of")}`
          : variantKey === "extended"
            ? `${potionBaseName.replace("Potion of", "Splash Potion of")} (Extended)`
            : `${potionBaseName.replace("Potion of", "Splash Potion of")} ${levelLabel}`;
      } else if (delivery === "lingering") {
        title = variantKey === "normal" ? "Regular" : variantKey === "extended" ? "Extended" : `Level ${levelLabel}`;
        fullName = variantKey === "normal"
          ? `${potionBaseName.replace("Potion of", "Lingering Potion of")}`
          : variantKey === "extended"
            ? `${potionBaseName.replace("Potion of", "Lingering Potion of")} (Extended)`
            : `${potionBaseName.replace("Potion of", "Lingering Potion of")} ${levelLabel}`;
      } else {
        title = variantKey === "normal" ? "Regular" : variantKey === "extended" ? "Extended" : `Level ${levelLabel}`;
        fullName = variantKey === "normal"
          ? `Arrow of ${family.name}`
          : variantKey === "extended"
            ? `Arrow of ${family.name} (Extended)`
            : `Arrow of ${family.name} ${levelLabel}`;
      }

      const effectName = info.effectText;
      const variantShort =
        variantKey === "normal" ? family.name : variantKey === "extended" ? `${family.name} (Ext.)` : `${family.name} ${levelLabel}`;
      const sub = seconds == null ? "Instant" : durationLabel;
      const searchText = [
        fullName,
        family.name,
        variantKey,
        delivery,
        effectName,
        family.ingredient,
        family.category,
        variantKey === "enhanced" ? `level ${levelLabel}` : "",
        seconds == null ? "instant" : "",
        delivery === "arrow" ? "tipped arrow arrows" : "",
        delivery === "splash" ? "gunpowder" : "",
        delivery === "lingering" ? "dragon's breath dragon breath" : "",
        variantKey === "extended" ? "redstone extended long" : "",
        variantKey === "enhanced" ? "glowstone enhanced strong" : "",
      ].join(" ");

      addNode({
        id: `p:${family.id}:${variantKey}:${delivery}`,
        kind: "effect",
        family: family.id,
        variantKey,
        delivery,
        col,
        row,
        title,
        sub,
        fullName,
        effectName,
        duration: seconds,
        baseDuration: info.duration,
        durationLabel,
        variantShort,
        color: family.color,
        category: family.category,
        description: family.description,
        notes: family.notes,
        searchText,
      });
    }
  }
}

// ── Recipe graph ────────────────────────────────────────────────────────

export const EDGES = [];
const edgeKeys = new Set();

function addEdge(from, to, ingredient, kind, note = "") {
  if (!NODE_BY_ID.has(from) || !NODE_BY_ID.has(to)) return;
  const key = `${from}->${to}`;
  if (edgeKeys.has(key)) return;
  edgeKeys.add(key);
  EDGES.push({ from, to, ingredient, kind, note });
}

// Water -> base potions
addEdge("b:water:drinkable", "b:awkward:drinkable", "Nether Wart", "brew");
addEdge("b:water:drinkable", "b:mundane:drinkable", "Redstone Dust", "brew", "Most effect ingredients added directly to a Water Bottle also make a Mundane Potion.");
addEdge("b:water:drinkable", "b:thick:drinkable", "Glowstone Dust", "brew");

// Base potions -> splash -> lingering
for (const base of BASES) {
  addEdge(`b:${base.id}:drinkable`, `b:${base.id}:splash`, "Gunpowder", "delivery");
  addEdge(`b:${base.id}:splash`, `b:${base.id}:lingering`, "Dragon's Breath", "delivery");
}

// Effect families
for (const family of FAMILIES) {
  const keys = VARIANT_ORDER.filter((key) => family.versions[key]);

  if (family.id === "weakness") {
    addEdge("b:water:drinkable", "p:weakness:normal:drinkable", "Fermented Spider Eye", "corrupt");
    for (const baseId of ["awkward", "mundane", "thick"]) {
      addEdge(`b:${baseId}:drinkable`, "p:weakness:normal:drinkable", "Fermented Spider Eye", "corrupt", "Bedrock only");
    }
  } else if (!family.corruptFrom) {
    addEdge("b:awkward:drinkable", `p:${family.id}:normal:drinkable`, family.ingredient, "brew");
  }

  if (family.corruptFrom) {
    for (const source of family.corruptFrom) {
      for (const fromVariant of source.variants) {
        const toVariant = source.toVariant ?? fromVariant;
        if (!family.versions[toVariant] || !FAMILY_BY_ID.get(source.family).versions[fromVariant]) continue;
        addEdge(
          `p:${source.family}:${fromVariant}:drinkable`,
          `p:${family.id}:${toVariant}:drinkable`,
          "Fermented Spider Eye",
          "corrupt",
          source.onlyBedrock ? "Bedrock only" : "",
        );
      }
    }
  }

  for (const key of keys) {
    if (key === "extended") addEdge(`p:${family.id}:normal:drinkable`, `p:${family.id}:extended:drinkable`, "Redstone Dust", "modifier");
    if (key === "enhanced") {
      addEdge(`p:${family.id}:normal:drinkable`, `p:${family.id}:enhanced:drinkable`, "Glowstone Dust", "modifier", "Increases the effect level.");
    }
    addEdge(`p:${family.id}:${key}:drinkable`, `p:${family.id}:${key}:splash`, "Gunpowder", "delivery");
    addEdge(`p:${family.id}:${key}:splash`, `p:${family.id}:${key}:lingering`, "Dragon's Breath", "delivery");
    addEdge(`p:${family.id}:${key}:lingering`, `p:${family.id}:${key}:arrow`, "Arrow", "delivery", "One lingering potion + 8 arrows makes 8 tipped arrows.");
  }
}

// ── Indexes & helpers ───────────────────────────────────────────────────

export const OUTGOING = new Map();
export const INCOMING = new Map();
for (const edge of EDGES) {
  if (!OUTGOING.has(edge.from)) OUTGOING.set(edge.from, []);
  if (!INCOMING.has(edge.to)) INCOMING.set(edge.to, []);
  OUTGOING.get(edge.from).push(edge);
  INCOMING.get(edge.to).push(edge);
}

export const ROOT_ID = "b:water:drinkable";

/** Shortest directed path of edges from the Water Bottle to a node. */
export function primaryPath(nodeId) {
  if (nodeId === ROOT_ID) return [];
  const previous = new Map([[ROOT_ID, null]]);
  const queue = [ROOT_ID];
  while (queue.length) {
    const current = queue.shift();
    for (const edge of OUTGOING.get(current) ?? []) {
      if (previous.has(edge.to)) continue;
      previous.set(edge.to, edge);
      if (edge.to === nodeId) {
        const path = [];
        let step = edge;
        while (step) {
          path.unshift(step);
          const prior = previous.get(step.from);
          step = prior;
        }
        return path;
      }
      queue.push(edge.to);
    }
  }
  return [];
}

/** Every direct recipe that produces a node (for the detail panel). */
export function recipesFor(nodeId) {
  return INCOMING.get(nodeId) ?? [];
}

export function normalizeQuery(value) {
  return String(value).toLowerCase().replace(/[^a-z0-9]/g, "");
}

/** Returns a Set of node ids matching a search query. Every word must match. */
export function searchNodes(query) {
  const tokens = String(query).toLowerCase().split(/[^a-z0-9']+/).map(normalizeQuery).filter(Boolean);
  if (!tokens.length) return new Set(NODES.map((node) => node.id));
  const matches = new Set();
  for (const node of NODES) {
    const text = normalizeQuery(node.searchText);
    if (tokens.every((token) => text.includes(token))) matches.add(node.id);
  }
  return matches;
}

/** Nodes matching a category filter ("all" or a category id). */
export function filterByCategory(category) {
  if (category === "all") return new Set(NODES.map((node) => node.id));
  return new Set(NODES.filter((node) => node.category === category).map((node) => node.id));
}

export const TOTAL_POTIONS = NODES.length;
export const TOTAL_EDGES = EDGES.length;

// ── Flowchart spanning tree ────────────────────────────────────────────
// primaryPath() gives every node a BFS parent edge; those 183 edges form the
// tree drawn by the flowchart. The remaining edges are alternate recipes that
// only appear on hover / selection.

// Curated child order for the two hub nodes so common branches sit at the top.
const CHILD_ORDER = {
  [ROOT_ID]: [
    "b:awkward:drinkable",
    "b:water:splash",
    "b:mundane:drinkable",
    "b:thick:drinkable",
    "p:weakness:normal:drinkable",
  ],
  "b:awkward:drinkable": [
    "p:leaping:normal:drinkable",
    "p:swiftness:normal:drinkable",
    "p:healing:normal:drinkable",
    "p:strength:normal:drinkable",
    "p:regeneration:normal:drinkable",
    "p:poison:normal:drinkable",
    "p:night_vision:normal:drinkable",
    "p:fire_resistance:normal:drinkable",
    "p:water_breathing:normal:drinkable",
    "p:slow_falling:normal:drinkable",
    "p:turtle_master:normal:drinkable",
    "p:oozing:normal:drinkable",
    "p:weaving:normal:drinkable",
    "p:infestation:normal:drinkable",
    "p:wind_charging:normal:drinkable",
    "p:freezing:normal:drinkable",
    "b:awkward:splash",
  ],
};

export const TREE_PARENT_EDGE = new Map();
export const TREE_CHILDREN = new Map();
export const TREE_EDGES = [];
export const ALT_EDGES = [];
export const TREE_DEPTH = new Map([[ROOT_ID, 0]]);

for (const node of NODES) {
  if (node.id === ROOT_ID) continue;
  const edge = primaryPath(node.id).at(-1);
  if (!edge) continue;
  TREE_PARENT_EDGE.set(node.id, edge);
  if (!TREE_CHILDREN.has(edge.from)) TREE_CHILDREN.set(edge.from, []);
  TREE_CHILDREN.get(edge.from).push(node.id);
  TREE_DEPTH.set(node.id, primaryPath(node.id).length);
}

function childRank(parentId, childId) {
  const edge = TREE_PARENT_EDGE.get(childId);
  const child = NODE_BY_ID.get(childId);
  if (edge.kind === "modifier") return child.variantKey === "enhanced" ? 1 : 0;
  if (edge.kind === "corrupt") return 2;
  if (edge.kind === "delivery") return child.delivery === "splash" ? 3 : child.delivery === "lingering" ? 4 : 5;
  return 6;
}

for (const [parentId, kids] of TREE_CHILDREN) {
  const explicit = CHILD_ORDER[parentId];
  if (explicit) {
    const rank = new Map(explicit.map((id, index) => [id, index]));
    kids.sort((a, b) => (rank.get(a) ?? 999) - (rank.get(b) ?? 999));
  } else {
    kids.sort((a, b) => childRank(parentId, a) - childRank(parentId, b));
  }
}

const treeEdgeKeys = new Set();
for (const edge of TREE_PARENT_EDGE.values()) {
  treeEdgeKeys.add(`${edge.from}->${edge.to}`);
  TREE_EDGES.push(edge);
}
for (const edge of EDGES) {
  if (!treeEdgeKeys.has(`${edge.from}->${edge.to}`)) ALT_EDGES.push(edge);
}

/** Direct tree children for a node (empty array for leaves). */
export function treeChildren(nodeId) {
  return TREE_CHILDREN.get(nodeId) ?? [];
}

/** Tree parent edge for a node, or null for the root. */
export function treeParentEdge(nodeId) {
  return TREE_PARENT_EDGE.get(nodeId) ?? null;
}

/**
 * Every node in `ids` plus everything reachable from them through upgrade
 * (Redstone / Glowstone) or delivery (splash / lingering / arrow) edges.
 * Corruption edges are not followed, so e.g. searching Leaping does not light
 * up Slowness.
 */
export function upgradableClosure(ids) {
  const out = new Set();
  const stack = [...ids];
  while (stack.length) {
    const id = stack.pop();
    if (out.has(id)) continue;
    out.add(id);
    for (const childId of TREE_CHILDREN.get(id) ?? []) {
      const edge = TREE_PARENT_EDGE.get(childId);
      if (edge && (edge.kind === "modifier" || edge.kind === "delivery")) stack.push(childId);
    }
  }
  return out;
}

/** `ids` plus every ancestor on their primary (Water Bottle) brewing route. */
export function routeClosure(ids) {
  const out = new Set(ids);
  for (const id of [...ids]) {
    let edge = TREE_PARENT_EDGE.get(id);
    while (edge) {
      out.add(edge.from);
      edge = TREE_PARENT_EDGE.get(edge.from);
    }
  }
  return out;
}
