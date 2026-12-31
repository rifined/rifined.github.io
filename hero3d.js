// Landing: 3D objects on a tilted ring around the name.
// The canvas behind the name draws the far half of the ring, the canvas in front of it the near half.
// Both draw straight to the screen, so nothing is copied between canvases.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const landing = document.querySelector(".landing");
const back = document.getElementById("ring-back");
const front = document.getElementById("ring-front");
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

// file, base rotation [x, y, z], relative size, material ("brand" keeps the file's own colors), width, height and depth of the model
const UP = [Math.PI / 2, 0, 0];
const OBJECTS = [
  ["skarv-console.glb", [0, 0, 0], 1.3, "brand", [1, 0.386, 0.099]],
  ["bonch.glb", UP, 1.0, "brand", [1, 0.362, 0.072]],
  ["ab.glb", UP, 0.9, "chrome", [1, 0.472, 0.09]],
  ["vist.glb", UP, 0.75, "brand", [1, 0.846, 0.104]],
  ["sel.glb", UP, 0.7, "brand", [0.96, 1, 0.1]],
  ["cyberbonch.glb", UP, 0.85, "brand", [1, 0.523, 0.104]],
  ["abdesign.glb", UP, 1.05, "chrome", [1, 0.554, 0.056]],
  ["fortuna.glb", UP, 0.6, "brand", [0.943, 1, 0.068]],
  ["trainx.glb", UP, 1.05, "brand", [1, 0.268, 0.108]],
  ["tdk.glb", UP, 0.65, "brand", [0.894, 1, 0.09]],
  ["dushechkina.glb", UP, 0.7, "brand", [0.5, 1, 0.104]],
  ["enhavor.glb", UP, 0.7, "brand", [1, 1, 0.09]],
];

let glBack, glFront;
if (back && front) {
  try {
    const on = (canvas) => new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
    glBack = on(back);
    glFront = on(front);
  } catch (e) {
    glBack = null;
  }
}

