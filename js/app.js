import {
  ARMOR_MATERIALS,
  PIECES,
  TRIM_MATERIALS,
  TRIM_PATTERNS,
  initialPieces,
} from "./data.js";
import { Combobox } from "./combobox.js";
import { armorTexture, loadAssets, patternSwatch } from "./textures.js";
import { createViewer } from "./viewer.js";

const state = {
  pieces: initialPieces(),
  body: true,
  selected: null,
};

const armorOptions = ARMOR_MATERIALS.map((material) => ({
  value: material.id,
  label: material.name,
  swatch: material.swatch,
  aliases: material.aliases,
}));

const accentOptions = TRIM_MATERIALS.map((trim) => ({
  value: trim.id,
  label: trim.name,
  swatch: trim.swatch,
  aliases: trim.aliases,
}));

const patternOptions = (trimId) =>
  TRIM_PATTERNS.map((pattern) => ({
    value: pattern.id,
    label: pattern.name,
    aliases: pattern.aliases,
    image: pattern.id === "none" ? "" : patternSwatch(pattern.id, trimId),
  }));

let viewer = null;

const armorCbs = new Map();
const patternCbs = new Map();
const accentCbs = new Map();

let masterArmor = null;
let masterPattern = null;
let masterAccent = null;

const armorRows = document.getElementById("armorRows");
const trimRows = document.getElementById("trimRows");
const loader = document.getElementById("loader");
const loaderText = document.getElementById("loaderText");
const toggleBody = document.getElementById("toggleBody");
const resetView = document.getElementById("resetView");

const pieceById = new Map(PIECES.map((piece) => [piece.id, piece]));

function makeRow(container, piece, kind) {
  const row = document.createElement("div");
  row.className = "row";
  row.dataset.piece = piece.id;
  row.dataset.kind = kind;

  const head = document.createElement("div");
  head.className = "row-head";
  const name = document.createElement("span");
  name.className = "piece";
  name.textContent = piece.name;
  const note = document.createElement("span");
  note.className = "row-note";
  note.hidden = true;
  head.append(name, note);

  row.appendChild(head);
  container.appendChild(row);

  row.addEventListener("click", (event) => {
    if (event.target.closest(".cb")) return;
    select(piece.id);
  });
  row.addEventListener("pointerenter", () => viewer?.setHighlight(piece.id));
  row.addEventListener("pointerleave", () => viewer?.setHighlight(null));

  return { row, note };
}

function buildUI() {
  for (const piece of PIECES) {
    const { row } = makeRow(armorRows, piece, "armor");
    const host = document.createElement("div");
    row.appendChild(host);

    const combobox = new Combobox(host, {
      label: `Armor material for the ${piece.name.toLowerCase()}`,
      options: armorOptions,
      value: state.pieces[piece.id].material,
      onChange: (value) => updatePiece(piece.id, { material: value }),
    });
    armorCbs.set(piece.id, combobox);
  }

  for (const piece of PIECES) {
    const { row } = makeRow(trimRows, piece, "trim");
    const pair = document.createElement("div");
    pair.className = "pair";

    const patternHost = document.createElement("div");
    const accentHost = document.createElement("div");
    pair.append(patternHost, accentHost);
    row.appendChild(pair);

    const pattern = new Combobox(patternHost, {
      label: `Trim pattern for the ${piece.name.toLowerCase()}`,
      options: patternOptions(state.pieces[piece.id].trim),
      value: state.pieces[piece.id].pattern,
      onChange: (value) => updatePiece(piece.id, { pattern: value }),
    });
    patternCbs.set(piece.id, pattern);

    const accent = new Combobox(accentHost, {
      label: `Trim accent colour for the ${piece.name.toLowerCase()}`,
      options: accentOptions,
      value: state.pieces[piece.id].trim,
      onChange: (value) => updatePiece(piece.id, { trim: value }),
    });
    accentCbs.set(piece.id, accent);
  }

  masterArmor = new Combobox(document.querySelector('[data-master="armor"]'), {
    label: "Armor material for the whole set",
    options: armorOptions,
    value: state.pieces.helmet.material,
    onChange: (value) => {
      for (const piece of PIECES) state.pieces[piece.id].material = value;
      for (const piece of PIECES) {
        applyPiece(piece.id);
        armorCbs.get(piece.id).setValue(value, true);
      }
      syncMasters();
      updateNotes();
    },
  });

  masterPattern = new Combobox(document.querySelector('[data-master="pattern"]'), {
    label: "Trim pattern for the whole set",
    options: patternOptions(state.pieces.helmet.trim),
    value: state.pieces.helmet.pattern,
    onChange: (value) => {
      for (const piece of PIECES) state.pieces[piece.id].pattern = value;
      for (const piece of PIECES) {
        applyPiece(piece.id);
        patternCbs.get(piece.id).setValue(value, true);
      }
      syncMasters();
      updateNotes();
    },
  });

  masterAccent = new Combobox(document.querySelector('[data-master="accent"]'), {
    label: "Trim accent colour for the whole set",
    options: accentOptions,
    value: state.pieces.helmet.trim,
    onChange: (value) => {
      for (const piece of PIECES) state.pieces[piece.id].trim = value;
      for (const piece of PIECES) {
        applyPiece(piece.id);
        accentCbs.get(piece.id).setValue(value, true);
        patternCbs.get(piece.id).setOptions(patternOptions(value));
      }
      masterPattern.setOptions(patternOptions(value));
      syncMasters();
    },
  });

  for (const piece of PIECES) applyPiece(piece.id);
  updateNotes();
  syncMasters();
}

