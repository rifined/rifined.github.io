// Landing: 3D logos float in the space around the name, collide and can be thrown.
// One canvas is behind the name, the other in front of it.
// Both draw straight to the screen, so nothing is copied between canvases.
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
  ["fortuna.glb", UP, 0.6, "brand"],
  ["trainx.glb", UP, 1.05, "brand"],
  ["tdk.glb", UP, 0.65, "brand"],
  ["dushechkina.glb", UP, 0.7, "brand"],
  ["enhavor.glb", UP, 0.7, "brand"],
  ["transit.glb", UP, 0.85, "brand"],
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
  scene.add(new THREE.HemisphereLight(0xffffff, 0xe6e3dc, 0.85));
  const key = new THREE.DirectionalLight(0xffffff, 1.15);
  key.position.set(-3, 5, 6);
  scene.add(key);

  // A wide lens: far objects stay small behind the name, near ones are several times bigger and leave the frame.
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
  const CAM = 6.9;
  camera.position.set(0, 0, CAM);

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
      const body = makeBody(bands(obj, file === "skarv-console.glb" ? 1 : 6));
      const pivot = new THREE.Group();
      pivot.add(obj);
      pivot.scale.setScalar(0.0001);
      scene.add(pivot);
      applyMaterial(obj, kind, file !== "skarv-console.glb");
      for (const r of [glBack, glFront]) { // prepared in both canvases now, so the first pass by the name does not stutter
        useLight(r);
        r.compile(obj, camera, scene);
        obj.traverse((m) => { if (m.isMesh && m.material.map) r.initTexture(m.material.map); });
      }
      const it = { pivot, body, index: i, born: performance.now(), pace: 0.8 + (i % 4) * 0.13, sway: 0.35 + (i % 3) * 0.12 };
      sizeBody(body, sizeOf(i));
      place(it);
      items.push(it);
      bodies.push(body);
    });
  });

  // The logos are solid bodies without weight. They drift, hit each other and the name, and bounce off.
  // A body is a few boxes: the outline of the logo cut into horizontal bands.
  const bodies = [];
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const SKIN = 0.02; // the boxes are a little bigger than the logo, so what you see never touches first
  const CRUISE = reduce ? 0 : 0.55, FAST = 9; // speeds, units a second
  const KEEP = 0.6, HOME = 0.06; // how much of a logo the edge of the frame holds back, and the pull to the middle
  const BACK = -2.6, FRONT = 3.1; // how deep the space is; the name stands at 0, the camera at CAM

  function bands(obj, n) { // the outline of a model: n horizontal strips, each as wide as the logo is there
    obj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(obj), y0 = box.min.y, step = (box.max.y - y0) / n;
    const out = Array.from({ length: n }, () => [Infinity, -Infinity]);
    const p = [V(), V(), V()];
    const add = (k, x) => { if (x < out[k][0]) out[k][0] = x; if (x > out[k][1]) out[k][1] = x; };
    obj.traverse((m) => {
      if (!m.isMesh) return;
      const pos = m.geometry.attributes.position, idx = m.geometry.index, count = idx ? idx.count : pos.count;
      for (let i = 0; i < count; i += 3) {
        for (let j = 0; j < 3; j++) p[j].fromBufferAttribute(pos, idx ? idx.getX(i + j) : i + j).applyMatrix4(m.matrixWorld);
        for (let j = 0; j < 3; j++) {
          const a = p[j], b = p[(j + 1) % 3], lo = Math.min(a.y, b.y), hi = Math.max(a.y, b.y);
          for (let k = Math.max(0, Math.floor((lo - y0) / step - 1e-6)); k < n && y0 + k * step <= hi; k++) {
            for (const y of [Math.max(lo, y0 + k * step), Math.min(hi, y0 + (k + 1) * step)]) {
              add(k, hi - lo < 1e-9 ? a.x : a.x + (b.x - a.x) * Math.max(0, Math.min(1, (y - a.y) / (b.y - a.y)))); // never past the ends of the edge
              if (hi - lo < 1e-9) add(k, b.x);
            }
          }
        }
      }
    });
    const z = (box.min.z + box.max.z) / 2, d = (box.max.z - box.min.z) / 2;
    return out.map(([l, r], k) => ({ c: V((l + r) / 2, y0 + (k + 0.5) * step, z), h: [(r - l) / 2, step / 2, d] })).filter((b) => b.h[0] > 0);
  }

  function makeBody(shape, still) {
    return { p: V(), v: V(), w: V(), q: new THREE.Quaternion(), ax: [V(1), V(0, 1), V(0, 0, 1)], still, shape,
             boxes: shape.map((b) => ({ h: [0, 0, 0], c: V(), at: V(), r: 0 })), im: 0, ii: 0, r: 0, s: 1 };
  }
  function sizeBody(b, s) {
    b.s = s; b.r = 0;
    b.wide = Math.max(...b.shape.map((f) => Math.abs(f.c.x) + f.h[0])) * s;
    b.tall = Math.max(...b.shape.map((f) => Math.abs(f.c.y) + f.h[1])) * s;
    let area = 0;
    b.shape.forEach((f, i) => {
      const o = b.boxes[i];
      o.c.copy(f.c).multiplyScalar(s);
      for (let k = 0; k < 3; k++) o.h[k] = f.h[k] * s + SKIN;
      o.r = Math.hypot(...o.h);
      b.r = Math.max(b.r, o.c.length() + o.r);
      area += 4 * o.h[0] * o.h[1];
    });
    if (!b.still) { b.im = 1 / area; b.ii = b.im * 3.2 / (b.r * b.r); }
    turnBody(b);
  }
  function turnBody(b) { // where the boxes are now
    const { x, y, z, w } = b.q;
    b.ax[0].set(1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w));
    b.ax[1].set(2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w));
    b.ax[2].set(2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y));
    for (const o of b.boxes) o.at.copy(b.p).addScaledVector(b.ax[0], o.c.x).addScaledVector(b.ax[1], o.c.y).addScaledVector(b.ax[2], o.c.z);
  }

  // Do two boxes overlap? Looks for a gap along the 15 directions where one can be; without a gap
  // returns how deep they sit in each other and which way is the shortest out (from A to B).
  const gap = V(), axis = V();
  function overlap(A, a, B, b, best) {
    gap.subVectors(b.at, a.at);
    let depth = Infinity;
    const test = (n, bias) => {
      const d = gap.dot(n);
      const reach = a.h[0] * Math.abs(A.ax[0].dot(n)) + a.h[1] * Math.abs(A.ax[1].dot(n)) + a.h[2] * Math.abs(A.ax[2].dot(n))
                  + b.h[0] * Math.abs(B.ax[0].dot(n)) + b.h[1] * Math.abs(B.ax[1].dot(n)) + b.h[2] * Math.abs(B.ax[2].dot(n));
      const deep = reach - Math.abs(d);
      if (deep <= 0) return false;
      if (deep * bias < depth) { depth = deep * bias; best.depth = deep; best.n.copy(n).multiplyScalar(d < 0 ? -1 : 1); }
      return true;
    };
    for (const n of A.ax) if (!test(n, 1)) return false;
    for (const n of B.ax) if (!test(n, 1)) return false;
    for (const i of A.ax) for (const j of B.ax) {
      axis.crossVectors(i, j);
      const l = axis.length();
      if (l < 0.02) continue;
      if (!test(axis.multiplyScalar(1 / l), 1.05)) return false;
    }
    return true;
  }
  // the corner, edge or face of a box that looks along n
  function feature(B, b, n, out) {
    out.copy(b.at);
    let free = 0;
    for (let k = 0; k < 3; k++) {
      const d = B.ax[k].dot(n);
      if (Math.abs(d) < 0.06) free++;
      else out.addScaledVector(B.ax[k], Math.sign(d) * b.h[k]);
    }
    return free;
  }
  function clampInto(B, b, p) {
    axis.subVectors(p, b.at);
    const l = B.ax.map((n, k) => Math.max(-b.h[k], Math.min(b.h[k], axis.dot(n))));
    p.copy(b.at);
    B.ax.forEach((n, k) => p.addScaledVector(n, l[k]));
  }

  const found = { depth: 0, n: V() }, worst = { depth: 0, n: V(), a: null, b: null };
  const pa = V(), pb = V(), ra = V(), rb = V(), rel = V(), tmp = V(), back3 = V(), qd = new THREE.Quaternion();
  let hits = 0; // counted for checks
  function collide(A, B) {
    if (A.p.distanceToSquared(B.p) > (A.r + B.r) ** 2) return;
    worst.depth = 0;
    for (const a of A.boxes) for (const b of B.boxes) {
      if (a.at.distanceToSquared(b.at) > (a.r + b.r) ** 2) continue;
      if (overlap(A, a, B, b, found) && found.depth > worst.depth) { worst.depth = found.depth; worst.n.copy(found.n); worst.a = a; worst.b = b; }
    }
    if (!worst.depth) return;
    const { n, a, b, depth } = worst;
    // the point of contact: the smaller of the two features, held inside the other box
    back3.copy(n).negate();
    const fa = feature(A, a, n, pa), fb = feature(B, b, back3, pb);
    if (fb <= fa) { clampInto(A, a, pb); pa.copy(pb); } else clampInto(B, b, pa);
    ra.subVectors(pa, A.p); rb.subVectors(pa, B.p);

    const ima = A.im * (A.held ? 0.12 : 1), imb = B.im * (B.held ? 0.12 : 1), sum = ima + imb;
    if (!sum) return;
    A.p.addScaledVector(n, (-depth * ima) / sum);
    B.p.addScaledVector(n, (depth * imb) / sum);

    rel.copy(B.v).add(tmp.crossVectors(B.w, rb)).sub(A.v).sub(tmp.crossVectors(A.w, ra));
    const vn = rel.dot(n);
    if (vn < 0) {
      const ka = tmp.crossVectors(ra, n).lengthSq() * A.ii, kb = tmp.crossVectors(rb, n).lengthSq() * B.ii;
      const j = (-(1 + 0.85) * vn) / (sum + ka + kb);
      A.v.addScaledVector(n, -j * ima); A.w.addScaledVector(tmp.crossVectors(ra, n), -j * A.ii);
      B.v.addScaledVector(n, j * imb); B.w.addScaledVector(tmp.crossVectors(rb, n), j * B.ii);
      if (vn < -0.12) hits++;
    }
    turnBody(A); turnBody(B);
  }

  // space and sizes --------------------------------------------------------------------------------
  let W = 0, H = 0, quality = 1, unit = 1;
  const TAN = Math.tan((camera.fov * Math.PI) / 360);
  const nameEl = landing.querySelector(".name");
  let letters = null, lines = []; // the name is solid too
  const sizeOf = (i) => OBJECTS[i][2] * unit;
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
    const portrait = W < H, half = TAN * CAM * camera.aspect;
    unit = portrait ? Math.max(1.25, Math.min(1.8, half * 0.85)) : Math.max(1.3, Math.min(2.1, half * 0.415));
    for (const it of items) sizeBody(it.body, sizeOf(it.index));
    placeName();
  }
  function placeName() {
    if (!nameEl) return;
    const box = landing.getBoundingClientRect(), px = (2 * TAN * CAM) / H, cap = parseFloat(getComputedStyle(nameEl).fontSize) * 0.74;
    const range = document.createRange();
    range.selectNodeContents(nameEl);
    const rows = [];
    for (const r of range.getClientRects()) {
      if (r.width < 4) continue;
      const y = (r.top + r.bottom) / 2, line = rows.find((l) => Math.abs(l.y - y) < cap * 0.4);
      if (line) { line.l = Math.min(line.l, r.left); line.r = Math.max(line.r, r.right); } else rows.push({ y, l: r.left, r: r.right });
    }
    const shape = rows.map((l) => ({ c: V(((l.l + l.r) / 2 - box.left - W / 2) * px, (H / 2 - (l.y - box.top)) * px, 0), h: [((l.r - l.l) / 2) * px, (cap / 2) * px, 0.06] }));
    letters = shape.length ? makeBody(shape, true) : null;
    if (letters) sizeBody(letters, 1);
    lines = shape.map((f) => ({ p: f.c, v: V(), wide: f.h[0], tall: f.h[1], still: true }));
  }

  // how far from the middle a logo may go: its far side only just passes the edge of the frame
  const limit = (half, size) => Math.max(half * 0.2, half - size * KEEP);

  // the first places: the console in front, its place is kept while it loads, the rest wherever there is room
  const LEAD = [0.12, -0.62];
  function lead() {
    const z = floor(LEAD[1]), d = CAM - z, s = sizeOf(0);
    return { p: V(LEAD[0] * TAN * camera.aspect * d, LEAD[1] * TAN * d, z), wide: s * 0.5, tall: s * 0.2 };
  }
  function place(it) {
    const b = it.body, rand = (n) => { const x = Math.sin((it.index + 1) * 78.233 + n * 37.719) * 43758.5453; return x - Math.floor(x); };
    for (let k = 0; k < 600; k++) { // no overlap on the screen; after many tries a small one will do
      if (it.index === 0) { b.p.copy(lead().p); break; }
      const y = (rand(k * 3 + 2) * 2 - 1) * 0.9, z = floor(y), d = CAM - z, room = k < 300 ? 1.05 : 0.8;
      const mx = limit(TAN * camera.aspect * d, b.wide), my = limit(TAN * d, b.tall);
      b.p.set((rand(k * 3 + 1) * 2 - 1) * mx, Math.max(-my, Math.min(my, y * TAN * d)), z);
      const clear = (o) => Math.max(Math.abs(o.p.x / (CAM - o.p.z) - b.p.x / d) / (o.wide / (CAM - o.p.z) + b.wide / d), Math.abs(o.p.y / (CAM - o.p.z) - b.p.y / d) / (o.tall / (CAM - o.p.z) + b.tall / d)) > room;
      if (bodies.every(clear) && lines.every(clear) && clear(lead())) break;
    }
    const a = rand(901) * Math.PI * 2;
    b.v.set(Math.cos(a), Math.sin(a) * 0.7, (rand(902) - 0.5) * 1.4).setLength(CRUISE);
    if (it.index === 0) b.v.setLength(CRUISE * 0.4); // the console stays in view a little longer
    turnBody(b);
  }

  const floor = (y) => (y > 0 ? Math.max(-1, -y) * 2.1 : Math.min(1, -y) * 3.2); // depth by the height on the screen, -1 to 1

  // Two logos that come together on the screen should really hit, not slide past at different depths.
  // Before they meet, both move to the same depth; if one is already in front of the other, they drift apart.
  function meet(A, B, dt) {
    const da = CAM - A.p.z, db = CAM - B.p.z;
    const dx = B.p.x / db - A.p.x / da, dy = B.p.y / db - A.p.y / da, dz = B.p.z - A.p.z;
    const ux = Math.abs(dx) / (A.wide / da + B.wide / db), uy = Math.abs(dy) / (A.tall / da + B.tall / db), u = Math.max(ux, uy);
    if (u > 1.9) return;
    const a = A.held || A.still ? 0 : B.held || B.still ? 1 : 0.5, b = B.held || B.still ? 0 : a === 1 ? 0 : a === 0 ? 1 : 0.5;
    if (u > 0.92) {
      const f = Math.sign(dz) * Math.min(1, Math.abs(dz)) * 11 * dt * (1.9 - u);
      A.v.z += f * a; B.v.z -= f * b;
    } else if (Math.abs(dz) > 0.15) {
      const f = 5.5 * (1 - u * 0.7) * dt, k = ux > uy ? "x" : "y", s = Math.sign(k === "x" ? dx : dy) || 1;
      A.v[k] -= s * f * a; B.v[k] += s * f * b;
    }
  }

  // one small step of time -------------------------------------------------------------------------
  const face = new THREE.Quaternion(), euler = new THREE.Euler();
  let clock = 0;
  function step(dt) {
    clock += dt;
    if (CRUISE) for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) meet(bodies[i], bodies[j], dt);
      if (letters) for (const l of lines) meet(bodies[i], l, dt);
    }
    for (const it of items) {
      const b = it.body, hh = TAN * (CAM - b.p.z), hw = hh * camera.aspect;
      if (b.held) {
        // the logo goes to the finger as fast as a real thing could, and pushes the others out of the way
        tmp.subVectors(grab.to, b.p).multiplyScalar(16).clampLength(0, FAST * 1.6);
        b.v.lerp(tmp, 1 - Math.exp(-30 * dt));
      } else {
        // the edges of the frame are soft: a logo leans over them a little and comes back
        const wall = (x, max) => (Math.abs(x) > max ? -Math.sign(x) * (Math.abs(x) - max) * 5 : 0);
        b.v.x += (wall(b.p.x, limit(hw, b.wide)) - b.p.x * HOME) * dt;
        b.v.y += (wall(b.p.y, limit(hh, b.tall)) - b.p.y * HOME * 0.5) * dt;
        b.v.z += (b.p.z > FRONT ? (FRONT - b.p.z) * 5 : b.p.z < BACK ? (BACK - b.p.z) * 5 : 0) * dt;
        // the space is tilted: far and small at the top, right in front of the viewer at the bottom
        b.v.z += ((floor(b.p.y / hh) + 0.35 * Math.sin(clock * 0.23 + it.index * 2.4) - b.p.z) * 2.2 - b.v.z * 1.6) * dt * (CRUISE ? 1 : 0);
        // nothing stops and nothing races for long: every speed comes back to a calm flight
        const speed = b.v.length();
        if (speed > 1e-4) b.v.multiplyScalar(1 + ((CRUISE * it.pace - speed) / speed) * (1 - Math.exp(-(speed > CRUISE ? 0.7 : 0.5) * dt)));
        b.v.clampLength(0, FAST);
      }
      b.p.addScaledVector(b.v, dt);

      // after a hit it tumbles, then slowly turns its face back to the viewer
      const t = clock * it.sway + it.index * 1.9, m = CRUISE ? 1 : 0.6;
      euler.set(0.16 * Math.sin(t * 0.8 + 1) * m, 0.5 * Math.sin(t) * m, 0.1 * Math.sin(t * 0.6 + 2) * m);
      if (b.held) euler.set(Math.max(-0.5, Math.min(0.5, -b.v.y * 0.07)), Math.max(-0.6, Math.min(0.6, b.v.x * 0.08)), 0);
      face.setFromEuler(euler);
      qd.copy(b.q).conjugate().premultiply(face);
      if (qd.w < 0) qd.set(-qd.x, -qd.y, -qd.z, -qd.w);
      const s = Math.sqrt(Math.max(0, 1 - qd.w * qd.w)), angle = 2 * Math.acos(Math.min(1, qd.w));
      const pull = (b.held ? 60 : 2) * (s > 1e-5 ? angle / s : 0) * dt;
      b.w.x += qd.x * pull; b.w.y += qd.y * pull; b.w.z += qd.z * pull;
      b.w.multiplyScalar(Math.exp(-(b.held ? 12 : 1) * dt)).clampLength(0, 9);
      qd.set(b.w.x * dt * 0.5, b.w.y * dt * 0.5, b.w.z * dt * 0.5, 0).multiply(b.q);
      b.q.set(b.q.x + qd.x, b.q.y + qd.y, b.q.z + qd.z, b.q.w + qd.w).normalize();
      turnBody(b);
    }
    for (let k = 0; k < 4; k++) {
      for (let i = 0; i < bodies.length; i++) {
        for (let j = i + 1; j < bodies.length; j++) collide(bodies[i], bodies[j]);
        if (letters) collide(bodies[i], letters);
      }
    }
  }
  resize();
  document.fonts.ready.then(placeName);
  new ResizeObserver(() => { resize(); wake(); }).observe(landing);

  // hands ------------------------------------------------------------------------------------------
  let mouse = null, grab = null;
  const ray = V(), eye = camera.position;
  function aim(x, y) { ray.set((x / W * 2 - 1) * TAN * camera.aspect, (1 - y / H * 2) * TAN, -1); } // reaches one unit deep
  function pick(x, y, room) { // the nearest logo under the pointer
    aim(x, y);
    let best = null, near = Infinity;
    for (const it of items) for (const o of it.body.boxes) {
      tmp.subVectors(eye, o.at);
      let t0 = 0, t1 = Infinity;
      for (let k = 0; k < 3; k++) {
        const s = tmp.dot(it.body.ax[k]), d = ray.dot(it.body.ax[k]), h = o.h[k] + room;
        if (Math.abs(d) < 1e-9) { if (Math.abs(s) > h) t1 = -1; continue; }
        const a = (-h - s) / d, b = (h - s) / d;
        t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b));
      }
      if (t0 <= t1 && t0 < near) { near = t0; best = it; }
    }
    return best && { it: best, depth: near };
  }
  const at = (e) => { const r = landing.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  landing.addEventListener("pointerdown", (e) => {
    if (e.target.closest("a, button") || e.button || grab) return;
    const [x, y] = at(e), hit = pick(x, y, e.pointerType === "mouse" ? 0 : 0.06);
    if (!hit) return;
    const point = V().copy(eye).addScaledVector(ray, hit.depth), b = hit.it.body;
    grab = { id: e.pointerId, body: b, x, y, x0: x, y0: y, t0: e.timeStamp, moved: false, touch: e.pointerType !== "mouse",
             depth: hit.depth, off: V().subVectors(b.p, point), point, to: V().copy(b.p), trail: [] };
    if (!grab.touch) { b.held = true; landing.setPointerCapture(e.pointerId); }
    wake();
  });
  landing.addEventListener("pointermove", (e) => {
    const [x, y] = at(e);
    if (e.pointerType === "mouse") mouse = { x, y };
    if (grab && grab.id === e.pointerId) {
      grab.x = x; grab.y = y;
      if (!grab.moved && Math.hypot(x - grab.x0, y - grab.y0) > 6) { grab.moved = true; grab.body.held = true; }
      aim(x, y);
      grab.to.copy(eye).addScaledVector(ray, grab.depth).add(grab.off);
    }
    wake();
  });
  // on a phone a quick swipe up or down still scrolls the page; a sideways move or a short hold takes the logo
  landing.addEventListener("touchmove", (e) => {
    if (!grab || !grab.touch) return;
    const t = e.touches[0], [x, y] = at(t);
    if (grab.own === undefined) grab.own = Math.abs(x - grab.x0) > Math.abs(y - grab.y0) || e.timeStamp - grab.t0 > 160;
    if (grab.own && e.cancelable) e.preventDefault();
  }, { passive: false });
  function release(e, cancelled) {
    if (!grab || grab.id !== e.pointerId) return;
    const { body: b, moved, t0, point } = grab;
    grab = null;
    b.held = false;
    if (cancelled) { b.v.clampLength(0, 1); return; }
    if (moved) b.v.clampLength(0, FAST); // let go: it flies on with the speed of the hand
    else if (e.timeStamp - t0 < 400 && CRUISE) { // a tap pushes the logo away from the viewer, off-centre taps make it spin
      const j = V(ray.x * 0.5, ray.y * 0.5 + 0.25, -1).setLength(4.2 / b.im);
      b.v.addScaledVector(j, b.im);
      b.w.addScaledVector(tmp.subVectors(point, b.p).cross(j), b.ii * 1.3);
    }
  }
  window.addEventListener("pointerup", (e) => release(e, false));
  window.addEventListener("pointercancel", (e) => release(e, true)); // the page took over the finger to scroll
  landing.addEventListener("pointerleave", () => { mouse = null; });

  let visible = true, running = false, last = 0, lastInput = 0;
  function wake() { lastInput = performance.now(); loop(); }
  new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) loop(); }, { threshold: 0 }).observe(landing);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) loop(); });

  function frame(now, dt) {
    let fastest = 1;
    for (const b of bodies) fastest = Math.max(fastest, b.v.length() + b.w.length() * b.r);
    const n = Math.min(12, Math.max(1, Math.ceil((fastest * dt) / 0.05))); // small steps, so nothing jumps through anything
    for (let k = 0; k < n; k++) step(dt / n);

    landing.style.cursor = grab ? "grabbing" : mouse && pick(mouse.x, mouse.y, 0) ? "grab" : "default";
    for (const it of items) {
      const b = it.body, grow = Math.min(1, Math.max(0, now - it.born) / 900);
      it.pivot.position.copy(b.p);
      it.pivot.quaternion.copy(b.q);
      it.pivot.scale.setScalar(Math.max(0.0001, b.s * (1 - Math.pow(1 - grow, 3))));
    }
    // The name stands in the middle of the space. The canvas behind it draws whatever reaches behind the name,
    // the canvas in front draws only what is closer than the name, so a logo can lean over a letter with one side.
    for (const r of [glBack, glFront]) {
      for (const it of items) it.pivot.visible = r === glBack ? it.body.p.z < it.body.r : it.body.p.z > -it.body.r;
      camera.far = r === glBack ? 100 : CAM;
      camera.updateProjectionMatrix();
      useLight(r);
      r.render(scene, camera);
    }
  }

  // a slow device gets a slightly smaller picture instead of a jerky one
  const watch = { n: 0, sum: 0, before: 0, done: false };
  function adapt(dt) {
    if (watch.done || items.length < OBJECTS.length || performance.now() - items[items.length - 1].born < 2000 || dt > 0.2) return;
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
      if (reduce && items.length === OBJECTS.length && performance.now() - Math.max(lastInput, items[items.length - 1].born) > 2500) { running = false; return; }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  loop();
}
