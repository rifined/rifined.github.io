// Selected work: each project's 3D mark sits on the corner of its cover, on every device.
// One offscreen renderer draws every mark into its own small 2D canvas while the list is on screen.
// Hovering a row makes its mark grow a little and turn faster.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const work = document.querySelector(".work");
const rows = work ? [...work.querySelectorAll(".row[data-model]")] : [];

let gl = null;
if (rows.length) {
  try { gl = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); } catch (e) { gl = null; }
}

if (gl) {
  const PX = Math.min(devicePixelRatio || 1, 2);
  const CW = 160, CH = 130;
  gl.setPixelRatio(PX);
  gl.setSize(CW, CH, false);
  gl.setClearColor(0x000000, 0);
  gl.outputColorSpace = THREE.SRGBColorSpace;
  gl.toneMapping = THREE.ACESFilmicToneMapping;

  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(gl).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd8d4cc, 0.6));
  const key = new THREE.DirectionalLight(0xffffff, 1.5);
  key.position.set(-2, 3, 4);
  scene.add(key);
  const camera = new THREE.PerspectiveCamera(30, CW / CH, 0.1, 50);
  camera.position.set(0, 0, 3.6);
  const holder = new THREE.Group();
  scene.add(holder);
  const loader = new GLTFLoader();

  let onScreen = false, running = false;
  const items = rows.map((row, i) => {
    const canvas = row.querySelector(".mark3d");
    canvas.width = Math.round(CW * PX);
    canvas.height = Math.round(CH * PX);
    const it = { ctx: canvas.getContext("2d"), obj: null, phase: i * 1.3, hover: 0, target: 0 };
    const file = row.dataset.model;
    loader.load(new URL("models/" + file, import.meta.url).href, (g) => {
      const o = g.scene;
      if (file !== "scala.glb") o.rotation.x = Math.PI / 2; // flat logos face the viewer
      o.scale.setScalar(file === "scala.glb" ? 1.7 : 1.5);
      it.obj = o;
      go();
    });
    const summary = row.querySelector("summary");
    summary.addEventListener("pointerenter", () => { it.target = 1; go(); });
    summary.addEventListener("pointerleave", () => { it.target = 0; });
    return it;
  });

  function tick() {
    for (const it of items) {
      if (!it.obj) continue;
      it.hover += (it.target - it.hover) * 0.12;
      it.phase += 0.012 * (1 + 2.5 * it.hover);
      holder.clear();
      holder.add(it.obj);
      holder.rotation.set(0, reduce ? 0 : Math.sin(it.phase) * 0.6, 0);
      holder.scale.setScalar(1 + 0.15 * it.hover);
      gl.render(scene, camera);
      it.ctx.clearRect(0, 0, it.ctx.canvas.width, it.ctx.canvas.height);
      it.ctx.drawImage(gl.domElement, 0, 0);
    }
    if (onScreen && !document.hidden && !reduce) requestAnimationFrame(tick);
    else running = false;
  }
  function go() { if (!running && (onScreen || reduce)) { running = true; requestAnimationFrame(tick); } }
  new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; go(); }).observe(work);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) go(); });
}
