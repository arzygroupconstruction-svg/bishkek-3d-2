// Белые силуэты соседнего проекта «Барселона» у GREY: форма как на его рендерах, но без цвета и мелких деталей.
// Места и размеры — window.PLAN_SILHOUETTES в plan-quarter.js.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';
import { sharedRenderer, placeAt, shared } from './three-map.js';

const list = window.PLAN_SILHOUETTES;
const GREY = window.OBJECTS.find((o) => o.name === 'GREY');
const ORIGIN = GREY.coords;
const kx = 111195 * Math.cos(ORIGIN[1] * Math.PI / 180);

// вся геометрия складывается в одну сетку; tone — светлота детали (1 — белая)
const pos = [], tones = [], ups = [], wins = [];
// окна: на сколько шагов делится стена вдоль x и z; seed — чтобы в каждом доме горели свои
let bays = null, seed = 0;
const setBays = (w, d, step) => { bays = { w, d, nx: Math.max(1, Math.round(w / step)), nz: Math.max(1, Math.round(d / step)) }; };
const spot = new THREE.Matrix4(), normal = new THREE.Vector3(), point = new THREE.Vector3(), turnOnly = new THREE.Matrix3();
function put(geometry, tone, x = 0, y = 0, z = 0) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  const p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    point.fromBufferAttribute(p, i).add({ x, y, z });
    normal.fromBufferAttribute(n, i);
    // окна только на стенах (они темнее рёбер), не на крышах
    if (bays && tone < 0.9 && Math.abs(normal.y) < 0.5) {
      const alongZ = Math.abs(normal.x) > Math.abs(normal.z);
      const side = (alongZ ? (normal.x > 0 ? 1 : 2) : normal.z > 0 ? 3 : 4) * 40 + (z > 1 ? 200 : 0);
      wins.push(alongZ ? ((point.z - z) / bays.d + 0.5) * bays.nz : ((point.x - x) / bays.w + 0.5) * bays.nx, point.y, seed + side);
    } else wins.push(0, 0, 0);
    point.applyMatrix4(spot);
    normal.applyMatrix3(turnOnly);
    pos.push(point.x, point.y, point.z);
    // свет как у остальных домов города: восточные и южные стены светлее
    tones.push(tone * (normal.y > 0 ? 0.92 + 0.08 * normal.y : 0.92 + 0.25 * normal.y) + (0.065 * normal.x + 0.035 * normal.z) * (1 - Math.abs(normal.y)));
    ups.push(normal.y);
  }
}
const box = (tone, x1, x2, y1, y2, z1, z2) =>
  put(new THREE.BoxGeometry(x2 - x1, y2 - y1, z2 - z1), tone, (x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2);

function outline(target, w, d, r) {
  const x = w / 2, y = d / 2;
  target.moveTo(-x + r, -y).lineTo(x - r, -y);
  if (r) target.absarc(x - r, -y + r, r, -Math.PI / 2, 0, false);
  target.lineTo(x, y - r);
  if (r) target.absarc(x - r, y - r, r, 0, Math.PI / 2, false);
  target.lineTo(-x + r, y);
  if (r) target.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false);
  target.lineTo(-x, -y + r);
  if (r) target.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false);
  return target;
}
// плита со скруглёнными углами; holes — [x, z, ширина, глубина, радиус]
function plate(tone, w, d, r, y1, y2, x = 0, z = 0, holes = []) {
  const shape = outline(new THREE.Shape(), w, d, r);
  holes.forEach(([hx, hz, hw, hd, hr = 0]) => {
    const hole = outline(new THREE.Path(), hw, hd, hr);
    shape.holes.push(new THREE.Path(hole.getPoints(5).map((p) => new THREE.Vector2(p.x + hx, p.y - hz))));
  });
  put(new THREE.ExtrudeGeometry(shape, { depth: y2 - y1, bevelEnabled: false, curveSegments: 5 }).rotateX(-Math.PI / 2), tone, x, y1, z);
}
// стойки по периметру прямоугольника
function posts(tone, w, d, r, step, y1, y2, width, out, { x = 0, z = 0, shift = 0 } = {}) {
  [[w, d, 0], [d, w, 1]].forEach(([length, across, side]) => {
    const span = length - 2 * r, n = Math.max(1, Math.round(span / step));
    for (let i = 0; i <= n; i++) {
      const u = -span / 2 + (i + shift) * span / n;
      if (u > span / 2 + 0.01) continue;
      [-1, 1].forEach((s) => {
        const a = [u - width / 2, u + width / 2], b = [s * across / 2 - out, s * across / 2 + out];
        side ? box(tone, x + b[0], x + b[1], y1, y2, z + a[0], z + a[1]) : box(tone, x + a[0], x + a[1], y1, y2, z + b[0], z + b[1]);
      });
    }
  });
}
const CORE = 0.83; // стены между рёбрами чуть темнее рёбер, иначе рисунка фасада не видно

