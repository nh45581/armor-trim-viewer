// Screenshot helper for checking the viewer visually.
// Usage: node tools/shot.mjs [outfile] [--piece=helmet] ...
import { chromium } from "playwright";

const out = process.argv[2] ?? "tools/shots/view.png";
const url = process.env.URL ?? "http://127.0.0.1:4173/";

const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=metal"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });

const errors = [];
page.on("console", (message) => {
  if (message.type() === "error") errors.push(`console: ${message.text()}`);
});
page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
page.on("requestfailed", (request) => errors.push(`requestfailed: ${request.url()} ${request.failure()?.errorText}`));

await page.goto(url, { waitUntil: "networkidle" });
await page.waitForFunction(() => !document.getElementById("loader"), { timeout: 20000 });
await page.waitForTimeout(900);

await page.screenshot({ path: out });

if (errors.length) {
  console.log("ERRORS:\n" + errors.join("\n"));
} else {
  console.log("no console errors");
}
await browser.close();
