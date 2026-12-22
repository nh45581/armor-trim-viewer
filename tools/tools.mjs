// Enchanting planner + Potions flowchart checks (run with the dev server up).
import { chromium } from "playwright";

const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=metal"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5 });

const problems = [];
page.on("console", (m) => {
  if (m.type() === "error" || m.type() === "warning") problems.push(`${m.type()}: ${m.text()}`);
});
page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
page.on("response", (r) => {
  if (r.status() >= 400) problems.push(`http ${r.status()} ${r.url()}`);
});

const results = [];
const check = (name, ok, detail = "") => {
  results.push(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
};

// Python's dev server can reset one of the ~60 parallel texture requests on a
// cold start; retry the load if the app reports a texture error.
async function appReady(p) {
  await p.waitForFunction(
    () => {
      const loader = document.getElementById("loader");
      return !loader || loader.classList.contains("is-error");
    },
    null,
    { timeout: 20000 },
  );
  return p.evaluate(() => {
    const loader = document.getElementById("loader");
    return loader && loader.classList.contains("is-error") ? loader.innerText : null;
  });
}

async function gotoApp(p, url) {
  await p.goto(url, { waitUntil: "networkidle" });
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const failure = await appReady(p);
    if (!failure) {
      if (attempt > 0) problems.length = 0;
      return;
    }
    if (attempt === 2) throw new Error(`App failed to load: ${failure}`);
    await p.waitForTimeout(400);
    await p.reload({ waitUntil: "networkidle" });
  }
}

const num = async (selector) => Number((await page.locator(selector).getAttribute("data-value")) ?? NaN);
const text = async (selector) => (await page.locator(selector).innerText()).replace(/\s+/g, " ").trim();
const visibleRows = () => page.locator(".potion-row:not([hidden])").count();
const onRows = () =>
  page.locator(".enchant-row.is-on .enchant-name").evaluateAll((els) => els.map((el) => el.textContent.trim()));

async function chooseItem(query) {
  const input = page.locator("#enchantItemHost .cb-input");
  await input.click();
  await input.fill("");
  await input.type(query, { delay: 20 });
  await input.press("Enter");
  await page.waitForTimeout(180);
}

await gotoApp(page, "http://127.0.0.1:4173/?debug=1");
await page.waitForTimeout(350);

// ── 1. Tabs and the default Viewer ───────────────────────────────────────
check("Viewer is the default tab", (await page.locator("#tab-viewer").getAttribute("aria-selected")) === "true");
check("viewer panel visible, tools hidden", (await page.locator("#view-viewer").isVisible()) && !(await page.locator("#view-enchanting").isVisible()) && !(await page.locator("#view-potions").isVisible()));
check("viewer masters visible on Viewer tab", await page.locator(".masters").isVisible());
check("viewer canvas created", (await page.locator("#viewport canvas").count()) === 1);
check("tab keyboard roving tabindex", (await page.locator("#tab-viewer").getAttribute("tabindex")) === "0" && (await page.locator("#tab-enchanting").getAttribute("tabindex")) === "-1");

// Keyboard tab navigation: ArrowRight moves Viewer -> Enchanting.
await page.locator("#tab-viewer").focus();
await page.keyboard.press("ArrowRight");
await page.waitForTimeout(250);
check("ArrowRight switches to Enchanting", (await page.locator("#tab-enchanting").getAttribute("aria-selected")) === "true" && (await page.locator("#view-enchanting").isVisible()));
check("URL hash reflects Enchanting", page.url().endsWith("#enchanting"), page.url());
check("masters hidden on Enchanting", !(await page.locator(".masters").isVisible()));
check("viewer hidden on Enchanting", !(await page.locator("#view-viewer").isVisible()));

// ── 2. Enchanting planner: data scope ────────────────────────────────────
const scope = await page.evaluate(() => {
  const e = window.__atv.enchant;
  const ids = e.items.map((item) => item.id);
  const names = Object.values(e.enchantments).map((entry) => entry.name);
  return {
    items: ids.length,
    copper: ids.filter((id) => id.startsWith("copper_")).length,
    hasMace: ids.includes("mace"),
    hasSpear: ids.includes("diamond_spear"),
    wolf: ids.some((id) => /wolf/.test(id)),
    sweeping: names.some((name) => /sweeping/i.test(name)),
    lunge: names.includes("Lunge"),
    windBurst: names.includes("Wind Burst"),
    density: names.includes("Density"),
    breach: names.includes("Breach"),
  };
});
check("item list covers copper gear, mace and spears", scope.copper === 10 && scope.hasMace && scope.hasSpear, JSON.stringify(scope));
check("no wolf armor or Sweeping Edge", !scope.wolf && !scope.sweeping);
check("current Bedrock enchantments present", scope.lunge && scope.windBurst && scope.density && scope.breach);

