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
const onRows = () =>
  page.locator(".enchant-row.is-on .enchant-name").evaluateAll((els) => els.map((el) => el.textContent.trim()));

// Potion flowchart helpers.
const countOf = (selector) => page.locator(selector).count();
const potionClasses = () =>
  page.evaluate(() => {
    const layout = window.__atv.potions.data.LAYOUT;
    const chart = document.getElementById("potionChart");
    return {
      match: document.querySelectorAll(".potion-node.is-match").length,
      route: document.querySelectorAll(".potion-node.is-route").length,
      dim: document.querySelectorAll(".potion-node.is-dim").length,
      visible: document.querySelectorAll(".potion-node:not([hidden])").length,
      hidden: document.querySelectorAll(".potion-node[hidden]").length,
      routeEdges: document.querySelectorAll("#chartEdges g.edge-group.is-route").length,
      pathEdges: document.querySelectorAll("#chartEdges g.edge-group.is-path").length,
      shownTreeEdges: [...document.querySelectorAll("#chartEdges g.edge-group:not(.is-alt)")].filter((g) => g.style.display !== "none").length,
      shownTreeLabels: [...document.querySelectorAll("#chartLabels g.edge-label:not(.is-alt)")].filter((g) => g.style.display !== "none").length,
      shownAltEdges: [...document.querySelectorAll("#chartEdges g.edge-group.is-alt")].filter((g) => g.style.display !== "none").length,
      layout: { w: layout.width, h: layout.height, leaves: layout.leaves },
      chart: { w: parseFloat(chart.style.width), h: parseFloat(chart.style.height) },
      selected: document.querySelector(".detail-name")?.textContent,
      selectedId: document.querySelector(".potion-node.is-selected")?.dataset.node,
      count: document.getElementById("potionCount").textContent,
    };
  });
const scrollPos = () =>
  page.evaluate(() => {
    const sc = document.getElementById("potionScroll");
    return { top: Math.round(sc.scrollTop), left: Math.round(sc.scrollLeft) };
  });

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
    ids,
    armor: ids.filter((id) => /^netherite_(helmet|chestplate|leggings|boots)$/.test(id)).length,
    tools: ids.filter((id) => /^netherite_(sword|spear|axe|pickaxe|shovel|hoe)$/.test(id)).length,
    otherTiered: ids.filter((id) => /^(copper|diamond|golden|iron|chainmail|leather|stone|wooden)_/.test(id)),
    hasMace: ids.includes("mace"),
    hasTurtle: ids.some((id) => id.includes("turtle")),
    wolf: ids.some((id) => /wolf/.test(id)),
    sweeping: names.some((name) => /sweeping/i.test(name)),
    lunge: names.includes("Lunge"),
    windBurst: names.includes("Wind Burst"),
    density: names.includes("Density"),
    breach: names.includes("Breach"),
  };
});
check(
  "item list is exactly 25 entries: 4 Netherite armor, 6 Netherite tools and 15 unique gear items",
  scope.items === 25 && scope.armor === 4 && scope.tools === 6 && scope.otherTiered.length === 0 && scope.hasMace && !scope.hasTurtle && scope.ids.every((id) => id === "mace" || id.startsWith("netherite_") || !/(helmet|chestplate|leggings|boots|sword|spear|axe|pickaxe|shovel|hoe)$/.test(id)),
  JSON.stringify({ items: scope.items, armor: scope.armor, tools: scope.tools, otherTiered: scope.otherTiered, hasMace: scope.hasMace, hasTurtle: scope.hasTurtle }),
);
check("no wolf armor or Sweeping Edge", !scope.wolf && !scope.sweeping);
check("current Bedrock enchantments present", scope.lunge && scope.windBurst && scope.density && scope.breach);

