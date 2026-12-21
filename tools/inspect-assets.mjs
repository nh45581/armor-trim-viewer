// One-off inspection helper: shows palette pixels and trim texture grey levels.
import { readFileSync } from "node:fs";
import { PNG } from "pngjs";

function load(p) {
  return PNG.sync.read(readFileSync(p));
}

function hex(r, g, b) {
  return "#" + [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("");
}

console.log("== palettes ==");
for (const name of [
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
]) {
  const png = load(`assets/palettes/${name}.png`);
  const px = [];
  for (let x = 0; x < png.width; x++) {
    const i = (0 * png.width + x) * 4;
    px.push(hex(png.data[i], png.data[i + 1], png.data[i + 2]));
  }
  console.log(`${name.padEnd(18)} ${png.width}x${png.height}  ${px.join(" ")}`);
}

console.log("\n== trim textures: distinct opaque colours ==");
for (const name of ["coast", "coast_leggings", "silence", "flow", "bolt"]) {
  const png = load(`assets/trims/${name}.png`);
  const counts = new Map();
  for (let i = 0; i < png.data.length; i += 4) {
    if (png.data[i + 3] === 0) continue;
    const key = hex(png.data[i], png.data[i + 1], png.data[i + 2]) + `/${png.data[i + 3]}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  console.log(`${name} ${png.width}x${png.height}:`);
  for (const [k, v] of [...counts].sort((a, b) => a[0].localeCompare(b[0]))) {
    console.log(`   ${k}  x${v}`);
  }
}

console.log("\n== armour textures ==");
for (const name of ["diamond_layer_1", "diamond_layer_2", "leather_layer_1"]) {
  const png = load(`assets/armor/${name}.png`);
  let opaque = 0;
  for (let i = 3; i < png.data.length; i += 4) if (png.data[i] > 0) opaque++;
  console.log(`${name}: ${png.width}x${png.height}, ${opaque} opaque px`);
}