// Every item preset must replay through the independent verifier under the cap.
const replayAudit = await page.evaluate(async () => {
  const [{ ITEMS: allItems, presetsForItem }, { optimizeEnchantments, replayPlan }] = await Promise.all([
    import("./js/enchant-data.js"),
    import("./js/enchant.js"),
  ]);
  let presets = 0;
  const failures = [];
  let worst = { total: 0, name: "" };
  for (const entry of allItems) {
    for (const preset of presetsForItem(entry)) {
      presets += 1;
      const ids = Object.keys(preset.levels);
      const plan = optimizeEnchantments(ids, { itemName: entry.name });
      const replay = plan.ok && plan.feasible ? replayPlan(ids, plan.steps) : { ok: false, error: plan.error || "infeasible" };
      if (!replay.ok || replay.total !== plan.total || !plan.steps.every((step) => step.total <= 39)) {
        failures.push(`${entry.id}/${preset.id}: ${replay.error || `replay ${replay.total} != plan ${plan.total}`}`);
      }
      if (plan.total > worst.total) worst = { total: plan.total, name: `${entry.name} / ${preset.label}` };
    }
  }
  return { presets, failures: failures.slice(0, 5), failureCount: failures.length, worst };
});
check("every item preset replays exactly within the 39-level cap", replayAudit.failureCount === 0 && replayAudit.presets > 150, JSON.stringify(replayAudit));
check("worst preset is the 66-level boots loadout", replayAudit.worst.total === 66 && /Boots/.test(replayAudit.worst.name), JSON.stringify(replayAudit.worst));

// ── 3. Enchanting planner: boots maxed loadout ───────────────────────────
check("default item is Diamond Boots", (await page.locator("#enchantItemHost .cb-input").inputValue()) === "Diamond Boots");
check("Maxed preset starts pressed", (await page.locator('.preset-btn[aria-pressed="true"]').innerText()).includes("Maxed"));
check("boots maxed costs 66 levels", (await page.locator("#enchantTotal").innerText()) === "66" && (await num("#enchantTotal")) === 66);
check("boots breakdown sums correctly", (await text("#enchantBreakdown")) === "Enchantment value 52 + prior-work penalties 14 · 7 operations", await text("#enchantBreakdown"));
check("boots plan has 7 operations + final card", (await page.locator("#enchantSteps .step-card").count()) === 7 && (await page.locator("#enchantSteps .step-final").count()) === 1);
check("boots verdict is Survival-safe", (await text("#enchantVerdict")).includes("Survival-safe order."));
check("boots final card shows prior work 15", (await text("#enchantSteps .step-final")).includes("final prior-work penalty 15"));
check("7 maxed books listed with +52 value", (await page.locator("#enchantBooks .book-chip").count()) === 7 && (await text("#enchantBooksSummary")).includes("52 levels of value"), await text("#enchantBooksSummary"));

const stepAudit = await page.evaluate(() => {
  const cards = [...document.querySelectorAll("#enchantSteps .step-card")];
  const steps = cards.map((card) => ({
    index: Number(card.dataset.step),
    type: card.dataset.type,
    total: Number(card.dataset.total),
    enchantCost: Number(card.dataset.enchantCost),
    priorCost: Number(card.dataset.priorCost),
    resultPrior: Number(card.dataset.resultPrior),
  }));
  const sum = steps.reduce((acc, step) => acc + step.total, 0);
  return {
    steps,
    sum,
    everyCostAddsUp: steps.every((s) => s.total === s.enchantCost + s.priorCost),
    withinCap: steps.every((s) => s.total <= 39),
    applyPriors: steps.filter((s) => s.type === "apply").map((s) => s.resultPrior),
    lastPrior: steps.at(-1).resultPrior,
    firstIsApply: steps[0].type === "apply",
    sequential: steps.every((s, i) => s.index === i + 1),
  };
});
check("each step total = enchantment value + prior work", stepAudit.everyCostAddsUp, JSON.stringify(stepAudit.steps[0]));
check("step costs add up to the hero total", stepAudit.sum === 66, String(stepAudit.sum));
check("every operation stays within Survival's 39-level cap", stepAudit.withinCap);
check("item applications climb the prior-work ladder (1,3,7,15)", JSON.stringify(stepAudit.applyPriors) === "[1,3,7,15]" && stepAudit.lastPrior === 15 && stepAudit.sequential, JSON.stringify(stepAudit.applyPriors));
check("cheapest order applies a book first", stepAudit.firstIsApply);