// Compatibility regression audit: Knockback + Fire Aspect is a legal pair, and
// every conflict is symmetric and matches Bedrock's mutually exclusive groups.
const compat = await page.evaluate(async () => {
  const [{ ENCHANTMENTS, ITEM_BY_ID, isCompatibleSelection, presetsForItem }, { optimizeEnchantments }] = await Promise.all([
    import("./js/enchant-data.js"),
    import("./js/enchant.js"),
  ]);
  const entry = (id) => ENCHANTMENTS[id];
  const pair = (a, b) => entry(a).incompatible.has(b) || entry(b).incompatible.has(a);
  const symmetric = Object.values(ENCHANTMENTS).every((e) =>
    [...e.incompatible].every((other) => ENCHANTMENTS[other] && ENCHANTMENTS[other].incompatible.has(e.id)),
  );
  const protection = ["protection", "fire_protection", "blast_protection", "projectile_protection"];
  const protectionClique = protection.every((a) => protection.every((b) => a === b || pair(a, b)));
  const maceGroup = ["density", "breach", "smite", "bane_of_arthropods"];
  const maceClique = maceGroup.every((a) => maceGroup.every((b) => a === b || pair(a, b)));
  const sharpGroup = ["sharpness", "smite", "bane_of_arthropods"];
  const sharpClique = sharpGroup.every((a) => sharpGroup.every((b) => a === b || pair(a, b)));
  const sword = ITEM_BY_ID.get("netherite_sword");
  const spear = ITEM_BY_ID.get("netherite_spear");
  const mace = ITEM_BY_ID.get("mace");
  const boots = ITEM_BY_ID.get("netherite_boots");
  const maxedSword = Object.keys(presetsForItem(sword).find((p) => p.id === "maxed").levels);
  const maxedSpear = Object.keys(presetsForItem(spear).find((p) => p.id === "maxed").levels);
  const kbFire = ["knockback", "fire_aspect"];
  const plan = optimizeEnchantments(kbFire, { itemName: "Netherite Sword" });
  return {
    symmetric,
    knockbackFireCompatible: !pair("knockback", "fire_aspect") && !entry("knockback").incompatible.has("fire_aspect") && isCompatibleSelection(kbFire),
    optimizesTogether: plan.ok && plan.feasible && plan.steps.length > 0,
    onWeapons: [sword, spear, mace].every((item) => item.enchants.includes("knockback") === (item !== mace) && item.enchants.includes("fire_aspect")),
    notOnBoots: !boots.enchants.includes("knockback") && !boots.enchants.includes("fire_aspect"),
    swordPresetHasBoth: maxedSword.includes("knockback") && maxedSword.includes("fire_aspect"),
    spearPresetHasBoth: maxedSpear.includes("knockback") && maxedSpear.includes("fire_aspect"),
    protectionClique: protectionClique && protection.every((id) => !pair(id, "thorns")),
    maceClique: maceClique && !pair("breach", "wind_burst") && !pair("density", "wind_burst"),
    sharpClique,
    depthFrost: pair("depth_strider", "frost_walker"),
    silkFortune: pair("silk_touch", "fortune"),
    infinityMending: pair("infinity", "mending"),
    riptideGroup: pair("riptide", "loyalty") && pair("riptide", "channeling") && !pair("loyalty", "channeling"),
    multishotPiercing: pair("multishot", "piercing"),
    noSelfConflict: Object.values(ENCHANTMENTS).every((e) => e.incompatible.size === 0 || !e.incompatible.has(e.id)),
    rejectionWorks: (() => {
      const bad = optimizeEnchantments(["sharpness", "smite"], { itemName: "Sword" });
      return bad.ok === false && /cannot be combined/.test(String(bad.error ?? ""));
    })(),
  };
});
check(
  "Knockback II + Fire Aspect II are compatible and allowed on sword, spear and fire aspect on mace",
  compat.symmetric && compat.knockbackFireCompatible && compat.optimizesTogether && compat.onWeapons && compat.notOnBoots && compat.swordPresetHasBoth && compat.spearPresetHasBoth,
  JSON.stringify({ symmetric: compat.symmetric, pair: compat.knockbackFireCompatible, plan: compat.optimizesTogether, weapons: compat.onWeapons, boots: compat.notOnBoots, sword: compat.swordPresetHasBoth, spear: compat.spearPresetHasBoth }),
);
check(
  "mutually exclusive Bedrock groups match the wiki",
  compat.protectionClique && compat.maceClique && compat.sharpClique && compat.depthFrost && compat.silkFortune && compat.infinityMending && compat.riptideGroup && compat.multishotPiercing && compat.noSelfConflict && compat.rejectionWorks,
  JSON.stringify({ protection: compat.protectionClique, mace: compat.maceClique, sharp: compat.sharpClique, depth: compat.depthFrost, silk: compat.silkFortune, infinity: compat.infinityMending, riptide: compat.riptideGroup, multishot: compat.multishotPiercing, self: compat.noSelfConflict, rejects: compat.rejectionWorks }),
);
const artKinds = await page.evaluate(async () => {
  const [{ ITEMS }, { toolArt }] = await Promise.all([import("./js/enchant-data.js"), import("./js/enchant-art.js")]);
  const marks = ITEMS.map((item) => toolArt(item.kind));
  return { items: ITEMS.length, svgs: marks.filter((m) => m.startsWith("<svg") && m.includes("</svg>")).length, distinct: new Set(marks).size };
});
check("all 25 items have distinct vector artwork", artKinds.items === 25 && artKinds.svgs === 25 && artKinds.distinct === 25, JSON.stringify(artKinds));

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
check("every item preset replays exactly within the 39-level cap", replayAudit.failureCount === 0 && replayAudit.presets >= 42, JSON.stringify(replayAudit));
check("worst preset is the 66-level Netherite Boots loadout", replayAudit.worst.total === 66 && /Netherite Boots/.test(replayAudit.worst.name), JSON.stringify(replayAudit.worst));

// ── 3. Enchanting planner: boots maxed loadout ───────────────────────────
check("default item is Netherite Boots", (await page.locator("#enchantItemHost .cb-input").inputValue()) === "Netherite Boots");
check("selected tool showcase renders item art, name and summary", (await page.locator("#enchantShowcase").isVisible()) && (await page.locator("#enchantShowArt svg").count()) === 1 && (await text("#enchantShowName")) === "Netherite Boots" && /Armor/.test(await text("#enchantShowSub")) && /13 enchantments/.test(await text("#enchantShowSub")), await text("#enchantShowSub"));
check("final card shows the same tool art", (await page.locator("#enchantSteps .step-final .final-icon svg").count()) === 1);
check("Maxed preset starts pressed", (await page.locator('.preset-btn[aria-pressed="true"]').innerText()).includes("Maxed"));
check("Netherite Boots maxed costs 66 levels", (await page.locator("#enchantTotal").innerText()) === "66" && (await num("#enchantTotal")) === 66);
check("boots breakdown sums correctly", (await text("#enchantBreakdown")) === "Enchantment value 52 + prior-work penalties 14 · 7 operations", await text("#enchantBreakdown"));
check("boots plan has 7 operations + final card", (await page.locator("#enchantSteps .step-card").count()) === 7 && (await page.locator("#enchantSteps .step-final").count()) === 1);
check("boots verdict is Survival-safe", (await text("#enchantVerdict")).includes("Survival-safe order."));
check("boots final card shows prior work 15", (await text("#enchantSteps .step-final")).includes("final prior-work penalty 15"));
check("7 maxed books listed with +52 value", (await page.locator("#enchantBooks .book-chip").count()) === 7 && (await text("#enchantBooksSummary")).includes("52 levels of value"), await text("#enchantBooksSummary"));
check("book chips are visible without opening a disclosure", await page.locator("#enchantBooks .book-chip").first().isVisible());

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
check("Frost Walker preset on Netherite Boots costs 64", (await num("#enchantTotal")) === 64, String(await num("#enchantTotal")));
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
await chooseItem("netherite sw");
check("typing picks Netherite Sword", (await page.locator("#enchantItemHost .cb-input").inputValue()) === "Netherite Sword", await page.locator("#enchantItemHost .cb-input").inputValue());
check("Netherite Sword maxed costs 38", (await num("#enchantTotal")) === 38, String(await num("#enchantTotal")));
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
check("tool showcase follows the picked item", (await text("#enchantShowName")) === "Mace" && /Weapon/.test(await text("#enchantShowSub")) && (await page.locator("#enchantShowArt svg").count()) === 1 && (await page.locator("#enchantSteps .step-final .final-icon svg").count()) === 1, await text("#enchantShowSub"));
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
await chooseItem("netherite spear");
check("Netherite Spear is supported with Lunge (46 maxed)", (await page.locator("#enchantItemHost .cb-input").inputValue()) === "Netherite Spear" && (await num("#enchantTotal")) === 46, String(await num("#enchantTotal")));
check("Lunge is ticked in the spear maxed loadout", (await onRows()).includes("Lunge"));

