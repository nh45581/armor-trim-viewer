import { chromium } from "playwright";
const url = "https://nh45581.github.io/armor-trim-viewer/";
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=metal"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5 });
const problems = [];
page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") problems.push(`${m.type()}: ${m.text()}`); });
page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
page.on("response", (r) => { if (r.status() >= 400) problems.push(`http ${r.status()} ${r.url()}`); });
const waitForApp = (p) =>
  p.waitForFunction(() => {
    const loader = document.getElementById("loader");
    return !loader || loader.classList.contains("is-error");
  }, null, { timeout: 30000 });

await page.goto(url, { waitUntil: "networkidle" });
await waitForApp(page);
await page.waitForTimeout(800);
await page.screenshot({ path: "tools/shots/live.png" });

// quick interaction against production
const input = page.locator('[data-master="pattern"] .cb-input');
await input.click(); await input.fill(""); await input.type("sil", { delay: 25 }); await input.press("Enter");
await page.waitForTimeout(500);
const values = await page.locator('[data-kind="trim"] .cb').evaluateAll((rows) => rows.filter((_, i) => i % 2 === 0).map((row) => row.querySelector(".cb-input").value));
console.log("pattern after master change:", JSON.stringify(values));
await page.screenshot({ path: "tools/shots/live-silence.png" });

// ── Enchanting planner ──────────────────────────────────────────────────
await page.locator("#tab-enchanting").click();
await page.waitForTimeout(350);
const enchant = await page.evaluate(() => ({
  tab: document.body.dataset.tab,
  hash: location.hash,
  total: document.getElementById("enchantTotal").textContent.trim(),
  steps: document.querySelectorAll("#enchantSteps .step-card").length,
  verdict: document.getElementById("enchantVerdict").innerText.replace(/\s+/g, " ").trim(),
  mastersHidden: document.querySelector(".masters").hidden,
  showcase: document.getElementById("enchantShowName")?.textContent.trim(),
  showcaseArt: document.querySelectorAll("#enchantShowArt svg").length,
  finalArt: document.querySelectorAll("#enchantSteps .step-final .final-icon svg").length,
}));
console.log("enchanting:", JSON.stringify(enchant));
const enchantOk = enchant.tab === "enchanting" && enchant.hash === "#enchanting" && enchant.total === "66" && enchant.steps === 7 && enchant.mastersHidden && enchant.verdict.includes("Survival-safe") && enchant.showcase === "Netherite Boots" && enchant.showcaseArt === 1 && enchant.finalArt === 1;
await page.screenshot({ path: "tools/shots/live-enchanting.png" });

// ── Potion flowchart ────────────────────────────────────────────────────
await page.locator("#tab-potions").click();
await page.waitForTimeout(650);
const potions = await page.evaluate(() => ({
  tab: document.body.dataset.tab,
  hash: location.hash,
  count: document.getElementById("potionCount").textContent.trim(),
  nodes: document.querySelectorAll(".potion-node").length,
  edgesDrawn: [...document.querySelectorAll("#chartEdges path")].filter((path) => path.style.display !== "none" && (path.getAttribute("d") ?? "").startsWith("M")).length,
  selected: document.querySelector(".detail-name")?.textContent,
  chartWidth: Math.round(document.getElementById("potionChart").getBoundingClientRect().width),
}));
console.log("potions:", JSON.stringify(potions));
await page.locator("#potionSearch").fill("invis");
await page.waitForTimeout(300);
const search = await page.evaluate(() => ({
  count: document.getElementById("potionCount").textContent.trim(),
  matches: document.querySelectorAll(".potion-node.is-match").length,
  visible: document.querySelectorAll(".potion-node:not([hidden])").length,
  hidden: document.querySelectorAll(".potion-node[hidden]").length,
  shownEdges: [...document.querySelectorAll("#chartEdges g.edge-group:not(.is-alt)")].filter((g) => g.style.display !== "none").length,
  selected: document.querySelector(".detail-name")?.textContent,
  chartHeight: Math.round(document.getElementById("potionChart").getBoundingClientRect().height),
}));
console.log("potion search 'invis':", JSON.stringify(search));
await page.screenshot({ path: "tools/shots/live-potions.png" });
await page.locator("#potionSearchClear").click();
const potionsOk =
  potions.tab === "potions" && potions.hash === "#potions" && potions.count === "184 craftable potions · 197 recipes" &&
  potions.nodes === 184 && potions.edgesDrawn === 197 && potions.selected === "Water Bottle" && potions.chartWidth > 800 &&
  search.count === "8 of 184 potions match" && search.matches === 8 && search.visible === 12 && search.hidden === 172 &&
  search.shownEdges === 11 && search.selected === "Potion of Invisibility" && search.chartHeight === 118;

// ── Back to the Viewer ──────────────────────────────────────────────────
await page.locator("#tab-viewer").click();
await page.waitForTimeout(500);
const viewerOk = await page.evaluate(() => ({
  visible: !document.getElementById("view-viewer").hidden,
  masters: !document.querySelector(".masters").hidden,
  canvas: Boolean(document.querySelector("#viewport canvas")),
  hash: location.hash,
}));
console.log("viewer after tools:", JSON.stringify(viewerOk));
const checksOk = enchantOk && potionsOk && viewerOk.visible && viewerOk.masters && viewerOk.canvas && viewerOk.hash === "" &&
  values.every((value) => value === "Silence");
console.log(checksOk ? "LIVE CHECKS: all passed" : "LIVE CHECKS: FAILED");
console.log(problems.length ? "PROBLEMS:\n" + problems.join("\n") : "no console errors / failed requests");
if (!checksOk || problems.length) process.exitCode = 1;
await browser.close();
