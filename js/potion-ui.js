// Potions tab: an interactive, searchable brewing flowchart (a true
// left-to-right tree from the Water Bottle) plus a recipe detail panel.

import {
  ALT_EDGES,
  CATEGORIES,
  DELIVERIES,
  EDGES,
  INCOMING,
  NODE_BY_ID,
  NODES,
  OUTGOING,
  ROOT_ID,
  TOTAL_POTIONS,
  TREE_CHILDREN,
  TREE_DEPTH,
  TREE_EDGES,
  TREE_PARENT_EDGE,
  filterByCategory,
  normalizeQuery,
  primaryPath,
  routeClosure,
  searchNodes,
  upgradableClosure,
} from "./potion-data.js";
import { el, clear } from "./dom.js";

const CATEGORY_ORDER = ["all", "base", "positive", "negative", "mixed"];
const CATEGORY_LABELS = { all: "All", base: "Bases", positive: "Positive", negative: "Negative", mixed: "Mixed" };
const DEFAULT_SELECTION = ROOT_ID;
const SVG_NS = "http://www.w3.org/2000/svg";

// Flowchart geometry (must match the .potion-node size in styles.css). The
// 8-column tree is 1040px wide so it fits a 1440px desktop without sideways
// scrolling; narrower viewports scroll the chart horizontally.
const NODE_W = 100;
const NODE_H = 40;
const COL_GAP = 32;
const SLOT = 47;
const PAD_X = 8;
const PAD_Y = 12;

// Short ingredient names on connector badges; the full name stays in tooltips
// and in the detail panel. (At 7.5px these all fit inside a 32px gap without
// covering the card titles.)
const INGREDIENT_LABELS = {
  "Fermented Spider Eye": "Fermented Eye",
  "Glistering Melon Slice": "Glistering Melon",
  "Redstone Dust": "Redstone",
  "Glowstone Dust": "Glowstone",
  "Phantom Membrane": "Phantom Memb.",
};

const BOTTLE_SVG = `
  <svg viewBox="0 0 48 60" aria-hidden="true">
    <defs>
      <clipPath id="detailFlaskClip">
        <path d="M19 11h10l6 9c3 5 5 8 5 13v10c0 6-4 10-10 10H18c-6 0-10-4-10-10V33c0-5 2-8 5-13z"/>
      </clipPath>
    </defs>
    <rect class="bottle-liquid" x="0" y="28" width="48" height="40" clip-path="url(#detailFlaskClip)"/>
    <path class="bottle-glass" d="M19 11h10l6 9c3 5 5 8 5 13v10c0 6-4 10-10 10H18c-6 0-10-4-10-10V33c0-5 2-8 5-13z"/>
    <path class="bottle-shine" d="M13 36c0-3 1.5-5.5 4-8"/>
    <rect class="bottle-cork" x="20" y="5" width="8" height="7" rx="1.6"/>
    <path class="bottle-lip" d="M18.5 11h11"/>
  </svg>`;

function formatTitle(node) {
  return `${node.fullName} — ${node.sub}`;
}

/** Concise card label; the full name lives in the title / aria-label. */
function shortLabel(node) {
  if (node.kind === "base") return node.fullName;
  const base = node.variantShort ?? node.title;
  if (node.delivery === "drinkable") return base;
  if (node.delivery === "splash") return `Splash ${base}`;
  if (node.delivery === "lingering") return `Lingering ${base}`;
  return `Arrow of ${base}`;
}

function ingredientLabel(edge) {
  return INGREDIENT_LABELS[edge.ingredient] ?? edge.ingredient;
}

function svgEl(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}

/**
 * Tidy top-aligned tree layout: leaves take one vertical slot each, and every
 * parent lines up with its first child so the main route stays on one row.
 */