// Older tiered materials are gone from the picker entirely.
const pickerCheck = await page.evaluate(async () => {
  const { ITEMS } = await import("./js/enchant-data.js");
  const e = window.__atv.enchant;
  const oldTiers = ["Diamond Boots", "Diamond Sword", "Golden Boots", "Iron Boots", "Leather Boots", "Chainmail Boots", "Copper Boots", "Turtle Shell"];
  return { matches: oldTiers.filter((name) => ITEMS.some((item) => item.name === name)), total: e.items.length };
});
check("picker has no diamond/gold/iron/leather/copper boots or turtle shell", pickerCheck.matches.length === 0 && pickerCheck.total === 25, JSON.stringify(pickerCheck));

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
    treeEdges: data.TREE_EDGES.length,
    altEdges: data.ALT_EDGES.length,
    leaves: data.LAYOUT.leaves,
    maxDepth: data.LAYOUT.maxDepth,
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
check("184 craftable potions: 183 tree connectors + 14 alternate recipes (197 total)", potionCounts.nodes === 184 && potionCounts.edges === 197 && potionCounts.treeEdges === 183 && potionCounts.altEdges === 14 && potionCounts.leaves === 47, JSON.stringify(potionCounts));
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
check("all 184 potion nodes are rendered", (await countOf(".potion-node")) === 184);
check("183 tree connectors are drawn and the 14 alternates stay hidden", await page.evaluate(() => {
  const groups = [...document.querySelectorAll("#chartEdges g.edge-group")];
  const tree = groups.filter((g) => !g.classList.contains("is-alt"));
  const alt = groups.filter((g) => g.classList.contains("is-alt"));
  const treeOk = tree.length === 183 && tree.every((g) => {
    const path = g.querySelector("path.edge");
    return g.style.display !== "none" && (path.getAttribute("d") ?? "").startsWith("M") && path.getAttribute("d").length > 12;
  });
  const altOk = alt.length === 14 && alt.every((g) => g.style.display === "none");
  return treeOk && altOk;
}));
check("every connector has an ingredient badge placed on it", await page.evaluate(() => {
  const labels = [...document.querySelectorAll("#chartLabels g.edge-label")];
  const hidden = labels.filter((g) => g.classList.contains("is-alt") && g.style.display === "none").length;
  const placed = labels.every((g) => {
    const rect = g.querySelector("rect");
    const label = g.querySelector("text");
    const x = Number(rect.getAttribute("x"));
    const width = Number(rect.getAttribute("width"));
    const y = Number(rect.getAttribute("y"));
    const tx = Number(label.getAttribute("x"));
    return width > 20 && tx >= x && tx <= x + width && y > 0 && label.textContent.length > 2;
  });
  return labels.length === 197 && hidden === 14 && placed;
}));
const legend = await text("#potionLegend");
check("legend explains the connector colours", legend.includes("Brew") && legend.includes("Redstone / Glowstone") && legend.includes("Fermented Spider Eye") && legend.includes("Gunpowder, Dragon's Breath, Arrows") && legend.includes("alternate recipes"), legend);

const treeShape = await page.evaluate(() => {
  const layout = window.__atv.potions.data.LAYOUT;
  const pos = (id) => layout.positions.get(id);
  const water = pos("b:water:drinkable");
  const awkward = pos("b:awkward:drinkable");
  const leaping = pos("p:leaping:normal:drinkable");
  const diamond = [...document.querySelectorAll(".potion-node")].find((el) => /Diamond|Leather|Copper/.test(el.textContent));
  const waterEl = document.querySelector('.potion-node[data-node="b:water:drinkable"]');
  const leapingEl = document.querySelector('.potion-node[data-node="p:leaping:normal:drinkable"]');
  const wb = waterEl.getBoundingClientRect();
  const lb = leapingEl.getBoundingClientRect();
  return {
    topRow: water.cy === awkward.cy && awkward.cy === leaping.cy && water.x < awkward.x && awkward.x < leaping.x,
    leapingFirstBranch: Math.abs(wb.top - lb.top) < 1 && lb.left > wb.left,
    labels: { water: waterEl.querySelector(".node-title").textContent, awkward: document.querySelector('.potion-node[data-node="b:awkward:drinkable"] .node-title').textContent, leaping: leapingEl.querySelector(".node-title").textContent },
    treeWide: document.getElementById("potionChart").getBoundingClientRect().width > 900,
    diamond,
  };
});
check("tree starts Water Bottle → Awkward Potion → Leaping on the top row", treeShape.topRow && treeShape.leapingFirstBranch && treeShape.labels.water === "Water Bottle" && treeShape.labels.awkward === "Awkward Potion" && treeShape.labels.leaping === "Leaping", JSON.stringify(treeShape.labels));
check("default selection is the Water Bottle starting point", (await text(".detail-name")) === "Water Bottle" && (await text("#potionDetail")).includes("Start here"));
const initial = await potionClasses();
check("initial chart shows the full tree bright and undimmed", initial.match === 0 && initial.route === 0 && initial.dim === 0 && initial.pathEdges === 0 && (await page.locator("#potionChart.has-selection").count()) === 0, JSON.stringify(initial));
check("Water Bottle detail links to its five first brews", (await page.locator("#potionDetail .next-chip").count()) === 5);
await page.waitForTimeout(250);
await page.screenshot({ path: "tools/shots/tools-06-potions-tree.png" });

