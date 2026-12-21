// Three.js scene: mannequin + four armor pieces, orbit controls, picking.

import * as THREE from "three";
import { OrbitControls } from "../vendor/OrbitControls.js";
import { PIECES } from "./data.js";
import { createMannequin, createPiece } from "./model.js";

const HOME_POSITION = new THREE.Vector3(45, 29, 67);
const HOME_TARGET = new THREE.Vector3(0, 16.5, 0);

function shadowTexture() {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, "rgba(0, 0, 0, 0.55)");
  gradient.addColorStop(0.45, "rgba(0, 0, 0, 0.28)");
  gradient.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createViewer(container, { onPick } = {}) {
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();

  const camera = new THREE.PerspectiveCamera(30, 1, 1, 600);
  camera.position.copy(HOME_POSITION);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(HOME_TARGET);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 30;
  controls.maxDistance = 165;
  controls.minPolarAngle = 0.05;
  controls.maxPolarAngle = Math.PI * 0.58;
  controls.rotateSpeed = 0.85;
  controls.zoomSpeed = 0.85;
  controls.panSpeed = 0.7;
  controls.update();

  // Tuned so a front-facing surface renders at ~1.0x its texture colour, which
  // keeps the trim accent close to its vanilla palette value.
  scene.add(new THREE.AmbientLight(0xffffff, 1.3));
  scene.add(new THREE.HemisphereLight(0xe8f2ff, 0x27313c, 0.5));

  const key = new THREE.DirectionalLight(0xffffff, 2.5);
  key.position.set(30, 48, 40);
  scene.add(key);

  const fill = new THREE.DirectionalLight(0xbfd4ff, 1.35);
  fill.position.set(-38, 16, -24);
  scene.add(fill);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(86, 86),
    new THREE.MeshBasicMaterial({
      map: shadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.85,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.04;
  shadow.renderOrder = -1;
  scene.add(shadow);

  const root = new THREE.Group();
  scene.add(root);

  const mannequin = createMannequin();
  root.add(mannequin);

  const pieceGroups = new Map();
  const pieceMaterials = new Map();

  for (const piece of PIECES) {
    const material = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      alphaTest: 0.5,
    });
    pieceMaterials.set(piece.id, material);
    const group = createPiece(piece.id, material);
    root.add(group);
    pieceGroups.set(piece.id, group);
  }

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const dom = renderer.domElement;
  let pointerDown = null;
  let hoverRaf = 0;

  function pick(event) {
    const rect = dom.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects([...pieceGroups.values()], true);
    const hit = hits.find((entry) => entry.object.userData.piece);
    return hit ? hit.object.userData.piece : null;
  }

  dom.addEventListener("pointerdown", (event) => {
    pointerDown = { x: event.clientX, y: event.clientY };
  });

  dom.addEventListener("pointerup", (event) => {
    const start = pointerDown;
    pointerDown = null;
    if (!start || event.button !== 0) return;
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 5) return;
    onPick?.(pick(event));
  });

  dom.addEventListener("pointermove", (event) => {
    if (pointerDown) return;
    if (hoverRaf) return;
    hoverRaf = requestAnimationFrame(() => {
      hoverRaf = 0;
      dom.classList.toggle("is-over-piece", Boolean(pick(event)));
    });
  });

  dom.addEventListener("pointerleave", () => {
    dom.classList.remove("is-over-piece");
  });

  function setTexture(pieceId, texture) {
    const material = pieceMaterials.get(pieceId);
    if (!material) return;
    material.map = texture;
    material.needsUpdate = true;
  }

  function setBodyVisible(visible) {
    mannequin.visible = visible;
  }

  function setHighlight(pieceId) {
    for (const [id, material] of pieceMaterials) {
      material.emissive.setHex(id === pieceId ? 0x1d3442 : 0x000000);
    }
  }

  let tween = null;
  controls.addEventListener("start", () => {
    tween = null;
  });

  function resetView() {
    tween = {
      elapsed: 0,
      fromPosition: camera.position.clone(),
      fromTarget: controls.target.clone(),
    };
  }

  let last = performance.now();

  function frame(now) {
    const delta = Math.min(Math.max((now - last) / 1000, 0), 0.1);
    last = now;

    if (tween) {
      tween.elapsed += delta;
      const t = Math.min(1, tween.elapsed / 0.45);
      const eased = 1 - Math.pow(1 - t, 3);
      camera.position.lerpVectors(tween.fromPosition, HOME_POSITION, eased);
      controls.target.lerpVectors(tween.fromTarget, HOME_TARGET, eased);
      if (t >= 1) tween = null;
    }

    controls.update();
    renderer.render(scene, camera);
  }

  renderer.setAnimationLoop(frame);

  const observer = new ResizeObserver(() => {
    const width = container.clientWidth;
    const height = container.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  });
  observer.observe(container);

  function dispose() {
    observer.disconnect();
    renderer.setAnimationLoop(null);
    controls.dispose();
    renderer.dispose();
    dom.remove();
  }

  return {
    setTexture,
    setBodyVisible,
    setHighlight,
    resetView,
    dispose,
    camera,
    controls,
    scene,
    isBodyVisible: () => mannequin.visible,
  };
}
