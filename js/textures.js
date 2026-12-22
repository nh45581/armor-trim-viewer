// Loads the vanilla textures and bakes armor + trim into 64x32 canvases.
//
// Trims work exactly like vanilla's paletted_permutations: every opaque trim
// pixel is one of eight greys (0xE0 .. 0x00) which index into an 8-colour
// palette. 0xE0 is the lightest shade and maps to palette slot 0.

import * as THREE from "three";
import { ARMOR_MATERIALS, TRIM_MATERIALS, TRIM_PATTERNS } from "./data.js";

const TEX_W = 64;
const TEX_H = 32;

const images = new Map();
const palettes = new Map();
const trimLevels = new Map();
const textureCache = new Map();
const swatchCache = new Map();

// Vanilla's default dye colour for leather armour, applied multiplicatively.
const LEATHER_TINT = [0xa0, 0x65, 0x40];

const armorPath = (material, layer) => `assets/armor/${material}_layer_${layer}.png`;
const trimPath = (pattern, layer) =>
  `assets/trims/${pattern}${layer === 2 ? "_leggings" : ""}.png`;
const palettePath = (name) => `assets/palettes/${name}.png`;

function loadImage(src, attempt = 0) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => {
      // A transient network hiccup (connection reset, flaky mobile data)
      // shouldn't take down the whole viewer — retry a couple of times.
      if (attempt < 2) {
        setTimeout(() => loadImage(src, attempt + 1).then(resolve, reject), 150 * (attempt + 1));
        return;
      }
      reject(new Error(`Could not load ${src}`));
    };
    img.src = attempt ? `${src}?retry=${attempt}` : src;
  });
}

function pixelsOf(img) {
  const canvas = document.createElement("canvas");
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);
  return ctx.getImageData(0, 0, img.width, img.height);
}

const pack = (r, g, b) => (r << 16) | (g << 8) | b;

function readPalette(img) {
  const { data } = pixelsOf(img);
  const colors = [];
  for (let x = 0; x < img.width; x++) {
    const i = x * 4;
    colors.push([data[i], data[i + 1], data[i + 2]]);
  }
  return colors;
}

function buildTrimLevels(img) {
  const { data } = pixelsOf(img);
  const levels = new Uint8Array(TEX_W * TEX_H).fill(255);
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    if (data[i + 3] < 128) continue;
    levels[p] = keyIndex.get(pack(data[i], data[i + 1], data[i + 2])) ?? 7 - (data[i] >> 5);
  }
  return levels;
}

let keyIndex = new Map();

/** Palette name vanilla would use for this trim + armor combination. */
export function paletteFor(trimId, armorMaterial) {
  const trim = TRIM_MATERIALS.find((m) => m.id === trimId);
  if (!trim) return "gold";
  return trim.overrides?.[armorMaterial] ?? trim.palette;
}

export async function loadAssets(onProgress) {
  const paths = [];

  for (const material of ARMOR_MATERIALS) {
    for (const layer of [1, 2]) paths.push(armorPath(material.id, layer));
  }

  for (const pattern of TRIM_PATTERNS) {
    if (pattern.id === "none") continue;
    for (const layer of [1, 2]) paths.push(trimPath(pattern.id, layer));
  }

  const paletteNames = new Set(["trim_palette"]);
  for (const trim of TRIM_MATERIALS) {
    paletteNames.add(trim.palette);
    for (const override of Object.values(trim.overrides ?? {})) paletteNames.add(override);
  }
  for (const name of paletteNames) paths.push(palettePath(name));

  const unique = [...new Set(paths)];
  let done = 0;
  await Promise.all(
    unique.map(async (path) => {
      const img = await loadImage(path);
      images.set(path, img);
      done++;
      onProgress?.(done, unique.length);
    }),
  );

  for (const name of paletteNames) {
    palettes.set(name, readPalette(images.get(palettePath(name))));
  }

  const key = palettes.get("trim_palette");
  keyIndex = new Map(key.map(([r, g, b], index) => [pack(r, g, b), index]));

  for (const pattern of TRIM_PATTERNS) {
    if (pattern.id === "none") continue;
    for (const layer of [1, 2]) {
      trimLevels.set(trimPath(pattern.id, layer), buildTrimLevels(images.get(trimPath(pattern.id, layer))));
    }
  }
}

/**
 * Bakes the armor texture and, if a trim is set, the recoloured trim overlay.
 * Returns a cached THREE.CanvasTexture.
 */
