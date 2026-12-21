// Drives the viewer into specific camera angles / configurations for visual checks.
// Usage: node tools/drive.mjs <scenario>
import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";

const scenario = process.argv[2] ?? "angles";
const url = process.env.URL ?? "http://127.0.0.1:4173/?debug=1";
await mkdir("tools/shots", { recursive: true });

const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=metal"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5 });

const problems = [];
page.on("console", (m) => {
  if (m.type() === "error" || m.type() === "warning") problems.push(`${m.type()}: ${m.text()}`);
});
page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));

await page.goto(url, { waitUntil: "networkidle" });
await page.waitForFunction(() => !document.getElementById("loader"), { timeout: 20000 });
await page.waitForTimeout(500);

const view = (x, y, z, tx = 0, ty = 16.5, tz = 0) =>
  page.evaluate(
    ([px, py, pz, ax, ay, az]) => {
      const { viewer } = window.__atv;
      viewer.camera.position.set(px, py, pz);
      viewer.controls.target.set(ax, ay, az);
      viewer.controls.update();
    },
    [x, y, z, tx, ty, tz],
  );

const shot = async (name) => {
  await page.waitForTimeout(350);
  await page.screenshot({ path: `tools/shots/${name}.png` });
  console.log("shot", name);
};

if (scenario === "angles") {
  await shot("a-home");
  await view(0, 17, 80);
  await shot("a-front");
  await view(0, 17, -80);
  await shot("a-back");
  await view(80, 17, 0);
  await shot("a-side");
  await view(0, 17, 80);
  await page.evaluate(() => window.__atv.viewer.setBodyVisible(false));
  await shot("a-front-nobody");
}

if (scenario === "closeup") {
  await view(0, 22, 48, 0, 21, 0);
  await shot("c-front");
  await view(48, 22, 0, 0, 21, 0);
  await shot("c-side");
  await view(30, 30, 38, 0, 21, 0);
  await shot("c-threequarter");
}

if (problems.length) console.log("PROBLEMS:\n" + problems.join("\n"));
await browser.close();
