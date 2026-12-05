// Selected work: a preview that follows the cursor over the index.
// It shows only the project's 3D mark from the landing ring.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const fine = matchMedia("(hover: hover) and (pointer: fine)").matches;
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const work = document.querySelector(".work");
const peek = document.querySelector(".peek");

if (fine && work && peek) {
  const canvas = peek.querySelector(".peek-3d");

  let gl = null;
  try { gl = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); } catch (e) { gl = null; }

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  camera.position.set(0, 0, 4.2);
  const holder = new THREE.Group();
  scene.add(holder);
  const loader = new GLTFLoader();
  const cache = new Map();
  let current = null;

  if (gl) {
    gl.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    gl.setSize(240, 240, false);
    gl.setClearColor(0x000000, 0);
    gl.outputColorSpace = THREE.SRGBColorSpace;
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    scene.environment = new THREE.PMREMGenerator(gl).fromScene(new RoomEnvironment(), 0.04).texture;
    scene.add(new THREE.HemisphereLight(0xffffff, 0xd8d4cc, 0.6));
    const key = new THREE.DirectionalLight(0xffffff, 1.5);
    key.position.set(-2, 3, 4);
    scene.add(key);
  }

  function show(file) {
    holder.clear();
    current = file;
    if (!gl || !file) { canvas.style.visibility = "hidden"; return; }
    canvas.style.visibility = "visible";
    const put = (src) => {
      if (current !== file) return;
      const obj = src.clone(true);
      if (file !== "scala.glb") obj.rotation.x = Math.PI / 2; // flat logos face the viewer
      obj.scale.setScalar(file === "scala.glb" ? 1.9 : 1.6);
      holder.add(obj);
    };
    if (cache.has(file)) put(cache.get(file));
    else loader.load(new URL("models/" + file, import.meta.url).href, (g) => { cache.set(file, g.scene); put(g.scene); });
  }

  // follow the cursor with a little lag
  let x = 0, y = 0, tx = 0, ty = 0, active = false, running = false, t0 = performance.now();
  function tick(now) {
    x += (tx - x) * 0.18;
    y += (ty - y) * 0.18;
    peek.style.transform = `translate3d(${x + 10}px, ${y - 150}px, 0)`;
    if (gl && current) {
      holder.rotation.y = reduce ? 0 : Math.sin((now - t0) / 700) * 0.7;
      gl.render(scene, camera);
    }
    if (active || Math.abs(tx - x) > 0.5) requestAnimationFrame(tick);
    else running = false;
  }
  function start() { if (!running) { running = true; requestAnimationFrame(tick); } }

  work.querySelectorAll(".row").forEach((row) => {
    const summary = row.querySelector("summary");
    summary.addEventListener("mouseenter", (e) => {
      if (row.open) return;
      if (!row.dataset.model || !gl) return;
      show(row.dataset.model);
      if (!active) { x = tx = e.clientX; y = ty = e.clientY; }
      active = true;
      peek.classList.add("on");
      start();
    });
    summary.addEventListener("mouseleave", () => { active = false; peek.classList.remove("on"); });
    summary.addEventListener("click", () => { active = false; peek.classList.remove("on"); });
  });
  work.addEventListener("mousemove", (e) => { tx = e.clientX; ty = e.clientY; });

  // warm the cache so the first hover is instant
  setTimeout(() => {
    work.querySelectorAll(".row[data-model]").forEach((r) => {
      const f = r.dataset.model;
      if (!cache.has(f)) loader.load(new URL("models/" + f, import.meta.url).href, (g) => cache.set(f, g.scene));
    });
  }, 2500);
}
