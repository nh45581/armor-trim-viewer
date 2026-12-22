// Bedrock Edition anvil planner.
//
// Given a fresh item and a set of enchantments (each on its own enchanted book,
// at its max level), find the cheapest sequence of anvil operations. On Bedrock
// an operation costs:
//
//   priorWork(target) + priorWork(sacrifice)
//     + sum over sacrifice enchantments of (final - initial) * bookMultiplier
//
// Because the books hold disjoint enchantments, every sacrifice's value is paid
// in full, and an item's prior-work penalty depends only on the height of the
// operation tree above it (0, 1, 3, 7, 15, 31, ... = 2^h - 1). Survival and
// Adventure also refuse any single operation costing more than 39 levels.
//
// We solve it exactly in two dynamic programs:
//   1. bestBook[mask][h] — cheapest way to combine books in `mask` into one book
//      with prior-work h.
//   2. dp[mask][h]       — cheapest way to apply a partition of `mask` to the
//      fresh item, ending with item prior-work h.
// Both respect the 39-level cap per operation.

import { ENCHANTMENTS, isCompatibleSelection } from "./enchant-data.js";

export const LEVEL_CAP = 39;
export const MAX_BOOKS = 12;

export const priorWorkForHeight = (height) => 2 ** height - 1;

/** Total XP-level value of a single maxed enchantment from a book. */
export function enchantmentValue(id) {
  const enchantment = ENCHANTMENTS[id];
  if (!enchantment) throw new Error(`Unknown enchantment: ${id}`);
  return enchantment.max * enchantment.multBook;
}

function popcount(mask) {
  let count = 0;
  for (let bits = mask; bits; bits &= bits - 1) count += 1;
  return count;
}

function lowestBit(mask) {
  return mask & -mask;
}

const EMPTY_PLAN = {
  ok: true,
  feasible: true,
  total: 0,
  priorCost: 0,
  enchantCost: 0,
  steps: [],
  books: [],
  warnings: [],
};

/**
 * Optimise an enchanting order.
 * @param {string[]} enchantIds desired enchantment ids (max level each)
 * @param {{ itemName?: string, cap?: number }} [options]
 */