// Custom toggles update the cost and plan.
await page.locator('.enchant-row[data-id="thorns"]').click();
await page.waitForTimeout(150);
const withoutThorns = await page.evaluate(() => {
  const plan = window.__atv.enchant.getPlan();
  return { total: plan.total, maxStep: Math.max(...plan.steps.map((s) => s.total)), replayOk: plan.feasible };
});
check("unticking Thorns lowers the total", (await num("#enchantTotal")) === withoutThorns.total && withoutThorns.total < 66, `66 -> ${withoutThorns.total}`);
check("custom selection leaves no preset pressed", (await page.locator('.preset-btn[aria-pressed="true"]').count()) === 0);
check("step count follows the selection", (await page.locator("#enchantSteps .step-card").count()) < 7 && (await page.locator("#enchantSteps .step-card").count()) === (await page.evaluate(() => window.__atv.enchant.getPlan().steps.length)));

// Incompatibility swap: Fire Protection replaces Protection.
await page.locator('.enchant-row[data-id="fire_protection"]').click();
await page.waitForTimeout(150);
let selected = await onRows();
check("ticking Fire Protection unticks Protection", selected.includes("Fire Protection") && !selected.includes("Protection"), JSON.stringify(selected));

// Frost Walker replaces Depth Strider via the preset.
await page.locator(".preset-btn", { hasText: "Frost Walker" }).click();
await page.waitForTimeout(150);
selected = await onRows();
check("Frost Walker preset swaps Depth Strider out", selected.includes("Frost Walker") && !selected.includes("Depth Strider") && selected.includes("Protection"), JSON.stringify(selected));
check("Frost Walker preset is pressed", (await page.locator('.preset-btn[aria-pressed="true"]').innerText()).includes("Frost Walker"));
await page.locator(".preset-btn", { hasText: "Maxed" }).click();
await page.waitForTimeout(150);
selected = await onRows();
check("Maxed preset restores the original loadout", selected.includes("Protection") && selected.includes("Depth Strider") && !selected.includes("Frost Walker") && (await num("#enchantTotal")) === 66, JSON.stringify(selected));

// Clear all.
await page.locator("#enchantClear").click();
await page.waitForTimeout(150);
check("Clear all empties the loadout and total", (await page.locator(".enchant-row.is-on").count()) === 0 && (await num("#enchantTotal")) === 0 && (await page.locator("#enchantSteps .step-card").count()) === 0);
check("empty state explains what to do", (await text("#enchantSteps")).includes("No enchantments selected."));
check("Clear all disables itself when empty", await page.locator("#enchantClear").isDisabled());

// ── 4. Item picker + presets for other gear ──────────────────────────────
await chooseItem("diamond sw");
check("typing picks Diamond Sword", (await page.locator("#enchantItemHost .cb-input").inputValue()) === "Diamond Sword");
check("sword maxed costs 38", (await num("#enchantTotal")) === 38, String(await num("#enchantTotal")));
const swordPresets = await page.locator(".preset-btn").evaluateAll((els) => els.map((el) => el.innerText.trim()));
check("sword offers Smite and Bane presets", swordPresets.some((p) => p.includes("Smite")) && swordPresets.some((p) => p.includes("Bane of Arthropods")), JSON.stringify(swordPresets));
await page.locator(".preset-btn", { hasText: "Smite" }).click();
await page.waitForTimeout(150);
selected = await onRows();
check("Smite preset swaps out Sharpness", selected.includes("Smite") && !selected.includes("Sharpness") && (await num("#enchantTotal")) === 38, JSON.stringify(selected));
await page.locator('.enchant-row[data-id="sharpness"]').click();
await page.waitForTimeout(150);
selected = await onRows();
check("ticking Sharpness swaps Smite back out", selected.includes("Sharpness") && !selected.includes("Smite"));
check("swapped set matches Maxed preset again", (await page.locator('.preset-btn[aria-pressed="true"]').count()) === 1 && (await page.locator('.preset-btn[aria-pressed="true"]').innerText()).includes("Maxed"));