// дом-сетка: стены, рёбра, пояса через два этажа и сквозная рама над крышей
function grid(w, d, h, { r = 0, step, belt, crown, foot = 0 }) {
  const roof = h - crown;
  setBays(w - 2 * r, d - 2 * r, step);
  plate(CORE, w - 1.2, d - 1.2, Math.max(0, r - 0.6), 0, roof);
  posts(1, w, d, r, step, foot, h, 0.8, 0.45);
  const n = Math.round((roof - foot) / belt);
  for (let i = foot ? 0 : 1; i <= n; i++) { const y = foot + (roof - foot) * i / n; plate(1, w + 0.5, d + 0.5, r, y - 0.45, y + 0.45); }
  plate(1, w + 0.7, d + 0.7, r, h - 0.9, h, 0, 0, [[0, 0, w - 1.4, d - 1.4, Math.max(0, r - 1)]]);
  // оборудование на крыше
  box(0.95, -w * 0.2, w * 0.12, roof, roof + 2.4, -d * 0.2, d * 0.1);
  box(0.95, w * 0.18, w * 0.32, roof, roof + 1.6, -d * 0.1, d * 0.25);
}

const DRAW = {
  tower: (w, d, h) => grid(w, d, h, { step: 3.7, belt: 6.6, crown: 3.2 }),
  red: (w, d, h) => grid(w, d, h, { r: 2.6, step: 3, belt: 6.2, crown: 3.4, foot: 6.5 }),

  // длинная нижняя часть с колоннадой
  base(w, d, h) {
    setBays(w - 0.8, d - 0.8, 6);
    plate(CORE, w - 1.6, d - 1.6, 0, 0, h - 0.4);
    posts(1, w, d, 0.4, 6, 0, h - 0.6, 0.9, 0.4);
    plate(1, w + 0.6, d + 0.6, 0, h - 1.1, h);
  },

  // две стеклянные башни: пояса с террасами, мостики между ними, зубчатый верх
  glass(w, d, h) {
    const long = d * 0.385, foot = 5.5, belts = [h * 0.375, h * 0.565], z0 = (d - long) / 2;
    setBays(w, d, 5);
    posts(1, w, d, 0.6, 5, 0, foot, 1.3, 0.6);
    plate(CORE, w - 5, d - 5, 0, 0, foot - 0.5);
    plate(1, w + 1.5, d + 1.5, 0.5, foot - 0.9, foot);
    setBays(w - 0.6, long - 0.6, 3.4);
    [-z0, z0].forEach((z) => {
      const roof = h - 3.5;
      plate(0.86, w - 1, long - 1, 0, foot, roof, 0, z);
      // «чешуя»: в каждом ряду стойки сдвинуты на полшага
      const rows = 12, step = (h - foot) / rows;
      for (let i = 0; i < rows; i++) {
        const y = foot + i * step;
        posts(1, w - 0.6, long - 0.6, 0, 3.4, y, y + step - 0.3, 0.45, 0.35, { z, shift: i % 2 / 2 });
        if (i) plate(0.96, w - 0.3, long - 0.3, 0, y - 0.25, y + 0.05, 0, z);
      }
      // верх: панели через одну
      for (let i = 0; i < 6; i++) [-1, 1].forEach((s) => {
        const u = -w / 2 + (i + 0.25) * w / 6, v = z - long / 2 + (i + 0.25) * long / 6;
        box(1, u, u + w / 11, roof, h + 0.6, z + s * (long / 2 - 0.3) - 0.2, z + s * (long / 2 - 0.3) + 0.2);
        box(1, s * (w / 2 - 0.3) - 0.2, s * (w / 2 - 0.3) + 0.2, roof, h + 0.6, v, v + long / 11);
      });
      box(0.95, -w * 0.22, w * 0.22, roof, roof + 2.6, z - long * 0.22, z + long * 0.22);
      belts.forEach((y) => {
        plate(1, w + 3.4, long + 3.4, 3.5, y, y + 0.9, 0, z);
        plate(CORE, w + 1.6, long + 1.6, 2.6, y + 0.9, y + 3.8, 0, z);
        plate(1, w + 3.4, long + 3.4, 3.5, y + 3.8, y + 4.7, 0, z);
        for (let i = 0; i < 5; i++) [-1, 1].forEach((s) => put(new THREE.IcosahedronGeometry(0.95, 0), 0.93, s * (w / 2 + 0.8), y + 5.3, z + (i - 2) * long / 5.2));
      });
    });
    belts.forEach((y) => {
      const gap = 2 * z0 - long;
      box(1, -w * 0.3, w * 0.3, y, y + 0.9, -gap / 2, gap / 2);
      box(CORE, -w * 0.26, w * 0.26, y + 0.9, y + 3.8, -gap / 2, gap / 2);
      box(1, -w * 0.3, w * 0.3, y + 3.8, y + 4.7, -gap / 2, gap / 2);
    });
  },

  // школа: два внутренних двора и колоннада с юга
  school(w, d, h) {
    const yards = [[-w * 0.17, -d * 0.08, w * 0.17, d * 0.44], [w * 0.17, -d * 0.08, w * 0.17, d * 0.44]];
    setBays(w, d, 3);
    plate(CORE + 0.04, w - 1, d - 1, 0, 0, h - 0.8, 0, 0, yards);
    plate(1, w + 0.8, d + 0.8, 0, h - 1.4, h, 0, 0, yards);
    for (let x = -w * 0.32; x < w * 0.4; x += 3) box(1, x, x + 0.8, 0, h - 1.4, d / 2 - 0.4, d / 2 + 0.5);
    box(1, w * 0.36, w * 0.5, 0, h + 3, -d / 2, -d * 0.3);
  },

  // корпус вокруг двора
  ring(w, d, h) {
    const yard = [[0, 0, w * 0.5, d * 0.36]];
    setBays(w - 0.8, d - 0.8, 5.5);
    plate(CORE, w - 1.4, d - 1.4, 0, 0, h - 0.5, 0, 0, yard);
    [h / 3, h * 2 / 3, h].forEach((y) => plate(1, w + 0.4, d + 0.4, 0, y - 0.9, y, 0, 0, yard));
    posts(1, w, d, 0.4, 5.5, 0, h - 0.6, 0.8, 0.3);
  },

  // надувной купол над полем
  dome(w, d, h) {
    const N = 40, M = 14, at = (i, j) => {
      const a = i / N * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), t = j / M * Math.PI / 2, q = (v, p) => Math.sign(v) * Math.abs(v) ** p;
      const out = Math.cos(t) ** 0.62;
      return new THREE.Vector3(q(c, 0.42) * out * w / 2, Math.sin(t) ** 0.85 * h, q(s, 0.42) * out * d / 2);
    };
    // клетки чуть разной светлоты — швы ткани
    [0, 1].forEach((odd) => {
      const g = new THREE.BufferGeometry(), v = [];
      for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) {
        if ((i + j) % 2 !== odd) continue;
        const [a, b, c, e] = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
        [a, c, b, a, e, c].forEach((p) => v.push(p.x, p.y, p.z));
      }
      g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
      g.computeVertexNormals();
      put(g, odd ? 0.945 : 1);
    });
  },
};

