// Bedrock Edition enchantments, items and preset loadouts.
// Costs and applicability follow current Bedrock Edition (including mace,
// copper gear and spear/Lunge). Java-only enchantments such as Sweeping Edge
// are deliberately absent.

const rawEnchantments = [
  // id, name, max level, book multiplier, item multiplier, description, incompatible ids
  ["protection", "Protection", 4, 1, 1, "Reduces most incoming damage.", ["fire_protection", "blast_protection", "projectile_protection"]],
  ["fire_protection", "Fire Protection", 4, 1, 2, "Reduces fire damage and burn time.", ["protection", "blast_protection", "projectile_protection"]],
  ["feather_falling", "Feather Falling", 4, 1, 2, "Reduces fall damage.", []],
  ["blast_protection", "Blast Protection", 4, 2, 4, "Reduces explosion damage and knockback.", ["protection", "fire_protection", "projectile_protection"]],
  ["projectile_protection", "Projectile Protection", 4, 1, 2, "Reduces projectile damage.", ["protection", "fire_protection", "blast_protection"]],
  ["thorns", "Thorns", 3, 4, 8, "Chance to damage attackers.", []],
  ["respiration", "Respiration", 3, 2, 4, "Extends underwater breathing.", []],
  ["depth_strider", "Depth Strider", 3, 2, 4, "Move faster underwater.", ["frost_walker"]],
  ["aqua_affinity", "Aqua Affinity", 1, 2, 4, "Mine at full speed underwater.", []],
  ["sharpness", "Sharpness", 5, 1, 1, "Increases melee damage.", ["smite", "bane_of_arthropods"]],
  ["smite", "Smite", 5, 1, 2, "Extra damage to undead.", ["sharpness", "bane_of_arthropods", "density", "breach"]],
  ["bane_of_arthropods", "Bane of Arthropods", 5, 1, 2, "Extra damage to arthropods.", ["sharpness", "smite", "density", "breach"]],
  ["knockback", "Knockback", 2, 1, 2, "Increases attack knockback.", []],
  ["fire_aspect", "Fire Aspect", 2, 2, 4, "Sets targets on fire.", []],
  ["looting", "Looting", 3, 2, 4, "More mob drops.", []],
  ["efficiency", "Efficiency", 5, 1, 1, "Mines faster.", []],
  ["silk_touch", "Silk Touch", 1, 4, 8, "Blocks drop themselves.", ["fortune"]],
  ["unbreaking", "Unbreaking", 3, 1, 2, "Chance to ignore durability loss.", []],
  ["fortune", "Fortune", 3, 2, 4, "More block drops.", ["silk_touch"]],
  ["power", "Power", 5, 1, 1, "Increases arrow damage.", []],
  ["punch", "Punch", 2, 2, 4, "Increases arrow knockback.", []],
  ["flame", "Flame", 1, 2, 4, "Arrows set targets on fire.", []],
  ["infinity", "Infinity", 1, 4, 8, "Arrows aren't consumed (one arrow required).", ["mending"]],
  ["luck_of_the_sea", "Luck of the Sea", 3, 2, 4, "Better fishing treasure.", []],
  ["lure", "Lure", 3, 2, 4, "Faster fishing bites.", []],
  ["frost_walker", "Frost Walker", 2, 2, 4, "Walk on water as frosted ice.", ["depth_strider"]],
  ["mending", "Mending", 1, 2, 4, "Repairs with collected XP.", ["infinity"]],
  ["binding_curse", "Curse of Binding", 1, 4, 8, "Armor can't be removed once worn.", []],
  ["vanishing_curse", "Curse of Vanishing", 1, 4, 8, "Item disappears on death.", []],
  ["impaling", "Impaling", 5, 1, 2, "Extra damage to mobs in water or rain (Bedrock).", []],
  ["riptide", "Riptide", 3, 2, 4, "Launch yourself while in water or rain.", ["loyalty", "channeling"]],
  ["loyalty", "Loyalty", 3, 1, 1, "Trident returns after throwing.", ["riptide"]],
  ["channeling", "Channeling", 1, 4, 8, "Summons lightning during thunderstorms.", ["riptide"]],
  ["multishot", "Multishot", 1, 2, 4, "Fires three arrows at once.", ["piercing"]],
  ["piercing", "Piercing", 4, 1, 1, "Arrows pierce entities.", ["multishot"]],
  ["quick_charge", "Quick Charge", 3, 1, 2, "Crossbow charges faster.", []],
  ["soul_speed", "Soul Speed", 3, 4, 8, "Move faster on soul sand and soul soil.", []],
  ["swift_sneak", "Swift Sneak", 3, 4, 8, "Move faster while sneaking.", []],
  ["wind_burst", "Wind Burst", 3, 2, 4, "Launches you upward after a mace smash.", []],
  ["density", "Density", 5, 1, 2, "More damage per fallen block with a mace.", ["breach", "smite", "bane_of_arthropods"]],
  ["breach", "Breach", 4, 2, 4, "Mace attacks reduce the target's armor.", ["density", "smite", "bane_of_arthropods"]],
  ["lunge", "Lunge", 3, 1, 2, "Launches you forward with a spear jab.", []],
];

