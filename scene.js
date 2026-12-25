// Сцена: камера, свечение, наши здания, выноски и переходы между городом и выбранным домом.
import * as THREE from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildCity, U, streetNames } from './city.js';
import { hologram, time } from './holo.js';
import { geometry as barcelona, ORIGIN as barcelonaAt } from './silhouettes.js';

const $ = (id) => document.getElementById(id);
const { OBJECTS, LITE, UHD } = window, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), smooth = (t) => { t = clamp(t, 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); };
const phone = () => innerWidth <= 760;

const renderer = new THREE.WebGLRenderer({ canvas: $('scene'), antialias: LITE, powerPreference: 'high-performance' });
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x02060d);
const camera = new THREE.PerspectiveCamera(38, 1, 5, 90000);
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.5, 0.55, 0.32);
composer.addPass(new RenderPass(scene, camera)); composer.addPass(bloom); composer.addPass(new OutputPass());

// небо: тонкое зарево над горизонтом
const sky = new THREE.Mesh(new THREE.SphereGeometry(60000, 32, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false,
  vertexShader: 'varying vec3 vP; void main() { vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'varying vec3 vP; void main() { float y = max(vP.y, 0.0); vec3 c = mix(vec3(0.0025, 0.008, 0.02), vec3(0.0008, 0.002, 0.006), smoothstep(0.0, 0.5, y)); c += vec3(0.006, 0.035, 0.08) * exp(-y * 24.0) * (0.65 - 0.35 * vP.z); gl_FragColor = vec4(c, 1.0);\n#include <colorspace_fragment>\n}' }));
sky.renderOrder = -1; sky.frustumCulled = false; scene.add(sky);

const canvas = renderer.domElement, controls = new MapControls(camera, canvas);
Object.assign(controls, { enableDamping: true, dampingFactor: 0.07, minDistance: 120, maxDistance: 19000, minPolarAngle: 0.005, maxPolarAngle: 1.42, zoomToCursor: true, autoRotateSpeed: 0.22 });

let sharp = 1; // в облегчённом режиме рисуем в 1280 точек по ширине (на 4K-доске в 3840), а если экран не успевает — ещё мельче
function resize() {
  renderer.setPixelRatio(LITE ? sharp * (UHD ? 3840 / Math.max(innerWidth, innerHeight) : Math.min(devicePixelRatio, 1280 / Math.max(innerWidth, innerHeight))) : Math.min(devicePixelRatio, 1.75)); renderer.setSize(innerWidth, innerHeight, false);
  if (!LITE) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(innerWidth, innerHeight); }
  camera.aspect = innerWidth / innerHeight; camera.fov = phone() ? 52 : 38; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();
let foot = 60; // сколько места снизу занимают названия: рядов бывает разное число
$('index').addEventListener('wheel', (e) => { $('index').scrollLeft += e.deltaY; }, { passive: true }); // обычная мышь листает названия колесом
new ResizeObserver(([e]) => { if (phone()) { foot = 60; return; } foot = innerHeight - e.target.getBoundingClientRect().top; document.body.style.setProperty('--foot', `${foot}px`); }).observe($('index'));

// ---------- камера: цель + расстояние + наклон + поворот ----------
const HOME = { x: 200, y: 0, z: 700, far: 8900, tilt: 75.5, turn: 166 };
let flight = null, orbit = null, shift = 0, lift = 0;
const place = (p) => { const t = p.tilt * Math.PI / 180, a = p.turn * Math.PI / 180;
  controls.target.set(p.x, p.y, p.z); camera.position.set(p.x + Math.sin(a) * Math.sin(t) * p.far, p.y + Math.cos(t) * p.far, p.z + -Math.cos(a) * Math.sin(t) * p.far * -1); camera.lookAt(controls.target); };
const now = () => { const d = camera.position.clone().sub(controls.target), far = d.length();
  return { x: controls.target.x, y: controls.target.y, z: controls.target.z, far, tilt: Math.acos(d.y / far) * 180 / Math.PI, turn: Math.atan2(d.x, d.z) * 180 / Math.PI }; };
function fly(to, seconds) {
  const from = now(), way = Math.hypot(to.x - from.x, to.z - from.z);
  to = { ...to, turn: from.turn + ((to.turn - from.turn + 540) % 360 + 360) % 360 - 180 };
  // дальний перелёт идёт дугой: камера поднимается и видно, куда летим
  stopOrbit(); for (const key in push) push[key] = 0; flight = { from, to, t: 0, zoom: 0, zoomed: 0, seconds: still ? 0.01 : seconds, arc: Math.max(0, way * 0.75 - Math.max(from.far, to.far) * 0.5) };
  controls.enabled = false;
}

// облёт: один круг вокруг дома, сначала низко и ближе, потом сверху и дальше
const LAP = 28;
const lap = (t) => { const a = 0.12, n = 2 * a * (1 - a); return t < a ? t * t / n : t > 1 - a ? 1 - (1 - t) ** 2 / n : (t - a / 2) / (1 - a); };
function orbitPose({ from, to, t }) {
  const k = lap(t), b = smooth(t * LAP / 4), wave = Math.sin(2 * Math.PI * k) ** 2, low = k < 0.5, p = {};
  for (const key in to) p[key] = from[key] + (to[key] - from[key]) * b;
  return { ...p, turn: from.turn + 360 * k, tilt: p.tilt + wave * (low ? 6 : -24), far: p.far * (1 + wave * (low ? -0.15 : 0.12)) };
}
// ---------- пальцы и кнопки + −: копим сдвиг, камера плавно его догоняет ----------
const push = { x: 0, z: 0, turn: 0, tilt: 0, zoom: 0 };
function glide(dt) {
  if (Object.values(push).every((v) => Math.abs(v) < 1e-4)) return;
  const p = now(), k = 1 - Math.exp(-dt * 13), part = {};
  for (const key in push) { part[key] = push[key] * k; push[key] -= part[key]; }
  place({ x: p.x + part.x, y: p.y, z: p.z + part.z, turn: p.turn + part.turn, tilt: clamp(p.tilt + part.tilt, 0.5, 81), far: clamp(p.far * Math.exp(part.zoom), 120, 19000) });
}
// сдвиг по земле на столько метров, сколько прошёл палец
function drag(dx, dy) {
  const p = now(), a = p.turn * Math.PI / 180, m = p.far * U.uPixel.value, side = -dx * m, ahead = dy * m / Math.max(0.3, Math.cos(p.tilt * Math.PI / 180));
  push.x += side * Math.cos(a) - ahead * Math.sin(a); push.z += -side * Math.sin(a) - ahead * Math.cos(a);
}
// человек взялся за карту: перелёт и облёт уступают
function grab() { if (flight && current && !above) focusTo = 1; flight = null; if (orbit) stopOrbit(); controls.enabled = true; controls.autoRotate = false; }
// масштаб у дома не останавливает вращение: перелёт и облёт продолжаются на новом расстоянии
function zoom(by) {
  if (!current || above) grab();
  const auto = flight || orbit; if (!auto) { push.zoom += by; return; }
  const { far } = view(current); auto.zoom = clamp(auto.zoom + by, Math.log(120 / far), Math.log(19000 / far));
}
function zoomed(auto, p, dt) { auto.zoomed += (auto.zoom - auto.zoomed) * (1 - Math.exp(-dt * 13)); return { ...p, far: clamp(p.far * Math.exp(auto.zoomed), 120, 19000) }; }
const fingers = new Map(); let grip = null, moved = false;
function gripNow() { const [a, b] = [...fingers.values()]; return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, long: Math.hypot(b[0] - a[0], b[1] - a[1]), angle: Math.atan2(b[1] - a[1], b[0] - a[0]) }; }
function touchDown(e) {
  if (e.pointerType !== 'touch') return;
  if (!fingers.size) moved = false;
  fingers.set(e.pointerId, [e.clientX, e.clientY, e.clientX, e.clientY]);
  if (fingers.size === 2) { moved = true; if (!current || above) grab(); grip = { ...gripNow(), start: gripNow(), ids: [...fingers.values()].map((f) => f.slice(0, 2)), mode: null, twist: false }; }
}
function touchMove(e) {
  const f = fingers.get(e.pointerId); if (!f) return;
  const dx = e.clientX - f[0], dy = e.clientY - f[1];
  if (fingers.size === 1) {
    if (!moved && Math.hypot(e.clientX - f[2], e.clientY - f[3]) < 10) return; // дрожание пальца — ещё не жест
    if (!moved) { moved = true; grab(); }
    if (current && !above) { push.turn -= dx * 0.32; push.tilt -= dy * 0.2; } else drag(dx, dy);
  }
  f[0] = e.clientX; f[1] = e.clientY;
  if (fingers.size !== 2 || !grip) return;
  const g = gripNow(), turn = (from) => ((g.angle - from) * 180 / Math.PI + 540) % 360 - 180;
  if (!grip.mode) {
    // оба пальца вместе вверх или вниз — наклон; всё остальное — масштаб и поворот
    const [a, b] = [...fingers.values()].map((q, i) => [q[0] - grip.ids[i][0], q[1] - grip.ids[i][1]]);
    if (Math.max(Math.hypot(...a), Math.hypot(...b)) < 14) return;
    if (Math.min(Math.hypot(...a), Math.hypot(...b)) < 5 && Math.hypot(...a) + Math.hypot(...b) < 40) return;
    grip.mode = a[1] * b[1] > 0 && Math.abs(a[1]) > Math.abs(a[0]) && Math.abs(b[1]) > Math.abs(b[0]) && Math.abs(g.long - grip.start.long) < 30 ? 'tilt' : 'pinch';
  }
  if (grip.mode === 'tilt') { if (flight || orbit || controls.autoRotate) grab(); push.tilt -= (g.y - grip.y) * 0.22; }
  else {
    const by = Math.log(grip.long / Math.max(20, g.long)); zoom(by);
    if (!current || above) { drag(g.x - grip.x, g.y - grip.y); const k = Math.exp(by) - 1; drag((g.x - innerWidth / 2) * k, (g.y - innerHeight / 2) * k); } // приближаем то, что между пальцами
    grip.twist ||= Math.abs(turn(grip.start.angle)) > 8; if (grip.twist) { if (flight || orbit || controls.autoRotate) grab(); push.turn += turn(grip.angle); }
  }
  Object.assign(grip, g);
}
function touchUp(e) { if (fingers.delete(e.pointerId)) grip = null; }

function stopOrbit() { orbit = null; $('orbit').textContent = 'Облёт'; $('orbit').setAttribute('aria-pressed', false); }

// ---------- здания ----------
import { buildMunchen } from './model-munchen.js';
import { buildGrey } from './model-grey.js';
import { buildMono } from './model-mono.js';
import { buildOptimum } from './model-optimum.js';
import { buildOnis } from './model-onis.js';
import { buildMetropole } from './model-metropole.js';
import { buildChicago } from './model-chicago.js';
import { buildMedina } from './model-medina.js';
import { buildRedtown } from './model-redtown.js';
import { buildNeon } from './model-neon.js';
import { buildDowntown } from './model-downtown.js';
import { buildCalifornia } from './model-california.js';
import { buildAlaarcha } from './model-alaarcha.js';
import { buildAdamar } from './model-adamar.js';
import { buildMoskovskaya, buildPanfilova, buildGeneva, buildBaytik } from './model-panfilova.js';
import { buildToscana } from './model-toscana.js';
const BUILD = { munchen: buildMunchen, grey: buildGrey, mono: buildMono, optimum: buildOptimum, onis: buildOnis, metropole: buildMetropole, chicago: buildChicago, medina: buildMedina,
  redtown: buildRedtown, neon: buildNeon, downtown: buildDowntown, california: buildCalifornia, alaarcha: buildAlaarcha,
  adamar: buildAdamar, moskovskaya: buildMoskovskaya, panfilova: buildPanfilova, toscana: buildToscana, geneva: buildGeneva, baytik: buildBaytik };

// луч над объектом: не тоньше пары точек экрана
const beamShape = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
const beam = (o) => new THREE.Mesh(beamShape, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { ...U, uShow: o.show, uTop: { value: o.height } },
  vertexShader: `uniform float uPixel, uTop; varying vec2 vUv; void main() { vUv = uv; vec4 p = viewMatrix * modelMatrix * vec4(0.0, uTop + position.y * 1500.0, 0.0, 1.0); p.x += position.x * max(16.0, -p.z * uPixel * 14.0); gl_Position = projectionMatrix * p; }`,
  fragmentShader: `uniform float uTime, uShow; varying vec2 vUv; void main() { float x = min(1.0, abs(vUv.x - 0.5) * 2.0), y = clamp(vUv.y, 0.0, 1.0); float core = smoothstep(0.16, 0.0, x) + 0.16 * pow(1.0 - x, 2.0); float run = pow(fract(y * 2.0 - uTime * 0.35), 12.0); gl_FragColor = vec4(vec3(0.10, 0.48, 0.9) * core * pow(1.0 - y, 1.6) * (0.55 + run) * uShow, 1.0);
#include <colorspace_fragment>
}` }));