// Selecting Swiftness draws its two-step brewing path.
await page.locator('.potion-node[data-node="p:swiftness:normal:drinkable"]').click();
await page.waitForTimeout(300);
check("selecting Swiftness draws its two-step brewing path", (await text(".detail-name")) === "Potion of Swiftness" && (await page.locator(".brew-step").count()) === 2 && (await countOf("#chartEdges g.edge-group.is-path")) === 2 && (await text("#potionDetail")).toLowerCase().includes("brewing path") && (await text("#potionDetail")).includes("Nether Wart") && (await text("#potionDetail")).includes("Glass Bottle + water"));
check("non-recipe edges dim when a potion is selected", await page.evaluate(() => {
  const chart = document.getElementById("potionChart");
  const edge = document.querySelector("#chartEdges g.edge-group:not(.is-path):not(.is-route):not(.is-hover):not(.is-visible)");
  const op = edge ? Number(getComputedStyle(edge).opacity) : 1;
  const pathEdge = document.querySelector("#chartEdges g.edge-group.is-path");
  return chart.classList.contains("has-selection") && op < 0.25 && Number(getComputedStyle(pathEdge).opacity) > 0.8;
}));

// Hovering a node reveals alternate recipes as dashed connectors.
await page.locator('.potion-node[data-node="p:strength:normal:drinkable"]').hover();
await page.waitForTimeout(250);
const altHover = await page.evaluate(() => {
  const visible = [...document.querySelectorAll("#chartEdges g.edge-group.is-alt")].filter((g) => g.style.display !== "none");
  const labels = [...document.querySelectorAll("#chartLabels g.edge-label.is-alt")].filter((g) => g.style.display !== "none");
  return {
    visible: visible.length,
    toWeakness: visible.some((g) => g.dataset.to === "p:weakness:normal:drinkable"),
    dashed: visible.every((g) => g.querySelector("path").classList.contains("edge-corrupt")),
    labels: labels.length,
  };
});
check("hovering Strength reveals its alternate corrupt-to-Weakness recipe", altHover.visible === 1 && altHover.toWeakness && altHover.dashed && altHover.labels === 1, JSON.stringify(altHover));
await page.mouse.move(10, 10);
await page.waitForTimeout(150);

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

// ── 6. Search, route highlighting and selection ──────────────────────────
await page.locator("#potionSearch").fill("invis");
await page.waitForTimeout(250);
let cls = await potionClasses();
check("search narrows to the 8 Invisibility potions", cls.count === "8 of 184 potions match" && cls.match === 8, JSON.stringify(cls));
check("search hides the 172 unrelated nodes and keeps only the 12-node route", cls.visible === 12 && cls.hidden === 172 && cls.dim === 0 && cls.route === 4 && cls.routeEdges === 11 && cls.shownTreeEdges === 11 && cls.shownTreeLabels === 11, JSON.stringify(cls));
check("search compacts the chart around the route (1040×118, 2 leaves)", cls.layout.w === 1040 && cls.layout.h === 118 && cls.layout.leaves === 2 && cls.chart.w === 1040 && cls.chart.h === 118, JSON.stringify(cls.layout));
check("search selects the shallowest match for the detail panel", cls.selected === "Potion of Invisibility" && cls.selectedId === "p:invisibility:normal:drinkable", `${cls.selected} / ${cls.selectedId}`);
check("unrelated nodes, edges and badges are gone from layout", await page.evaluate(() => {
  const dim = document.querySelector('.potion-node[data-node="p:slowness:normal:drinkable"]');
  const edges = [...document.querySelectorAll("#chartEdges g.edge-group:not(.is-alt)")].filter((g) => g.style.display === "none");
  const labels = [...document.querySelectorAll("#chartLabels g.edge-label:not(.is-alt)")].filter((g) => g.style.display === "none");
  const visibleBoxes = [...document.querySelectorAll(".potion-node:not([hidden])")].filter((el) => el.getBoundingClientRect().width > 0).length;
  return dim.hidden && dim.getBoundingClientRect().width === 0 && edges.length === 172 && labels.length === 172 && visibleBoxes === 12;
}));
check("clear search button appears", await page.locator("#potionSearchClear").isVisible());
check("compact search view fits without scrolling", (await scrollPos()).top === 0 && (await scrollPos()).left === 0, JSON.stringify(await scrollPos()));

await page.locator('.potion-node[data-node="p:invisibility:extended:lingering"]').click();
await page.waitForTimeout(300);
check("clicking a node updates the detail panel", (await text(".detail-name")) === "Lingering Potion of Invisibility (Extended)", await text(".detail-name"));
check("detail shows 1/4 duration of 8:00 extended invisibility (2:00)", (await text("#potionDetail .meta-pill:nth-child(2)")).includes("2:00"), await text("#potionDetail .meta-pill:nth-child(2)"));
check("brewing path lists all 6 steps", (await page.locator(".brew-step").count()) === 6);
check("six path edges are highlighted", (await countOf("#chartEdges g.edge-group.is-path")) === 6 && (await countOf("#chartLabels g.edge-label.is-path")) === 6);
check("selected node is marked pressed", (await page.locator('.potion-node[data-node="p:invisibility:extended:lingering"]').getAttribute("aria-pressed")) === "true" && (await countOf('.potion-node[aria-pressed="true"]')) === 1);
cls = await potionClasses();
check("search view survives selecting a match", cls.match === 8 && cls.route === 4 && cls.dim === 0 && cls.visible === 12 && cls.hidden === 172 && cls.routeEdges === 11, JSON.stringify(cls));
const lingeringNotes = await text("#potionDetail");
check("lingering notes explain duration and direct brewing", lingeringNotes.includes("Lingering potions last 1/4 as long as the drinkable potion") && lingeringNotes.includes("brewed directly from a splash potion"));
const nextChip = await text("#potionDetail .next-chip");
check("'Brew it into' jumps to the tipped arrow", nextChip.includes("Arrow") && nextChip.includes("Arrow of Invisibility (Extended)"), nextChip);
await page.locator("#potionDetail .next-chip").click();
await page.waitForTimeout(350);
check("next-chip selects the tipped arrow", (await text(".detail-name")) === "Arrow of Invisibility (Extended)" && (await text("#potionDetail .meta-pill:nth-child(2)")).includes("1:00"), await text(".detail-name"));
check("arrow detail explains 1/8 duration + 8 arrows", (await text("#potionDetail")).includes("1/8 the drinkable duration") && (await text("#potionDetail")).includes("8 tipped arrows"));
check("arrow path highlights seven edges", (await countOf("#chartEdges g.edge-group.is-path")) === 7);
await page.screenshot({ path: "tools/shots/tools-02-potions-search.png" });