export const ENCHANTMENTS = Object.fromEntries(
  rawEnchantments.map(([id, name, max, multBook, multItem, description, incompatible]) => [
    id,
    { id, name, max, multBook, multItem, description, incompatible: new Set(incompatible) },
  ]),
);

export const CURSES = new Set(["binding_curse", "vanishing_curse"]);

// ---------------------------------------------------------------------------
// Item kinds: every applicable enchantment for the kind, the "maxed" default
// loadout (all useful enchants, resolving conflicts the usual way), a few
// named alternatives, and optional notes.
// ---------------------------------------------------------------------------

const PROTECTION = ["protection", "fire_protection", "blast_protection", "projectile_protection"];
const ARMOR_COMMON = ["thorns", "unbreaking", "mending"];
const TOOL_COMMON = ["efficiency", "unbreaking", "mending"];
const WEAPON_COMMON = ["knockback", "fire_aspect", "looting", "unbreaking", "mending"];

const KINDS = {
  helmet: {
    hint: "Armor",
    enchants: [...PROTECTION, "respiration", "aqua_affinity", ...ARMOR_COMMON, "binding_curse", "vanishing_curse"],
    best: ["protection", "respiration", "aqua_affinity", ...ARMOR_COMMON],
  },
  chestplate: {
    hint: "Armor",
    enchants: [...PROTECTION, ...ARMOR_COMMON, "binding_curse", "vanishing_curse"],
    best: ["protection", ...ARMOR_COMMON],
  },
  leggings: {
    hint: "Armor",
    enchants: [...PROTECTION, "thorns", "swift_sneak", "unbreaking", "mending", "binding_curse", "vanishing_curse"],
    best: ["protection", "thorns", "swift_sneak", "unbreaking", "mending"],
  },
  boots: {
    hint: "Armor",
    enchants: [
      ...PROTECTION,
      "feather_falling",
      "depth_strider",
      "frost_walker",
      "soul_speed",
      "thorns",
      "unbreaking",
      "mending",
      "binding_curse",
      "vanishing_curse",
    ],
    best: ["protection", "feather_falling", "depth_strider", "soul_speed", "thorns", "unbreaking", "mending"],
    alternates: [{ label: "Frost Walker", add: ["frost_walker"], remove: ["depth_strider"] }],
  },
  sword: {
    hint: "Weapon",
    enchants: ["sharpness", "smite", "bane_of_arthropods", ...WEAPON_COMMON, "vanishing_curse"],
    best: ["sharpness", ...WEAPON_COMMON],
    alternates: [
      { label: "Smite", add: ["smite"], remove: ["sharpness"] },
      { label: "Bane of Arthropods", add: ["bane_of_arthropods"], remove: ["sharpness"] },
    ],
  },
  spear: {
    hint: "Weapon",
    enchants: ["sharpness", "smite", "bane_of_arthropods", ...WEAPON_COMMON, "lunge", "vanishing_curse"],
    best: ["sharpness", "lunge", ...WEAPON_COMMON],
    alternates: [
      { label: "Smite", add: ["smite"], remove: ["sharpness"] },
      { label: "Bane of Arthropods", add: ["bane_of_arthropods"], remove: ["sharpness"] },
    ],
  },
  axe: {
    hint: "Tool",
    enchants: ["sharpness", "smite", "bane_of_arthropods", ...TOOL_COMMON, "silk_touch", "fortune", "vanishing_curse"],
    best: ["sharpness", "efficiency", "fortune", "unbreaking", "mending"],
    alternates: [
      { label: "Smite", add: ["smite"], remove: ["sharpness"] },
      { label: "Bane of Arthropods", add: ["bane_of_arthropods"], remove: ["sharpness"] },
      { label: "Silk Touch", add: ["silk_touch"], remove: ["fortune"] },
    ],
  },
  pickaxe: {
    hint: "Tool",
    enchants: [...TOOL_COMMON, "silk_touch", "fortune", "vanishing_curse"],
    best: ["efficiency", "fortune", "unbreaking", "mending"],
    alternates: [{ label: "Silk Touch", add: ["silk_touch"], remove: ["fortune"] }],
  },
  shovel: {
    hint: "Tool",
    enchants: [...TOOL_COMMON, "silk_touch", "fortune", "vanishing_curse"],
    best: ["efficiency", "fortune", "unbreaking", "mending"],
    alternates: [{ label: "Silk Touch", add: ["silk_touch"], remove: ["fortune"] }],
  },
  hoe: {
    hint: "Tool",
    enchants: [...TOOL_COMMON, "silk_touch", "fortune", "vanishing_curse"],
    best: ["efficiency", "fortune", "unbreaking", "mending"],
    alternates: [{ label: "Silk Touch", add: ["silk_touch"], remove: ["fortune"] }],
  },
  shears: {
    hint: "Tool",
    enchants: ["efficiency", "silk_touch", "unbreaking", "mending", "vanishing_curse"],
    best: ["efficiency", "silk_touch", "unbreaking", "mending"],
  },
  mace: {
    hint: "Weapon",
    enchants: ["density", "breach", "smite", "bane_of_arthropods", "fire_aspect", "wind_burst", "unbreaking", "mending", "vanishing_curse"],
    best: ["density", "fire_aspect", "wind_burst", "unbreaking", "mending"],
    alternates: [
      { label: "Breach", add: ["breach"], remove: ["density"] },
      { label: "Smite", add: ["smite"], remove: ["density"] },
      { label: "Bane of Arthropods", add: ["bane_of_arthropods"], remove: ["density"] },
    ],
  },
  bow: {
    hint: "Ranged",
    enchants: ["power", "punch", "flame", "infinity", "unbreaking", "mending", "vanishing_curse"],
    best: ["power", "punch", "flame", "unbreaking", "mending"],
    alternates: [{ label: "Infinity", add: ["infinity"], remove: ["mending"] }],
  },
  crossbow: {
    hint: "Ranged",
    enchants: ["quick_charge", "multishot", "piercing", "unbreaking", "mending", "vanishing_curse"],
    best: ["quick_charge", "piercing", "unbreaking", "mending"],
    alternates: [{ label: "Multishot", add: ["multishot"], remove: ["piercing"] }],
  },
  trident: {
    hint: "Weapon",
    enchants: ["impaling", "loyalty", "channeling", "riptide", "unbreaking", "mending", "vanishing_curse"],
    best: ["impaling", "loyalty", "channeling", "unbreaking", "mending"],
    alternates: [{ label: "Riptide", add: ["riptide"], remove: ["loyalty", "channeling"] }],
  },
  fishing_rod: {
    hint: "Tool",
    enchants: ["luck_of_the_sea", "lure", "unbreaking", "mending", "vanishing_curse"],
    best: ["luck_of_the_sea", "lure", "unbreaking", "mending"],
  },
  shield: {
    hint: "Gear",
    enchants: ["unbreaking", "mending", "vanishing_curse"],
    best: ["unbreaking", "mending"],
  },
  elytra: {
    hint: "Gear",
    enchants: ["unbreaking", "mending", "binding_curse", "vanishing_curse"],
    best: ["unbreaking", "mending"],
  },
  flint_and_steel: {
    hint: "Utility",
    enchants: ["unbreaking", "mending", "vanishing_curse"],
    best: ["unbreaking", "mending"],
  },
  brush: {
    hint: "Utility",
    enchants: ["unbreaking", "mending", "vanishing_curse"],
    best: ["unbreaking", "mending"],
  },
  carrot_on_a_stick: {
    hint: "Utility",
    enchants: ["unbreaking", "mending", "vanishing_curse"],
    best: ["unbreaking", "mending"],
  },
  warped_fungus_on_a_stick: {
    hint: "Utility",
    enchants: ["unbreaking", "mending", "vanishing_curse"],
    best: ["unbreaking", "mending"],
  },
  compass: {
    hint: "Utility",
    enchants: ["vanishing_curse"],
    best: [],
    note: "Only Curse of Vanishing can be applied to a compass.",
  },
  recovery_compass: {
    hint: "Utility",
    enchants: ["vanishing_curse"],
    best: [],
    note: "Only Curse of Vanishing can be applied to a recovery compass.",
  },
  carved_pumpkin: {
    hint: "Gear",
    enchants: ["binding_curse", "vanishing_curse"],
    best: [],
    note: "Only curses can be applied to a carved pumpkin.",
  },
};