await chooseItem("mace");
check("Mace is selectable and costs 31 maxed", (await page.locator("#enchantItemHost .cb-input").inputValue()) === "Mace" && (await num("#enchantTotal")) === 31, String(await num("#enchantTotal")));
check("Mace lists Density/Breach/Smite options", (await page.locator('.enchant-row[data-id="density"]').count()) === 1 && (await page.locator('.enchant-row[data-id="breach"]').count()) === 1 && (await page.locator('.enchant-row[data-id="smite"]').count()) === 1);
await page.locator('.enchant-row[data-id="breach"]').click();
await page.waitForTimeout(150);
selected = await onRows();
check("ticking Breach on a mace swaps Density out", selected.includes("Breach") && !selected.includes("Density"), JSON.stringify(selected));
const maceReplay = await page.evaluate(() => {
  const plan = window.__atv.enchant.getPlan();
  return { total: plan.total, steps: plan.steps.length, max: Math.max(...plan.steps.map((s) => s.total)) };
});
check("Breach mace plan stays within the cap", maceReplay.max <= 39 && maceReplay.total === (await num("#enchantTotal")), JSON.stringify(maceReplay));

await chooseItem("trident");
check("Trident maxed costs 28", (await page.locator("#enchantItemHost .cb-input").inputValue()) === "Trident" && (await num("#enchantTotal")) === 28, String(await num("#enchantTotal")));
check("Trident has a Riptide preset", (await page.locator(".preset-btn").allInnerTexts()).some((label) => label.includes("Riptide")));
await chooseItem("diamond spear");
check("spears are supported with Lunge (46 maxed)", (await page.locator("#enchantItemHost .cb-input").inputValue()) === "Diamond Spear" && (await num("#enchantTotal")) === 46, String(await num("#enchantTotal")));
check("Lunge is ticked in the spear maxed loadout", (await onRows()).includes("Lunge"));

await chooseItem("copper boots");
check("copper gear is supported (Copper Boots 66)", (await page.locator("#enchantItemHost .cb-input").inputValue()) === "Copper Boots" && (await num("#enchantTotal")) === 66);

await page.screenshot({ path: "tools/shots/tools-01-enchanting.png" });

// ── 5. Potions tab: initial render ───────────────────────────────────────
await page.locator("#tab-potions").click();
await page.waitForTimeout(500);
check("Potions tab is active with #potions hash", page.url().endsWith("#potions") && (await page.locator("#view-potions").isVisible()));
check("masters and viewer panels hidden on Potions", !(await page.locator(".masters").isVisible()) && !(await page.locator("#view-viewer").isVisible()));