export function optimizeEnchantments(enchantIds, { itemName = "Item", cap = LEVEL_CAP } = {}) {
  const unique = [...new Set(enchantIds)].filter((id) => ENCHANTMENTS[id]);

  if (!isCompatibleSelection(unique)) {
    const conflict = findConflict(unique);
    return {
      ok: false,
      feasible: false,
      error: conflict
        ? `${ENCHANTMENTS[conflict[0]].name} and ${ENCHANTMENTS[conflict[1]].name} cannot be combined on Bedrock.`
        : "Those enchantments cannot be combined on Bedrock.",
      total: 0,
      steps: [],
    };
  }

  const n = unique.length;
  if (n === 0) return { ...EMPTY_PLAN };
  if (n > MAX_BOOKS) {
    return { ok: false, feasible: false, error: `Too many enchantments to plan (${n}).`, total: 0, steps: [] };
  }

  const full = (1 << n) - 1;
  const values = unique.map(enchantmentValue);
  const subsetValue = new Int32Array(1 << n);
  for (let mask = 1; mask <= full; mask += 1) {
    const bit = mask & -mask;
    subsetValue[mask] = subsetValue[mask ^ bit] + values[Math.log2(bit)];
  }

  // ── 1. Cheapest book-combination trees ────────────────────────────────
  // best[mask] = Map<height, { cost, split }>
  const best = Array.from({ length: 1 << n }, () => new Map());
  for (let i = 0; i < n; i += 1) best[1 << i].set(0, { cost: 0, split: null });

  for (let size = 2; size <= n; size += 1) {
    for (let mask = 1; mask <= full; mask += 1) {
      if (popcount(mask) !== size) continue;
      const anchor = lowestBit(mask);
      for (let a = (mask - 1) & mask; a > 0; a = (a - 1) & mask) {
        if (!(a & anchor)) continue; // each unordered split once
        const b = mask ^ a;
        if (!b) continue;
        const mapA = best[a];
        const mapB = best[b];
        if (!mapA.size || !mapB.size) continue;
        const mergeCost = Math.min(subsetValue[a], subsetValue[b]);
        for (const [ha, entryA] of mapA) {
          for (const [hb, entryB] of mapB) {
            const stepCost = priorWorkForHeight(ha) + priorWorkForHeight(hb) + mergeCost;
            if (stepCost > cap) continue;
            const h = 1 + Math.max(ha, hb);
            const cost = entryA.cost + entryB.cost + stepCost;
            const existing = best[mask].get(h);
            if (!existing || cost < existing.cost) {
              best[mask].set(h, {
                cost,
                split: { a, b, ha, hb, targetIsA: subsetValue[a] >= subsetValue[b], stepCost },
              });
            }
          }
        }
      }
    }
  }

  // ── 2. Apply book trees to the fresh item ─────────────────────────────
  // dp[mask] = Map<itemHeight, { cost, choice }>
  const dp = Array.from({ length: 1 << n }, () => new Map());
  dp[0].set(0, { cost: 0, choice: null });

  for (let mask = 0; mask <= full; mask += 1) {
    if (!dp[mask].size) continue;
    const remaining = full ^ mask;
    for (let t = remaining; t > 0; t = (t - 1) & remaining) {
      const bookPlan = best[t];
      if (!bookPlan.size) continue;
      for (const [itemH, state] of dp[mask]) {
        for (const [bookH, bookEntry] of bookPlan) {
          const enchantCost = subsetValue[t];
          const priorCost = priorWorkForHeight(itemH) + priorWorkForHeight(bookH);
          const stepCost = priorCost + enchantCost;
          if (stepCost > cap) continue;
          const newH = 1 + Math.max(itemH, bookH);
          const newCost = state.cost + bookEntry.cost + stepCost;
          const next = mask | t;
          const existing = dp[next].get(newH);
          if (!existing || newCost < existing.cost) {
            dp[next].set(newH, {
              cost: newCost,
              choice: { prevMask: mask, prevH: itemH, t, bookH, stepCost, priorCost, enchantCost },
            });
          }
        }
      }
    }
  }

  let bestH = -1;
  let bestCost = Infinity;
  for (const [h, state] of dp[full]) {
    if (state.cost < bestCost) {
      bestCost = state.cost;
      bestH = h;
    }
  }

  const reconstructBook = (mask, h, steps) => {
    const entry = best[mask]?.get(h);
    if (!entry) throw new Error("Book reconstruction failed");
    if (!entry.split) {
      return {
        mask,
        height: h,
        prior: priorWorkForHeight(h),
        value: subsetValue[mask],
        enchants: [unique[Math.log2(mask)]],
      };
    }
    const { a, b, ha, hb, targetIsA } = entry.split;
    const left = reconstructBook(a, ha, steps);
    const right = reconstructBook(b, hb, steps);
    const target = targetIsA ? left : right;
    const sacrifice = targetIsA ? right : left;
    const targetPrior = priorWorkForHeight(ha);
    const sacrificePrior = priorWorkForHeight(hb);
    const enchantCost = subsetValue[sacrifice.mask];
    const priorCost = targetPrior + sacrificePrior;
    steps.push({
      type: "book",
      target: { kind: "book", enchants: [...target.enchants], prior: targetPrior, value: target.value },
      sacrifice: { kind: "book", enchants: [...sacrifice.enchants], prior: sacrificePrior, value: sacrifice.value },
      targetPrior,
      sacrificePrior,
      enchantCost,
      priorCost,
      total: priorCost + enchantCost,
      resultPrior: priorWorkForHeight(h),
      resultEnchants: [...unique.filter((_, i) => mask & (1 << i))],
    });
    return {
      mask,
      height: h,
      prior: priorWorkForHeight(h),
      value: subsetValue[mask],
      enchants: [...target.enchants, ...sacrifice.enchants],
    };
  };

  if (bestH < 0) {
    return {
      ok: true,
      feasible: false,
      total: null,
      priorCost: null,
      enchantCost: null,
      steps: [],
      error: "No order keeps every anvil operation at 39 levels or less in Survival.",
    };
  }

  const steps = [];
  const choices = [];
  for (let mask = full, h = bestH; mask !== 0; ) {
    const state = dp[mask].get(h);
    choices.push({ mask, h, ...state.choice });
    mask = state.choice.prevMask;
    h = state.choice.prevH;
  }
  choices.reverse();

  let priorCost = 0;
  let enchantCost = 0;

  for (const choice of choices) {
    const { t, bookH, stepCost, priorCost: stepPrior, enchantCost: stepEnchant } = choice;
    const book = reconstructBook(t, bookH, steps);
    const bookEnchants = [...unique.filter((_, i) => t & (1 << i))];
    const itemPrior = choice.prevH === 0 && choice.prevMask === 0 ? 0 : priorWorkForHeight(choice.prevH);
    steps.push({
      type: "apply",
      target: { kind: "item", enchants: [...unique.filter((_, i) => choice.prevMask & (1 << i))], prior: itemPrior, value: 0 },
      sacrifice: { kind: "book", enchants: bookEnchants, prior: book.prior, value: book.value },
      targetPrior: itemPrior,
      sacrificePrior: book.prior,
      enchantCost: stepEnchant,
      priorCost: stepPrior,
      total: stepCost,
      resultPrior: priorWorkForHeight(choice.h),
      resultEnchants: [...unique.filter((_, i) => choice.mask & (1 << i))],
    });
  }

  // Totals include both book-building steps and item-application steps.
  priorCost = steps.reduce((sum, step) => sum + step.priorCost, 0);
  enchantCost = steps.reduce((sum, step) => sum + step.enchantCost, 0);

  const result = {
    ok: true,
    feasible: true,
    itemName,
    cap,
    enchantments: unique,
    total: bestCost,
    priorCost,
    enchantCost,
    finalPrior: priorWorkForHeight(bestH),
    steps: steps.map((step, index) => ({ ...step, index: index + 1 })),
    books: unique.map((id, i) => ({
      enchantment: id,
      name: ENCHANTMENTS[id].name,
      level: ENCHANTMENTS[id].max,
      value: values[i],
    })),
    warnings: [],
  };

  // Double-check the plan by replaying it.
  const replay = replayPlan(unique, steps, cap);
  if (!replay.ok || replay.total !== bestCost) {
    result.warnings.push("Internal check failed to replay the plan.");
  }
  return result;
}

