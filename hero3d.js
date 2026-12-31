// Landing: 3D objects on a tilted ring around the name.
// One offscreen WebGL renderer draws the far half of the ring into a canvas
// behind the name and the near half into a canvas in front of it.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const landing = document.querySelector(".landing");
const back = document.getElementById("ring-back");
const front = document.getElementById("ring-front");
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

// file, base rotation [x, y, z], relative size, material ("brand" keeps the file's own colors)
const UP = [Math.PI / 2, 0, 0];
const OBJECTS = [
  ["skarv-console.glb", [0, 0, 0], 1.3, "brand"],
  ["bonch.glb", UP, 1.0, "brand"],
  ["ab.glb", UP, 0.9, "chrome"],
  ["vist.glb", UP, 0.75, "brand"],
  ["sel.glb", UP, 0.7, "brand"],
  ["cyberbonch.glb", UP, 0.85, "brand"],
  ["abdesign.glb", UP, 1.05, "chrome"],
  ["fortuna.glb", UP, 0.7, "brand"],
  ["trainx.glb", UP, 1.05, "brand"],
  ["tdk.glb", UP, 0.65, "brand"],
  ["dushechkina.glb", UP, 0.7, "brand"],
  ["enhavor.glb", UP, 0.7, "brand"],
];

let gl;
try {
  gl = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
} catch (e) {
  gl = null;
}