// The user's scenario: "potion of leaping" lights up the Water → Awkward →
// Rabbit's Foot → Leaping path plus every brewable upgrade of Leaping.
await page.locator("#potionSearch").fill("potion of leaping");
await page.waitForTimeout(300);
cls = await potionClasses();
check("'potion of leaping' matches 9 Leaping potions", cls.count === "9 of 184 potions match" && cls.match === 9, JSON.stringify(cls));
check("Leaping search shows only its 14-node route and hides the other 170 potions", cls.visible === 14 && cls.hidden === 170 && cls.dim === 0 && cls.route === 5 && cls.routeEdges === 13 && cls.shownTreeEdges === 13 && cls.shownTreeLabels === 13, JSON.stringify(cls));
check("Leaping search auto-selects the drinkable Leaping potion", cls.selected === "Potion of Leaping" && cls.selectedId === "p:leaping:normal:drinkable", `${cls.selected} / ${cls.selectedId}`);
const leaping = await page.evaluate(() => {
  const visibleIds = [...document.querySelectorAll(".potion-node:not([hidden])")].map((el) => el.dataset.node);
  const litIds = [...document.querySelectorAll(".potion-node.is-match, .potion-node.is-route")].map((el) => el.dataset.node);
  const selected = [...document.querySelectorAll(".potion-node.is-selected")].map((el) => el.dataset.node);
  const shownLabels = [...document.querySelectorAll("#chartLabels g.edge-label")].filter((g) => g.style.display !== "none");
  const labelTexts = shownLabels.map((g) => g.querySelector("text").textContent);
  const allShownAreRoute = shownLabels.every((g) => g.classList.contains("is-route"));
  const routeLabelOpacity = Number(getComputedStyle(document.querySelector("#chartLabels g.edge-label.is-route")).opacity);
  const waterTop = document.querySelector('.potion-node[data-node="b:water:drinkable"]').getBoundingClientRect().top;
  const leapingTop = document.querySelector('.potion-node[data-node="p:leaping:normal:drinkable"]').getBoundingClientRect().top;
  const slowness = document.querySelector('.potion-node[data-node="p:slowness:normal:drinkable"]');
  const inLit = (id) => litIds.includes(id);
  return {
    litIds,
    sameSet: visibleIds.length === litIds.length && visibleIds.every((id) => litIds.includes(id)),
    waterAwkwardLit: litIds.includes("b:water:drinkable") && litIds.includes("b:awkward:drinkable"),
    leapingLit: ["p:leaping:normal:drinkable", "p:leaping:extended:drinkable", "p:leaping:enhanced:drinkable"].every(inLit),
    selected,
    arrowsLit: ["p:leaping:normal:arrow", "p:leaping:extended:arrow", "p:leaping:enhanced:arrow"].every((id) => litIds.includes(id)),
    slownessGone: slowness.hidden && !slowness.classList.contains("is-dim") && slowness.getBoundingClientRect().width === 0,
    labelsNeeded: ["Nether Wart", "Rabbit's Foot", "Redstone", "Glowstone", "Gunpowder", "Dragon's Breath", "Arrow"].every((label) => labelTexts.includes(label)),
    labelTexts,
    shownLabelCount: shownLabels.length,
    allShownAreRoute,
    routeLabelOpacity,
    topAligned: Math.abs(waterTop - leapingTop) < 1,
  };
});
check("Water Bottle → Awkward → Leaping route is lit and only those 14 nodes remain", leaping.waterAwkwardLit && leaping.leapingLit && leaping.sameSet && leaping.selected.length === 1 && leaping.selected[0] === "p:leaping:normal:drinkable", JSON.stringify({ waterAwkwardLit: leaping.waterAwkwardLit, leapingLit: leaping.leapingLit, sameSet: leaping.sameSet, selected: leaping.selected }));
check("all three Leaping arrows and delivery steps stay visible while Slowness is fully removed", leaping.arrowsLit && leaping.slownessGone);
check("only route badges remain: Nether Wart, Rabbit's Foot, upgrades, deliveries", leaping.labelsNeeded && leaping.shownLabelCount === 13 && leaping.allShownAreRoute, JSON.stringify(leaping.labelTexts));
check("route badges stay bright while unrelated badges are hidden", leaping.routeLabelOpacity > 0.85, String(leaping.routeLabelOpacity));
const leapingScroll = await scrollPos();
check("Leaping search keeps the Water Bottle and top row in view", leapingScroll.top === 0 && leapingScroll.left === 0 && leaping.topAligned, JSON.stringify(leapingScroll));
check("Leaping search tightens the chart to its 3 leaves (908×165)", cls.layout.w === 908 && cls.layout.h === 165 && cls.layout.leaves === 3 && cls.chart.w === 908 && cls.chart.h === 165, JSON.stringify(cls.layout));
await page.screenshot({ path: "tools/shots/tools-07-potions-leaping.png" });

// Selecting Leaping (Extended) from the filtered branch.
await page.locator('.potion-node[data-node="p:leaping:extended:drinkable"]').click();
await page.waitForTimeout(300);
cls = await potionClasses();
check("selecting Leaping (Extended) highlights its 3-step path inside the route", (await text(".detail-name")) === "Potion of Leaping (Extended)" && cls.pathEdges === 3 && cls.match === 9 && cls.routeEdges === 13 && cls.visible === 14, JSON.stringify(cls));
const altSelected = await page.evaluate(() => {
  const visible = [...document.querySelectorAll("#chartEdges g.edge-group.is-alt")].filter((g) => g.style.display !== "none");
  return { count: visible.length, toSlowness: visible.some((g) => g.dataset.to === "p:slowness:extended:drinkable") };
});
check("alternate recipe edges stay hidden during search because Slowness is hidden", altSelected.count === 0 && !altSelected.toSlowness, JSON.stringify(altSelected));
await page.screenshot({ path: "tools/shots/tools-08-potions-leaping-selected.png" });

