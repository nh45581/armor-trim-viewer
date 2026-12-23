// Enchanting tab: searchable item picker, loadout presets, custom enchantment
// checklist, and a Bedrock Edition anvil-cost plan.

import { ENCHANTMENTS, ITEMS, ITEM_BY_ID, CURSES, presetsForItem } from "./enchant-data.js";
import { optimizeEnchantments, LEVEL_CAP, toRoman, enchantmentValue } from "./enchant.js";
import { toolArt } from "./enchant-art.js";
import { Combobox } from "./combobox.js";
import { el, clear } from "./dom.js";

const DEFAULT_ITEM = "netherite_boots";

function conflictsWith(item, id) {
  const target = ENCHANTMENTS[id];
  if (!target) return [];
  return item.enchants.filter((other) => {
    if (other === id) return false;
    return target.incompatible.has(other) || ENCHANTMENTS[other].incompatible.has(id);
  });
}

function sameSet(a, b) {
  if (a.length !== b.length) return false;
  const set = new Set(a);
  return b.every((value) => set.has(value));
}

function enchantChips(ids) {
  if (!ids.length) return el("span", { class: "chips" }, el("span", { class: "chip-empty", text: "Fresh item" }));
  return el(
    "span",
    { class: "chips" },
    ids.map((id) => {
      const e = ENCHANTMENTS[id];
      return el(
        "span",
        { class: "ench-chip", vars: { "--c": e.multBook >= 4 ? "#e6b566" : "#7fd9cc" } },
        `${e.name} ${toRoman(e.max)}`,
      );
    }),
  );
}

