// 404: one chrome "404" in Instrument Sans, extruded. It turns toward the cursor and sways on its own.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const stage = document.querySelector(".lost .landing");
const canvas = document.getElementById("lost-3d");
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

let gl = null;
try { gl = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); } catch (e) { gl = null; }

if (gl && stage) {
  document.documentElement.classList.add("has-3d");
  gl.setClearColor(0x000000, 0);
  gl.outputColorSpace = THREE.SRGBColorSpace;
  gl.toneMapping = THREE.ACESFilmicToneMapping;
  gl.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(gl).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd8d4cc, 0.6));
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(-3, 5, 6);
  scene.add(key);

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  camera.position.set(0, 0, 10);
  const holder = new THREE.Group();
  scene.add(holder);
  const chrome = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.18, envMapIntensity: 2.8 });

  let model = null, born = 0;
  new GLTFLoader().load(new URL("models/404.glb", import.meta.url).href, (g) => {
    model = g.scene;
    model.rotation.x = Math.PI / 2; // the traced shape lies flat, stand it up
    model.traverse((m) => { if (m.isMesh) m.material = chrome; });
    holder.add(model);
    born = performance.now();
    start();
  });

  let W = 0, H = 0, fit = 1;
  function resize() {
    W = stage.clientWidth;
    H = stage.clientHeight;
    gl.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    gl.setSize(W, H, false);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    const halfH = Math.tan((camera.fov * Math.PI) / 360) * camera.position.z;
    const halfW = halfH * camera.aspect;
    fit = Math.min(halfW * 1.5, halfH * 2.0); // the model is 1 unit wide
    if (!running) frame(performance.now());
  }

  let tx = 0, ty = 0, rx = 0, ry = 0, dragging = false, lastX = 0, spin = 0;
  stage.addEventListener("pointermove", (e) => {
    const r = stage.getBoundingClientRect();
    tx = ((e.clientY - r.top) / r.height - 0.5) * 0.7;
    ty = ((e.clientX - r.left) / r.width - 0.5) * 1.1;
    if (dragging) { spin += (e.clientX - lastX) * 0.01; lastX = e.clientX; }
  });
  stage.addEventListener("pointerleave", () => { tx = 0; ty = 0; });
  stage.addEventListener("pointerdown", (e) => { if (!e.target.closest("a")) { dragging = true; lastX = e.clientX; } });
  addEventListener("pointerup", () => { dragging = false; });

  let running = false;
  function frame(now) {
    rx += (tx - rx) * 0.06;
    ry += (ty - ry) * 0.06;
    if (!dragging) spin *= 0.94;
    const t = reduce ? 0 : now / 1000;
    const grow = model ? Math.min(1, (now - born) / 900) : 0;
    const ease = 1 - Math.pow(1 - grow, 3);
    holder.scale.setScalar(fit * ease);
    holder.rotation.set(rx + Math.sin(t * 0.7) * 0.06, ry + spin + Math.sin(t * 0.5) * 0.25, Math.sin(t * 0.4) * 0.03);
    holder.position.y = reduce ? 0 : Math.sin(t * 0.9) * 0.08;
    gl.render(scene, camera);
  }
  function start() {
    if (running) return;
    running = true;
    const tick = (now) => {
      if (document.hidden) { running = false; return; }
      frame(now);
      if (reduce && performance.now() - born > 1000) { running = false; return; }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden && model) start(); });
  resize();
  new ResizeObserver(resize).observe(stage);
}
