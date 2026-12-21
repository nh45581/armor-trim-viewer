// Downloads the vanilla 1.21.1 textures the viewer needs into ./assets
// Usage: node tools/fetch-assets.mjs
import { mkdir, writeFile, stat } from "node:fs/promises";
import { dirname, join } from "node:path";

const REF = "1.21.1";
const MIRROR =
  `https://raw.githubusercontent.com/InventivetalentDev/minecraft-assets/${REF}`;
const ROOT = new URL("..", import.meta.url).pathname;

const ARMOR_MATERIALS = [
  "leather",
  "chainmail",
  "iron",
  "gold",
  "diamond",
  "netherite",
];

const TRIM_PATTERNS = [
  "bolt",
  "coast",
  "dune",
  "eye",
  "flow",
  "host",
  "raiser",
  "rib",
  "sentry",
  "shaper",
  "silence",
  "snout",
  "spire",
  "tide",
  "vex",
  "ward",
  "wayfinder",
  "wild",
];

const TRIM_PALETTES = [
  "trim_palette",
  "amethyst",
  "copper",
  "diamond",
  "diamond_darker",
  "emerald",
  "gold",
  "gold_darker",
  "iron",
  "iron_darker",
  "lapis",
  "netherite",
  "netherite_darker",
  "quartz",
  "redstone",
];

/** @type {{src: string, dest: string}[]} */
const jobs = [];

for (const m of ARMOR_MATERIALS) {
  for (const layer of [1, 2]) {
    jobs.push({
      src: `assets/minecraft/textures/models/armor/${m}_layer_${layer}.png`,
      dest: `assets/armor/${m}_layer_${layer}.png`,
    });
  }
}

for (const p of TRIM_PATTERNS) {
  for (const suffix of ["", "_leggings"]) {
    jobs.push({
      src: `assets/minecraft/textures/trims/models/armor/${p}${suffix}.png`,
      dest: `assets/trims/${p}${suffix}.png`,
    });
  }
}

for (const p of TRIM_PALETTES) {
  jobs.push({
    src: `assets/minecraft/textures/trims/color_palettes/${p}.png`,
    dest: `assets/palettes/${p}.png`,
  });
}

async function exists(path) {
  try {
    const s = await stat(path);
    return s.size > 0;
  } catch {
    return false;
  }
}

let downloaded = 0;
let skipped = 0;

for (const job of jobs) {
  const out = join(ROOT, job.dest);
  if (await exists(out)) {
    skipped++;
    continue;
  }
  const res = await fetch(`${MIRROR}/${job.src}`);
  if (!res.ok) throw new Error(`${res.status} ${job.src}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") {
    throw new Error(`Not a PNG: ${job.src}`);
  }
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, buf);
  downloaded++;
  process.stdout.write(`  ${job.dest}\n`);
}

await writeFile(
  join(ROOT, "assets/manifest.json"),
  JSON.stringify(
    {
      minecraft: REF,
      source: "InventivetalentDev/minecraft-assets",
      armorMaterials: ARMOR_MATERIALS,
      trimPatterns: TRIM_PATTERNS,
      trimPalettes: TRIM_PALETTES,
    },
    null,
    2,
  ) + "\n",
);

console.log(`\nDone: ${downloaded} downloaded, ${skipped} already present.`);