const potionCounts = await page.evaluate(() => {
  const p = window.__atv.potions;
  const data = p.data;
  const names = data.NODES.map((n) => n.fullName).join(" | ");
  return {
    nodes: data.NODES.length,
    edges: data.EDGES.length,
    rows: data.ROWS.length,
    families: window.__atv.potions.data.NODES.filter((n) => n.kind === "effect").length,
    hasDecay: /Decay/.test(names),
    hasLuck: /\bLuck\b/.test(names),
    hasUncraftable: /Uncraftable/.test(names),
    hasOozing: names.includes("Potion of Oozing"),
    hasWeaving: names.includes("Potion of Weaving"),
    hasInfestation: names.includes("Potion of Infestation"),
    hasWindCharging: names.includes("Potion of Wind Charging"),
    hasFreezing: names.includes("Potion of Freezing"),
    lingeringFreezing: Boolean(data.NODE_BY_ID.get("p:freezing:extended:lingering")),
    arrowFreezing: Boolean(data.NODE_BY_ID.get("p:freezing:extended:arrow")),
  };
});
check("184 craftable potions across 24 rows and 197 recipes", potionCounts.nodes === 184 && potionCounts.rows === 24 && potionCounts.edges === 197, JSON.stringify(potionCounts));
check("excludes Decay, Luck and Uncraftable potions", !potionCounts.hasDecay && !potionCounts.hasLuck && !potionCounts.hasUncraftable);
check("includes 1.21+ and 26.60 Deep Freeze potions", potionCounts.hasOozing && potionCounts.hasWeaving && potionCounts.hasInfestation && potionCounts.hasWindCharging && potionCounts.hasFreezing && potionCounts.lingeringFreezing && potionCounts.arrowFreezing);
const corruptions = await page.evaluate(() => {
  const p = window.__atv.potions.data;
  const has = (from, to) => p.EDGES.some((edge) => edge.from === from && edge.to === to && edge.kind === "corrupt");
  return {
    extendedPoisonToHarming: has("p:poison:extended:drinkable", "p:harming:normal:drinkable") && !has("p:poison:extended:drinkable", "p:harming:enhanced:drinkable"),
    poisonIIToHarmingII: has("p:poison:enhanced:drinkable", "p:harming:enhanced:drinkable"),
    extendedSwiftnessToSlowness: has("p:swiftness:extended:drinkable", "p:slowness:extended:drinkable") && !has("p:swiftness:enhanced:drinkable", "p:slowness:enhanced:drinkable"),
    strengthToWeakness: ["normal", "extended", "enhanced"].every((v) => has(`p:strength:${v}:drinkable`, "p:weakness:normal:drinkable")),
  };
});
check("corruption recipes match the wiki (extended Poison → Harming, Strength → Weakness)", Object.values(corruptions).every(Boolean), JSON.stringify(corruptions));
check("count label reads 184 craftable potions · 197 recipes", (await text("#potionCount")) === "184 craftable potions · 197 recipes", await text("#potionCount"));
check("all 24 rows and 184 nodes are rendered", (await visibleRows()) === 24 && (await page.locator(".potion-node").count()) === 184);
check("all 197 connectors are drawn", await page.evaluate(() => {
  const paths = [...document.querySelectorAll("#chartEdges path")];
  return paths.length === 197 && paths.every((path) => path.style.display !== "none" && (path.getAttribute("d") ?? "").startsWith("M") && path.getAttribute("d").length > 12);
}));
check("chart header labels the seven columns", JSON.stringify(await page.locator(".chart-col-title").allInnerTexts()) === JSON.stringify(["Water", "Base", "Potion", "Modified", "Splash", "Lingering", "Tipped arrows"]), JSON.stringify(await page.locator(".chart-col-title").allInnerTexts()));
check("default selection is the Water Bottle starting point", (await text(".detail-name")) === "Water Bottle" && (await text("#potionDetail")).includes("Start here"));
check("initial chart shows the full web without a dimmed selection", (await page.locator("#potionChart.has-selection").count()) === 0 && (await page.locator("#chartEdges path.is-path").count()) === 0);
check("Water Bottle detail links to its five first brews", (await page.locator("#potionDetail .next-chip").count()) === 5);
await page.locator('.potion-node[data-node="p:swiftness:normal:drinkable"]').click();
await page.waitForTimeout(250);
check("selecting Swiftness draws its two-step brewing path", (await text(".detail-name")) === "Potion of Swiftness" && (await page.locator(".brew-step").count()) === 2 && (await page.locator("#chartEdges path.is-path").count()) === 2 && (await text("#potionDetail")).toLowerCase().includes("brewing path") && (await text("#potionDetail")).includes("Nether Wart") && (await text("#potionDetail")).includes("Glass Bottle + water"));
check("non-recipe edges dim when a potion is selected", (await page.locator("#potionChart.has-selection").count()) === 1 && (await page.locator("#chartEdges path:not(.is-path)").first().evaluate((el) => Number(getComputedStyle(el).opacity))) < 0.25);

