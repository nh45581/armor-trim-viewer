// Loads the page and composites every pattern x accent for both layers.
import { chromium } from "playwright";
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=metal"] });
const page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.goto("http://127.0.0.1:4173/", { waitUntil: "networkidle" });
await page.waitForFunction(() => !document.getElementById("loader"), null, { timeout: 20000 });

const result = await page.evaluate(async () => {
  const { armorTexture, paletteFor } = await import("./js/textures.js");
  const { TRIM_PATTERNS, TRIM_MATERIALS, ARMOR_MATERIALS } = await import("./js/data.js");
  const bad = [];
  let count = 0;
  for (const material of ARMOR_MATERIALS) {
    for (const layer of [1, 2]) {
      for (const pattern of TRIM_PATTERNS) {
        for (const trim of TRIM_MATERIALS) {
          const tex = armorTexture(material.id, layer, pattern.id, trim.id);
          const data = tex.image.getContext("2d").getImageData(0, 0, 64, 32).data;
          let opaque = 0;
          for (let i = 3; i < data.length; i += 4) if (data[i] > 127) opaque++;
          if (opaque < 40) bad.push(`${material.id}/${layer}/${pattern.id}/${trim.id} -> ${opaque}px`);
          count++;
        }
      }
    }
  }
  // Every override named in the data must resolve to a real palette.
  const paletteProblems = [];
  for (const trim of TRIM_MATERIALS) {
    for (const material of ARMOR_MATERIALS) {
      const name = paletteFor(trim.id, material.id);
      if (!["trim_palette", ...new Set(TRIM_MATERIALS.flatMap((t) => [t.palette, ...Object.values(t.overrides ?? {})]))].includes(name)) {
        paletteProblems.push(`${trim.id} on ${material.id} -> ${name}`);
      }
    }
  }
  return { count, bad, paletteProblems };
});
console.log("combinations composited:", result.count);
console.log("suspicious outputs:", result.bad.length ? result.bad : "none");
console.log("palette problems:", result.paletteProblems.length ? result.paletteProblems : "none");
if (errors.length) console.log("page errors:", errors);
await browser.close();
