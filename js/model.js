// Vanilla humanoid armor geometry.
//
// Boxes use the standard 64x32 armor layout:
//   head (0,0) · body (16,16) · arm (40,16) · leg (0,16)
// Layer 1 is inflated by 1px (helmet/chestplate/boots), layer 2 by 0.5px
// (leggings). Left limbs reuse the right limb texture region, mirrored, just
// like vanilla.

import * as THREE from "three";

const TEX_W = 64;
const TEX_H = 32;

const HEAD = { size: [8, 8, 8], center: [0, 28, 0], uv: [0, 0] };
const BODY = { size: [8, 12, 4], center: [0, 18, 0], uv: [16, 16] };
const ARM_R = { size: [4, 12, 4], center: [-6, 18, 0], uv: [40, 16], mirror: true, limb: true };
const ARM_L = { size: [4, 12, 4], center: [6, 18, 0], uv: [40, 16], limb: true };
const LEG_R = { size: [4, 12, 4], center: [-2, 6, 0], uv: [0, 16], mirror: true, limb: true, clampInner: true };
const LEG_L = { size: [4, 12, 4], center: [2, 6, 0], uv: [0, 16], limb: true, clampInner: true };

// Limbs overlap the torso once inflated, which puts their faces on the exact
// same plane as the body's. Pulling them in by 0.03px keeps the body face in
// front and avoids z-fighting flicker.
const LIMB_INSET = 0.03;

// Inflated leg boxes overlap each other across the centre line by a full
// pixel, leaving their front faces coplanar and z-fighting. Clamp each leg at
// the centre line instead so the two meet without overlapping.
const INNER_GAP = 0;

const PIECES = {
  helmet: { grow: 1, boxes: [HEAD] },
  chestplate: { grow: 1, boxes: [BODY, ARM_R, ARM_L] },
  leggings: { grow: 0.5, boxes: [BODY, LEG_R, LEG_L] },
  boots: { grow: 1, boxes: [LEG_R, LEG_L] },
};

// Face order of BoxGeometry: +x, -x, +y, -y, +z, -z.
// +z is the character's front, -x their right side.
function faceRegions(w, h, d, u, v) {
  return [
    [u + d + w, v + d, d, h], // +x  left side
    [u, v + d, d, h], // -x  right side
    [u + d, v, w, d], // +y  top
    [u + d + w, v, w, d], // -y  bottom
    [u + d, v + d, w, h], // +z  front
    [u + d + w + d, v + d, w, h], // -z  back
  ];
}

function addBox(group, material, { size, center, uv, grow = 0, mirror = false, clampInner = false }) {
  const [w, h, d] = size;
  const [u, v] = uv;

  let width = w + grow * 2;
  let cx = center[0];
  // Fraction of the original left→right span that survives the centre clamp.
  // Only faces that span the width (top, bottom, front, back) are affected.
  let keepStart = 0;
  let keepEnd = 1;
  if (clampInner) {
    const half = width / 2;
    const sign = Math.sign(center[0]);
    const outer = center[0] + sign * half;
    const inner = sign * INNER_GAP;
    const left = Math.min(outer, inner);
    const right = Math.max(outer, inner);
    keepStart = (left - (center[0] - half)) / width;
    keepEnd = (right - (center[0] - half)) / width;
    width = right - left;
    cx = (left + right) / 2;
  }

  const geometry = new THREE.BoxGeometry(width, h + grow * 2, d + grow * 2);

  const regions = faceRegions(w, h, d, u, v);
  const attr = geometry.attributes.uv;
  for (let face = 0; face < 6; face++) {
    const [px, py, pw, ph] = regions[face];
    const u0 = px / TEX_W;
    const u1 = (px + pw) / TEX_W;
    const vTop = 1 - py / TEX_H;
    const vBottom = 1 - (py + ph) / TEX_H;
    const spansWidth = face >= 2;
    const a = spansWidth ? keepStart : 0;
    const b = spansWidth ? keepEnd : 1;

    for (let corner = 0; corner < 4; corner++) {
      const index = face * 4 + corner;
      const du = attr.getX(index);
      const dv = attr.getY(index);
      const t = a + du * (b - a);
      const mappedU = mirror ? u1 - t * (u1 - u0) : u0 + t * (u1 - u0);
      attr.setXY(index, mappedU, vBottom + dv * (vTop - vBottom));
    }
  }
  attr.needsUpdate = true;

  geometry.translate(cx, center[1], center[2]);

  const mesh = new THREE.Mesh(geometry, material);
  group.add(mesh);
  return mesh;
}

/** Builds one armor piece (1-3 boxes) sharing a single material. */
export function createPiece(pieceId, material) {
  const definition = PIECES[pieceId];
  const group = new THREE.Group();
  group.name = pieceId;
  for (const box of definition.boxes) {
    addBox(group, material, {
      ...box,
      grow: definition.grow - (box.limb ? LIMB_INSET : 0),
    });
  }
  group.traverse((object) => {
    if (object.isMesh) object.userData.piece = pieceId;
  });
  return group;
}

/** Plain dark mannequin that sits inside the armor. */
export function createMannequin() {
  const material = new THREE.MeshLambertMaterial({ color: 0x39424d });
  const group = new THREE.Group();
  group.name = "mannequin";
  const grow = -0.5;
  for (const box of [HEAD, BODY, ARM_R, ARM_L, LEG_R, LEG_L]) {
    addBox(group, material, { ...box, grow });
  }
  return group;
}
