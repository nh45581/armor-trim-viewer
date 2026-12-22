// Interaction checks: combobox typing, master/per-piece sync, picking, dragging.
import { chromium } from "playwright";

const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=metal"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5 });

const problems = [];
page.on("console", (m) => {
  if (m.type() === "error" || m.type() === "warning") problems.push(`${m.type()}: ${m.text()}`);
});
page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));

const results = [];
const check = (name, ok, detail = "") => {
  results.push(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
};

await page.goto("http://127.0.0.1:4173/?debug=1", { waitUntil: "networkidle" });
await page.waitForFunction(() => !document.getElementById("loader"), null, { timeout: 20000 });
await page.waitForTimeout(400);

const state = () => page.evaluate(() => JSON.parse(JSON.stringify(window.__atv.state.pieces)));
const masterValue = (name) =>
  page.evaluate(
    (n) => document.querySelector(`[data-master="${n}"] .cb-input`).value,
    name,
  );

// ── 1. Master armor: type to filter ──────────────────────────────────────
const masterArmor = page.locator('[data-master="armor"] .cb-input');
await masterArmor.click();
await masterArmor.fill("");
await masterArmor.type("gold", { delay: 30 });
const visibleOptions = await page.locator(".cb.is-open .cb-option").allTextContents();
await page.screenshot({ path: "tools/shots/i-01-typing.png" });
check("type filters master armor list", visibleOptions[0]?.trim() === "Gold", JSON.stringify(visibleOptions));
await masterArmor.press("Enter");
await page.waitForTimeout(200);
let s = await state();
check(
  "master armor applies to all pieces",
  Object.values(s).every((p) => p.material === "gold"),
  JSON.stringify(Object.values(s).map((p) => p.material)),
);
check("per-piece armor comboboxes sync", (await page.locator('[data-kind="armor"] .cb-input').evaluateAll((els) => els.map((e) => e.value))).join(",") === "Gold,Gold,Gold,Gold");

// ── 2. Per-piece pattern override → master shows Mixed ──────────────────
const helmetPattern = page.locator('.row[data-kind="trim"][data-piece="helmet"] .cb').first().locator(".cb-input");
await helmetPattern.click();
await helmetPattern.fill("");
await helmetPattern.type("sil", { delay: 30 });
await page.screenshot({ path: "tools/shots/i-02-pattern-open.png" });
await helmetPattern.press("Enter");
await page.waitForTimeout(200);
s = await state();
check("helmet pattern = silence", s.helmet.pattern === "silence", s.helmet.pattern);
check("other pieces keep coast", s.chestplate.pattern === "coast" && s.boots.pattern === "coast");
check("master pattern shows Mixed", (await masterValue("pattern")) === "Mixed", await masterValue("pattern"));
check("master armor still Gold", (await masterValue("armor")) === "Gold", await masterValue("armor"));

// ── 3. Accent via clicking an option ────────────────────────────────────
const chestAccent = page.locator('.row[data-kind="trim"][data-piece="chestplate"] .cb').nth(1).locator(".cb-input");
await chestAccent.click();
await chestAccent.fill("");
await chestAccent.type("amethyst", { delay: 30 });
await page.locator(".cb.is-open .cb-option").first().click();
await page.waitForTimeout(200);
s = await state();
check("chest accent = amethyst", s.chestplate.trim === "amethyst", s.chestplate.trim);
check("master accent shows Mixed", (await masterValue("accent")) === "Mixed", await masterValue("accent"));

// ── 4. Master pattern sets everything back ──────────────────────────────
const masterPattern = page.locator('[data-master="pattern"] .cb-input');
await masterPattern.click();
await masterPattern.fill("");
await masterPattern.type("wild", { delay: 30 });
await page.screenshot({ path: "tools/shots/i-03-master-pattern.png" });
await masterPattern.press("Enter");
await page.waitForTimeout(250);
s = await state();
check("master pattern applies to all", Object.values(s).every((p) => p.pattern === "wild"), JSON.stringify(Object.values(s).map((p) => p.pattern)));
check("master pattern input shows Wild", (await masterValue("pattern")) === "Wild", await masterValue("pattern"));

// ── 5. Master accent sets everything, pattern swatches refresh ──────────
const masterAccent = page.locator('[data-master="accent"] .cb-input');
await masterAccent.click();
await masterAccent.fill("");
await masterAccent.type("red", { delay: 30 });
await masterAccent.press("Enter");
await page.waitForTimeout(250);
s = await state();
check("master accent applies to all", Object.values(s).every((p) => p.trim === "redstone"), JSON.stringify(Object.values(s).map((p) => p.trim)));

// ── 6. Body toggle ──────────────────────────────────────────────────────
await page.locator("#toggleBody").click();
await page.waitForTimeout(200);
check("body toggle pressed=false", (await page.locator("#toggleBody").getAttribute("aria-pressed")) === "false");
check("mannequin hidden", await page.evaluate(() => window.__atv.viewer.isBodyVisible() === false));
await page.screenshot({ path: "tools/shots/i-04-body-off.png" });
await page.locator("#toggleBody").click();

// ── 7. Drag rotates the camera ──────────────────────────────────────────
const before = await page.evaluate(() => window.__atv.viewer.camera.position.toArray());
const canvas = page.locator("#viewport canvas");
const box = await canvas.boundingBox();
await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
await page.mouse.down();
await page.mouse.move(box.x + box.width / 2 + 180, box.y + box.height / 2 - 40, { steps: 12 });
await page.mouse.up();
await page.waitForTimeout(400);
const after = await page.evaluate(() => window.__atv.viewer.camera.position.toArray());
check("drag orbits camera", Math.hypot(after[0] - before[0], after[1] - before[1], after[2] - before[2]) > 5, `${before.map((n) => n.toFixed(1))} -> ${after.map((n) => n.toFixed(1))}`);

// ── 8. Click a piece in 3D selects its rows ──────────────────────────────
await page.evaluate(() => window.__atv.viewer.camera.position.set(0, 25, 50));
await page.waitForTimeout(300);
// helmet is near the top-centre of the stage
const helmetPoint = await page.evaluate(() => {
  const rect = document.getElementById("viewport").getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height * 0.22 };
});
await page.mouse.click(helmetPoint.x, helmetPoint.y);
await page.waitForTimeout(300);
const active = await page.locator(".row.is-active").evaluateAll((els) => [...new Set(els.map((e) => e.dataset.piece))]);
check("clicking 3D piece selects its rows", active.length === 1 && active[0] === "helmet", JSON.stringify(active));