list.forEach(([kind, [lng, lat], w, d, turn, h], i) => {
  bays = null;
  seed = 1 + i * 1000;
  spot.makeRotationY(-turn * Math.PI / 180).setPosition((lng - ORIGIN[0]) * kx, 0, (ORIGIN[1] - lat) * 111195);
  turnOnly.setFromMatrix4(spot);
  DRAW[kind](w, d, h);
});

const geometry = new THREE.BufferGeometry();
geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
geometry.setAttribute('aTone', new THREE.Float32BufferAttribute(tones, 1));
geometry.setAttribute('aWin', new THREE.Float32BufferAttribute(wins, 3));
geometry.setAttribute('aUp', new THREE.Float32BufferAttribute(ups, 1));
const material = new THREE.ShaderMaterial({
  uniforms: shared, side: THREE.DoubleSide,
  vertexShader: `attribute float aTone, aUp; attribute vec3 aWin; varying float vTone, vUp; varying vec3 vWin;
    void main() { vTone = aTone; vUp = aUp; vWin = aWin; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  // днём стены чисто белые, окна видны только ночью
  fragmentShader: `uniform float uNight, uSnow; varying float vTone, vUp; varying vec3 vWin;
    float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    void main() {
      vec3 day = vec3(1.0, 1.0, 1.005) * vTone;
      vec3 night = vec3(0.11, 0.30, 0.54) * vTone * vTone;
      vec3 snow = mix(vec3(0.95, 0.965, 0.985), vec3(0.25, 0.46, 0.70), uNight);
      vec3 color = mix(mix(day, night, uNight), snow, uSnow * smoothstep(0.5, 0.9, vUp));
      vec2 cell = vec2(vWin.x, vWin.y / 3.3), w = fwidth(cell) + 0.0001;
      if (vWin.z > 0.5) {
        vec2 id = floor(cell), f = fract(cell);
        bool shop = id.y < 1.0;                   // первые этажи — витрины
        vec4 r = vec4(0.2, 0.8, 0.22, 0.82);
        float sharp = smoothstep(r.x - w.x, r.x + w.x, f.x) * (1.0 - smoothstep(r.y - w.x, r.y + w.x, f.x))
                    * smoothstep(r.z - w.y, r.z + w.y, f.y) * (1.0 - smoothstep(r.w - w.y, r.w + w.y, f.y));
        float blur = smoothstep(0.35, 0.9, max(w.x, w.y)); // издалека вместо ряби — ровный тон
        float rnd = hash(id + floor(vWin.z + 0.5) * 0.37), share = shop ? 0.6 : 0.26;
        vec3 lamp = fract(rnd * 7.0) < 0.75 ? vec3(0.55, 0.85, 1.0) : vec3(1.0, 0.72, 0.42);
        vec3 glass = mix(vec3(0.03, 0.09, 0.19), lamp * 0.92, mix(step(rnd, share), share * 0.75, blur));
        color = mix(color, glass, mix(sharp, 0.36, blur) * uNight);
      }
      gl_FragColor = vec4(color, 1.0);
    }`,
});

window.whenMapLoaded.then(() => {
  const map = window.map, scene = new THREE.Scene(), camera = new THREE.Camera(), mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  scene.add(mesh);
  let renderer;
  map.addLayer({
    id: 'silhouettes', type: 'custom', renderingMode: '3d',
    onAdd(_, gl) { renderer = sharedRenderer(map, gl); },
    render(gl, args) {
      const growth = window.cityLife ? window.cityLife.modelGrowth(GREY.id) : 1;
      // издалека соседей не видно, как и остальных домов города
      const size = Math.min(1, Math.max(0, map.getZoom() - 13)) * growth;
      if (size <= 0) return;
      mesh.scale.y = size;
      camera.projectionMatrix = new THREE.Matrix4().fromArray(args.defaultProjectionData.mainMatrix)
        .multiply(placeAt(ORIGIN, map.queryTerrainElevation(ORIGIN) || 0));
      renderer.resetState();
      renderer.render(scene, camera);
    },
  }, map.getLayer('near-dots') ? 'near-dots' : undefined);
});
