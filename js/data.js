// Static data for the viewer. Trim colours and overrides mirror the vanilla
// 1.21.1 data pack (data/minecraft/trim_material/*.json).

export const PIECES = [
  { id: "helmet", name: "Helmet", layer: 1, boxes: "head" },
  { id: "chestplate", name: "Chestplate", layer: 1, boxes: "chest" },
  { id: "leggings", name: "Leggings", layer: 2, boxes: "legs" },
  { id: "boots", name: "Boots", layer: 1, boxes: "feet" },
];

export const ARMOR_MATERIALS = [
  { id: "leather", name: "Leather", swatch: "#9c6b43", aliases: ["hide", "brown"] },
  { id: "chainmail", name: "Chainmail", swatch: "#8f9499", aliases: ["chain", "mail", "grey"] },
  { id: "iron", name: "Iron", swatch: "#d7dde0", aliases: ["steel", "silver"] },
  { id: "gold", name: "Gold", swatch: "#f3cf4b", aliases: ["golden", "yellow"] },
  { id: "diamond", name: "Diamond", swatch: "#5fe3d2", aliases: ["dia", "cyan", "teal"] },
  { id: "netherite", name: "Netherite", swatch: "#4b4147", aliases: ["nether", "black", "dark"] },
];

export const TRIM_PATTERNS = [
  { id: "none", name: "None", aliases: ["blank", "off", "empty"] },
  { id: "bolt", name: "Bolt", aliases: ["lightning", "thunder"] },
  { id: "coast", name: "Coast", aliases: ["ocean", "sea", "shore"] },
  { id: "dune", name: "Dune", aliases: ["sand", "desert"] },
  { id: "eye", name: "Eye", aliases: ["ender", "vision"] },
  { id: "flow", name: "Flow", aliases: ["wind", "swirl", "breeze"] },
  { id: "host", name: "Host", aliases: ["husk", "host"] },
  { id: "raiser", name: "Raiser", aliases: ["raise", "raiser"] },
  { id: "rib", name: "Rib", aliases: ["ribs", "bone", "skeleton"] },
  { id: "sentry", name: "Sentry", aliases: ["guard", "pillager"] },
  { id: "shaper", name: "Shaper", aliases: ["shape", "shaper"] },
  { id: "silence", name: "Silence", aliases: ["quiet", "sculk", "warden"] },
  { id: "snout", name: "Snout", aliases: ["pig", "piglin", "nose"] },
  { id: "spire", name: "Spire", aliases: ["tower", "end", "purpur"] },
  { id: "tide", name: "Tide", aliases: ["water", "elder", "guardian"] },
  { id: "vex", name: "Vex", aliases: ["allay", "woodland"] },
  { id: "ward", name: "Ward", aliases: ["deep", "dark", "ancient"] },
  { id: "wayfinder", name: "Wayfinder", aliases: ["trail", "map", "explorer"] },
  { id: "wild", name: "Wild", aliases: ["jungle", "vines", "wild"] },
];

// Order matches the vanilla item_model_index order (quartz first, amethyst last).
// `overrides` maps an armor material to a different palette, exactly like
// override_armor_materials in the vanilla trim_material data.
export const TRIM_MATERIALS = [
  { id: "quartz", name: "Quartz", swatch: "#e6dccd", palette: "quartz", aliases: ["white", "nether quartz"] },
  { id: "iron", name: "Iron", swatch: "#d9dedf", palette: "iron", aliases: ["steel", "silver"], overrides: { iron: "iron_darker" } },
  { id: "netherite", name: "Netherite", swatch: "#5b5254", palette: "netherite", aliases: ["nether", "black"], overrides: { netherite: "netherite_darker" } },
  { id: "redstone", name: "Redstone", swatch: "#b3200d", palette: "redstone", aliases: ["red"] },
  { id: "copper", name: "Copper", swatch: "#c0765a", palette: "copper", aliases: ["orange", "bronze"] },
  { id: "gold", name: "Gold", swatch: "#e0b93f", palette: "gold", aliases: ["golden", "yellow"], overrides: { gold: "gold_darker" } },
  { id: "emerald", name: "Emerald", swatch: "#1cae4c", palette: "emerald", aliases: ["green", "villager"] },
  { id: "diamond", name: "Diamond", swatch: "#6ee7d6", palette: "diamond", aliases: ["dia", "cyan", "teal"], overrides: { diamond: "diamond_darker" } },
  { id: "lapis", name: "Lapis Lazuli", swatch: "#3c6a9c", palette: "lapis", aliases: ["lapis", "blue"] },
  { id: "amethyst", name: "Amethyst", swatch: "#9a5cc6", palette: "amethyst", aliases: ["purple", "violet"] },
];

export const byId = (list) => new Map(list.map((item) => [item.id, item]));

export const ARMOR_BY_ID = byId(ARMOR_MATERIALS);
export const PATTERN_BY_ID = byId(TRIM_PATTERNS);
export const TRIM_BY_ID = byId(TRIM_MATERIALS);

export const DEFAULT_PIECE = { material: "diamond", pattern: "coast", trim: "gold" };

export const initialPieces = () =>
  Object.fromEntries(PIECES.map((piece) => [piece.id, { ...DEFAULT_PIECE }]));