// ── 9. Leather + trim shows the vanilla note ────────────────────────────
const bootsArmor = page.locator('.row[data-kind="armor"][data-piece="boots"] .cb-input');
await bootsArmor.click();
await bootsArmor.fill("");
await bootsArmor.type("leather", { delay: 30 });
await bootsArmor.press("Enter");
await page.waitForTimeout(200);
const noteVisible = await page.locator('.row[data-kind="trim"][data-piece="boots"] .row-note').isVisible();
const noteText = noteVisible ? await page.locator('.row[data-kind="trim"][data-piece="boots"] .row-note').textContent() : "";
check("leather trim note shows", noteVisible, noteText);
s = await state();
check("boots leather, custom combo keeps trim", s.boots.material === "leather" && s.boots.pattern === "wild", JSON.stringify(s.boots));

// ── 10. Escape restores the value after typing garbage ──────────────────
const leggingsArmor = page.locator('.row[data-kind="armor"][data-piece="leggings"] .cb-input');
await leggingsArmor.click();
await leggingsArmor.type("zzzz", { delay: 20 });
const empty = await page.locator(".cb.is-open .cb-empty").count();
await page.screenshot({ path: "tools/shots/i-05-custom-mixed.png" });
await leggingsArmor.press("Escape");
await page.waitForTimeout(150);
check("no-match state shown", empty === 1);
check("escape restores label", (await leggingsArmor.inputValue()) === "Gold", await leggingsArmor.inputValue());

// ── 11. Reset view ──────────────────────────────────────────────────────
await page.locator("#resetView").click();
await page.waitForTimeout(700);
const reset = await page.evaluate(() => window.__atv.viewer.camera.position.toArray().map((n) => +n.toFixed(1)));
check("reset view returns home", Math.abs(reset[0] - 45) < 1 && Math.abs(reset[1] - 29) < 1 && Math.abs(reset[2] - 67) < 1, JSON.stringify(reset));

await page.screenshot({ path: "tools/shots/i-06-custom.png" });

console.log(results.join("\n"));
if (problems.length) console.log("\nPROBLEMS:\n" + problems.join("\n"));
await browser.close();