const city = await buildCity().catch((e) => { $('load').textContent = 'Не удалось загрузить город. Обновите страницу.'; throw e; });
scene.add(city.group);
const neighbour = new THREE.Mesh(barcelona, city.silhouette()), [bx, bz] = city.at(...barcelonaAt);
neighbour.position.set(bx, 0, bz); neighbour.frustumCulled = false; scene.add(neighbour);
const rim = new THREE.LineSegments(new THREE.EdgesGeometry(barcelona, 30), city.outline()); rim.position.copy(neighbour.position); rim.frustumCulled = false; rim.renderOrder = 4; scene.add(rim);

// сотни мелких деталей дома с одной краской собираем в одну: слабому процессору тяжело рисовать их по отдельности
function weld(object) {
  const alike = new Map(); object.updateMatrixWorld(true);
  const put = (g, material, order, m) => { const key = [material.uuid, order, Object.keys(g.attributes).sort()].join(); if (!alike.has(key)) alike.set(key, { material, order, list: [], meshes: new Set() }); const a = alike.get(key); a.list.push(g); a.meshes.add(m); };
  object.children.filter((m) => m.isMesh && !m.isInstancedMesh && !m.children.length && m.visible && m.matrix.determinant() > 0).forEach((m) => {
    const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrix); g.morphAttributes = {};
    if (!Array.isArray(m.material)) { put(g, m.material, m.renderOrder, m); return; }
    m.geometry.groups.forEach(({ start, count, materialIndex }) => { // у коробки своя краска на каждой грани
      const face = new THREE.BufferGeometry(); for (const [name, a] of Object.entries(g.attributes)) face.setAttribute(name, new THREE.BufferAttribute(a.array.slice(start * a.itemSize, (start + count) * a.itemSize), a.itemSize));
      put(face, m.material[materialIndex], m.renderOrder, m);
    });
  });
  alike.forEach(({ material, order, list, meshes }) => { const one = new THREE.Mesh(mergeGeometries(list), material); one.renderOrder = order; object.remove(...meshes); object.add(one); });
}

