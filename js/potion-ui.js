// Potions tab: interactive, searchable brewing flowchart + recipe detail panel.

import {
  CATEGORIES,
  COLUMNS,
  DELIVERIES,
  EDGES,
  NODE_BY_ID,
  NODES,
  OUTGOING,
  INCOMING,
  ROOT_ID,
  ROWS,
  TOTAL_POTIONS,
  filterByCategory,
  normalizeQuery,
  primaryPath,
  searchNodes,
} from "./potion-data.js";
import { el, clear } from "./dom.js";

const CATEGORY_ORDER = ["all", "base", "positive", "negative", "mixed"];
const CATEGORY_LABELS = { all: "All", base: "Bases", positive: "Positive", negative: "Negative", mixed: "Mixed" };
const DEFAULT_SELECTION = ROOT_ID;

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

export function initPotions(root) {
  const $ = (selector) => root.querySelector(selector);
  const els = {
    scroll: $("#potionScroll"),
    chart: $("#potionChart"),
    head: $("#chartHead"),
    rows: $("#potionRows"),
    edges: $("#chartEdges"),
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
    active: new Set(), // nodes passing category + search
    matches: new Set(),
    pathKeys: new Set(),
  };

  const buttonById = new Map();
  const filterButtons = new Map();
  const edgePathByKey = new Map();
  let frame = 0;

  // ── Build chart DOM ──────────────────────────────────────────────────

  function buildHead() {
    const label = el(
      "div",
      { class: "chart-head-label" },
      el("span", { class: "chart-head-title", text: "Recipe" }),
      el("span", { class: "chart-head-sub", text: "base ingredient" }),
    );
    els.head.append(label);
    for (const column of COLUMNS) {
      els.head.append(
        el(
          "div",
          { class: "chart-col-head" },
          el("span", { class: "chart-col-title", text: column.title }),
          el("span", { class: "chart-col-sub", text: column.sub }),
        ),
      );
    }
  }

  function buildRows() {
    clear(els.rows);
    for (const row of ROWS) {
      const rowEl = el(
        "div",
        {
          class: "potion-row",
          dataset: { row: row.id, category: row.category },
          vars: { "--c": row.color },
        },
        el(
          "div",
          { class: "row-label" },
          el("span", { class: "row-dot", "aria-hidden": "true" }),
          el(
            "span",
            { class: "row-text" },
            el("span", { class: "row-title", text: row.title }),
            el("span", { class: "row-sub", text: row.sub }),
          ),
        ),
      );

      const cells = new Map();
      for (let col = 0; col < COLUMNS.length; col += 1) {
        const cell = el("div", { class: "chart-cell", dataset: { col: String(col) } });
        cells.set(col, cell);
        rowEl.append(cell);
      }

      for (const node of row.cells) {
        const button = el(
          "button",
          {
            class: "potion-node",
            type: "button",
            dataset: { node: node.id, cat: node.category, delivery: node.delivery, family: node.family ?? node.baseId },
            vars: { "--c": node.color },
            title: formatTitle(node),
            "aria-pressed": "false",
            "aria-label": `${node.fullName}, ${node.sub}`,
          },
          el("span", { class: "node-dot", "aria-hidden": "true" }),
          el(
            "span",
            { class: "node-text" },
            el("span", { class: "node-title", text: node.title }),
            el("span", { class: "node-sub", text: node.sub }),
          ),
        );
        button.addEventListener("click", () => select(node.id));
        button.addEventListener("pointerenter", () => setHover(node.id));
        button.addEventListener("pointerleave", () => setHover(null));
        button.addEventListener("focus", () => setHover(node.id));
        button.addEventListener("blur", () => setHover(null));
        cells.get(node.col).append(button);
        buttonById.set(node.id, button);
      }

      row.el = rowEl;
      els.rows.append(rowEl);
    }
  }

  function buildEdges() {
    const ns = "http://www.w3.org/2000/svg";
    clear(els.edges);
    for (const edge of EDGES) {
      const path = document.createElementNS(ns, "path");
      path.setAttribute("class", `edge edge-${edge.kind}`);
      path.dataset.from = edge.from;
      path.dataset.to = edge.to;
      path.dataset.kind = edge.kind;
      path.dataset.key = `${edge.from}->${edge.to}`;
      path.style.display = "none";
      els.edges.append(path);
      edgePathByKey.set(`${edge.from}->${edge.to}`, path);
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

  // ── Layout: edge paths follow the DOM boxes ──────────────────────────

  function relPos(node, ancestor) {
    let x = 0;
    let y = 0;
    let current = node;
    while (current && current !== ancestor) {
      x += current.offsetLeft;
      y += current.offsetTop;
      current = current.offsetParent;
    }
    return { x, y };
  }

  function boxFor(nodeId) {
    const button = buttonById.get(nodeId);
    const node = NODE_BY_ID.get(nodeId);
    const pos = relPos(button, els.chart);
    return { x: pos.x, y: pos.y, w: button.offsetWidth, h: button.offsetHeight, col: node.col };
  }

  function pathBetween(fromId, toId) {
    const a = boxFor(fromId);
    const b = boxFor(toId);
    const acy = a.y + a.h / 2;
    const bcy = b.y + b.h / 2;
    const acx = a.x + a.w / 2;
    const bcx = b.x + b.w / 2;
    const n = (value) => Math.round(value * 10) / 10;

    if (b.col > a.col) {
      const sx = a.x + a.w;
      const ex = b.x;
      const off = Math.max(14, (ex - sx) * 0.5);
      return `M${n(sx)} ${n(acy)} C${n(sx + off)} ${n(acy)} ${n(ex - off)} ${n(bcy)} ${n(ex)} ${n(bcy)}`;
    }
    if (b.col < a.col) {
      const sx = a.x;
      const ex = b.x + b.w;
      const off = Math.max(26, (sx - ex) * 0.45);
      return `M${n(sx)} ${n(acy)} C${n(sx - off)} ${n(acy)} ${n(ex + off)} ${n(bcy)} ${n(ex)} ${n(bcy)}`;
    }
    // Same column: route vertically between the two pills.
    if (bcy >= acy) {
      const sx = acx;
      const sy = a.y + a.h;
      const ex = bcx;
      const ey = b.y;
      const off = Math.max(6, (ey - sy) * 0.5);
      return `M${n(sx)} ${n(sy)} C${n(sx)} ${n(sy + off)} ${n(ex)} ${n(ey - off)} ${n(ex)} ${n(ey)}`;
    }
    const sx = acx;
    const sy = a.y;
    const ex = bcx;
    const ey = b.y + b.h;
    const off = Math.max(6, (sy - ey) * 0.5);
    return `M${n(sx)} ${n(sy)} C${n(sx)} ${n(sy - off)} ${n(ex)} ${n(ey + off)} ${n(ex)} ${n(ey)}`;
  }

  function layoutEdges() {
    if (els.chart.hidden) return;
    const width = Math.max(els.chart.scrollWidth, 1);
    const height = Math.max(els.chart.scrollHeight, 1);
    els.edges.setAttribute("viewBox", `0 0 ${width} ${height}`);
    els.edges.setAttribute("width", String(width));
    els.edges.setAttribute("height", String(height));

    for (const edge of EDGES) {
      const path = edgePathByKey.get(`${edge.from}->${edge.to}`);
      if (!path) continue;
      const visible = state.active.has(edge.from) && state.active.has(edge.to);
      path.style.display = visible ? "" : "none";
      if (!visible) continue;
      path.setAttribute("d", pathBetween(edge.from, edge.to));
    }
  }

  function scheduleLayout() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      layoutEdges();
    });
  }

  // ── Filtering, search & selection ────────────────────────────────────

  function updateCount() {
    const active = state.active;
    const query = normalizeQuery(state.query);
    if (query) {
      els.count.textContent = `${active.size} of ${TOTAL_POTIONS} potions match`;
    } else if (state.category !== "all") {
      els.count.textContent = `${active.size} of ${TOTAL_POTIONS} potions · ${CATEGORY_LABELS[state.category]}`;
    } else {
      els.count.textContent = `${TOTAL_POTIONS} craftable potions · ${EDGES.length} recipes`;
    }
  }

  function applyFilters() {
    const matches = searchNodes(state.query);
    const categorySet = filterByCategory(state.category);
    const active = new Set();
    for (const id of categorySet) {
      if (matches.has(id)) active.add(id);
    }
    state.matches = matches;
    state.active = active;
    const query = normalizeQuery(state.query);
    const highlighting = Boolean(query) || state.category !== "all";

    for (const row of ROWS) {
      const visible = row.cells.some((node) => active.has(node.id));
      row.el.hidden = !visible;
      for (const node of row.cells) {
        const button = buttonById.get(node.id);
        const on = active.has(node.id);
        button.classList.toggle("is-dim", !on);
        button.classList.toggle("is-match", on && highlighting);
      }
    }

    els.empty.hidden = active.size > 0;
    els.chart.hidden = active.size === 0;
    els.clear.hidden = state.query.length === 0;

    for (const [category, button] of filterButtons) {
      button.setAttribute("aria-pressed", String(state.category === category));
    }

    updateCount();
    if (active.size > 0) layoutEdges();
    updateEdgeEmphasis();
  }

  function updateEdgeEmphasis() {
    // The Water Bottle (starting point) has no incoming path, so keep the whole
    // web bright for it; any brewed potion spotlights its own recipe chain.
    const hasPath = Boolean(state.selected) && state.pathKeys.size > 0;
    els.chart.classList.toggle("has-selection", hasPath);
    for (const edge of EDGES) {
      const path = edgePathByKey.get(`${edge.from}->${edge.to}`);
      if (!path) continue;
      path.classList.toggle("is-path", hasPath && state.pathKeys.has(`${edge.from}->${edge.to}`));
    }
  }

  function setHover(nodeId) {
    if (state.hover === nodeId) return;
    state.hover = nodeId;
    for (const button of buttonById.values()) button.classList.remove("is-hover", "is-near");
    for (const path of edgePathByKey.values()) path.classList.remove("is-hover");
    if (!nodeId) return;
    buttonById.get(nodeId)?.classList.add("is-hover");
    for (const edge of [...(OUTGOING.get(nodeId) ?? []), ...(INCOMING.get(nodeId) ?? [])]) {
      edgePathByKey.get(`${edge.from}->${edge.to}`)?.classList.add("is-hover");
      buttonById.get(edge.from)?.classList.add("is-near");
      buttonById.get(edge.to)?.classList.add("is-near");
    }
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
    if (scroll) {
      const button = buttonById.get(nodeId);
      const visible = button && !node.row.el.hidden && !els.chart.hidden;
      if (visible) {
        const targetTop = button.offsetTop - els.scroll.clientHeight / 2 + button.offsetHeight / 2 + 48;
        const targetLeft = button.offsetLeft - els.scroll.clientWidth / 2 + button.offsetWidth / 2;
        els.scroll.scrollTo({ top: Math.max(0, targetTop), left: Math.max(0, targetLeft), behavior: "smooth" });
      }
    }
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

  function firstActiveNode() {
    for (const row of ROWS) {
      if (row.el.hidden) continue;
      for (const node of row.cells) {
        if (state.active.has(node.id)) return node.id;
      }
    }
    return null;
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
          el("b", { text: node.duration == null ? "Duration" : "Duration" }),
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
      const first = firstActiveNode();
      if (first) {
        event.preventDefault();
        select(first, { scroll: true });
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
  buildHead();
  buildRows();
  buildEdges();
  buildFilters();
  applyFilters();
  select(DEFAULT_SELECTION);

  const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(scheduleLayout) : null;
  observer?.observe(els.chart);
  observer?.observe(els.scroll);
  window.addEventListener("resize", scheduleLayout);
  document.fonts?.ready.then(scheduleLayout).catch(() => {});

  function onShow() {
    // Keep the player's scroll position; just recompute connectors for the
    // newly visible layout (the chart was measured at 0×0 while hidden).
    scheduleLayout();
    requestAnimationFrame(layoutEdges);
  }

  return {
    state,
    data: { NODES, EDGES, ROWS, NODE_BY_ID, COLUMNS },
    select,
    search(query) {
      setQuery(query);
      return state.active.size;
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