function findConflict(ids) {
  for (let i = 0; i < ids.length; i += 1) {
    for (let j = i + 1; j < ids.length; j += 1) {
      const a = ENCHANTMENTS[ids[i]];
      const b = ENCHANTMENTS[ids[j]];
      if (a?.incompatible.has(ids[j]) || b?.incompatible.has(ids[i])) return [ids[i], ids[j]];
    }
  }
  return null;
}

/**
 * Replays a plan to verify every step under real Bedrock rules (for tests and
 * for the internal self-check). Independent of the DP.
 */
export function replayPlan(enchantIds, steps, cap = LEVEL_CAP) {
  const item = { prior: 0, levels: new Map() };
  const books = new Map(
    enchantIds.map((id) => [id, { prior: 0, levels: new Map([[id, ENCHANTMENTS[id].max]]), used: false }]),
  );
  const takeBook = (enchants) => {
    for (const book of books.values()) {
      if (book.used) continue;
      if (book.levels.size === enchants.length && enchants.every((id) => book.levels.has(id))) {
        book.used = true;
        return book;
      }
    }
    const index = pendingBooks.findIndex(
      (book) => book.levels.size === enchants.length && enchants.every((id) => book.levels.has(id)),
    );
    return index >= 0 ? pendingBooks.splice(index, 1)[0] : null;
  };
  const pendingBooks = [];
  let total = 0;

  for (const step of steps) {
    const sacrifice = takeBook(step.sacrifice.enchants);
    if (!sacrifice) return { ok: false, total, error: `Missing sacrifice book at step ${step.index}` };
    if (step.type === "book") {
      const target = takeBook(step.target.enchants);
      if (!target) return { ok: false, total, error: `Missing target book at step ${step.index}` };
      // Bedrock cost: prior target + prior sacrifice + (final - initial) * book mult.
      let enchantCost = 0;
      for (const [id, level] of sacrifice.levels) {
        const before = target.levels.get(id) ?? 0;
        const finalLevel = Math.max(level, before);
        enchantCost += (finalLevel - before) * ENCHANTMENTS[id].multBook;
        if (finalLevel !== before) target.levels.set(id, finalLevel);
      }
      const cost = target.prior + sacrifice.prior + enchantCost;
      if (cost > cap) return { ok: false, total, error: `Step ${step.index} costs ${cost} > ${cap}` };
      total += cost;
      target.prior = 2 * Math.max(target.prior, sacrifice.prior) + 1;
      pendingBooks.push(target);
      if (step.total !== cost) return { ok: false, total, error: `Step ${step.index} cost mismatch ${step.total} != ${cost}` };
    } else {
      // Apply book to item.
      let enchantCost = 0;
      for (const [id, level] of sacrifice.levels) {
        const before = item.levels.get(id) ?? 0;
        const finalLevel = Math.max(level, before);
        enchantCost += (finalLevel - before) * ENCHANTMENTS[id].multBook;
        if (finalLevel !== before) item.levels.set(id, finalLevel);
      }
      const cost = item.prior + sacrifice.prior + enchantCost;
      if (cost > cap) return { ok: false, total, error: `Step ${step.index} costs ${cost} > ${cap}` };
      total += cost;
      item.prior = 2 * Math.max(item.prior, sacrifice.prior) + 1;
      if (step.total !== cost) return { ok: false, total, error: `Step ${step.index} cost mismatch ${step.total} != ${cost}` };
    }
  }

  const applied = [...item.levels.keys()].sort().join(",");
  const wanted = [...enchantIds].sort().join(",");
  if (applied !== wanted) return { ok: false, total, error: `Plan produced [${applied}], wanted [${wanted}]` };
  return { ok: true, total, finalPrior: item.prior };
}

export function formatLevels(enchants) {
  return enchants
    .map((id) => `${ENCHANTMENTS[id].name} ${toRoman(ENCHANTMENTS[id].max)}`)
    .join(" + ");
}

export function toRoman(number) {
  const table = [
    [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"],
  ];
  let value = number;
  let out = "";
  for (const [amount, symbol] of table) {
    while (value >= amount) {
      out += symbol;
      value -= amount;
    }
  }
  return out;
}