const items = OBJECTS.map((o, i) => {
  const model = BUILD[o.model](), holder = new THREE.Group(), [x, z] = city.at(...o.coords);
  model.setTheme('night'); holder.add(model.object); holder.position.set(x, 0, z);
  const uniforms = hologram(model); if (LITE) weld(model.object);
  const parts = model.object.children.filter((c) => !c.isLineSegments); model.update(o.heading || 0); scene.add(holder);
  holder.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(holder), show = { value: 0 };
  const [x1, z1, x2, z2] = o.site || [-o.size[0] / 2, -o.size[1] / 2, o.size[0] / 2, o.size[1] / 2], a = (o.heading || 0) * Math.PI / 180, mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
  const item = { o, i, holder, uniforms, parts, full: true, box, show, height: o.height || 45, x: x + mx * Math.cos(a) + mz * Math.sin(a), z: z - mx * Math.sin(a) + mz * Math.cos(a), radius: Math.hypot(x2 - x1, z2 - z1) / 2 };
  const ray = beam({ height: item.height, show }); ray.position.set(item.x, 0, item.z); ray.frustumCulled = false; ray.renderOrder = 8; scene.add(ray);
  const tag = document.createElement('button');
  tag.className = 'tag'; tag.innerHTML = '<i></i><svg aria-hidden="true"><polyline/></svg><span></span>'; tag.querySelector('span').textContent = o.name;
  tag.onclick = () => open(i); $('tags').append(tag);
  item.tag = tag; item.line = tag.querySelector('polyline'); item.word = tag.querySelector('span');
  const link = document.createElement('button'); link.textContent = o.name; link.onclick = () => open(i); $('index').append(link); item.link = link;
  return item;
});