// Spot-check durations (Bedrock values) in the data.
const durations = await page.evaluate(() => {
  const get = (id) => window.__atv.potions.getNode(id)?.sub;
  return {
    regenExtended: get("p:regeneration:extended:drinkable"),
    poisonExtended: get("p:poison:extended:drinkable"),
    poisonII: get("p:poison:enhanced:drinkable"),
    slownessIV: get("p:slowness:enhanced:drinkable"),
    turtleExtended: get("p:turtle_master:extended:drinkable"),
    freezing: get("p:freezing:normal:drinkable"),
    freezingExtended: get("p:freezing:extended:drinkable"),
    swiftSplash: get("p:swiftness:normal:splash"),
    swiftLingering: get("p:swiftness:normal:lingering"),
    swiftArrow: get("p:swiftness:normal:arrow"),
    swiftII: get("p:swiftness:enhanced:drinkable"),
    healing: get("p:healing:normal:drinkable"),
  };
});
check(
  "Bedrock durations match the wiki values",
  durations.regenExtended === "2:00" &&
    durations.poisonExtended === "2:00" &&
    durations.poisonII === "0:22" &&
    durations.slownessIV === "0:20" &&
    durations.turtleExtended === "0:40" &&
    durations.freezing === "0:45" &&
    durations.freezingExtended === "1:30" &&
    durations.swiftSplash === "3:00" &&
    durations.swiftLingering === "0:45" &&
    durations.swiftArrow === "0:22" &&
    durations.swiftII === "1:30" &&
    durations.healing === "Instant",
  JSON.stringify(durations),
);

// ── 6. Search, selection and edge highlighting ───────────────────────────
await page.locator("#potionSearch").fill("invis");
await page.waitForTimeout(250);
check("search narrows to Invisibility rows", (await visibleRows()) === 1 && (await page.locator(".potion-node.is-match").count()) === 8 && (await text("#potionCount")) === "8 of 184 potions match", await text("#potionCount"));
check("non-matching nodes dim, matching stay bright", (await page.locator(".potion-node.is-dim").count()) === 176 && (await page.locator(".potion-node:not(.is-dim)").count()) === 8);
check("clear search button appears", await page.locator("#potionSearchClear").isVisible());

await page.locator('.potion-node[data-node="p:invisibility:extended:lingering"]').click();
await page.waitForTimeout(300);
check("clicking a node updates the detail panel", (await text(".detail-name")) === "Lingering Potion of Invisibility (Extended)", await text(".detail-name"));
check("detail shows 1/4 duration of 8:00 extended invisibility (2:00)", (await text("#potionDetail .meta-pill:nth-child(2)")).includes("2:00"), await text("#potionDetail .meta-pill:nth-child(2)"));
check("brewing path lists all 6 steps", (await page.locator(".brew-step").count()) === 6);
check("six path edges are highlighted", (await page.locator("#chartEdges path.is-path").count()) === 6);
check("selected node is marked pressed", (await page.locator('.potion-node[data-node="p:invisibility:extended:lingering"]').getAttribute("aria-pressed")) === "true" && (await page.locator('.potion-node[aria-pressed="true"]').count()) === 1);
const lingeringNotes = await text("#potionDetail");
check("lingering notes explain duration and direct brewing", lingeringNotes.includes("Lingering potions last 1/4 as long as the drinkable potion") && lingeringNotes.includes("brewed directly from a splash potion"));
const nextChip = await text("#potionDetail .next-chip");
check("'Brew it into' jumps to the tipped arrow", nextChip.includes("Arrow") && nextChip.includes("Arrow of Invisibility (Extended)"), nextChip);
await page.locator("#potionDetail .next-chip").click();
await page.waitForTimeout(250);
check("next-chip selects the tipped arrow", (await text(".detail-name")) === "Arrow of Invisibility (Extended)" && (await text("#potionDetail .meta-pill:nth-child(2)")).includes("1:00"), await text(".detail-name"));
check("arrow detail explains 1/8 duration + 8 arrows", (await text("#potionDetail")).includes("1/8 the drinkable duration") && (await text("#potionDetail")).includes("8 tipped arrows"));
await page.screenshot({ path: "tools/shots/tools-02-potions-search.png" });

// Multi-word search is order-independent.
await page.locator("#potionSearch").fill("splash healing");
await page.waitForTimeout(250);
check("multi-word search matches splash healing + harming", (await text("#potionCount")) === "4 of 184 potions match" && (await visibleRows()) === 2, await text("#potionCount"));
await page.locator("#potionSearch").fill("dragon breath");
await page.waitForTimeout(250);
check("ingredient search 'dragon breath' finds all lingering potions", (await text("#potionCount")) === "47 of 184 potions match", await text("#potionCount"));
await page.locator("#potionSearch").fill("fermented");
await page.waitForTimeout(250);
check("search by ingredient 'fermented' finds corrupted potions", (await page.locator(".potion-node.is-match").count()) === 36, String(await page.locator(".potion-node.is-match").count()));
await page.locator("#potionSearch").fill("decay");
await page.waitForTimeout(250);
check("searching Decay finds nothing (not brewable)", (await text("#potionCount")) === "0 of 184 potions match" && (await page.locator("#potionEmpty").isVisible()) && !(await page.locator("#potionChart").isVisible()));
await page.locator("#potionSearch").press("Escape");
await page.waitForTimeout(250);
check("Escape clears search and restores the chart", (await page.locator("#potionSearch").inputValue()) === "" && (await visibleRows()) === 24 && (await page.locator("#chartHead").isVisible()));