export function initEnchanting(root) {
  const $ = (selector) => root.querySelector(selector);
  const els = {
    showcase: $("#enchantShowcase"),
    showArt: $("#enchantShowArt"),
    showName: $("#enchantShowName"),
    showSub: $("#enchantShowSub"),
    itemHost: $("#enchantItemHost"),
    itemNote: $("#enchantItemNote"),
    presets: $("#enchantPresets"),
    clear: $("#enchantClear"),
    list: $("#enchantList"),
    count: $("#enchantCount"),
    total: $("#enchantTotal"),
    breakdown: $("#enchantBreakdown"),
    verdict: $("#enchantVerdict"),
    booksDetails: $("#enchantBooksDetails"),
    booksSummary: $("#enchantBooksSummary"),
    books: $("#enchantBooks"),
    planSub: $("#enchantPlanSub"),
    steps: $("#enchantSteps"),
  };

  let item = ITEM_BY_ID.get(DEFAULT_ITEM) ?? ITEMS[0];
  const state = {
    itemId: item.id,
    selected: [],
    presetId: null,
    presets: [],
    plan: null,
  };

  const rowToggles = new Map();
  const presetButtons = new Map();

  const itemOptions = ITEMS.map((entry) => ({
    value: entry.id,
    label: entry.name,
    swatch: entry.swatch,
    hint: entry.hint,
    aliases: [...entry.aliases, entry.hint],
  }));

  const itemCombobox = new Combobox(els.itemHost, {
    label: "Item to enchant",
    options: itemOptions,
    value: item.id,
    onChange: (value) => selectItem(value),
  });

  // ── Rendering ─────────────────────────────────────────────────────────

  function renderShowcase() {
    els.showcase.style.setProperty("--c", item.swatch);
    els.showArt.innerHTML = toolArt(item.kind);
    els.showName.textContent = item.name;
    els.showSub.textContent = `${item.hint} · ${item.enchants.length} enchantments`;
  }

  function buildEnchantList() {
    clear(els.list);
    rowToggles.clear();

    for (const id of item.enchants) {
      const e = ENCHANTMENTS[id];
      const conflicts = conflictsWith(item, id);
      const descId = `ench-desc-${id}`;
      const input = el("input", {
        type: "checkbox",
        class: "enchant-check",
        "aria-describedby": descId,
      });
      input.addEventListener("change", () => onRowChange(id, input.checked));

      const desc = el("span", { class: "enchant-desc", id: descId, title: e.description });
      if (conflicts.length) {
        const excludes = `Excludes ${conflicts.map((other) => ENCHANTMENTS[other].name).join(", ")}.`;
        desc.textContent = excludes;
        desc.title = `${e.description} ${excludes}`;
        desc.classList.add("is-excludes");
      } else {
        desc.textContent = e.description;
      }

      const nameLine = el(
        "span",
        { class: "enchant-line" },
        el("span", { class: "enchant-name", text: e.name }),
        el("span", { class: "enchant-level", text: toRoman(e.max) }),
        CURSES.has(id) ? el("span", { class: "enchant-tag", text: "Curse" }) : null,
      );

      const value = el(
        "span",
        {
          class: "enchant-value",
          title: `${e.max} level${e.max === 1 ? "" : "s"} × book multiplier ${e.multBook} = ${enchantmentValue(id)} levels of value`,
        },
        `+${enchantmentValue(id)}`,
      );

      const row = el(
        "label",
        { class: "enchant-row", dataset: { id } },
        input,
        el("span", { class: "enchant-box", "aria-hidden": "true" }),
        el("span", { class: "enchant-main" }, nameLine, desc),
        value,
      );

      els.list.append(row);
      rowToggles.set(id, { input, row });
    }
  }

  function buildPresets() {
    clear(els.presets);
    presetButtons.clear();

    for (const preset of state.presets) {
      const button = el(
        "button",
        {
          class: "preset-btn",
          type: "button",
          "aria-pressed": String(state.presetId === preset.id),
          title: preset.note ?? `${Object.keys(preset.levels).length} enchantments`,
          onclick: () => applyPreset(preset.id),
        },
        preset.id === "maxed" ? el("span", { class: "preset-star", text: "★" }) : null,
        preset.label,
      );
      els.presets.append(button);
      presetButtons.set(preset.id, button);
    }
  }

  function syncPresetButtons() {
    for (const [id, button] of presetButtons) {
      button.setAttribute("aria-pressed", String(state.presetId === id));
    }
    els.clear.disabled = state.selected.length === 0;
  }

  function syncRows() {
    for (const [id, { input, row }] of rowToggles) {
      const on = state.selected.includes(id);
      input.checked = on;
      row.classList.toggle("is-on", on);
    }
    els.count.textContent = `${state.selected.length} / ${item.enchants.length} selected`;
  }

  function renderSummary() {
    const plan = state.plan;
    const hasSelection = state.selected.length > 0;
    els.total.classList.remove("is-empty");

    if (!plan.ok) {
      els.total.textContent = "—";
      els.total.dataset.value = "";
      els.breakdown.textContent = plan.error;
      els.verdict.className = "verdict is-bad";
      els.verdict.textContent = "Cannot combine these enchantments on Bedrock.";
      els.booksDetails.hidden = true;
      els.planSub.textContent = "";
      return;
    }

    if (!hasSelection) {
      els.total.textContent = "0";
      els.total.dataset.value = "0";
      els.total.classList.add("is-empty");
      els.breakdown.textContent = "Pick enchantments or a preset to build an anvil order.";
      els.verdict.className = "verdict is-neutral";
      els.verdict.textContent = "Nothing to apply yet.";
      els.booksDetails.hidden = true;
      els.planSub.textContent = "";
      return;
    }

    els.total.textContent = String(plan.total);
    els.total.dataset.value = String(plan.total);

    const steps = plan.steps.length;
    const bookCount = plan.books.length;
    els.breakdown.textContent = `Enchantment value ${plan.enchantCost} + prior-work penalties ${plan.priorCost} · ${steps} operation${steps === 1 ? "" : "s"}`;
    els.planSub.textContent = `${steps} operation${steps === 1 ? "" : "s"} · ${bookCount} enchanted book${bookCount === 1 ? "" : "s"}`;

    if (!plan.feasible) {
      els.verdict.className = "verdict is-bad";
      els.verdict.textContent = "No order keeps every operation at 39 levels or less in Survival.";
      els.booksDetails.hidden = true;
      return;
    }

    const highest = Math.max(...plan.steps.map((step) => step.total));
    const headroom = LEVEL_CAP - highest;
    els.verdict.className = "verdict is-good";
    clear(els.verdict);
    els.verdict.append(
      el("span", { class: "verdict-check", "aria-hidden": "true", text: "✓" }),
      el(
        "span",
        {},
        el("strong", { text: "Survival-safe order. " }),
        `Highest single operation is ${highest} levels (${headroom} below the 39-level cap).`,
      ),
    );

    els.booksDetails.hidden = false;
    els.booksSummary.textContent = `${bookCount} maxed enchanted book${bookCount === 1 ? "" : "s"} · ${plan.enchantCost} levels of value`;
    clear(els.books);
    for (const book of plan.books) {
      els.books.append(
        el(
          "span",
          { class: "book-chip", vars: { "--c": ENCHANTMENTS[book.enchantment].multBook >= 4 ? "#e6b566" : "#7fd9cc" } },
          `${book.name} ${toRoman(book.level)}`,
          el("b", { text: ` +${book.value}` }),
        ),
      );
    }
  }

  function slot(role, name, enchants, variant) {
    return el(
      "div",
      { class: `slot ${variant}` },
      el("span", { class: "slot-role", text: role }),
      el("span", { class: "slot-name", text: name }),
      enchantChips(enchants),
    );
  }

  function renderPlan() {
    const plan = state.plan;
    clear(els.steps);
    els.steps.dataset.state = "";

    if (!plan.ok) {
      els.steps.dataset.state = "error";
      els.steps.append(el("li", { class: "steps-empty is-bad" }, plan.error));
      return;
    }
    if (!state.selected.length) {
      els.steps.dataset.state = "empty";
      els.steps.append(
        el(
          "li",
          { class: "steps-empty" },
          el("strong", { text: "No enchantments selected." }),
          " Tick a few enchantments on the left — for example Sharpness, Looting and Mending — or start from a preset to see the cheapest anvil order.",
        ),
      );
      return;
    }
    if (!plan.feasible) {
      els.steps.dataset.state = "error";
      els.steps.append(el("li", { class: "steps-empty is-bad" }, plan.error));
      return;
    }

    els.steps.dataset.state = "ready";

    for (const step of plan.steps) {
      const isApply = step.type === "apply";
      const targetName = isApply ? item.name : "Book";
      const resultBase = isApply ? item.name : "Book";
      const resultList = step.resultEnchants.map((id) => `${ENCHANTMENTS[id].name} ${toRoman(ENCHANTMENTS[id].max)}`).join(" + ");

      const card = el(
        "li",
        {
          class: `step-card ${isApply ? "is-apply" : "is-book"}`,
          dataset: {
            step: String(step.index),
            type: step.type,
            total: String(step.total),
            enchantCost: String(step.enchantCost),
            priorCost: String(step.priorCost),
            resultPrior: String(step.resultPrior),
          },
        },
        el(
          "div",
          { class: "step-top" },
          el("span", { class: "step-no", text: String(step.index) }),
          el(
            "span",
            { class: "step-titles" },
            el("span", { class: "step-kind", text: isApply ? "Apply book to item" : "Combine books" }),
            el(
              "span",
              { class: "step-result", text: `→ ${resultBase}: ${resultList}` },
            ),
          ),
          el(
            "span",
            { class: "step-cost", title: `Prior work ${step.targetPrior} + ${step.sacrificePrior} · enchantment value ${step.enchantCost}` },
            el("strong", { text: String(step.total) }),
            " levels",
          ),
        ),
        el(
          "div",
          { class: "step-slots" },
          slot("Target", targetName, step.target.enchants, "is-target"),
          el("span", { class: "slot-op", "aria-hidden": "true", text: "+" }),
          slot("Sacrifice", "Book", step.sacrifice.enchants, "is-sacrifice"),
        ),
        el(
          "div",
          { class: "step-math" },
          el("span", {}, `Prior work ${step.targetPrior} + ${step.sacrificePrior}`),
          el("span", { class: "dot", "aria-hidden": "true", text: "·" }),
          el("span", {}, `Enchantment value ${step.enchantCost}`),
          el("span", { class: "dot", "aria-hidden": "true", text: "·" }),
          el("span", { class: "step-math-total" }, `= ${step.total} levels`),
        ),
      );
      els.steps.append(card);
    }

    // Final result card.
    const finalEnchants = item.enchants.filter((id) => state.selected.includes(id));
    els.steps.append(
      el(
        "li",
        { class: "step-final" },
        el(
          "div",
          { class: "final-icon", vars: { "--c": item.swatch }, "aria-hidden": "true" },
          el("span", { class: "tool-art", html: toolArt(item.kind) }),
        ),
        el(
          "div",
          { class: "final-text" },
          el("strong", { text: `${item.name} · ${finalEnchants.length} enchantment${finalEnchants.length === 1 ? "" : "s"}` }),
          el("span", { text: `All enchantments applied · final prior-work penalty ${plan.finalPrior}` }),
        ),
        el("span", { class: "final-cost", text: `${plan.total} levels total` }),
      ),
    );
  }

  function update() {
    state.plan = optimizeEnchantments(state.selected, { itemName: item.name });
    syncRows();
    syncPresetButtons();
    renderSummary();
    renderPlan();
  }

  // ── Actions ───────────────────────────────────────────────────────────

  function matchingPreset() {
    return state.presets.find((preset) => sameSet(Object.keys(preset.levels), state.selected))?.id ?? "custom";
  }

  function selectItem(itemId) {
    const next = ITEM_BY_ID.get(itemId);
    if (!next) return false;
    item = next;
    state.itemId = next.id;
    state.presets = presetsForItem(item);
    els.itemNote.hidden = !item.note;
    els.itemNote.textContent = item.note || "";
    renderShowcase();

    const initial = state.presets[0];
    state.selected = item.enchants.filter((id) => Object.hasOwn(initial.levels, id));
    state.presetId = initial.id;

    buildEnchantList();
    buildPresets();
    update();
    return true;
  }

  function applyPreset(presetId) {
    const preset = state.presets.find((entry) => entry.id === presetId);
    if (!preset) return false;
    state.selected = item.enchants.filter((id) => Object.hasOwn(preset.levels, id));
    state.presetId = preset.id;
    update();
    return true;
  }

  function setEnchantments(ids) {
    const wanted = new Set(Array.isArray(ids) ? ids : []);
    state.selected = item.enchants.filter((id) => wanted.has(id));
    state.presetId = matchingPreset();
    update();
    return true;
  }

  function onRowChange(id, checked) {
    if (!item.enchants.includes(id)) return;
    if (checked) {
      const conflicts = new Set(conflictsWith(item, id));
      state.selected = state.selected.filter((other) => !conflicts.has(other));
      if (!state.selected.includes(id)) state.selected.push(id);
    } else {
      state.selected = state.selected.filter((other) => other !== id);
    }
    state.selected = item.enchants.filter((entry) => state.selected.includes(entry));
    state.presetId = matchingPreset();
    update();
  }

  function toggleEnchant(id) {
    if (!item.enchants.includes(id)) return false;
    onRowChange(id, !state.selected.includes(id));
    return true;
  }

  function clearAll() {
    setEnchantments([]);
  }

  els.clear.addEventListener("click", clearAll);

  // Initial render.
  selectItem(item.id);

  return {
    state,
    items: ITEMS,
    enchantments: ENCHANTMENTS,
    itemCombobox,
    selectItem(itemId) {
      if (!ITEM_BY_ID.has(itemId)) return false;
      itemCombobox.setValue(itemId, true);
      return selectItem(itemId);
    },
    applyPreset,
    setEnchantments,
    toggleEnchant,
    clearAll,
    optimize(enchantIds, itemName) {
      return optimizeEnchantments(enchantIds, { itemName });
    },
    getItem: () => item,
    getPlan: () => state.plan,
  };
}