// ---------- выбор объекта ----------
let current = null, focusTo = 0, focusAt = null;
function view(item) {
  const size = Math.max(item.height * 1.15, item.radius * 1.25);
  return { x: item.x, y: item.height * (phone() ? 0.3 : 0.42), z: item.z, far: size * (phone() ? 4.4 : 3.15), tilt: 74, turn: -(item.o.look ?? 30) };
}
// вид сверху: камера прямо над домом, север вверху; город снова светится, вокруг подписаны улицы
let above = false, nearNames = null;
function setAbove(on) {
  above = on; $('above').setAttribute('aria-pressed', on); $('above').textContent = on ? 'К дому' : 'Сверху'; document.body.classList.toggle('above', on);
  if (nearNames) { scene.remove(nearNames); nearNames.children.forEach((m) => { m.geometry.dispose(); m.material.map.dispose(); m.material.dispose(); }); nearNames = null; }
  if (current) handle(!on);
}
function lookAbove() {
  const item = current; setAbove(true); focusTo = 0; item.uniforms.uScan.value = -50;
  fly({ x: item.x, y: 0, z: item.z, far: phone() ? 2600 : 2000, tilt: 0.5, turn: 0 }, 3);
  near.then((list) => { if (above && current === item && !nearNames) { scene.add(nearNames = streetNames(list[item.o.name].map(([name, at]) => [name, [at]]), 27)); nearNames.children.forEach((m) => m.material.color.set(0xd8ecff)); } });
}
function backDown() { setAbove(false); fly(view(current), 2.8); }
const near = fetch(`./data/near.json${new URL(import.meta.url).search}`).then((r) => r.json()).catch(() => Object.fromEntries(items.map((q) => [q.o.name, []]))); // без подписей вид сверху всё равно работает
$('above').onclick = () => (above ? backDown() : lookAbove());
function open(i) {
  const item = items[i = (i + items.length) % items.length]; if (current === item) { if (above) backDown(); return; }
  setAbove(false);
  intro = false; U.uGrow.value = Math.max(U.uGrow.value, 1);
  controls.autoRotate = false;
  if (current) current.uniforms.uScan.value = -50;
  current = item; focusTo = 0; focusAt = item;
  const way = Math.hypot(item.x - controls.target.x, item.z - controls.target.z);
  fly(view(item), clamp(2.4 + way / 4500, 2.6, 4.6));
  handle(true); document.body.classList.add('open');
  const [wide, shape] = NAMES[item.o.name]; $('name').innerHTML = `<svg viewBox="60 -720 ${wide - 60} 730" role="img" aria-label="${item.o.name}"><path d="${shape}"/></svg>`; // Bank Gothic в контурах, см. bake-names.py
  $('address').textContent = item.o.address; $('facts').innerHTML = item.o.facts.map(([value, word]) => `<div><dt>${word}</dt><dd>${value}</dd></div>`).join(''); $('count').textContent = `${String(i + 1).padStart(2, '0')} / ${items.length}`;
  $('card').classList.remove('in'); void $('card').offsetWidth; $('card').classList.add('in');
  items.forEach((q) => q.link.setAttribute('aria-current', q === item));
  item.link.scrollIntoView({ inline: 'center', block: 'nearest', behavior: still ? 'auto' : 'smooth' });
  history.replaceState(null, '', `#${item.o.model}`);
}
// у дома мышь вращает вокруг него, над городом двигает карту
function handle(near) { controls.mouseButtons.LEFT = near ? THREE.MOUSE.ROTATE : THREE.MOUSE.PAN; controls.mouseButtons.RIGHT = near ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE; controls.zoomToCursor = controls.enableZoom = !near; }
function home() {
  if (!current) { fly(HOME, 2.5); return; }
  setAbove(false);
  current.uniforms.uScan.value = -50; current = null; focusTo = 0;
  handle(false); document.body.classList.remove('open'); items.forEach((q) => q.link.removeAttribute('aria-current'));
  fly(HOME, 3.2); history.replaceState(null, '', location.pathname + location.search);
}
$('prev').onclick = () => open(current.i - 1); $('next').onclick = () => open(current.i + 1);
$('orbit').onclick = () => {
  if (orbit) { stopOrbit(); return; }
  setAbove(false);
  flight = null; controls.enabled = true; controls.autoRotate = false; focusTo = 1;
  orbit = { from: now(), to: view(current), t: 0, zoom: 0, zoomed: 0 }; $('orbit').textContent = 'Стоп'; $('orbit').setAttribute('aria-pressed', true);
};
$('home').onclick = home; $('logo-home').onclick = home;
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') home();
  if (e.key === 'ArrowRight') open(current ? current.i + 1 : 0);
  if (e.key === 'ArrowLeft') open(current ? current.i - 1 : items.length - 1);
});