// Other searches.
await page.locator("#potionSearch").fill("splash healing");
await page.waitForTimeout(300);
cls = await potionClasses();
check("multi-word search 'splash healing' matches the 2 splash Healing potions", cls.count === "2 of 184 potions match" && cls.match === 2, JSON.stringify(cls));
check("splash Healing shows its 10-node route (2 matches + 8 ancestors/upgrades) and hides 174", cls.visible === 10 && cls.hidden === 174 && cls.route === 8 && cls.dim === 0 && cls.routeEdges === 9 && cls.shownTreeEdges === 9 && cls.selected === "Splash Potion of Healing", JSON.stringify(cls));

await page.locator("#potionSearch").fill("dragon breath");
await page.waitForTimeout(300);
cls = await potionClasses();
check("ingredient search 'dragon breath' matches all 47 lingering potions", cls.count === "47 of 184 potions match" && cls.match === 47, JSON.stringify(cls));
check("every potion is on the lingering route, so the full 184-node tree stays and nothing is hidden", cls.route === 137 && cls.visible === 184 && cls.hidden === 0 && cls.dim === 0 && cls.shownTreeEdges === 183 && cls.routeEdges === 183, JSON.stringify(cls));

await page.locator("#potionSearch").fill("fermented");
await page.waitForTimeout(300);
cls = await potionClasses();
check("search by ingredient 'fermented' finds the 36 corrupted potions and hides 140 unrelated nodes", cls.match === 36 && cls.count === "36 of 184 potions match" && cls.visible === 44 && cls.hidden === 140 && cls.dim === 0 && cls.route === 8 && cls.routeEdges === 43, JSON.stringify(cls));

await page.locator("#potionSearch").fill("decay");
await page.waitForTimeout(300);
check("searching Decay finds nothing (not brewable)", (await text("#potionCount")) === "0 of 184 potions match" && (await page.locator("#potionEmpty").isVisible()) && !(await page.locator("#potionChart").isVisible()));
cls = await potionClasses();
check("no-match search hides every potion node", cls.visible === 0 && cls.hidden === 184 && cls.shownTreeEdges === 0 && cls.shownTreeLabels === 0, JSON.stringify(cls));
await page.locator("#potionSearch").press("Escape");
await page.waitForTimeout(300);
cls = await potionClasses();
check("Escape clears search and restores the full bright tree", (await page.locator("#potionSearch").inputValue()) === "" && cls.match === 0 && cls.route === 0 && cls.dim === 0 && cls.visible === 184 && cls.hidden === 0 && cls.routeEdges === 0 && cls.shownTreeEdges === 183 && cls.layout.w === 1040 && cls.layout.h === 2233 && cls.layout.leaves === 47 && (await page.locator("#potionChart").isVisible()) && cls.count === "184 craftable potions · 197 recipes", JSON.stringify(cls));
const resetScroll = await scrollPos();
check("clearing search returns the chart to the top-left", resetScroll.top === 0 && resetScroll.left === 0, JSON.stringify(resetScroll));

// In the full tree, selecting Leaping (Extended) again reveals its alternate
// corrupt-to-Slowness recipe now that Slowness is visible.
await page.locator('.potion-node[data-node="p:leaping:extended:drinkable"]').click();
await page.waitForTimeout(250);
const altRestored = await page.evaluate(() => {
  const visible = [...document.querySelectorAll("#chartEdges g.edge-group.is-alt")].filter((g) => g.style.display !== "none");
  return { count: visible.length, toSlowness: visible.some((g) => g.dataset.to === "p:slowness:extended:drinkable") };
});
check("alternate recipe edge returns once the search is cleared and both ends are visible", altRestored.count === 1 && altRestored.toSlowness, JSON.stringify(altRestored));

// Enter selects the first (shallowest) match.
await page.locator("#potionSearch").fill("cobweb");
await page.locator("#potionSearch").press("Enter");
await page.waitForTimeout(350);
cls = await potionClasses();
check("Enter selects the shallowest matching potion", (await text(".detail-name")) === "Potion of Weaving", await text(".detail-name"));
check("Weaving detail shows 3:00 and its recipe", (await page.locator(".brew-step").count()) === 2 && (await text("#potionDetail")).includes("3:00") && (await text("#potionDetail")).includes("Cobweb"));
check("'cobweb' matches Weaving's four forms and compacts to a 776×71 one-leaf chart", cls.match === 4 && cls.route === 2 && cls.visible === 6 && cls.hidden === 178 && cls.routeEdges === 5 && cls.pathEdges === 2 && cls.layout.w === 776 && cls.layout.h === 71 && cls.layout.leaves === 1 && cls.chart.w === 776 && cls.chart.h === 71, JSON.stringify(cls));
await page.locator("#potionSearchClear").click();
await page.waitForTimeout(300);
cls = await potionClasses();
check("clear button resets search and restores the full 184-node tree", (await page.locator("#potionSearch").inputValue()) === "" && cls.match === 0 && cls.route === 0 && cls.dim === 0 && cls.visible === 184 && cls.hidden === 0 && cls.shownTreeEdges === 183 && cls.layout.w === 1040 && cls.layout.h === 2233 && cls.count === "184 craftable potions · 197 recipes" && !(await page.locator("#potionSearchClear").isVisible()), JSON.stringify(cls));

// ── 7. Category filters and newer potions ────────────────────────────────
const filterLabels = await page.locator(".filter-chip").allInnerTexts();
check("category filters show counts", filterLabels.map((label) => label.replace(/\s+/g, " ").trim()).join(" | ") === "All 184 | Bases 12 | Positive 96 | Negative 64 | Mixed 12", filterLabels.map((l) => l.replace(/\s+/g, " ").trim()).join(" | "));