// Enter selects the first match.
await page.locator("#potionSearch").fill("cobweb");
await page.locator("#potionSearch").press("Enter");
await page.waitForTimeout(300);
check("Enter selects the first matching potion", (await text(".detail-name")) === "Potion of Weaving", await text(".detail-name"));
check("Weaving detail shows 3:00 and its recipe", (await page.locator(".brew-step").count()) === 2 && (await text("#potionDetail")).includes("3:00") && (await text("#potionDetail")).includes("Cobweb"));
await page.locator("#potionSearchClear").click();
await page.waitForTimeout(250);
check("clear button resets search", (await page.locator("#potionSearch").inputValue()) === "" && (await visibleRows()) === 24 && !(await page.locator("#potionSearchClear").isVisible()));

// ── 7. Category filters and newer potions ────────────────────────────────
const filterLabels = await page.locator(".filter-chip").allInnerTexts();
check("category filters show counts", filterLabels.map((label) => label.replace(/\s+/g, " ").trim()).join(" | ") === "All 184 | Bases 12 | Positive 96 | Negative 64 | Mixed 12", filterLabels.map((l) => l.replace(/\s+/g, " ").trim()).join(" | "));

await page.locator('.filter-chip[data-filter="negative"]').click();
await page.waitForTimeout(250);
check("Negative filter shows 64 potions in 9 rows", (await text("#potionCount")) === "64 of 184 potions · Negative" && (await visibleRows()) === 9);
await page.locator('.potion-node[data-node="p:freezing:extended:drinkable"]').click();
await page.waitForTimeout(250);
const freezing = await text("#potionDetail");
check("Freezing (Extended) detail is complete", (await text(".detail-name")) === "Potion of Freezing (Extended)" && freezing.toUpperCase().includes("DURATION 1:30") && freezing.includes("Ice Ball") && (await page.locator(".brew-step").count()) === 3, freezing.slice(0, 220));
check("Freezing detail mentions Deep Freeze / 26.60 / leather armor", freezing.includes("Deep Freeze") && freezing.includes("26.60") && freezing.includes("Leather armor") && freezing.includes("1:30"));
check("Freezing can be brewed into splash, lingering and arrows", (await page.locator("#potionDetail .next-chip").count()) === 1 && (await text("#potionDetail .next-chip")).includes("Splash Potion of Freezing (Extended)"));
await page.locator('.potion-node[data-node="p:oozing:normal:drinkable"]').click();
await page.waitForTimeout(250);
check("Oozing detail shows its Slime Block recipe", (await text(".detail-name")) === "Potion of Oozing" && (await text("#potionDetail")).includes("Slime Block") && (await page.locator(".brew-step").count()) === 2);
await page.screenshot({ path: "tools/shots/tools-03-potions-negative.png" });

await page.locator('.filter-chip[data-filter="mixed"]').click();
await page.waitForTimeout(250);
check("Mixed filter shows only Turtle Master (12 potions)", (await text("#potionCount")) === "12 of 184 potions · Mixed" && (await visibleRows()) === 1);
const mixed = await page.locator(".potion-row:not([hidden]) .row-title").innerText();
check("Mixed row is Turtle Master", mixed === "Turtle Master", mixed);

await page.locator('.filter-chip[data-filter="base"]').click();
await page.waitForTimeout(250);
check("Bases filter shows the four base rows", (await visibleRows()) === 4 && (await text("#potionCount")) === "12 of 184 potions · Bases", await text("#potionCount"));
await page.locator('.potion-node[data-node="b:water:drinkable"]').click();
await page.waitForTimeout(250);
check("Water Bottle detail is the starting point", (await text(".detail-name")) === "Water Bottle" && (await text("#potionDetail")).includes("Start here") && (await page.locator(".brew-step").count()) === 0);
check("Water Bottle brews into five drinks", (await page.locator("#potionDetail .next-chip").count()) === 5, String(await page.locator("#potionDetail .next-chip").count()));