controls.touches = {}; // пальцы ведём сами, controls остаётся мышь
[canvas, $('tags')].forEach((el) => el.addEventListener('pointerdown', touchDown));
addEventListener('pointermove', touchMove); addEventListener('pointerup', touchUp); addEventListener('pointercancel', touchUp);
$('tags').addEventListener('click', (e) => { if (moved && e.detail && e.pointerType !== 'mouse') { e.stopPropagation(); moved = false; } }, true); // палец начал движение на подписи — это не нажатие
$('zoom').children[0].onclick = () => zoom(-0.5); $('zoom').children[1].onclick = () => zoom(0.5);

let down = null; const ray = new THREE.Raycaster(), hit = new THREE.Vector3();
canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; if (e.pointerType !== 'touch') { controls.autoRotate = false; stopOrbit(); } });
canvas.addEventListener('wheel', (e) => {
  if (controls.enableZoom) { controls.autoRotate = false; stopOrbit(); return; } // над городом колесо ведёт OrbitControls
  e.preventDefault(); zoom(e.deltaY * [1, 16, 100][e.deltaMode] * (e.ctrlKey ? 10 : 1) * 0.000513); // та же скорость, что у OrbitControls
}, { passive: false });
canvas.addEventListener('pointerup', (e) => {
  if (!down || (e.pointerType === 'touch' ? moved : Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6)) return;
  ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), camera);
  const found = items.map((q) => [q, ray.ray.intersectBox(q.box, hit) ? hit.distanceTo(camera.position) : Infinity]).sort((a, b) => a[1] - b[1])[0];
  if (found[1] < Infinity && (found[0] !== current || above)) open(found[0].i);
});