function updatePiece(pieceId, patch) {
  Object.assign(state.pieces[pieceId], patch);
  applyPiece(pieceId);

  if ("trim" in patch) {
    patternCbs.get(pieceId).setOptions(patternOptions(patch.trim));
    masterPattern.setOptions(patternOptions(patch.trim));
  }

  syncMasters();
  updateNotes();
}

function applyPiece(pieceId) {
  const piece = pieceById.get(pieceId);
  const { material, pattern, trim } = state.pieces[pieceId];
  viewer?.setTexture(pieceId, armorTexture(material, piece.layer, pattern, trim));
}

function commonValue(key) {
  const values = PIECES.map((piece) => state.pieces[piece.id][key]);
  return values.every((value) => value === values[0]) ? values[0] : null;
}

function syncMasters() {
  if (!masterArmor) return;

  const material = commonValue("material");
  if (material) masterArmor.setValue(material, true);
  else masterArmor.setMixed();

  const pattern = commonValue("pattern");
  if (pattern) masterPattern.setValue(pattern, true);
  else masterPattern.setMixed();

  const trim = commonValue("trim");
  if (trim) masterAccent.setValue(trim, true);
  else masterAccent.setMixed();
}

function updateNotes() {
  for (const piece of PIECES) {
    const { material, pattern } = state.pieces[piece.id];
    const show = material === "leather" && pattern !== "none";
    for (const row of document.querySelectorAll(`.row[data-kind="trim"][data-piece="${piece.id}"]`)) {
      const note = row.querySelector(".row-note");
      note.hidden = !show;
      note.textContent = "not trimmable in vanilla";
    }
  }
}

function select(pieceId) {
  state.selected = pieceId;
  for (const row of document.querySelectorAll(".row")) {
    row.classList.toggle("is-active", row.dataset.piece === pieceId);
  }
  if (pieceId) {
    const row = document.querySelector(`.row[data-kind="armor"][data-piece="${pieceId}"]`);
    row?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
}

function setBodyVisible(visible) {
  state.body = visible;
  viewer?.setBodyVisible(visible);
  toggleBody.setAttribute("aria-pressed", String(visible));
  toggleBody.innerHTML = `<span class="chip-dot" aria-hidden="true"></span>${visible ? "Body on" : "Body off"}`;
}

toggleBody.addEventListener("click", () => setBodyVisible(!state.body));
resetView.addEventListener("click", () => viewer?.resetView());

async function init() {
  try {
    await loadAssets((done, total) => {
      loaderText.textContent = `Loading armor textures… ${done} / ${total}`;
    });
  } catch (error) {
    loader.classList.add("is-error");
    loaderText.textContent = `Could not load textures — ${error.message}`;
    return;
  }

  try {
    viewer = createViewer(document.getElementById("viewport"), {
      onPick: (pieceId) => select(pieceId),
    });
  } catch (error) {
    loader.classList.add("is-error");
    loaderText.textContent = "This browser could not start WebGL.";
    return;
  }

  buildUI();

  if (new URLSearchParams(location.search).has("debug")) {
    window.__atv = { state, viewer, select };
  }

  loader.classList.add("is-hidden");
  setTimeout(() => loader.remove(), 400);
}

init();