export function computeTreeLayout(visible = null) {
  const positions = new Map();
  const order = [];
  if (visible && !visible.has(ROOT_ID)) {
    return {
      positions,
      order,
      leaves: 0,
      maxDepth: 0,
      width: PAD_X * 2 + NODE_W,
      height: PAD_Y * 2 + SLOT,
    };
  }
  let slot = 0;
  let maxDepth = 0;

  const visit = (id, depth) => {
    const allKids = TREE_CHILDREN.get(id) ?? [];
    const kids = visible ? allKids.filter((kid) => visible.has(kid)) : allKids;
    let cy;
    if (kids.length === 0) {
      cy = PAD_Y + SLOT / 2 + slot * SLOT;
      slot += 1;
    } else {
      for (const kid of kids) visit(kid, depth + 1);
      cy = positions.get(kids[0]).cy;
    }
    positions.set(id, { id, x: PAD_X + depth * (NODE_W + COL_GAP), cy, depth });
    order.push(id);
    if (depth > maxDepth) maxDepth = depth;
  };
  visit(ROOT_ID, 0);

  return {
    positions,
    order,
    leaves: slot,
    maxDepth,
    width: PAD_X * 2 + (maxDepth + 1) * NODE_W + maxDepth * COL_GAP,
    height: PAD_Y * 2 + slot * SLOT,
  };
}