// ---------- выноски: ближние ставим первыми, остальные поднимаем, пока не станет свободно ----------
const spot = new THREE.Vector3();
// телефон: места мало, поэтому подпись встаёт на ближайшее к дому свободное место (выше, ниже, слева или справа) и держится его, пока оно свободно
let tick = 0;
const cross = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
function settle(list) {
  const texts = ['logo', 'zoom'].map((id) => { const b = $(id).getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; }), stems = [], homeless = []; tick++;
  list.forEach(({ x, y }) => texts.push([x - 6, y - 6, x + 6, y + 6]));
  const box = ({ q, x, y }, up, side) => { const left = side > 0 ? x + 20 : x - 24 - q.wide; return [left, y - up - 21, left + q.wide + 4, y - up + 3]; };
  const stem = ({ x, y }, up) => [x - 1, Math.min(y, y - up), x + 1, Math.max(y, y - up)];
  const free = (b) => b[0] > 4 && b[2] < innerWidth - 4 && b[1] > 20 && b[3] < innerHeight - 90 && !texts.some((p) => cross(b, p));
  const cost = (b, l, up) => Math.abs(up) + 40 * (stems.filter((p) => cross(b, p)).length + texts.filter((p, i) => i > 1 + list.length && cross(stem(l, up), p)).length);
  const put = (l, up, side) => { l.q.up = up; l.q.side = side; texts.push(box(l, up, side)); stems.push(stem(l, up)); };
  const search = (l) => { let best = null; for (let d = 20; d < 300; d += 6) for (const up of [d, -d - 14]) for (const side of [1, -1]) { const b = box(l, up, side); if (!free(b)) continue; const c = cost(b, l, up); if (!best || c < best.c) best = { c, up, side }; } return best; };
  list.forEach((l) => { // сначала те, кому и на прежнем месте хорошо
    const { q } = l, b = q.side && box(l, q.up, q.side);
    if (!b || !free(b)) { homeless.push(l); return; }
    if ((tick + q.i * 5) % 80 === 0) { const best = search(l); if (best && best.c + 50 < cost(b, l, q.up)) { homeless.push(l); return; } }
    put(l, q.up, q.side);
  });
  homeless.forEach((l) => {
    const best = search(l); l.q.tag.classList.toggle('on', !!best); if (!best) { l.q.side = 0; return; }
    put(l, best.up, best.side); [l.q.word, l.q.line].forEach((el) => el.animate({ opacity: [0, 1] }, 350));
  });
}