export function armorTexture(material, layer, pattern, trim) {
  const key = `${material}|${layer}|${pattern}|${trim}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement("canvas");
  canvas.width = TEX_W;
  canvas.height = TEX_H;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.imageSmoothingEnabled = false;

  const base = images.get(armorPath(material, layer));
  ctx.drawImage(base, 0, 0);

  // Leather textures are greyscale and take their colour from the dye; undyed
  // leather uses vanilla's default #A06540.
  const tintLeather = material === "leather";
  const hasTrim = pattern !== "none";
  const levels = hasTrim ? trimLevels.get(trimPath(pattern, layer)) : null;
  const colors = hasTrim ? palettes.get(paletteFor(trim, material)) : null;

  if (tintLeather || (levels && colors)) {
    const frame = ctx.getImageData(0, 0, TEX_W, TEX_H);
    const data = frame.data;

    if (tintLeather) {
      for (let i = 0; i < data.length; i += 4) {
        data[i] = Math.round((data[i] * LEATHER_TINT[0]) / 255);
        data[i + 1] = Math.round((data[i + 1] * LEATHER_TINT[1]) / 255);
        data[i + 2] = Math.round((data[i + 2] * LEATHER_TINT[2]) / 255);
      }
    }

    if (levels && colors) {
      for (let p = 0; p < levels.length; p++) {
        const level = levels[p];
        if (level === 255) continue;
        const [r, g, b] = colors[level] ?? [255, 0, 255];
        const i = p * 4;
        data[i] = r;
        data[i + 1] = g;
        data[i + 2] = b;
        data[i + 3] = 255;
      }
    }

    ctx.putImageData(frame, 0, 0);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;

  textureCache.set(key, texture);
  return texture;
}

// Regions that usually contain trim, best first, used for the little icons in
// the pattern dropdowns.
const SWATCH_REGIONS = [
  [20, 20, 8, 12], // chestplate front
  [8, 8, 8, 8], // helmet front
  [44, 20, 4, 12], // arm front
];

export function patternSwatch(pattern, trim) {
  if (pattern === "none") return "";
  const key = `${pattern}|${trim}`;
  const cached = swatchCache.get(key);
  if (cached) return cached;

  const size = 16;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = "#1a2530";
  ctx.fillRect(0, 0, size, size);

  const levels = trimLevels.get(trimPath(pattern, 1));
  if (levels) {
    let best = SWATCH_REGIONS[0];
    let bestCount = -1;
    for (const region of SWATCH_REGIONS) {
      const [x0, y0, w, h] = region;
      let count = 0;
      for (let y = y0; y < y0 + h; y++) {
        for (let x = x0; x < x0 + w; x++) {
          if (levels[y * TEX_W + x] !== 255) count++;
        }
      }
      if (count > bestCount) {
        bestCount = count;
        best = region;
      }
    }

    if (bestCount > 0) {
      const [x0, y0, w, h] = best;
      const scale = Math.min(size / w, size / h);
      const dw = Math.max(1, Math.round(w * scale));
      const dh = Math.max(1, Math.round(h * scale));
      const dx = Math.round((size - dw) / 2);
      const dy = Math.round((size - dh) / 2);

      const src = images.get(trimPath(pattern, 1));
      const tinted = document.createElement("canvas");
      tinted.width = TEX_W;
      tinted.height = TEX_H;
      const tctx = tinted.getContext("2d", { willReadFrequently: true });
      tctx.drawImage(src, 0, 0);
      const frame = tctx.getImageData(0, 0, TEX_W, TEX_H);
      const data = frame.data;
      // "leather" has no palette overrides, so this is the trim's base palette.
      const colors = palettes.get(paletteFor(trim, "leather")) ?? [[220, 220, 220]];
      for (let p = 0; p < levels.length; p++) {
        const level = levels[p];
        if (level === 255) {
          data[p * 4 + 3] = 0;
          continue;
        }
        const [r, g, b] = colors[level] ?? [255, 255, 255];
        data[p * 4] = r;
        data[p * 4 + 1] = g;
        data[p * 4 + 2] = b;
        data[p * 4 + 3] = 255;
      }
      tctx.putImageData(frame, 0, 0);
      ctx.drawImage(tinted, x0, y0, w, h, dx, dy, dw, dh);
    }
  }

  const url = canvas.toDataURL();
  swatchCache.set(key, url);
  return url;
}
