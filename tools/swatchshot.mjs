import { chromium } from "playwright";
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=metal"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5 });
await page.goto("http://127.0.0.1:4173/", { waitUntil: "networkidle" });
await page.waitForFunction(() => !document.getElementById("loader"), { timeout: 20000 });
await page.waitForTimeout(400);

// open the helmet trim pattern dropdown (all options)
await page.locator('.row[data-kind="trim"][data-piece="helmet"] .cb').first().locator(".cb-input").click();
await page.waitForTimeout(250);
await page.screenshot({ path: "tools/shots/s-01-patterns.png" });
await page.keyboard.press("Escape");

// leather set with a trim, front-ish view
await page.evaluate(() => {
  const { viewer } = window.__atv ?? {};
});
await page.locator('[data-master="armor"] .cb-input').click();
await page.locator('[data-master="armor"] .cb-input').fill("leather");
await page.locator('[data-master="armor"] .cb-input').press("Enter");
await page.waitForTimeout(300);
await page.screenshot({ path: "tools/shots/s-02-leather.png" });

// accent dropdown open
await page.locator('.row[data-kind="trim"][data-piece="boots"] .cb').nth(1).locator(".cb-input").click();
await page.waitForTimeout(250);
await page.screenshot({ path: "tools/shots/s-03-accents.png" });
await browser.close();