// Search + category combine.
await page.locator('.filter-chip[data-filter="positive"]').click();
await page.locator("#potionSearch").fill("swift");
await page.waitForTimeout(250);
check("search combines with the Positive filter", (await text("#potionCount")) === "12 of 184 potions match" && (await visibleRows()) === 1, await text("#potionCount"));
await page.locator("#potionSearchClear").click();
await page.locator('.filter-chip[data-filter="all"]').click();
await page.waitForTimeout(250);
check("All filter restores every potion", (await visibleRows()) === 24 && (await page.locator(".potion-node.is-dim").count()) === 0);

// ── 8. Returning to the Viewer keeps it working ──────────────────────────
await page.locator("#tab-viewer").click();
await page.waitForTimeout(500);
check("Viewer tab restores masters and canvas", (await page.locator(".masters").isVisible()) && (await page.locator("#view-viewer").isVisible()) && !(await page.locator("#view-potions").isVisible()) && (await page.locator("#viewport canvas").count()) === 1);
check("Viewer tab clears the tool hash", !page.url().includes("#"), page.url());
const canvasSize = await page.evaluate(() => {
  const canvas = document.querySelector("#viewport canvas");
  return { w: canvas.width, h: canvas.height, cssW: canvas.clientWidth, cssH: canvas.clientHeight };
});
check("canvas fills the stage again after tab switch", canvasSize.cssW > 400 && canvasSize.cssH > 300 && canvasSize.w > 0, JSON.stringify(canvasSize));

const before = await page.evaluate(() => window.__atv.viewer.camera.position.toArray());
const box = await page.locator("#viewport canvas").boundingBox();
await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
await page.mouse.down();
await page.mouse.move(box.x + box.width / 2 + 150, box.y + box.height / 2 - 30, { steps: 10 });
await page.mouse.up();
await page.waitForTimeout(350);
const after = await page.evaluate(() => window.__atv.viewer.camera.position.toArray());
check("orbit still works after returning", Math.hypot(after[0] - before[0], after[1] - before[1], after[2] - before[2]) > 5);
await page.locator("#resetView").click();
await page.waitForTimeout(700);
await page.screenshot({ path: "tools/shots/tools-04-viewer.png" });

// ── 9. Deep link into a tool tab ─────────────────────────────────────────
const deep = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const deepProblems = [];
deep.on("pageerror", (e) => deepProblems.push(e.message));
deep.on("console", (m) => {
  if (m.type() === "error") deepProblems.push(m.text());
});
await deep.goto("http://127.0.0.1:4173/?debug=1#potions", { waitUntil: "networkidle" });
for (let attempt = 0; attempt < 3; attempt += 1) {
  try {
    await deep.waitForFunction(() => !document.getElementById("loader"), null, { timeout: 20000 });
    break;
  } catch (error) {
    if (attempt === 2) throw error;
    await deep.reload({ waitUntil: "networkidle" });
  }
}
await deep.waitForTimeout(500);
const deepState = await deep.evaluate(() => {
  const paths = [...document.querySelectorAll("#chartEdges path")];
  return {
    tab: document.body.dataset.tab,
    mastersHidden: document.querySelector(".masters").hidden,
    chartVisible: !document.getElementById("potionChart").hidden,
    drawn: paths.filter((p) => p.style.display !== "none" && (p.getAttribute("d") ?? "").startsWith("M")).length,
    selected: document.querySelector(".detail-name")?.textContent,
    width: document.getElementById("potionChart").getBoundingClientRect().width,
  };
});
check("deep link #potions opens Potions directly", deepState.tab === "potions" && deepState.mastersHidden && deepState.chartVisible && deepState.drawn === 197 && deepState.selected === "Water Bottle" && deepState.width > 800, JSON.stringify(deepState));
await deep.screenshot({ path: "tools/shots/tools-05-deeplink.png" });
check("deep-link page has no errors", deepProblems.length === 0, deepProblems.join(" | "));
await deep.close();

const fails = results.filter((line) => line.startsWith("FAIL"));
console.log(results.join("\n"));
console.log(`\n${results.length - fails.length} / ${results.length} checks passed`);
if (problems.length) console.log("\nPROBLEMS:\n" + problems.join("\n"));
if (fails.length || problems.length) process.exitCode = 1;
await browser.close();