export function initPotions(root) {
  const $ = (selector) => root.querySelector(selector);
  const els = {
    scroll: $("#potionScroll"),
    chart: $("#potionChart"),
    edges: $("#chartEdges"),
    labels: $("#chartLabels"),
    empty: $("#potionEmpty"),
    search: $("#potionSearch"),
    clear: $("#potionSearchClear"),
    filters: $("#potionFilters"),
    count: $("#potionCount"),
    detail: $("#potionDetail"),
  };

  const state = {
    query: "",
    category: "all",
    selected: null,
    hover: null,
    matches: new Set(), // search ∩ category
    active: new Set(), // alias of matches
    lit: new Set(), // matches + upgradable descendants
    route: new Set(), // lit + primary-path ancestors
    routeEdgeKeys: new Set(),
    pathKeys: new Set(),
    filtering: false,
    searching: false,
    visible: null, // Set of node ids when a search confines the chart, else null
  };

  const baseLayout = computeTreeLayout();
  let layout = baseLayout;
  const buttonById = new Map();
  const filterButtons = new Map();
  // key -> { group, path, label, labelRect, labelText, from, to, isTree, edge }
  const edgeViews = new Map();

  // ── Build chart DOM ──────────────────────────────────────────────────

  function buildTree() {
    els.chart.style.width = `${layout.width}px`;
    els.chart.style.height = `${layout.height}px`;
    for (const svg of [els.edges, els.labels]) {
      svg.setAttribute("viewBox", `0 0 ${layout.width} ${layout.height}`);
      svg.setAttribute("width", String(layout.width));
      svg.setAttribute("height", String(layout.height));
    }

    for (const node of NODES) {
      const pos = layout.positions.get(node.id);
      const button = el(
        "button",
        {
          class: "potion-node",
          type: "button",
          dataset: {
            node: node.id,
            cat: node.category,
            delivery: node.delivery,
            family: node.family ?? node.baseId,
            depth: String(pos.depth),
          },
          vars: { "--c": node.color },
          style: { left: `${pos.x}px`, top: `${pos.cy - NODE_H / 2}px` },
          title: formatTitle(node),
          "aria-pressed": "false",
          "aria-label": `${node.fullName}, ${node.sub}`,
        },
        el("span", { class: "node-dot", "aria-hidden": "true" }),
        el(
          "span",
          { class: "node-text" },
          el("span", { class: "node-title", text: shortLabel(node) }),
          el("span", { class: "node-sub", text: node.sub }),
        ),
      );
      button.addEventListener("click", () => select(node.id));
      button.addEventListener("pointerenter", () => setHover(node.id));
      button.addEventListener("pointerleave", () => setHover(null));
      button.addEventListener("focus", () => setHover(node.id));
      button.addEventListener("blur", () => setHover(null));
      els.chart.append(button);
      buttonById.set(node.id, button);
    }
  }

  /**
   * Apply the full tree layout, or a compact layout containing only `visible`
   * nodes (used while searching so unrelated potions disappear completely).
   */
  function applyLayout(visible) {
    layout = visible ? computeTreeLayout(visible) : baseLayout;
    els.chart.style.width = `${layout.width}px`;
    els.chart.style.height = `${layout.height}px`;
    for (const svg of [els.edges, els.labels]) {
      svg.setAttribute("viewBox", `0 0 ${layout.width} ${layout.height}`);
      svg.setAttribute("width", String(layout.width));
      svg.setAttribute("height", String(layout.height));
    }
    for (const [id, button] of buttonById) {
      const pos = layout.positions.get(id);
      if (!pos) {
        button.hidden = true;
        continue;
      }
      button.hidden = false;
      button.dataset.depth = String(pos.depth);
      button.style.left = `${pos.x}px`;
      button.style.top = `${pos.cy - NODE_H / 2}px`;
    }
  }

  function buildEdges() {
    clear(els.edges);
    clear(els.labels);
    edgeViews.clear();

    const ordered = [
      ...TREE_EDGES.map((edge) => ({ edge, isTree: true })),
      ...ALT_EDGES.map((edge) => ({ edge, isTree: false })),
    ];

    for (const { edge, isTree } of ordered) {
      const key = `${edge.from}->${edge.to}`;
      const kindClass = `edge-${edge.kind}`;

      const group = svgEl("g", {
        class: `edge-group ${kindClass}${isTree ? "" : " is-alt"}`,
        "data-key": key,
        "data-from": edge.from,
        "data-to": edge.to,
        "data-kind": edge.kind,
      });
      const path = svgEl("path", {
        class: `edge ${kindClass}`,
        "data-key": key,
        "data-from": edge.from,
        "data-to": edge.to,
        "data-kind": edge.kind,
      });
      group.append(path);
      if (!isTree) group.style.display = "none";
      els.edges.append(group);

      const labelGroup = svgEl("g", {
        class: `edge-label kind-${edge.kind}${isTree ? "" : " is-alt"}`,
        "data-key": key,
      });
      if (isTree) {
        const title = svgEl("title");
        title.textContent = `${NODE_BY_ID.get(edge.from).fullName} + ${edge.ingredient} → ${NODE_BY_ID.get(edge.to).fullName}`;
        labelGroup.append(title);
      }
      const rect = svgEl("rect", { height: "13", rx: "4", ry: "4" });
      const text = svgEl("text", { "text-anchor": "middle", "dominant-baseline": "central" });
      text.textContent = ingredientLabel(edge);
      labelGroup.append(rect, text);
      if (!isTree) labelGroup.style.display = "none";
      els.labels.append(labelGroup);

      edgeViews.set(key, {
        group,
        path,
        label: labelGroup,
        labelRect: rect,
        labelText: text,
        from: edge.from,
        to: edge.to,
        isTree,
        edge,
      });
    }
  }

  function buildFilters() {
    clear(els.filters);
    for (const category of CATEGORY_ORDER) {
      const total = filterByCategory(category).size;
      const button = el(
        "button",
        {
          class: "filter-chip",
          type: "button",
          "aria-pressed": String(state.category === category),
          dataset: { filter: category },
          onclick: () => setCategory(category),
        },
        category === "all" ? null : el("span", { class: "filter-dot", "aria-hidden": "true", vars: { "--c": CATEGORIES[category].color } }),
        CATEGORY_LABELS[category],
        el("span", { class: "filter-count", text: String(total) }),
      );
      filterButtons.set(category, button);
      els.filters.append(button);
    }
  }

  // ── Connector geometry ───────────────────────────────────────────────

  function boxOf(nodeId) {
    const pos = layout.positions.get(nodeId);
    return { x: pos.x, y: pos.cy - NODE_H / 2, w: NODE_W, h: NODE_H, cy: pos.cy };
  }

  function curveBetween(fromId, toId) {
    const a = boxOf(fromId);
    const b = boxOf(toId);
    const ay = a.cy;
    const by = b.cy;
    const n = (value) => Math.round(value * 10) / 10;

    if (b.x > a.x) {
      const sx = a.x + a.w;
      const ex = b.x;
      const off = (ex - sx) * 0.5;
      return {
        d: `M${n(sx)} ${n(ay)} C${n(sx + off)} ${n(ay)} ${n(ex - off)} ${n(by)} ${n(ex)} ${n(by)}`,
        mx: (sx + ex) / 2,
        my: (ay + by) / 2,
      };
    }
    if (b.x < a.x) {
      const sx = a.x;
      const ex = b.x + b.w;
      const off = Math.max(26, (sx - ex) * 0.45);
      return {
        d: `M${n(sx)} ${n(ay)} C${n(sx - off)} ${n(ay)} ${n(ex + off)} ${n(by)} ${n(ex)} ${n(by)}`,
        mx: (sx + ex) / 2,
        my: (ay + by) / 2,
      };
    }
    // Same column (alternate recipe): curve vertically between the cards.
    const acx = a.x + a.w / 2;
    const bcx = b.x + b.w / 2;
    if (by >= ay) {
      const sy = a.y + a.h;
      const ey = b.y;
      const off = Math.max(8, (ey - sy) * 0.5);
      return {
        d: `M${n(acx)} ${n(sy)} C${n(acx)} ${n(sy + off)} ${n(bcx)} ${n(ey - off)} ${n(bcx)} ${n(ey)}`,
        mx: (acx + bcx) / 2,
        my: (sy + ey) / 2,
      };
    }
    const sy = a.y;
    const ey = b.y + b.h;
    const off = Math.max(8, (sy - ey) * 0.5);
    return {
      d: `M${n(acx)} ${n(sy)} C${n(acx)} ${n(sy - off)} ${n(bcx)} ${n(ey + off)} ${n(bcx)} ${n(ey)}`,
      mx: (acx + bcx) / 2,
      my: (sy + ey) / 2,
    };
  }

  /** Estimate width before fonts are measurable (panel hidden at init). */
  function estimateLabelWidth(text) {
    return text.length * 4.2 + 5;
  }

  /**
   * A few long labels ("Splash Regeneration (Ext.)") need a third title line;
   * for those cards the duration line is dropped so the full name still fits.
   */
  function fitLabels() {
    if (els.chart.hidden || els.scroll.clientWidth === 0) return;
    for (const button of buttonById.values()) {
      button.classList.remove("is-tight");
      const title = button.querySelector(".node-title");
      if (title.scrollHeight > title.clientHeight + 1) button.classList.add("is-tight");
    }
  }

  /** Position every connector + ingredient badge from the fixed tree layout. */
  function layoutEdges() {
    for (const view of edgeViews.values()) {
      if (!layout.positions.has(view.from) || !layout.positions.has(view.to)) continue;
      const { d, mx, my } = curveBetween(view.from, view.to);
      view.path.setAttribute("d", d);

      let textWidth = 0;
      try {
        textWidth = view.labelText.getComputedTextLength();
      } catch {
        textWidth = 0;
      }
      if (!(textWidth > 0)) textWidth = estimateLabelWidth(view.labelText.textContent);
      const width = Math.round((textWidth + 5) * 10) / 10;
      view.labelRect.setAttribute("x", String(Math.round((mx - width / 2) * 10) / 10));
      view.labelRect.setAttribute("y", String(Math.round((my - 6.5) * 10) / 10));
      view.labelRect.setAttribute("width", String(width));
      view.labelText.setAttribute("x", String(Math.round(mx * 10) / 10));
      view.labelText.setAttribute("y", String(Math.round(my * 10) / 10));
    }
  }

  // ── Filtering, search & selection ────────────────────────────────────

  function updateCount() {
    const query = normalizeQuery(state.query);
    if (query) {
      els.count.textContent = `${state.matches.size} of ${TOTAL_POTIONS} potions match`;
    } else if (state.category !== "all") {
      els.count.textContent = `${state.matches.size} of ${TOTAL_POTIONS} potions · ${CATEGORY_LABELS[state.category]}`;
    } else {
      els.count.textContent = `${TOTAL_POTIONS} craftable potions · ${EDGES.length} recipes`;
    }
  }

  function applyFilters({ scroll = true } = {}) {
    const query = normalizeQuery(state.query);
    const searching = query.length > 0;
    const categorySet = filterByCategory(state.category);
    const searched = searchNodes(state.query);
    const matches = new Set();
    for (const id of categorySet) {
      if (searched.has(id)) matches.add(id);
    }
    const lit = upgradableClosure(matches);
    const route = routeClosure(lit);
    const filtering = searching || state.category !== "all";

    state.matches = matches;
    state.active = matches;
    state.lit = lit;
    state.route = route;
    state.filtering = filtering;
    state.searching = searching;
    state.visible = searching ? route : null;
    if (state.hover && state.visible && !state.visible.has(state.hover)) setHover(null);

    // While searching, rebuild the chart around only the route + matches so
    // nothing unrelated stays on screen; clearing the search restores the tree.
    applyLayout(state.visible);

    els.chart.classList.toggle("is-filtering", filtering);
    els.chart.classList.toggle("is-search-view", searching);

    for (const [id, button] of buttonById) {
      button.classList.toggle("is-match", filtering && matches.has(id));
      button.classList.toggle("is-route", filtering && route.has(id) && !matches.has(id));
      // Category-only filters keep the dimmed whole-tree overview; searches
      // hide non-route nodes instead of dimming them.
      button.classList.toggle("is-dim", filtering && !searching && !route.has(id));
    }

    const routeEdgeKeys = new Set();
    if (filtering) {
      for (const id of route) {
        if (id === ROOT_ID) continue;
        const edge = TREE_PARENT_EDGE.get(id);
        if (edge) routeEdgeKeys.add(`${edge.from}->${edge.to}`);
      }
    }
    state.routeEdgeKeys = routeEdgeKeys;
    for (const [key, view] of edgeViews) {
      if (!view.isTree) continue;
      const onRoute = filtering && routeEdgeKeys.has(key);
      const hiddenBySearch = searching && !routeEdgeKeys.has(key);
      view.group.style.display = hiddenBySearch ? "none" : "";
      view.label.style.display = hiddenBySearch ? "none" : "";
      view.group.classList.toggle("is-route", onRoute);
      view.label.classList.toggle("is-route", onRoute);
    }

    const empty = matches.size === 0;
    els.empty.hidden = !empty;
    els.chart.hidden = empty;
    els.clear.hidden = state.query.length === 0;

    for (const [category, button] of filterButtons) {
      button.setAttribute("aria-pressed", String(state.category === category));
    }

    // Keep the detail panel relevant to the search: when the query changes and
    // the previous selection is not one of the matches, jump to the shallowest
    // match so its recipe and path are what the detail panel describes.
    if (searching && matches.size && (!state.selected || !matches.has(state.selected))) {
      select(firstMatchNode());
    }

    if (!empty) fitLabels();
    layoutEdges();
    updateCount();
    updateEdgeEmphasis();
    if (scroll) scrollForFilter();
  }

  function updateEdgeEmphasis() {
    // The Water Bottle (starting point) has no incoming path, so keep the whole
    // web bright for it; any other potion spotlights its own brewing chain.
    const hasPath = Boolean(state.selected) && state.pathKeys.size > 0;
    els.chart.classList.toggle("has-selection", hasPath);
    for (const [key, view] of edgeViews) {
      const onPath = view.isTree && hasPath && state.pathKeys.has(key);
      view.group.classList.toggle("is-path", onPath);
      view.label.classList.toggle("is-path", onPath);
    }
    updateAltVisibility();
  }

  /** Alternate (non-tree) recipes appear while hovering either end or when the target is selected. */
  function updateAltVisibility() {
    for (const view of edgeViews.values()) {
      if (view.isTree) continue;
      const endpointsVisible =
        !state.visible || (state.visible.has(view.from) && state.visible.has(view.to));
      const show = Boolean(state.hover) && (view.from === state.hover || view.to === state.hover);
      const selectedAlt = state.selected === view.to;
      const visible = endpointsVisible && (show || selectedAlt);
      view.group.style.display = visible ? "" : "none";
      view.label.style.display = visible ? "" : "none";
      view.group.classList.toggle("is-visible", visible);
      view.label.classList.toggle("is-visible", visible);
    }
  }

  function setHover(nodeId) {
    if (state.hover === nodeId) return;
    state.hover = nodeId;
    for (const button of buttonById.values()) button.classList.remove("is-hover", "is-near");
    for (const view of edgeViews.values()) {
      view.group.classList.remove("is-hover");
      view.label.classList.remove("is-hover");
    }
    if (nodeId) {
      buttonById.get(nodeId)?.classList.add("is-hover");
      for (const edge of [...(OUTGOING.get(nodeId) ?? []), ...(INCOMING.get(nodeId) ?? [])]) {
        const view = edgeViews.get(`${edge.from}->${edge.to}`);
        view?.group.classList.add("is-hover");
        view?.label.classList.add("is-hover");
        buttonById.get(edge.from)?.classList.add("is-near");
        buttonById.get(edge.to)?.classList.add("is-near");
      }
    }
    updateAltVisibility();
  }

  function select(nodeId, { scroll = false } = {}) {
    const node = NODE_BY_ID.get(nodeId);
    if (!node) return false;
    state.selected = nodeId;
    for (const [id, button] of buttonById) {
      const on = id === nodeId;
      button.classList.toggle("is-selected", on);
      button.setAttribute("aria-pressed", String(on));
    }
    const path = primaryPath(nodeId);
    state.pathKeys = new Set(path.map((edge) => `${edge.from}->${edge.to}`));
    updateEdgeEmphasis();
    renderDetail(node);
    if (scroll) scrollToNode(nodeId);
    return true;
  }

  function setQuery(value) {
    state.query = String(value ?? "");
    if (els.search.value !== state.query) els.search.value = state.query;
    applyFilters();
  }

  function setCategory(category) {
    if (!CATEGORY_LABELS[category]) return false;
    state.category = category;
    applyFilters();
    return true;
  }

  /** Shallowest, then topmost, node in a set. */
  function firstNodeOf(ids) {
    let best = null;
    let bestPos = null;
    for (const id of ids) {
      const pos = layout.positions.get(id);
      if (!pos) continue;
      if (!bestPos || pos.depth < bestPos.depth || (pos.depth === bestPos.depth && pos.cy < bestPos.cy)) {
        best = id;
        bestPos = pos;
      }
    }
    return best;
  }

  function firstMatchNode() {
    if (state.matches.size) return firstNodeOf(state.matches);
    if (state.route.size) return firstNodeOf(state.route);
    return ROOT_ID;
  }

  /** Bring the topmost match (and as much of its route as fits) into view. */
  function scrollForFilter() {
    if (els.chart.hidden) return;
    const sc = els.scroll;
    if (!state.filtering) {
      sc.scrollTo({ top: 0, left: 0 });
      return;
    }
    const id = firstMatchNode();
    const pos = layout.positions.get(id);
    if (!pos) return;
    const maxTop = Math.max(0, layout.height - sc.clientHeight);
    const top = Math.max(0, Math.min(pos.cy - NODE_H / 2 - 64, maxTop));
    // Prefer keeping the Water Bottle / ancestors on screen; only pan right
    // when the match itself would otherwise sit off-screen.
    let left = 0;
    if (pos.x + NODE_W > sc.clientWidth - 12) left = pos.x - 24;
    left = Math.max(0, Math.min(left, Math.max(0, layout.width - sc.clientWidth)));
    sc.scrollTo({ top, left });
  }

  /** Center a chosen node (used by Enter and the detail panel's next chips). */
  function scrollToNode(nodeId) {
    const pos = layout.positions.get(nodeId);
    if (!pos || els.chart.hidden) return;
    const sc = els.scroll;
    const maxTop = Math.max(0, layout.height - sc.clientHeight);
    const maxLeft = Math.max(0, layout.width - sc.clientWidth);
    const top = Math.max(0, Math.min(pos.cy - NODE_H / 2 - sc.clientHeight / 2 + NODE_H / 2, maxTop));
    let left = 0;
    if (layout.width > sc.clientWidth + 2) {
      left = Math.max(0, Math.min(pos.x - sc.clientWidth / 2 + NODE_W / 2, maxLeft));
    }
    sc.scrollTo({ top, left, behavior: "smooth" });
  }

  // ── Detail panel ─────────────────────────────────────────────────────

  function renderDetail(node) {
    clear(els.detail);
    const category = CATEGORIES[node.category];
    const delivery = DELIVERIES[node.delivery];
    const path = primaryPath(node.id);
    const pathKeys = new Set(path.map((edge) => `${edge.from}->${edge.to}`));

    const categoryLabel = node.kind === "base" ? "Base potion" : category.label;
    const deliveryLabel = delivery.label;

    const bottle = el("div", { class: `detail-bottle is-${node.delivery}`, vars: { "--c": node.color } });
    bottle.innerHTML = BOTTLE_SVG;

    const meta = [];
    if (node.kind === "effect") {
      meta.push(el("span", { class: "meta-pill" }, el("b", { text: "Effect" }), node.effectName));
      meta.push(
        el(
          "span",
          { class: "meta-pill" },
          el("b", { text: "Duration" }),
          node.duration == null ? "Instant" : node.durationLabel,
        ),
      );
    } else {
      meta.push(el("span", { class: "meta-pill" }, el("b", { text: "Effect" }), "None"));
    }
    if (node.delivery === "arrow") {
      meta.push(el("span", { class: "meta-pill is-accent" }, el("b", { text: "Craft" }), "1 lingering potion + 8 arrows → 8 arrows"));
    }

    els.detail.append(
      el(
        "div",
        { class: "detail-hero" },
        bottle,
        el(
          "div",
          { class: "detail-heading" },
          el(
            "span",
            { class: "detail-tag", vars: { "--c": category.color } },
            el("i", { "aria-hidden": "true" }),
            `${categoryLabel} · ${deliveryLabel}`,
          ),
          el("h2", { class: "detail-name", text: node.fullName }),
          el("div", { class: "detail-meta" }, meta),
        ),
      ),
      el("p", { class: "detail-desc", text: node.description }),
    );

    // Brewing path from the Water Bottle.
    const section = el("section", { class: "detail-section" }, el("h3", { class: "detail-h3", text: "Brewing path" }));
    if (node.id === ROOT_ID) {
      section.append(
        el(
          "p",
          { class: "detail-note" },
          "Start here: fill a ",
          el("strong", { text: "Glass Bottle" }),
          " from a water source or cauldron to get a Water Bottle.",
        ),
      );
    } else if (path.length) {
      const list = el("ol", { class: "brew-path" });
      for (const edge of path) {
        const from = NODE_BY_ID.get(edge.from);
        const to = NODE_BY_ID.get(edge.to);
        list.append(
          el(
            "li",
            { class: `brew-step kind-${edge.kind}` },
            el(
              "div",
              { class: "brew-step-line" },
              el("span", { class: "brew-src", text: from.fullName }),
              el("span", { class: "brew-plus", "aria-hidden": "true", text: "+" }),
              el("span", { class: "brew-ing", text: edge.ingredient }),
              el("span", { class: "brew-arrow", "aria-hidden": "true", text: "→" }),
              el("span", { class: "brew-dst", text: to.fullName }),
            ),
            edge.note ? el("div", { class: "brew-step-note", text: edge.note }) : null,
          ),
        );
      }
      section.append(list);

      const ingredientCounts = new Map();
      for (const edge of path) ingredientCounts.set(edge.ingredient, (ingredientCounts.get(edge.ingredient) ?? 0) + 1);
      section.append(
        el(
          "div",
          { class: "brew-ingredients" },
          el("span", { class: "brew-ingredients-label", text: "You need" }),
          el(
            "span",
            { class: "brew-ingredients-list" },
            [...ingredientCounts].map(([name, count]) =>
              el("span", { class: "ing-chip" }, count > 1 ? `${name} ×${count}` : name),
            ),
          ),
          el("span", { class: "brew-start-chip", text: "Glass Bottle + water" }),
        ),
      );
    }
    els.detail.append(section);

    // Alternative incoming recipes not shown on the primary path.
    const alternatives = (INCOMING.get(node.id) ?? []).filter((edge) => !pathKeys.has(`${edge.from}->${edge.to}`));
    if (alternatives.length) {
      const alt = el("section", { class: "detail-section" }, el("h3", { class: "detail-h3", text: "Other ways to brew it" }));
      const list = el("ul", { class: "alt-list" });
      for (const edge of alternatives) {
        const from = NODE_BY_ID.get(edge.from);
        list.append(
          el(
            "li",
            {},
            el("span", { class: "alt-formula" }, `${from.fullName} + ${edge.ingredient}`),
            edge.note ? el("span", { class: "alt-note", text: edge.note }) : null,
          ),
        );
      }
      alt.append(list);
      els.detail.append(alt);
    }

    // Outgoing recipes: click to jump.
    const outgoing = OUTGOING.get(node.id) ?? [];
    if (outgoing.length) {
      const next = el("section", { class: "detail-section" }, el("h3", { class: "detail-h3", text: "Brew it into" }));
      const wrap = el("div", { class: "next-list" });
      for (const edge of outgoing) {
        const to = NODE_BY_ID.get(edge.to);
        wrap.append(
          el(
            "button",
            {
              class: `next-chip kind-${edge.kind}`,
              type: "button",
              onclick: () => select(edge.to, { scroll: true }),
              title: `${NODE_BY_ID.get(edge.from).fullName} + ${edge.ingredient} → ${to.fullName}`,
            },
            el("span", { class: "next-dot", "aria-hidden": "true", vars: { "--c": to.color } }),
            el("span", { class: "next-ing", text: edge.ingredient }),
            el("span", { class: "next-name", text: to.fullName }),
          ),
        );
      }
      next.append(wrap);
      els.detail.append(next);
    }

    // Notes.
    const notes = [];
    const addNote = (text) => {
      if (text && !notes.includes(text)) notes.push(text);
    };
    for (const note of node.notes ?? []) addNote(note);
    if (node.kind === "effect") {
      if (node.delivery === "splash") {
        addNote(
          node.duration == null
            ? "Splash instant potions apply their effect as soon as they land."
            : "Splash potions last as long as the drinkable potion on Bedrock (since 1.21).",
        );
        addNote("Bedrock: ingredients can be brewed straight into a splash potion, skipping the separate Gunpowder step.");
      }
      if (node.delivery === "lingering") {
        addNote(
          node.duration == null
            ? "Lingering instant potions leave a cloud that applies the effect to anything inside."
            : "Lingering potions last 1/4 as long as the drinkable potion and leave an effect cloud.",
        );
        addNote("Bedrock: a lingering potion can also be brewed directly from a splash potion with its effect ingredient.");
      }
      if (node.delivery === "arrow") {
        addNote(
          node.duration == null
            ? "One lingering potion + 8 arrows crafts 8 tipped arrows. Bedrock cauldrons can also tip arrows."
            : "Tipped arrows apply 1/8 the drinkable duration. One lingering potion + 8 arrows crafts 8 arrows; Bedrock cauldrons can also tip arrows.",
        );
      }
    }
    if (notes.length) {
      els.detail.append(
        el(
          "section",
          { class: "detail-section detail-notes" },
          el("h3", { class: "detail-h3", text: "Good to know" }),
          el(
            "ul",
            { class: "note-list" },
            notes.map((note) => el("li", { text: note })),
          ),
        ),
      );
    }

    els.detail.scrollTop = 0;
  }

  // ── Events ───────────────────────────────────────────────────────────

  els.search.addEventListener("input", () => {
    state.query = els.search.value;
    applyFilters();
  });
  els.search.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      const first = firstMatchNode();
      if (first) {
        event.preventDefault();
        select(first);
      }
    } else if (event.key === "Escape" && els.search.value) {
      event.preventDefault();
      els.search.value = "";
      state.query = "";
      applyFilters();
    }
  });
  els.clear.addEventListener("click", () => {
    els.search.value = "";
    state.query = "";
    applyFilters();
    els.search.focus();
  });

  // Build everything.
  buildTree();
  buildEdges();
  buildFilters();
  fitLabels();
  layoutEdges();
  applyFilters({ scroll: false });
  select(DEFAULT_SELECTION);

  let resizeFrame = 0;
  const scheduleLayout = () => {
    if (resizeFrame) return;
    resizeFrame = requestAnimationFrame(() => {
      resizeFrame = 0;
      fitLabels();
      layoutEdges();
    });
  };
  const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(scheduleLayout) : null;
  observer?.observe(els.chart);
  observer?.observe(els.scroll);
  window.addEventListener("resize", scheduleLayout);
  document.fonts?.ready.then(scheduleLayout).catch(() => {});

  function onShow() {
    // The chart was measured at 0×0 while hidden; re-measure badges and
    // labels now that the tab is visible (the fixed tree layout itself does
    // not move).
    fitLabels();
    layoutEdges();
    requestAnimationFrame(() => {
      fitLabels();
      layoutEdges();
    });
  }

  return {
    state,
    data: {
      NODES,
      EDGES,
      TREE_EDGES,
      ALT_EDGES,
      NODE_BY_ID,
      TREE_CHILDREN,
      TREE_DEPTH,
      TOTAL_POTIONS,
      get LAYOUT() {
        return layout;
      },
    },
    select,
    search(query) {
      setQuery(query);
      return state.matches.size;
    },
    setCategory,
    relayout: layoutEdges,
    onShow,
    searchNodes,
    primaryPath,
    normalizeQuery,
    getNode: (id) => NODE_BY_ID.get(id),
  };
}