function tags() {
  const placed = [], on = (!current || above) && U.uGrow.value > 0.8;
  const list = items.map((q) => { spot.set(q.x, q.height, q.z).project(camera); return { q, x: (spot.x + 1) / 2 * innerWidth, y: (1 - spot.y) / 2 * innerHeight, far: spot.z, seen: on && spot.z < 1 }; }).sort((a, b) => b.y - a.y);
  const small = phone(), draw = (q, x, y, order) => {
    const { side, up } = q, bend = up > 0 ? 16 : -16;
    q.tag.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; q.tag.style.zIndex = 50 - order;
    q.line.setAttribute('points', `200,500 200,${500 - up + bend} ${200 + side * 16},${500 - up} ${200 + side * (22 + q.wide)},${500 - up}`);
    q.word.style.transform = `translate(${side > 0 ? 22 : -22 - q.wide}px, ${-up - 26}px)`;
  };
  const shown = [];
  list.forEach(({ q, x, y, seen }, order) => {
    seen &&= x > 0 && x < innerWidth && y > 40 && y < innerHeight - foot;
    q.tag.classList.toggle('on', seen); q.tag.classList.toggle('here', q === current); q.tag.tabIndex = seen ? 0 : -1; if (!seen) { q.side = 0; return; }
    q.wide ||= q.word.offsetWidth;
    if (small) { shown.push({ q, x, y, order }); return; }
    const side = q.side ||= x > innerWidth - q.wide - 60 ? -1 : 1, box = (up) => { const left = side > 0 ? x + 22 : x - 22 - q.wide; return [left - 6, y - up - 28, left + q.wide + 6, y - up + 6]; };
    let up = 44; while (up < 420 && placed.some((p) => { const b = box(up); return b[0] < p[2] && b[2] > p[0] && b[1] < p[3] && b[3] > p[1]; })) up += 8;
    placed.push(box(up)); q.up = q.up === undefined || still ? up : q.up + (up - q.up) * 0.14;
    draw(q, x, y, order);
  });
  if (small) { settle(shown); shown.forEach(({ q, x, y, order }) => { if (q.side) draw(q, x, y, order); }); }
}

// ---------- кадр ----------
let intro = true, last = performance.now();
place({ ...HOME, far: 15500, tilt: 22, turn: 120 });
const wanted = items.findIndex((q) => `#${q.o.model}` === location.hash);
$('load').style.setProperty('--rest', `${Math.max(0.2, 2.1 - performance.now() / 1000)}s`); // если город собрался быстро, логотип всё равно успевает дорисоваться
document.body.classList.add('ready');
if (still) U.uGrow.value = 1;
if (wanted >= 0) open(wanted); else fly(HOME, 6.5);

