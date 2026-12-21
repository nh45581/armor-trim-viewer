import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
await mkdir("tools/shots", { recursive: true });
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=metal"] });
const page = await browser.newPage({ viewport: { width: 1200, height: 800 }, deviceScaleFactor: 2 });
const problems = [];
page.on("pageerror", (e) => problems.push(e.message));
page.on("console", (m) => { if (m.type() === "error") problems.push(m.text()); });
await page.goto("http://127.0.0.1:4173/?debug=1", { waitUntil: "networkidle" });
await page.waitForFunction(() => !document.getElementById("loader"), { timeout: 20000 });
await page.waitForTimeout(400);

// Focus the lower half so the boots fill the frame.
const view = (px, py, pz, tx, ty, tz) =>
  page.evaluate(([a, b, c, d, e, f]) => {
    const { viewer } = window.__atv;
    viewer.camera.position.set(a, b, c);
    viewer.controls.target.set(d, e, f);
    viewer.controls.update();
  }, [px, py, pz, tx, ty, tz]);
const clip = await page.locator("#viewport").boundingBox();
const shot = async (name) => { await page.waitForTimeout(300); await page.screenshot({ path: `tools/shots/${name}.png`, clip }); };

await view(0, 5, 46, 0, 5, 0); await shot("b-front");
await view(0, 5, -46, 0, 5, 0); await shot("b-back");
await view(46, 5, 0, 0, 5, 0); await shot("b-side");
await view(20, 15, 38, 0, 5, 0); await shot("b-34");

// Spin the model to several yaw angles at the normal distance to catch flicker.
for (const yaw of [0, 12, 24, 36]) {
  const r = 66, a = (yaw * Math.PI) / 180;
  await view(Math.sin(a) * r, 29, Math.cos(a) * r, 0, 16.5, 0);
  await shot(`b-yaw${yaw}`);
}
console.log(problems.length ? problems.join("\n") : "no errors");
await browser.close();