await page.locator('.filter-chip[data-filter="negative"]').click();
await page.waitForTimeout(300);
cls = await potionClasses();
const negAllLit = await page.evaluate(() => [...document.querySelectorAll('.potion-node[data-cat="negative"]')].every((el) => el.classList.contains("is-match")));
check("Negative filter highlights all 64 negative potions", cls.count === "64 of 184 potions · Negative" && cls.match === 64 && negAllLit, JSON.stringify(cls));
check("Negative filter keeps 6 path ancestors lit, dims the other 114 and hides nothing", cls.route === 6 && cls.dim === 114 && cls.visible === 184 && cls.hidden === 0 && cls.routeEdges === 69 && cls.shownTreeEdges === 183, JSON.stringify(cls));
await page.locator('.potion-node[data-node="p:freezing:extended:drinkable"]').click();
await page.waitForTimeout(300);
const freezing = await text("#potionDetail");
check("Freezing (Extended) detail is complete", (await text(".detail-name")) === "Potion of Freezing (Extended)" && freezing.toUpperCase().includes("DURATION 1:30") && freezing.includes("Ice Ball") && (await page.locator(".brew-step").count()) === 3, freezing.slice(0, 220));
check("Freezing detail mentions Deep Freeze / 26.60 / leather armor", freezing.includes("Deep Freeze") && freezing.includes("26.60") && freezing.includes("Leather armor") && freezing.includes("1:30"));
check("Freezing can be brewed into splash, lingering and arrows", (await page.locator("#potionDetail .next-chip").count()) === 1 && (await text("#potionDetail .next-chip")).includes("Splash Potion of Freezing (Extended)"));
await page.locator('.potion-node[data-node="p:oozing:normal:drinkable"]').click();
await page.waitForTimeout(300);
check("Oozing detail shows its Slime Block recipe", (await text(".detail-name")) === "Potion of Oozing" && (await text("#potionDetail")).includes("Slime Block") && (await page.locator(".brew-step").count()) === 2);
await page.screenshot({ path: "tools/shots/tools-03-potions-negative.png" });

await page.locator('.filter-chip[data-filter="mixed"]').click();
await page.waitForTimeout(300);
cls = await potionClasses();
const mixedCards = await page.locator('.potion-node[data-family="turtle_master"]').count();
const mixedMatches = await page.locator('.potion-node[data-family="turtle_master"].is-match').count();
check("Mixed filter highlights only the 12 Turtle Master potions", cls.count === "12 of 184 potions · Mixed" && cls.match === 12 && mixedCards === 12 && mixedMatches === 12 && cls.route === 2 && cls.dim === 170 && cls.visible === 184 && cls.hidden === 0, JSON.stringify(cls));

await page.locator('.filter-chip[data-filter="base"]').click();
await page.waitForTimeout(300);
cls = await potionClasses();
const baseMatch = await page.locator('.potion-node[data-cat="base"].is-match').count();
check("Bases filter highlights the 12 base potions (greenhouse rows gone, tree stays)", cls.count === "12 of 184 potions · Bases" && cls.match === 12 && baseMatch === 12 && cls.route === 0 && cls.dim === 172 && cls.routeEdges === 11 && cls.visible === 184 && cls.hidden === 0, JSON.stringify(cls));
await page.locator('.potion-node[data-node="b:water:drinkable"]').click();
await page.waitForTimeout(300);
check("Water Bottle detail is the starting point", (await text(".detail-name")) === "Water Bottle" && (await text("#potionDetail")).includes("Start here") && (await page.locator(".brew-step").count()) === 0);
check("Water Bottle brews into five drinks", (await page.locator("#potionDetail .next-chip").count()) === 5, String(await page.locator("#potionDetail .next-chip").count()));

// Search + category combine: category limits the matches, search still hides
// everything outside the route and compacts the chart.
await page.locator('.filter-chip[data-filter="positive"]').click();
await page.locator("#potionSearch").fill("swift");
await page.waitForTimeout(300);
cls = await potionClasses();
check("search combines with the Positive filter (12 Swiftness potions) and hides 170 unrelated nodes", cls.count === "12 of 184 potions match" && cls.match === 12 && cls.route === 2 && cls.visible === 14 && cls.hidden === 170 && cls.dim === 0 && cls.routeEdges === 13 && cls.shownTreeEdges === 13 && cls.layout.w === 908 && cls.layout.h === 165 && cls.selected === "Potion of Swiftness", JSON.stringify(cls));
await page.locator("#potionSearchClear").click();
await page.waitForTimeout(200);
cls = await potionClasses();
check("clearing search keeps the Positive filter active and brings the full tree back", cls.count === "96 of 184 potions · Positive" && cls.match === 96 && cls.route === 2 && cls.dim === 86 && cls.visible === 184 && cls.hidden === 0 && cls.shownTreeEdges === 183 && cls.layout.w === 1040 && cls.layout.h === 2233 && cls.routeEdges === 97, JSON.stringify(cls));
await page.locator('.filter-chip[data-filter="all"]').click();
await page.waitForTimeout(300);
cls = await potionClasses();
check("All filter restores every potion undimmed", cls.match === 0 && cls.route === 0 && cls.dim === 0 && cls.visible === 184 && cls.hidden === 0 && cls.routeEdges === 0 && cls.shownTreeEdges === 183 && cls.count === "184 craftable potions · 197 recipes", JSON.stringify(cls));