const MATERIAL_COLORS = {
  leather: "#a06540",
  chainmail: "#9aa6b2",
  copper: "#c57a55",
  iron: "#d7d7d7",
  golden: "#f2cd4a",
  diamond: "#62e6e0",
  netherite: "#57505c",
  wood: "#b28a57",
  stone: "#969ca3",
  turtle: "#5c9b54",
  special: "#8fb3c7",
};

function makeItem(id, name, kind, swatch, aliases = []) {
  const itemKind = KINDS[kind];
  return {
    id,
    name,
    kind,
    swatch,
    aliases,
    hint: itemKind.hint,
    enchants: itemKind.enchants,
    best: itemKind.best,
    alternates: itemKind.alternates ?? [],
    note: itemKind.note ?? "",
  };
}

const ARMOR_SLOTS = [
  {
    kind: "helmet",
    names: {
      leather: "Leather Cap",
      chainmail: "Chainmail Helmet",
      copper: "Copper Helmet",
      iron: "Iron Helmet",
      golden: "Golden Helmet",
      diamond: "Diamond Helmet",
      netherite: "Netherite Helmet",
    },
  },
  {
    kind: "chestplate",
    names: {
      leather: "Leather Tunic",
      chainmail: "Chainmail Chestplate",
      copper: "Copper Chestplate",
      iron: "Iron Chestplate",
      golden: "Golden Chestplate",
      diamond: "Diamond Chestplate",
      netherite: "Netherite Chestplate",
    },
  },
  {
    kind: "leggings",
    names: {
      leather: "Leather Pants",
      chainmail: "Chainmail Leggings",
      copper: "Copper Leggings",
      iron: "Iron Leggings",
      golden: "Golden Leggings",
      diamond: "Diamond Leggings",
      netherite: "Netherite Leggings",
    },
  },
  {
    kind: "boots",
    names: {
      leather: "Leather Boots",
      chainmail: "Chainmail Boots",
      copper: "Copper Boots",
      iron: "Iron Boots",
      golden: "Golden Boots",
      diamond: "Diamond Boots",
      netherite: "Netherite Boots",
    },
  },
];