function step(dt) {
  U.uTime.value = time.value = (U.uTime.value + (still ? 0 : dt)) % 3600;
  if (U.uGrow.value < 1) U.uGrow.value = Math.min(1, U.uGrow.value + dt / 6);
  if (flight) {
    flight.t += dt / flight.seconds; const { from, to } = flight, k = smooth(flight.t), p = {};
    for (const key in to) p[key] = from[key] + (to[key] - from[key]) * k;
    p.far = from.far * (to.far / from.far) ** k + flight.arc * Math.sin(Math.PI * k); place(zoomed(flight, p, dt));
    if (current && !above && flight.t > 0.55) focusTo = 1;
    if (flight.t >= 1) { push.zoom = flight.zoom - flight.zoomed; flight = null; controls.enabled = true; controls.autoRotate = !still && !above; controls.autoRotateSpeed = current ? 0.55 : 0.22; }
  } else if (orbit) {
    orbit.t += dt / LAP; place(zoomed(orbit, orbitPose(orbit), dt)); if (orbit.t >= 1) { stopOrbit(); controls.autoRotate = !still; }
  } else {
    controls.target.x = clamp(controls.target.x, -9000, 9000); controls.target.z = clamp(controls.target.z, -8000, 9000); controls.target.y = clamp(controls.target.y, 0, 60);
    glide(dt); controls.update(dt); if (camera.position.y < 12) camera.position.y = 12;
  }
  // площадка вокруг выбранного дома: сначала гаснет прежняя, потом зажигается новая
  const f = U.uFocus.value, k = Math.min(1, dt * (focusTo ? 2.2 : 4));
  f.w += (focusTo - f.w) * k; if (f.w < 0.004 && !focusTo) f.w = 0;
  if (focusAt && focusTo && (f.w < 0.12 || f.x === focusAt.x)) { f.x = focusAt.x; f.y = focusAt.z; f.z = focusAt.radius * 1.45 + 45; }
  // прозрачные силуэты рисуем только рядом с выбранным домом
  rim.visible = f.w > 0.01;
  city.low.forEach(([near, far]) => { const s = near.geometry.boundingSphere; far.visible = s.center.distanceTo(camera.position) - s.radius > 500; near.visible = !far.visible; });
  city.ghosts.forEach((m) => { const s = m.geometry.boundingSphere; m.visible = f.w > 0.01 && Math.hypot(s.center.x - f.x, s.center.z - f.y) < s.radius + f.z * 2.6; });
  items.forEach((q) => {
    q.show.value += ((current ? 0 : smooth((U.uGrow.value - 0.72) / 0.2)) - q.show.value) * Math.min(1, dt * 4);
    const ghost = q === current ? 0 : clamp(f.w * 1.1, 0, 1) * (Math.hypot(q.x - f.x, q.z - f.y) < f.z * 2.6); // соседний наш дом не загораживает выбранный: от него остаются рёбра
    q.uniforms.uRise.value = smooth((U.uGrow.value - 0.62 - q.i * 0.008) / 0.22) * 140 * (1 - ghost); q.uniforms.uGhost.value = ghost;
    q.holder.visible = q.uniforms.uRise.value > 0.5 || ghost > 0;
    // издалека хватает светящихся рёбер: тысячи мелких деталей не рисуем
    const full = Math.hypot(camera.position.x - q.x, camera.position.y, camera.position.z - q.z) < (!LITE || q === current ? 3500 : current ? 0 : 900) && ghost < 0.99; if (full !== q.full) { q.full = full; q.parts.forEach((m) => { m.visible = full; if (LITE && !full) [m.material].flat().forEach(({ map }) => { map?.dispose(); map?.userData.mask?.dispose(); }); }); } // в видеопамяти держим фасады одного дома
    if (q === current && focusTo) q.uniforms.uScan.value = q.uniforms.uScan.value < 0 ? 0 : Math.min(q.height + 40, q.uniforms.uScan.value + dt * (q.height / 2.6));
  });
  // выбранный дом стоит правее текста, на телефоне — выше него
  shift += ((current && !phone() ? (above ? 0.06 : 0.17) : 0) - shift) * Math.min(1, dt * 2.5);
  lift += ((current && !above && phone() ? 0.09 : 0) - lift) * Math.min(1, dt * 2.5);
  camera.setViewOffset(innerWidth, innerHeight, -shift * innerWidth, lift * innerHeight, innerWidth, innerHeight);
  const eye = camera.position.distanceTo(controls.target); camera.near = clamp(Math.min(eye, camera.position.y * 3) * 0.05, 1, 200); camera.updateProjectionMatrix();
  bloom.strength = 0.5 - f.w * 0.22; bloom.threshold = 0.32 + f.w * 0.4;
  U.uPixel.value = 2 * Math.tan(camera.fov * Math.PI / 360) / innerHeight;
  sky.position.copy(camera.position);
  const view = Math.atan2(camera.position.x - controls.target.x, camera.position.z - controls.target.z); // улицы подписаны так, чтобы читались с этой стороны
  const name = clamp((7200 - eye) / 2500, 0, 1) * 0.55 * (1 - f.w) * U.uGrow.value * !above; city.names.visible = name > 0.01; const upright = (m) => { m.rotation.y = m.userData.turn + (Math.cos(m.userData.turn - view) < 0 ? Math.PI : 0); };
  city.names.children.forEach((m) => { m.material.opacity = name; upright(m); m.scale.setScalar(clamp(eye / 4200, 0.25, 1.4)); });
  nearNames?.children.forEach((m) => { m.material.opacity += ((m.userData.kind ? 1 : 0.75) - m.material.opacity) * Math.min(1, dt * 1.5); upright(m); m.scale.setScalar(clamp(eye / 2000, 0.3, 1.6) * (m.userData.kind ? 0.62 : 0.44)); });
  camera.updateMatrixWorld(); tags();
}
const draw = () => (LITE ? renderer.render(scene, camera) : composer.render());
let slow = 0;
function frame(t) {
  requestAnimationFrame(frame);
  if (LITE) {
    if (t - last < 28) return; // ровные 30 кадров лучше рваных 60
    slow = clamp(slow + (t - last > 45 ? 1 : -1), 0, 45); if (slow >= (UHD ? 20 : 45) && sharp > (UHD ? 0.35 : 0.5)) { slow = 0; sharp *= UHD ? 0.7 : 0.85; resize(); }
  }
  step(Math.min(0.1, (t - last) / 1000)); last = t;
  draw();
}
if (LITE) canvas.addEventListener('webglcontextlost', () => location.reload()); // не хватило видеопамяти: начинаем заново
requestAnimationFrame(frame);
window.stage = { run(seconds) { for (let t = 0; t < seconds; t += 0.02) step(0.02); draw(); }, camera, controls, items, U, bloom, open, home, renderer, place, stop: () => { flight = null; stopOrbit(); controls.enabled = true; controls.autoRotate = false; } }; // для проверки из консоли