// The user's scenario: searching "potion of swiftness" zooms the chart down to
// only Swiftness and the steps needed to brew it.
await page.locator("#potionSearch").fill("potion of swiftness");
await page.waitForTimeout(300);
cls = await potionClasses();
const swiftView = await page.evaluate(() => {
  const visible = [...document.querySelectorAll(".potion-node:not([hidden])")];
  const ids = visible.map((el) => el.dataset.node);
  const families = [...new Set(visible.map((el) => el.dataset.family))];
  const cats = [...new Set(visible.map((el) => el.dataset.cat))];
  const allSwiftness = ids.every((id) => id === "b:water:drinkable" || id === "b:awkward:drinkable" || id.startsWith("p:swiftness:"));
  const friendsHidden = ["p:slowness:normal:drinkable", "p:healing:normal:drinkable", "p:leaping:normal:drinkable", "p:night_vision:normal:drinkable", "p:fire_resistance:normal:drinkable"].every((id) => document.querySelector(`.potion-node[data-node="${id}"]`).hidden);
  return { ids, families, cats, allSwiftness, friendsHidden };
});
check("searching 'potion of swiftness' shows only Swiftness + Water/Awkward", cls.count === "9 of 184 potions match" && cls.visible === 14 && cls.hidden === 170 && swiftView.allSwiftness && swiftView.friendsHidden && swiftView.families.every((f) => ["swiftness", "water", "awkward"].includes(f)), JSON.stringify(swiftView.families));
check("'potion of swiftness' view is selected on Swiftness and compact (908×165)", cls.selected === "Potion of Swiftness" && cls.selectedId === "p:swiftness:normal:drinkable" && cls.layout.w === 908 && cls.layout.h === 165 && cls.layout.leaves === 3 && cls.chart.w === 908 && cls.chart.h === 165 && cls.shownTreeEdges === 13 && cls.shownAltEdges === 0, JSON.stringify(cls));
check("search view clears every unrelated tree edge and label", await page.evaluate(() => {
  const treeEdges = [...document.querySelectorAll("#chartEdges g.edge-group:not(.is-alt)")];
  const treeLabels = [...document.querySelectorAll("#chartLabels g.edge-label:not(.is-alt)")];
  return treeEdges.filter((g) => g.style.display !== "none").length === 13 && treeLabels.filter((g) => g.style.display !== "none").length === 13 && treeEdges.every((g) => g.style.display === "none" || g.classList.contains("is-route"));
}));
await page.screenshot({ path: "tools/shots/tools-09-potions-swiftness.png" });
await page.locator("#potionSearchClear").click();
await page.waitForTimeout(250);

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

// Chestplate texture integrity: the diamond layer 1 used to be missing 16
// pixels (rows 23–24, x 46–53) in the sleeve band, leaving see-through holes.
const armorAlpha = await page.evaluate(async () => {
  const load = async (name) => {
    const blob = await (await fetch(`assets/armor/${name}_layer_1.png`)).blob();
    const bitmap = await createImageBitmap(blob);
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const ctx = canvas.getContext("2d");
    ctx.drawImage(bitmap, 0, 0);
    return ctx.getImageData(0, 0, bitmap.width, bitmap.height).data;
  };
  const [diamond, iron, gold] = await Promise.all(["diamond", "iron", "gold"].map(load));
  const alpha = (data, x, y) => data[(y * 64 + x) * 4 + 3];
  let opaque = 0;
  let hole = 0;
  let mismatched = 0;
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 64; x++) {
      const a = alpha(diamond, x, y);
      if (a > 0) opaque++;
      if (a !== alpha(iron, x, y) || a !== alpha(gold, x, y)) mismatched++;
    }
  }
  for (let y = 23; y <= 24; y++) {
    for (let x = 46; x <= 53; x++) if (alpha(diamond, x, y) !== 255) hole++;
  }
  return { opaque, hole, mismatched };
});
check("diamond chestplate texture has no see-through sleeve holes", armorAlpha.hole === 0 && armorAlpha.mismatched === 0 && armorAlpha.opaque === 648, JSON.stringify(armorAlpha));

// ── 9. Deep link into a tool tab ─────────────────────────────────────────
const deep = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const deepProblems = [];
deep.on("pageerror", (e) => deepProblems.push(e.message));
deep.on("console", (m) => {
  if (m.type() === "error") deepProblems.push(m.text());
});
await deep.goto("http://127.0.0.1:4173/?debug=1#potions", { waitUntil: "networkidle" });
for (let attempt = 0; attempt < 4; attempt += 1) {
  try {
    await deep.waitForFunction(
      () => document.querySelectorAll(".potion-node").length === 184 && !document.getElementById("loader"),
      null,
      { timeout: 25000 },
    );
    await deep.waitForTimeout(400);
    // A local static server can drop one of the ~60 parallel texture requests;
    // retry when that produced console noise so we only assert on a clean load.
    if (!deepProblems.length) break;
  } catch (error) {
    if (attempt === 3) throw error;
  }
  if (attempt === 3) break;
  deepProblems.length = 0;
  await deep.reload({ waitUntil: "domcontentloaded" });
}
await deep.waitForTimeout(500);
const deepState = await deep.evaluate(() => {
  const tree = [...document.querySelectorAll("#chartEdges g.edge-group:not(.is-alt) path.edge")];
  const labels = [...document.querySelectorAll("#chartLabels g.edge-label:not(.is-alt) rect")];
  const positioned = [...document.querySelectorAll(".potion-node")].filter((el) => Number.isFinite(parseFloat(el.style.left)) && parseFloat(el.style.left) >= 8).length;
  return {
    tab: document.body.dataset.tab,
    mastersHidden: document.querySelector(".masters").hidden,
    chartVisible: !document.getElementById("potionChart").hidden,
    drawn: tree.filter((p) => (p.getAttribute("d") ?? "").startsWith("M")).length,
    labelsSized: labels.filter((r) => Number(r.getAttribute("width")) > 20).length,
    positioned,
    selected: document.querySelector(".detail-name")?.textContent,
    width: document.getElementById("potionChart").getBoundingClientRect().width,
  };
});
check("deep link #potions opens Potions directly with the tree drawn and measured", deepState.tab === "potions" && deepState.mastersHidden && deepState.chartVisible && deepState.drawn === 183 && deepState.labelsSized === 183 && deepState.positioned === 184 && deepState.selected === "Water Bottle" && deepState.width > 900, JSON.stringify(deepState));
await deep.screenshot({ path: "tools/shots/tools-05-deeplink.png" });
check("deep-link page has no errors", deepProblems.length === 0, deepProblems.join(" | "));
await deep.close();

const fails = results.filter((line) => line.startsWith("FAIL"));
console.log(results.join("\n"));
console.log(`\n${results.length - fails.length} / ${results.length} checks passed`);
if (problems.length) console.log("\nPROBLEMS:\n" + problems.join("\n"));
if (fails.length || problems.length) process.exitCode = 1;
await browser.close();