const MATERIAL_ORDER = ["leather", "chainmail", "copper", "iron", "golden", "diamond", "netherite"];
const TOOL_ORDER = ["wood", "stone", "copper", "iron", "golden", "diamond", "netherite"];

const TOOL_NAMES = {
  sword: { name: "Sword", aliases: ["blade"] },
  spear: { name: "Spear", aliases: ["lance", "jab"] },
  axe: { name: "Axe", aliases: ["hatchet"] },
  pickaxe: { name: "Pickaxe", aliases: ["pick"] },
  shovel: { name: "Shovel", aliases: ["spade"] },
  hoe: { name: "Hoe", aliases: [] },
};

const MATERIAL_PREFIX = {
  wood: "Wooden",
  stone: "Stone",
  copper: "Copper",
  iron: "Iron",
  golden: "Golden",
  diamond: "Diamond",
  netherite: "Netherite",
};

export const ITEMS = [];

for (const slot of ARMOR_SLOTS) {
  for (const material of MATERIAL_ORDER) {
    const name = slot.names[material];
    ITEMS.push(makeItem(`${material}_${slot.kind}`, name, slot.kind, MATERIAL_COLORS[material], [material, `${slot.kind} armor`]));
  }
}

ITEMS.push(
  makeItem("turtle_shell", "Turtle Shell", "helmet", MATERIAL_COLORS.turtle, ["helmet", "turtle"]),
);