if (glBack && glFront) {
  for (const r of [glBack, glFront]) {
    r.setClearColor(0x000000, 0);
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
  }

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd8d4cc, 0.6));
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(-3, 5, 6);
  scene.add(key);

  // A wide lens close to the ring: far objects stay small behind the name, near ones fly past
  // the viewer several times bigger and leave the frame.
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
  const CAM = 6.9;
  camera.position.set(0, 0, CAM);

  const ring = new THREE.Group();
  scene.add(ring);

  // Chrome is seen close up now, so it reflects its own studio: a dark room with long light panels.
  const studio = new THREE.Scene();
  studio.background = new THREE.Color(0x4a4d52);
  const panel = (w, h, x, y, z, power) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color().setScalar(power), side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    studio.add(m);
  };
  // many narrow panels: even a flat face always catches a light and a dark band
  panel(14, 1.6, 0, 6, 6, 1.5);
  panel(14, 0.7, 0, 3.4, 9, 0.9);
  panel(14, 1.1, 0, 0.6, 10, 0.62);
  panel(14, 0.8, 0, -2.2, 9, 0.3);
  panel(14, 1.4, 0, -5, 7, 0.9);
  panel(1.6, 14, -8, 0, 4, 1.4);
  panel(1.2, 14, 8, 0, 5, 1.2);
  panel(16, 8, 0, -9, 0, 0.08);
  // reflections live inside one renderer, so each of the two makes its own
  const light = new Map([glBack, glFront].map((r) => {
    const pmrem = new THREE.PMREMGenerator(r);
    return [r, { room: pmrem.fromScene(new RoomEnvironment(), 0.04).texture, chrome: pmrem.fromScene(studio, 0.02).texture }];
  }));
  function useLight(r) {
    scene.environment = light.get(r).room;
    mats.chrome.envMap = light.get(r).chrome;
  }

  const items = [];
  const originals = new Map();
  const mats = {
    chrome: new THREE.MeshStandardMaterial({ color: 0xe2e4e8, metalness: 1, roughness: 0.14, envMap: light.get(glBack).chrome, envMapIntensity: 1 }),
    clay: new THREE.MeshStandardMaterial({ color: 0xebe9e4, metalness: 0, roughness: 0.7, envMapIntensity: 0.8 }),
  };
  function applyMaterial(obj, kind, logo) {
    obj.traverse((m) => {
      if (!m.isMesh) return;
      if (kind === "brand") {
        m.material = originals.get(m);
        if (logo) {
          // flat logos keep the exact brand color: no film curve, less light from the room
          m.material.toneMapped = false;
          m.material.envMapIntensity = 0.72;
          m.material.roughness = 0.6;
        } else {
          m.material.envMapIntensity = 0.9;
        }
      } else {
        m.material = mats[kind];
      }
    });
  }

  const loader = new GLTFLoader();
  OBJECTS.forEach(([file, rot, size, kind], i) => {
    loader.load(new URL("models/" + file + new URL(import.meta.url).search, import.meta.url).href, (g) => {
      const obj = g.scene;
      obj.traverse((m) => {
        if (!m.isMesh) return;
        originals.set(m, m.material);
      });
      obj.rotation.set(rot[0], rot[1], rot[2]);
      const half = new THREE.Box3().setFromObject(obj).getSize(new THREE.Vector3()).multiplyScalar(0.5);
      const spin = new THREE.Group();
      spin.add(obj);
      const pivot = new THREE.Group();
      pivot.add(spin);
      pivot.userData = { spinSpeed: 0.12 + (i % 3) * 0.06, born: performance.now(),
        phase: (i / OBJECTS.length) * Math.PI * 6, lean: 0.2 * Math.sin(i * 1.7) };
      pivot.scale.setScalar(0.0001);
      ring.add(pivot);
      applyMaterial(obj, kind, file !== "skarv-console.glb");
      for (const r of [glBack, glFront]) { // prepared in both canvases now, so the first pass by the name does not stutter
        useLight(r);
        r.compile(obj, camera, scene);
        obj.traverse((m) => { if (m.isMesh && m.material.map) r.initTexture(m.material.map); });
      }
      items.push({ pivot, spin, half, index: i, yaw: 0, pitch: 0, flip: 0, screen: null });
    });
  });

  // pointer and time -----------------------------------------------------------------------------
  let W = 0, H = 0, quality = 1, radiusX = 4, radiusZ = 2, unit = 1, tiltBase = 0.38, liftScale = 0.5, boost = 0.2;
  const portraitScreen = () => landing.clientWidth < landing.clientHeight;
  function resize() {
    W = landing.clientWidth;
    H = landing.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2) * quality;
    for (const r of [glBack, glFront]) {
      r.setPixelRatio(dpr);
      r.setSize(W, H, false);
    }
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    // visible half-width at z=0 in world units
    const halfH = Math.tan((camera.fov * Math.PI) / 360) * CAM;
    const halfW = halfH * camera.aspect;
    const portrait = portraitScreen();
    radiusX = portrait ? halfW * 1.45 : Math.min(halfW * 0.92, halfH * 1.9);
    radiusZ = portrait ? 3.95 : 4.1;
    tiltBase = portrait ? 0.35 : 0.36;
    ring.position.y = portrait ? 0.66 : 0.56;
    liftScale = portrait ? 0 : 0.5;
    unit = portrait ? Math.max(0.74, Math.min(1, halfW * 0.52)) : Math.max(0.7, Math.min(1.1, radiusX / 4.4));
    boost = portrait ? 0.4 : 0.3; // extra growth of the nearest objects
    place(portrait);
  }

  // The logos are solid: each one gets a piece of the ring as wide as it really is, so two neighbours
  // never touch, whichever way they are turned. If they do not fit, the ring gets wider, then they get smaller.
  const TAU = Math.PI * 2, LEAN = 0.2, ROLL = -0.16, AIR = 0.07;
  const angles = OBJECTS.map((_, i) => (i / OBJECTS.length) * TAU);
  let drift = 0.1;
  const scaleAt = (i, close) => OBJECTS[i][2] * unit * 1.4 * (1 + boost * close);
  function spot(i, a) { // the round piece of floor a logo needs, seen from above: x, z, radius
    const close = Math.max(0, Math.sin(a)), [w, h, d] = OBJECTS[i][4];
    const x = Math.cos(a) * radiusX, y = LIFT[i] * unit * liftScale * (1 - 0.85 * close), z = Math.sin(a) * radiusZ;
    const up = x * Math.sin(ROLL) + y * Math.cos(ROLL);
    return [x * Math.cos(ROLL) - y * Math.sin(ROLL), up * Math.sin(tiltBase) + z * Math.cos(tiltBase),
            scaleAt(i, close) * (w / 2 + d / 2 + (h / 2) * Math.sin(LEAN))];
  }
  function stepBetween(i, j) { // the smallest angle at which two neighbours stay apart all the way round
    const free = (step) => {
      for (let a = 0; a < TAU; a += TAU / 90) {
        const p = spot(i, a), q = spot(j, a + step);
        if (Math.hypot(p[0] - q[0], p[1] - q[1]) < p[2] + q[2] + AIR) return false;
      }
      return true;
    };
    let lo = 0, hi = Math.PI * 0.6;
    for (let k = 0; k < 9; k++) { const mid = (lo + hi) / 2; if (free(mid)) hi = mid; else lo = mid; }
    return hi;
  }
  function place(portrait) {
    const widest = radiusX * (portrait ? 2.1 : 1.12);
    for (let k = 0; k < 40; k++) {
      const steps = OBJECTS.map((_, i) => stepBetween(i, (i + 1) % OBJECTS.length));
      const spare = TAU - steps.reduce((s, x) => s + x, 0);
      if (spare >= 0) {
        for (let i = 1; i < OBJECTS.length; i++) angles[i] = angles[i - 1] + steps[i - 1] + spare / OBJECTS.length;
        break;
      }
      if (radiusX < widest) radiusX = Math.min(widest, radiusX * 1.06);
      else unit *= 0.97;
    }
    drift = portrait ? 0.075 : 0.1;
  }
  const LIFT = OBJECTS.map((_, i) => (i % 2 ? 1 : -1) * (0.25 + (i % 3) * 0.12));
  resize();
  new ResizeObserver(() => { resize(); wake(); }).observe(landing);

  const DRIFT = reduce ? 0 : 1; // the calm turning, 0 when the visitor asked for less motion
  const ease = (rate, dt) => 1 - Math.exp(-rate * dt); // the same speed at 30, 60 and 120 frames a second

  let turn = 1.35, vel = DRIFT * drift, way = 1; // the ring starts with the Skarv console coming to the front
  let mouse = null, over = null; // the cursor and the logo under it
  let drag = null; // the finger or the mouse button that turns the ring

  // pixels on screen for one world unit at the front or the back of the ring
  const pxPerUnit = (z) => H / 2 / Math.tan((camera.fov * Math.PI) / 360) / (CAM - z);
  function hit(x, y) { // the nearest logo under the pointer
    let best = null;
    for (const it of items) {
      const s = it.screen;
      if (!s || Math.abs(x - s.x) > s.r * it.half.x + 8 || Math.abs(y - s.y) > s.r * it.half.y + 8) continue;
      if (!best || s.z > best.screen.z) best = it;
    }
    return best;
  }
  const at = (e) => { const r = landing.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  landing.addEventListener("pointerdown", (e) => {
    if (e.target.closest("a, button") || e.button) return;
    const [x, y] = at(e);
    const target = hit(x, y);
    const behind = target ? target.screen.z < 0 : y < H * 0.4;
    drag = { id: e.pointerId, x, y, x0: x, y0: y, t0: e.timeStamp, target, trail: [],
             // the logo stays under the finger: the far half of the ring moves the other way
             rate: (behind ? 1 : -1) / (radiusX * pxPerUnit((behind ? -1 : 1) * radiusZ * 0.9)) };
    if (e.pointerType === "mouse") landing.setPointerCapture(e.pointerId);
    wake();
  });
  landing.addEventListener("pointermove", (e) => {
    const [x, y] = at(e);
    if (e.pointerType === "mouse") mouse = { x, y };
    if (drag && drag.id === e.pointerId) {
      const dx = x - drag.x;
      drag.x = x; drag.y = y;
      drag.trail.push([e.timeStamp, dx]);
      turn += dx * drag.rate;
    }
    wake();
  });
  function release(e, cancelled) {
    if (!drag || drag.id !== e.pointerId) return;
    const d = drag;
    drag = null;
    const recent = d.trail.filter(([t]) => e.timeStamp - t < 130); // a finger that stopped before letting go does not throw
    const px = recent.reduce((s, r) => s + r[1], 0);
    const speed = recent.length ? (px * d.rate) / (Math.max(24, e.timeStamp - recent[0][0] + 16) / 1000) : 0; // radians a second
    const tap = !cancelled && Math.hypot(d.x - d.x0, d.y - d.y0) < 8 && e.timeStamp - d.t0 < 400;
    if (tap) {
      if (d.target && !reduce && !d.target.flip) d.target.flip = 0.0001; // a tap: the logo turns once around itself
    } else if (!cancelled && Math.abs(speed) > 0.05) { // a throw: the ring spins on and slows down by itself
      vel = Math.max(-7, Math.min(7, speed * 2));
      way = Math.sign(vel);
    }
  }
  window.addEventListener("pointerup", (e) => release(e, false));
  window.addEventListener("pointercancel", (e) => release(e, true)); // the page took over the finger to scroll
  landing.addEventListener("pointerleave", () => { mouse = null; });

  let visible = true, running = false, last = 0, lastInput = 0;
  function wake() { lastInput = performance.now(); loop(); }
  new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) loop(); }, { threshold: 0 }).observe(landing);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) loop(); });

  const v = new THREE.Vector3(), face = new THREE.Quaternion();
  function frame(now, dt) {
    over = mouse && !drag ? hit(mouse.x, mouse.y) : null;
    // held: still under the finger; under the cursor: slower; after a throw: back to the calm drift
    vel += ((drag ? 0 : DRIFT * drift * way * (over ? 0.3 : 1)) - vel) * ease(drag ? 9 : 1.15, dt);
    if (!drag) turn += vel * dt;

    ring.rotation.set(tiltBase, 0, -0.16);
    face.copy(ring.quaternion).invert();

    for (const it of items) {
      const u = it.pivot.userData;
      const a = angles[it.index] + turn;
      const close = Math.max(0, Math.sin(a)); // 1 right in front of the viewer, 0 at the sides and behind
      it.pivot.position.set(Math.cos(a) * radiusX, LIFT[it.index] * unit * liftScale * (1 - 0.85 * close), Math.sin(a) * radiusZ);
      it.pivot.quaternion.copy(face); // keep objects facing the viewer, the ring itself stays tilted
      const grow = Math.min(1, Math.max(0, now - u.born) / 900);
      u.hand = (u.hand || 0) + ((it === over ? 1 : 0) - (u.hand || 0)) * ease(7, dt);
      const s = scaleAt(it.index, close) * (1 - Math.pow(1 - grow, 3));
      it.pivot.scale.setScalar(Math.max(0.0001, s));

      // sway instead of a full turn, so lettering is never seen mirrored from the back
      if (!reduce) u.phase += u.spinSpeed * dt * (1 - 0.8 * u.hand);
      const sway = Math.sin(u.phase) * (0.85 - 0.4 * close) * (1 - 0.85 * u.hand);
      // under the cursor it looks at the cursor
      const look = (d) => Math.max(-0.9, Math.min(0.9, d));
      it.yaw += ((it === over ? look((mouse.x - it.screen.x) / it.screen.r * 0.9) : 0) - it.yaw) * ease(6, dt);
      it.pitch += ((it === over ? look((mouse.y - it.screen.y) / it.screen.r * 0.2) * 0.25 : 0) - it.pitch) * ease(6, dt);
      if (it.flip) it.flip = it.flip + dt / 1.3 < 1 ? it.flip + dt / 1.3 : 0;
      const f = it.flip, whole = f ? TAU * f * f * (3 - 2 * f) : 0;
      it.spin.rotation.set(Math.max(-LEAN, Math.min(LEAN, u.lean + it.pitch)), sway + it.yaw + whole, 0);
    }
    ring.updateMatrixWorld(true);
    camera.updateMatrixWorld();
    for (const it of items) {
      it.pivot.getWorldPosition(v);
      const z = v.z, depth = CAM - z;
      v.project(camera);
      it.screen = { x: (v.x * 0.5 + 0.5) * W, y: (-v.y * 0.5 + 0.5) * H, z, r: (it.pivot.scale.x * H) / 2 / Math.tan((camera.fov * Math.PI) / 360) / depth };
    }
    // far half behind the name, near half in front of it: each half has its own canvas, nothing is copied
    for (const r of [glBack, glFront]) {
      for (const it of items) it.pivot.visible = r === glBack ? it.screen.z < 0 : it.screen.z >= 0;
      useLight(r);
      r.render(scene, camera);
    }
  }

  // a slow device gets a slightly smaller picture instead of a jerky one
  const watch = { n: 0, sum: 0, before: 0, done: false };
  function adapt(dt) {
    if (watch.done || items.length < OBJECTS.length || performance.now() - items[items.length - 1].pivot.userData.born < 2000 || dt > 0.2) return;
    watch.n++; watch.sum += dt;
    if (watch.n < 50) return;
    const avg = watch.sum / watch.n;
    watch.n = watch.sum = 0;
    if (watch.before && avg > watch.before * 0.88) { quality = Math.min(1, quality / 0.78); resize(); watch.done = true; return; } // did not help
    if (avg < 0.026 || quality < 1) { watch.done = true; return; }
    watch.before = avg;
    quality *= 0.78;
    resize();
  }

  function loop() {
    if (running) return;
    running = true;
    last = 0;
    const tick = (t) => {
      if (!visible || document.hidden) { running = false; return; }
      const real = last ? (t - last) / 1000 : 0.016;
      last = t;
      adapt(real);
      frame(t, Math.min(real, 0.05));
      if (reduce && items.length === OBJECTS.length && performance.now() - Math.max(lastInput, items[items.length - 1].pivot.userData.born) > 2500) { running = false; return; }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  loop();
}