if (gl && back && front) {
  gl.setClearColor(0x000000, 0);
  gl.outputColorSpace = THREE.SRGBColorSpace;
  gl.toneMapping = THREE.ACESFilmicToneMapping;
  gl.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(gl);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd8d4cc, 0.6));
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(-3, 5, 6);
  scene.add(key);

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  camera.position.set(0, 0, 12);

  const ring = new THREE.Group();
  scene.add(ring);

  const items = [];
  const originals = new Map();
  const mats = {
    chrome: new THREE.MeshStandardMaterial({ color: 0xf4f4f4, metalness: 1, roughness: 0.24, envMapIntensity: 2.2 }),
    clay: new THREE.MeshStandardMaterial({ color: 0xebe9e4, metalness: 0, roughness: 0.7, envMapIntensity: 0.8 }),
  };
  function applyMaterial(obj, kind) {
    obj.traverse((m) => {
      if (!m.isMesh) return;
      if (kind === "brand") {
        m.material = originals.get(m);
        m.material.envMapIntensity = 0.9;
      } else {
        m.material = mats[kind];
      }
    });
  }

  const loader = new GLTFLoader();
  OBJECTS.forEach(([file, rot, size, kind], i) => {
    loader.load(new URL("models/" + file, import.meta.url).href, (g) => {
      const obj = g.scene;
      obj.traverse((m) => { if (m.isMesh) originals.set(m, m.material); });
      obj.rotation.set(rot[0], rot[1], rot[2]);
      const spin = new THREE.Group();
      spin.add(obj);
      const pivot = new THREE.Group();
      pivot.add(spin);
      pivot.userData = { angle: (i / OBJECTS.length) * Math.PI * 2, lift: (i % 2 ? 1 : -1) * (0.25 + (i % 3) * 0.12), size, spinSpeed: 0.12 + (i % 3) * 0.06, born: performance.now() };
      spin.rotation.x = 0.25 * Math.sin(i * 1.7);
      pivot.scale.setScalar(0.0001);
      ring.add(pivot);
      items.push({ pivot, spin });
      applyMaterial(obj, kind);
    });
  });

  let W = 0, H = 0, dpr = 1, radiusX = 4, radiusZ = 2, unit = 1, tiltBase = 0.42, liftScale = 1;
  const ctxB = back.getContext("2d");
  const ctxF = front.getContext("2d");

  const portraitScreen = () => landing.clientWidth < landing.clientHeight;
  function resize() {
    W = landing.clientWidth;
    H = landing.clientHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    for (const c of [back, front]) {
      c.width = Math.round(W * dpr);
      c.height = Math.round(H * dpr);
    }
    gl.setPixelRatio(dpr);
    gl.setSize(W, H, false);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    // visible half-width at z=0 in world units
    const halfH = Math.tan((camera.fov * Math.PI) / 360) * camera.position.z;
    const halfW = halfH * camera.aspect;
    radiusX = portraitScreen() ? halfW * 0.88 : Math.min(halfW * 0.6, halfH * 1.55);
    // portrait screens: tip the ring up so it runs above and below the name
    const portrait = camera.aspect < 1;
    // on a phone the ring is tipped up into an oval a bit wider than it is tall
    tiltBase = portrait ? 1.0 : 0.42;
    radiusZ = portrait ? (radiusX * 0.72) / Math.sin(tiltBase) : radiusX * 0.6;
    liftScale = portrait ? 0 : 1;
    unit = Math.max(0.46, Math.min(1.25, radiusX / 3.3));
  }
  resize();
  new ResizeObserver(resize).observe(landing);

  // pointer: gentle tilt, drag to turn the ring
  let tiltX = 0, tiltY = 0, targetX = 0, targetY = 0, px = -9999, py = -9999, pointerIn = false;
  landing.addEventListener("pointerleave", () => { pointerIn = false; targetX = 0; targetY = 0; });
  const proj = new THREE.Vector3();
  const REACH = 170; // px around the cursor that pushes objects away
  let turn = 0, vel = reduce ? 0 : 0.0016, dragging = false, lastX = 0;
  landing.addEventListener("pointermove", (e) => {
    const r = landing.getBoundingClientRect();
    px = e.clientX - r.left;
    py = e.clientY - r.top;
    pointerIn = true;
    targetX = (py / r.height - 0.5) * 0.45;
    targetY = (px / r.width - 0.5) * 0.7;
    if (dragging) {
      const dx = e.clientX - lastX;
      lastX = e.clientX;
      turn += dx * 0.004;
      vel = dx * 0.0006;
    }
  });
  landing.addEventListener("pointerdown", (e) => {
    if (e.target.closest("a, button")) return;
    dragging = true;
    lastX = e.clientX;
  });
  window.addEventListener("pointerup", () => { dragging = false; });

  let visible = true;
  new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) loop(); }, { threshold: 0 }).observe(landing);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) loop(); });

  const v = new THREE.Vector3();
  let running = false;
  function frame(now) {
    tiltX += (targetX - tiltX) * 0.05;
    tiltY += (targetY - tiltY) * 0.05;
    if (!dragging) {
      const base = reduce ? 0 : 0.0016;
      vel += (base - vel) * 0.02;
      turn += vel;
    }
    ring.rotation.set(tiltBase + tiltX, tiltY * 0.5, -0.16);
    ring.updateMatrix();
    const face = ring.quaternion.clone().invert();

    for (const it of items) {
      const u = it.pivot.userData;
      const a = u.angle + turn;
      it.pivot.position.set(Math.cos(a) * radiusX, u.lift * unit * liftScale, Math.sin(a) * radiusZ);
      it.pivot.quaternion.copy(face); // keep objects facing the viewer, the ring itself stays tilted
      const grow = Math.min(1, (now - u.born) / 900);
      const ease = 1 - Math.pow(1 - grow, 3);
      // cursor: objects near it step aside, grow a little and spin faster
      it.pivot.getWorldPosition(proj);
      proj.project(camera);
      const sx = (proj.x * 0.5 + 0.5) * W, sy = (-proj.y * 0.5 + 0.5) * H;
      const dx = sx - px, dy = sy - py, d = Math.hypot(dx, dy) || 1;
      const near = pointerIn ? Math.max(0, 1 - d / REACH) : 0;
      u.near = (u.near || 0) + (near - (u.near || 0)) * 0.12;
      const s = u.size * unit * 1.4 * ease * (1 + 0.22 * u.near);
      it.pivot.scale.setScalar(s);
      const push = (u.near * 0.9) / s;
      it.spin.position.set((dx / d) * push, (-dy / d) * push, 0);
      // sway instead of a full turn, so lettering is never seen mirrored from the back
      if (!reduce) {
        u.phase = (u.phase || u.angle * 3) + u.spinSpeed * 0.016 * (1 + 3 * u.near);
        it.spin.rotation.y = Math.sin(u.phase) * 0.85;
      }
    }
    ring.updateMatrixWorld(true);

    // far half behind the name, near half in front of it
    for (const pass of [0, 1]) {
      for (const it of items) {
        it.pivot.getWorldPosition(v);
        it.pivot.visible = pass === 0 ? v.z < 0 : v.z >= 0;
      }
      gl.render(scene, camera);
      const ctx = pass === 0 ? ctxB : ctxF;
      ctx.clearRect(0, 0, back.width, back.height);
      ctx.drawImage(gl.domElement, 0, 0);
    }
  }

  function loop() {
    if (running) return;
    running = true;
    const tick = (t) => {
      if (!visible || document.hidden) { running = false; return; }
      frame(t);
      if (reduce && items.length === OBJECTS.length && performance.now() - items[items.length - 1].pivot.userData.born > 1000) { running = false; return; }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  loop();
}