for (const tool of ["sword", "spear", "axe", "pickaxe", "shovel", "hoe"]) {
  for (const material of TOOL_ORDER) {
    const label = `${MATERIAL_PREFIX[material]} ${TOOL_NAMES[tool].name}`;
    ITEMS.push(
      makeItem(`${material}_${tool}`, label, tool, MATERIAL_COLORS[material], [
        material,
        TOOL_NAMES[tool].name,
        ...TOOL_NAMES[tool].aliases,
      ]),
    );
  }
}

ITEMS.push(
  makeItem("mace", "Mace", "mace", "#b7a6ff", ["heavy core", "smash"]),
  makeItem("bow", "Bow", "bow", "#c59a62", ["ranged"]),
  makeItem("crossbow", "Crossbow", "crossbow", "#b98a55", ["ranged"]),
  makeItem("trident", "Trident", "trident", "#6fd6c0", ["throw", "riptide"]),
  makeItem("shears", "Shears", "shears", "#c9d2dc", ["wool"]),
  makeItem("fishing_rod", "Fishing Rod", "fishing_rod", "#caa36f", ["fish"]),
  makeItem("flint_and_steel", "Flint and Steel", "flint_and_steel", "#b6bcc4", ["fire"]),
  makeItem("brush", "Brush", "brush", "#c6a476", ["archaeology"]),
  makeItem("shield", "Shield", "shield", "#a98761", ["block"]),
  makeItem("elytra", "Elytra", "elytra", "#9aa4b2", ["wings", "glide"]),
  makeItem("compass", "Compass", "compass", "#b8c2cb", ["map"]),
  makeItem("recovery_compass", "Recovery Compass", "recovery_compass", "#8ee8d3", ["death", "back"]),
  makeItem("carrot_on_a_stick", "Carrot on a Stick", "carrot_on_a_stick", "#e58c3b", ["pig"]),
  makeItem("warped_fungus_on_a_stick", "Warped Fungus on a Stick", "warped_fungus_on_a_stick", "#58c7b6", ["strider"]),
  makeItem("carved_pumpkin", "Carved Pumpkin", "carved_pumpkin", "#e58a2d", ["pumpkin", "helmet"]),
);

export const ITEM_BY_ID = new Map(ITEMS.map((item) => [item.id, item]));

/** Presets for an item: the standard maxed loadout plus named conflict swaps. */
export function presetsForItem(item) {
  const maxed = (ids) => Object.fromEntries(ids.map((id) => [id, ENCHANTMENTS[id].max]));
  const presets = [];

  if (item.best.length) {
    presets.push({ id: "maxed", label: "Maxed", levels: maxed(item.best) });
  } else {
    presets.push({ id: "none", label: "None", levels: {} });
  }

  for (const alternate of item.alternates) {
    const ids = [...item.best, ...alternate.add].filter((id) => !alternate.remove.includes(id));
    presets.push({
      id: `alt:${alternate.label}`,
      label: alternate.label,
      levels: maxed(ids),
      note: `Replaces ${alternate.remove.map((id) => ENCHANTMENTS[id].name).join(" + ")}`,
    });
  }

  return presets;
}

/** True when two enchantment id sets form a legal Bedrock combination. */
export function isCompatibleSelection(ids) {
  const list = [...ids];
  for (let i = 0; i < list.length; i += 1) {
    const a = ENCHANTMENTS[list[i]];
    for (let j = i + 1; j < list.length; j += 1) {
      if (a.incompatible.has(list[j])) return false;
    }
  }
  return true;
}
