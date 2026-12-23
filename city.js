// Живой город: все дома Бишкека с окнами, деревья, фонари, машины и пешеходы.
// Дома и дороги — настоящие, из открытой карты (OpenFreeMap / OSM). Движение, окна и деревья вдоль улиц — условные.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';
import { VectorTile } from 'https://cdn.jsdelivr.net/npm/@mapbox/vector-tile@2.0.4/+esm';
import { PbfReader } from 'https://cdn.jsdelivr.net/npm/pbf@5.0.0/+esm';
import { sharedRenderer, placeAt, shared, easeShared, snowy } from './three-map.js';

const PHONE = matchMedia('(pointer: coarse)').matches || window.innerWidth <= 700;
const ANCHOR = [74.606, 42.875];            // начало координат: центр города
const GROUND = window.CITY_LEVEL * 1.5;     // ровная плоскость города с учётом преувеличения рельефа
const Z = 14, N = 2 ** Z, EXTENT = 4096;
const LIMITS = { tiles: PHONE ? 9 : 25, cars: PHONE ? 110 : 320, people: PHONE ? 80 : 240, trees: PHONE ? 500 : 1500, park: PHONE ? 700 : 2600, detailTiles: PHONE ? 4 : 8 };
const MIN_ZOOM = 13.2;                      // дальше домов не видно

const tileX = (lng) => (lng + 180) / 360 * N;
const tileY = (lat) => (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * N;
// город, внутри которого дома рисует этот слой; за его пределами остаются обычные дома карты
const AREA = { x1: Math.floor(tileX(74.5)), x2: Math.floor(tileX(74.72)), y1: Math.floor(tileY(42.93)), y2: Math.floor(tileY(42.8)) };
const anchorTile = [tileX(ANCHOR[0]), tileY(ANCHOR[1])];
// радиус Земли — как в MapLibre: с другим радиусом дома и машины у окраин съезжают с дорог на несколько метров
const TILE_METERS = 2 * Math.PI * 6371008.8 * Math.cos(ANCHOR[1] * Math.PI / 180) / N;
const toMeters = (lng, lat) => [(tileX(lng) - anchorTile[0]) * TILE_METERS, (tileY(lat) - anchorTile[1]) * TILE_METERS]; // x — восток, z — юг

const seeded = (seed) => { let s = seed % 2147483647 || 1; return () => (s = s * 48271 % 2147483647) / 2147483647; };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------- «Рост города» ----------
// у каждого дома свой момент: волна идёт от центра, высокие поднимаются позже
const GROW_RADIUS = 5200, RISE = 0.13;
const delayOf = (x, z, h, rnd) => 0.6 * Math.min(1, Math.hypot(x, z) / GROW_RADIUS) + 0.2 * smooth(8, 45, h) + 0.03 * rnd;
const grow = { t: 1, playing: false };

// ---------- дома ----------
const buildingMaterial = new THREE.ShaderMaterial({
  uniforms: { ...shared, uGrow: { value: 1 }, uZoom: { value: 1 }, uBorn: { value: 1 }, uFar: { value: 1 } },
  side: THREE.DoubleSide,
  vertexShader: `
    attribute vec4 aWall;   // u вдоль стены, длина стены (0 — крыша), высота дома, «случайность» дома
    attribute vec2 aMore;   // момент роста, освещённость стены
    uniform float uGrow, uZoom, uBorn;
    varying vec4 vWall; varying float vY, vShade, vFar;
    void main() {
      float t = clamp((uGrow - aMore.x) / ${RISE.toFixed(2)}, 0.0, 1.0);
      float k = 1.0 - pow(1.0 - t, 3.0);
      k += sin(t * 3.14159) * 0.05;               // лёгкий «перелёт» и мягкая посадка
      float h = aWall.z * k * uZoom * uBorn;
      vWall = aWall; vShade = aMore.y;
      vY = position.y * aWall.z;
      vec3 p = vec3(position.x, position.y * h, position.z);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      if (t <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      vFar = gl_Position.w;
    }`,
  fragmentShader: `
    uniform float uNight, uSnow, uFar, uTime;
    varying vec4 vWall; varying float vY, vShade, vFar;
    float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    void main() {
      float seed = vWall.w, h = vWall.z;
      // белый макет, как силуэты «Барселоны» (silhouettes.js)
      vec3 day = vec3(1.0, 1.0, 1.005) * (0.95 + (vShade - 0.83) * 0.6);
      // ночью город — тёмно-синее стекло: кверху светлее, по рёбрам тонкие голубые линии
      float up = smoothstep(0.0, 60.0, h);
      vec3 night = mix(vec3(0.035, 0.10, 0.21), vec3(0.09, 0.25, 0.46), clamp(vY / max(h, 12.0), 0.0, 1.0)) * (0.55 + 0.5 * vShade);
      vec3 roofNight = mix(vec3(0.075, 0.19, 0.36), vec3(0.12, 0.33, 0.58), up);
      vec3 snow = mix(vec3(0.965, 0.975, 0.99), vec3(0.25, 0.46, 0.70), uNight);
      vec3 color;
      if (vWall.y < 0.01) {
        vec3 roof = mix(day, roofNight, uNight);
        color = mix(roof, snow, uSnow * 0.93);
      } else {
        color = mix(day, night, uNight) * mix(0.93, 1.0, smoothstep(0.0, 9.0, vY));
        float rows = max(1.0, floor(h / 3.1)), cols = max(1.0, floor(vWall.y / 3.3));
        vec2 cell = vec2(vWall.x / vWall.y * cols, vY / h * rows);
        vec2 id = floor(cell), f = fract(cell), w = fwidth(cell) + 0.0001;
        bool shop = h > 13.0 && id.y < 1.0;       // первые этажи высоких домов — витрины
        vec4 r = shop ? vec4(0.07, 0.93, 0.12, 0.8) : vec4(0.2, 0.8, 0.22, 0.82);
        float sharp = smoothstep(r.x - w.x, r.x + w.x, f.x) * (1.0 - smoothstep(r.y - w.x, r.y + w.x, f.x))
                    * smoothstep(r.z - w.y, r.z + w.y, f.y) * (1.0 - smoothstep(r.w - w.y, r.w + w.y, f.y));
        float blur = smoothstep(0.35, 0.9, max(w.x, w.y)); // издалека вместо ряби — ровный тон
        float win = mix(sharp, 0.36, blur) * step(1.9, vWall.y);
        float rnd = hash(id + seed * 917.0 + floor(vWall.y * 3.0));
        float share = shop ? 0.55 : h > 8.0 ? 0.24 : 0.2;
        float lit = mix(step(rnd, share * uNight), share * 0.75 * uNight, blur);
        vec3 glass = mix(day * 0.86, vec3(0.03, 0.09, 0.19), uNight);
        vec3 lamp = rnd * 7.0 - floor(rnd * 7.0) < 0.75 ? vec3(0.55, 0.85, 1.0) : vec3(1.0, 0.72, 0.42);
        color = mix(color, mix(glass, lamp * (shop ? 0.92 : 0.8), lit), win);
        vec2 px = fwidth(vec2(vWall.x, vY)) * 1.3 + 0.0001;
        float side = min(vWall.x, vWall.y - vWall.x);
        float rib = max(1.0 - smoothstep(px.y, px.y * 2.0, h - vY), step(4.0, vWall.y) * (1.0 - smoothstep(px.x, px.x * 2.0, side)));
        color = mix(color, vec3(0.30, 0.68, 1.0), rib * uNight * (0.45 + 0.35 * up) * (1.0 - 0.8 * blur));
        color = mix(color, snow, uSnow * smoothstep(h - 0.45, h - 0.3, vY)); // снежная шапка по краю крыши
      }
      vec3 haze = mix(vec3(0.915, 0.925, 0.94), vec3(0.035, 0.095, 0.19), uNight);
      color = mix(color, haze, 0.8 * smoothstep(1.6, 6.0, vFar / uFar));
      gl_FragColor = vec4(color, 1.0);
    }`,
});

// ---------- геометрия деталей ----------
const C = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);

// набор коробок одной сеткой; tint = 1 — деталь красится цветом экземпляра
function boxes(parts) {
  const pos = [], nor = [], col = [], tint = [], swing = [], index = [];
  parts.forEach(({ at, size, color = '#ffffff', t = 0, s = 0, taper = 1 }) => {
    const g = new THREE.BoxGeometry(...size);
    const p = g.attributes.position, n = g.attributes.normal, first = pos.length / 3;
    for (let i = 0; i < p.count; i++) {
      const k = p.getY(i) > 0 ? taper : 1;
      pos.push(at[0] + p.getX(i) * k, at[1] + p.getY(i), at[2] + p.getZ(i) * k);
      nor.push(n.getX(i), n.getY(i), n.getZ(i));
      const light = n.getY(i) > 0.5 ? 1 : n.getY(i) < -0.5 ? 0.4 : Math.abs(n.getX(i)) > 0.5 ? 0.72 : 0.58;
      const c = C(color, light);
      col.push(c.r, c.g, c.b); tint.push(t); swing.push(s);
    }
    g.index.array.forEach((i) => index.push(first + i));
  });
  return assemble(pos, nor, col, index, { aTint: tint, aSwing: swing });
}
function assemble(pos, nor, col, index, extra = {}) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (nor) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  Object.entries(extra).forEach(([name, list]) => g.setAttribute(name, new THREE.Float32BufferAttribute(list, 1)));
  g.setIndex(index);
  return g;
}

// машина длиной 4,4 м едет в сторону −z
const wheels = [[-0.8, -1.35], [0.8, -1.35], [-0.8, 1.4], [0.8, 1.4]].map(([x, z]) => ({ at: [x, 0.32, z], size: [0.24, 0.62, 0.62], color: '#17181b' }));
const carGeometry = boxes([
  { at: [0, 0.62, 0], size: [1.8, 0.62, 4.4], t: 1 },
  { at: [0, 1.17, 0.25], size: [1.62, 0.5, 2.5], color: '#28313d', taper: 0.84 },
  { at: [0, 1.44, 0.25], size: [1.36, 0.06, 2.05], t: 1 },
  { at: [-0.62, 0.7, -2.21], size: [0.4, 0.16, 0.04], color: '#fff6dc' }, { at: [0.62, 0.7, -2.21], size: [0.4, 0.16, 0.04], color: '#fff6dc' },
  { at: [-0.62, 0.74, 2.21], size: [0.4, 0.14, 0.04], color: '#b3261c' }, { at: [0.62, 0.74, 2.21], size: [0.4, 0.14, 0.04], color: '#b3261c' },
  ...wheels,
]);
const busGeometry = boxes([
  { at: [0, 1.6, 0], size: [2.4, 2.5, 9.6], t: 1 },
  { at: [0, 2.05, 0], size: [2.46, 0.95, 8.9], color: '#28313d' },
  { at: [0, 2.0, -4.82], size: [2.1, 1.2, 0.06], color: '#28313d' },
  ...[-3.1, 3.1].flatMap((z) => [-1.05, 1.05].map((x) => ({ at: [x, 0.45, z], size: [0.34, 0.9, 0.9], color: '#17181b' }))),
]);
// свет фар на дороге и огни: складывается с картинкой, поэтому чёрное — прозрачно
const headlightGeometry = (() => {
  const pos = [], col = [], index = [];
  const quad = (points, colors) => {
    const first = pos.length / 3;
    points.forEach((p, i) => { pos.push(...p); const c = C(colors[i]); col.push(c.r, c.g, c.b); });
    index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  };
  quad([[-0.8, 0.22, -2.3], [0.8, 0.22, -2.3], [2.3, 0.22, -13], [-2.3, 0.22, -13]], ['#a8895a', '#a8895a', '#000000', '#000000']);
  quad([[-0.7, 0.22, 2.3], [0.7, 0.22, 2.3], [1.1, 0.22, 5], [-1.1, 0.22, 5]], ['#7a1410', '#7a1410', '#000000', '#000000']);
  [-0.62, 0.62].forEach((x) => {
    quad([[x - 0.3, 0.5, -2.28], [x + 0.3, 0.5, -2.28], [x + 0.3, 0.95, -2.28], [x - 0.3, 0.95, -2.28]], Array(4).fill('#fff0cc'));
    quad([[x - 0.26, 0.6, 2.28], [x + 0.26, 0.6, 2.28], [x + 0.26, 0.9, 2.28], [x - 0.26, 0.9, 2.28]], Array(4).fill('#ff3a28'));
  });
  return assemble(pos, null, col, index);
})();
// человек 1,75 м
const personGeometry = boxes([
  { at: [-0.1, 0.42, 0], size: [0.15, 0.84, 0.18], color: '#2b2f3a', s: 1 },
  { at: [0.1, 0.42, 0], size: [0.15, 0.84, 0.18], color: '#2b2f3a', s: -1 },
  { at: [0, 1.13, 0], size: [0.44, 0.62, 0.26], t: 1, taper: 0.9 },
  { at: [-0.28, 1.1, 0], size: [0.11, 0.56, 0.15], t: 1 }, { at: [0.28, 1.1, 0], size: [0.11, 0.56, 0.15], t: 1 },
  { at: [0, 1.58, 0], size: [0.21, 0.25, 0.22], color: '#d2a07c' },
  { at: [0, 1.71, 0.02], size: [0.24, 0.1, 0.25], color: '#2a211c' },
]);
const treeGeometry = (() => {
  const pos = [], nor = [], col = [], tint = [], index = [];
  const add = (g, color, t, shade) => {
    const p = g.attributes.position, n = g.attributes.normal, first = pos.length / 3;
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      nor.push(n.getX(i), n.getY(i), n.getZ(i));
      const c = C(color, shade ? 0.62 + 0.38 * clamp(n.getY(i) * 0.6 + n.getX(i) * 0.25 + 0.5, 0, 1) : 1);
      col.push(c.r, c.g, c.b); tint.push(t);
    }
    if (g.index) g.index.array.forEach((i) => index.push(first + i)); else for (let i = 0; i < p.count; i++) index.push(first + i);
  };
  add(new THREE.CylinderGeometry(0.13, 0.2, 2.4, 5, 1, true).translate(0, 1.2, 0), '#5b4433', 0, false);
  add(new THREE.IcosahedronGeometry(1.75, 0).scale(1, 1.15, 1).translate(0, 3.6, 0), '#ffffff', 1, true);
  add(new THREE.IcosahedronGeometry(1.15, 0).translate(0.75, 4.7, 0.3), '#ffffff', 1, true);
  return assemble(pos, nor, col, index, { aTint: tint });
})();
// то же дерево издалека: одна крона без мелочей
const farTreeGeometry = (() => {
  const g = new THREE.OctahedronGeometry(2.1, 0).scale(1, 1.25, 1).translate(0, 3.5, 0), p = g.attributes.position, n = g.attributes.normal, col = [];
  for (let i = 0; i < p.count; i++) { const l = 0.62 + 0.38 * clamp(n.getY(i) * 0.6 + n.getX(i) * 0.25 + 0.5, 0, 1); col.push(l, l, l); }
  return assemble([...p.array], [...n.array], col, [...Array(p.count).keys()], { aTint: Array(p.count).fill(1) });
})();
const lampGeometry = boxes([
  { at: [0, 3.6, 0], size: [0.14, 7.2, 0.14], color: '#565c66' },
  { at: [0, 7.15, -0.8], size: [0.12, 0.1, 1.7], color: '#565c66' },
]);
// круг света под фонарём
const poolGeometry = (() => {
  const pos = [0, 0.2, 0], col = [], index = [], c = C('#8a642f');
  col.push(c.r, c.g, c.b);
  for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; pos.push(Math.cos(a) * 9, 0.2, Math.sin(a) * 9); col.push(0, 0, 0); index.push(0, (i + 1) % 18 + 1, i + 1); }
  return assemble(pos, null, col, index);
})();

const detail = (options) => snowy(new THREE.MeshBasicMaterial({ vertexColors: true }), { tint: true, ...options });
const materials = {
  car: detail(), person: detail({ swing: true }), tree: detail({ winterCrown: true }), lamp: detail(),
  beam: new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
  pool: new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
  // лампы фонарей и красные огни на высотках
  glow: new THREE.ShaderMaterial({
    uniforms: { ...shared, uFar: { value: 1 }, uPixel: { value: 1 }, uGrow: { value: 1 } }, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    vertexShader: `attribute float aRed; uniform float uFar, uPixel, uTime, uNight, uGrow; varying vec3 vC;
      void main() {
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp((aRed > 0.5 ? 2.6 : 3.2) * uPixel * uFar / gl_Position.w, 1.4, 26.0);
        float blink = aRed > 0.5 ? 0.35 + 0.65 * smoothstep(-0.2, 0.6, sin(uTime * 2.4 + position.x)) : 0.85;
        vC = (aRed > 0.5 ? vec3(1.0, 0.16, 0.1) : vec3(1.0, 0.78, 0.45)) * blink * uNight * step(0.97, uGrow);
      }`,
    fragmentShader: `varying vec3 vC; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vC * (smoothstep(1.0, 0.0, d) * 0.7 + smoothstep(0.35, 0.0, d)), 1.0); }`,
  }),
};

// ---------- разбор данных карты ----------
const ROAD = { trunk: 24, primary: 24, motorway: 24, secondary: 16, tertiary: 16, minor: 9 }; // ширины как в map-style.js

const PLAN_ROAD = { avenue: ['secondary', 11], ring: ['secondary', 11], mid: ['tertiary', 14], minor: ['minor', 8] };
// дома по плану застройки (plan-quarter.js): высота и контуры в метрах
const planHouses = window.PLAN_HOUSES.map(([h, ...rings]) => {
  const flat = rings.map((r) => r.map(([lng, lat]) => toMeters(lng, lat)));
  return { h, flat, x: flat[0].reduce((s, p) => s + p[0], 0) / flat[0].length, z: flat[0].reduce((s, p) => s + p[1], 0) / flat[0].length };
});
// силуэты соседнего проекта рисует silhouettes.js; здесь — только их место на земле
const silhouettes = window.PLAN_SILHOUETTES.map((s) => ({ h: s[5], ring: window.silhouetteRing(s).map(([lng, lat]) => toMeters(lng, lat)) }));
const planGround = window.PLAN_GROUND.map(([kind, ring]) => ({ kind, ring: ring.map(([lng, lat]) => toMeters(lng, lat)) }));
const planZone = window.PLAN_ZONE.map(([lng, lat]) => toMeters(lng, lat));

function clipRing(ring) {
  for (const [axis, limit, sign] of [[0, 0, 1], [0, EXTENT, -1], [1, 0, 1], [1, EXTENT, -1]]) {
    const out = [];
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length];
      const da = (a[axis] - limit) * sign, db = (b[axis] - limit) * sign;
      if (da >= 0) out.push(a);
      if ((da >= 0) !== (db >= 0)) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
    }
    ring = out;
    if (ring.length < 3) return null;
  }
  return ring;
}
function clipLine(points) {
  const pieces = []; let piece = null;
  for (let i = 0; i + 1 < points.length; i++) {
    const a = points[i], b = points[i + 1], d = [b[0] - a[0], b[1] - a[1]];
    let t0 = 0, t1 = 1;
    for (const k of [0, 1]) {
      if (!d[k]) { if (a[k] < 0 || a[k] > EXTENT) t1 = -1; continue; }
      const p = (0 - a[k]) / d[k], q = (EXTENT - a[k]) / d[k];
      t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q));
    }
    if (t0 >= t1) { piece = null; continue; }
    const at = (t) => [a[0] + d[0] * t, a[1] + d[1] * t];
    if (!piece || t0 > 0) pieces.push(piece = [at(t0)]);
    piece.push(at(t1));
    if (t1 < 1) piece = null;
  }
  return pieces;
}
const area = (r) => r.reduce((s, a, i) => { const b = r[(i + 1) % r.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
const insideRing = (x, z, ring) => {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i], [xj, zj] = ring[j];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) hit = !hit;
  }
  return hit;
};

const sites = (margin) => window.OBJECTS.filter((o) => o.model).map((o) => window.siteRing(o, margin).map(([lng, lat]) => toMeters(lng, lat)));
const edge = (points, width, oneway, kind) => {
  const at = [0];
  for (let i = 1; i < points.length; i++) at.push(at[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  const xs = points.map((p) => p[0]), zs = points.map((p) => p[1]);
  return { points, at, length: at[at.length - 1], width, oneway, kind, box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] };
};

function readTile(buffer, tx, ty) {
  const tile = new VectorTile(new PbfReader(new Uint8Array(buffer)));
  const k = TILE_METERS / EXTENT, ox = (tx - anchorTile[0]) * TILE_METERS, oz = (ty - anchorTile[1]) * TILE_METERS;
  const meters = ([x, y]) => [ox + x * k, oz + y * k];
  const each = (name, visit) => { const l = tile.layers[name]; if (l) for (let i = 0; i < l.length; i++) visit(l.feature(i)); };
  const rings = (f) => f.loadGeometry().map((r) => r.map((p) => [p.x, p.y]));
  const rnd = seeded(tx * 7919 + ty * 104729);
  const siteRings = sites(4), out = { delays: [], roads: [], paths: [], glow: [], trees: [], park: [], lamps: [], houses: [] };

  // дома
  const pos = [], wall = [], more = [], index = [];
  const grid = new Map(); // сетка 32 м: где стоят дома, чтобы деревья не росли сквозь стены
  // house — контуры в единицах куска карты, flat — те же контуры в метрах
  const addHouse = (house, flat, h, planned) => {
    const xs = flat[0].map((p) => p[0]), zs = flat[0].map((p) => p[1]);
    const box = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
    const cx = (box[0] + box[2]) / 2, cz = (box[1] + box[3]) / 2;
    if (siteRings.some((s) => insideRing(cx, cz, s) || flat[0].some(([x, z]) => insideRing(x, z, s)))) return;
    if (!planned && (planHouses.some((p) => insideRing(cx, cz, p.flat[0])) || silhouettes.some((p) => insideRing(cx, cz, p.ring)))) return; // на этом месте дом по плану
    for (let gx = Math.floor(box[0] / 32); gx <= Math.floor(box[2] / 32); gx++) for (let gz = Math.floor(box[1] / 32); gz <= Math.floor(box[3] / 32); gz++) {
      const key = `${gx},${gz}`; grid.has(key) ? grid.get(key).push(box) : grid.set(key, [box]);
    }
    if (h > 11) out.houses.push([...box, h]);
    const seed = rnd(), delay = delayOf(cx, cz, h, rnd());
    out.delays.push(delay);
    flat.forEach((ring, r) => {
      const src = house[r];
      ring.forEach(([x1, z1], i) => {
        const j = (i + 1) % ring.length, [x2, z2] = ring[j], length = Math.hypot(x2 - x1, z2 - z1);
        if (length < 0.05) return;
        // по границе куска карты стены нет: дом продолжается в соседнем куске
        if ([0, 1].some((axis) => src[i][axis] === src[j][axis] && (src[i][axis] === 0 || src[i][axis] === EXTENT))) return;
        const nx = (z2 - z1) / length, nz = -(x2 - x1) / length;
        const shade = 0.83 + 0.11 * nx + 0.06 * nz, first = pos.length / 3;
        pos.push(x1, 0, z1, x2, 0, z2, x2, 1, z2, x1, 1, z1);
        [0, length, length, 0].forEach((u) => { wall.push(u, length, h, seed); more.push(delay, shade); });
        index.push(first, first + 1, first + 2, first, first + 2, first + 3);
      });
    });
    const contour = flat.map((r) => r.map(([x, z]) => new THREE.Vector2(x - cx, z - cz)));
    const first = pos.length / 3;
    flat.flat().forEach(([x, z]) => { pos.push(x, 1, z); wall.push(0, 0, h, seed); more.push(delay, 1); });
    THREE.ShapeUtils.triangulateShape(contour[0], contour.slice(1)).forEach((t) => index.push(first + t[0], first + t[1], first + t[2]));
    if (h >= 36) out.glow.push([cx, h + 1.5, cz, 1]);
  };
  each('building', (f) => {
    if (f.properties.hide_3d) return;
    const h = Math.max(3, Number(f.properties.render_height) || 5);
    const houses = [];
    rings(f).forEach((raw) => {
      if (raw.length > 1 && raw[0][0] === raw[raw.length - 1][0] && raw[0][1] === raw[raw.length - 1][1]) raw.pop();
      const outer = area(raw) > 0, ring = clipRing(raw);
      if (!ring || Math.abs(area(ring)) * k * k < 6) return;
      if (outer) houses.push([ring]); else if (houses.length) houses[houses.length - 1].push(ring);
    });
    houses.forEach((house) => addHouse(house, house.map((r) => r.map(meters)), h));
  });
  // дом по плану рисуем целиком в том куске карты, где его середина
  planHouses.forEach((p) => {
    if (Math.floor(p.x / TILE_METERS + anchorTile[0]) !== tx || Math.floor(p.z / TILE_METERS + anchorTile[1]) !== ty) return;
    addHouse(p.flat.map((r) => r.map(([x, z]) => [(x - ox) / k, (z - oz) / k])), p.flat, p.h, true);
  });
  const blocked = (x, z, gap) => (grid.get(`${Math.floor(x / 32)},${Math.floor(z / 32)}`) || [])
    .some((b) => x > b[0] - gap && x < b[2] + gap && z > b[1] - gap && z < b[3] + gap) || siteRings.some((s) => insideRing(x, z, s));

  // дороги и дорожки
  each('transportation', (f) => {
    if (f.type !== 2) return;
    const { class: kind, oneway, brunnel } = f.properties;
    if (brunnel === 'tunnel' || (!ROAD[kind] && kind !== 'path')) return;
    f.loadGeometry().forEach((l) => clipLine(l.map((p) => [p.x, p.y])).forEach((piece) => {
      let points = piece.map(meters);
      if (oneway === -1) points = points.reverse();
      if (!ROAD[kind] && points.every(([x, z]) => insideRing(x, z, planZone))) return; // тропа на месте будущего квартала
      const e = edge(points, ROAD[kind] || 3, !!Number(oneway || 0), kind);
      if (e.length > 6) (ROAD[kind] ? out.roads : out.paths).push(e);
    }));
  });

  // будущие улицы района GREY: по ним тоже ездят машины и ходят люди
  window.PLAN_ROADS.forEach(([kind, oneway, line]) => {
    if (!PLAN_ROAD[kind]) return;
    const [name, width] = PLAN_ROAD[kind];
    clipLine(line.map(([lng, lat]) => { const [x, z] = toMeters(lng, lat); return [(x - ox) / k, (z - oz) / k]; })).forEach((piece) => {
      const e = edge(piece.map(meters), width, !!oneway, name);
      if (e.length > 2) out.roads.push(e);
    });
  });

  // деревья и фонари вдоль улиц
  out.roads.forEach((e) => {
    const walk = (step, offset, sides, put) => sides.forEach((side) => {
      for (let s = step * (0.3 + rnd() * 0.4); s < e.length - 4; s += step) {
        const p = along(e, s);
        const x = p.x - p.dz * side * offset, z = p.z + p.dx * side * offset;
        put(x, z, Math.atan2(-p.dz * side, p.dx * side), side);
      }
    });
    if (rnd() < 0.9) walk(e.width > 10 ? 13 : 19, e.width / 2 + 2.4, [-1, 1], (x, z) => { if (rnd() < 0.6 && out.trees.length < LIMITS.trees && !blocked(x, z, 1.4)) out.trees.push([x, z]); });
    if (e.width > 10 || rnd() < 0.5) walk(e.width > 10 ? 36 : 52, e.width / 2 + 0.6, e.oneway || e.width < 10 ? [1] : [-1, 1], (x, z) => {
      if (out.lamps.length < 420 && !blocked(x, z, 0.3)) {
        const p = nearestSide(e, x, z);
        out.lamps.push([x, z, p]); out.glow.push([x + Math.sin(p) * -1.5, 7, z + Math.cos(p) * -1.5, 0]);
      }
    });
  });
  // парки, скверы и рощи: своя норма деревьев, чтобы ни одна зелёная зона не осталась пустой
  const green = [], bare = [];
  const collect = (name, density, list) => each(name, (f) => {
    const share = density(f.properties);
    if (f.type !== 3 || !share) return;
    rings(f).forEach((raw) => {
      const ring = clipRing(raw);
      if (!ring || area(ring) <= 0) return;
      const r = ring.map(meters), xs = r.map((p) => p[0]), zs = r.map((p) => p[1]);
      list.push({ r, share, size: area(ring) * k * k, box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] });
    });
  });
  collect('landcover', (p) => (p.class === 'wood' ? 1 : p.class !== 'grass' || p.subclass === 'flowerbed' ? 0 : ['park', 'garden'].includes(p.subclass) ? 0.8 : 0.45), green);
  collect('park', () => 0.8, green);
  collect('landuse', (p) => (p.class === 'cemetery' ? 0.35 : p.class === 'park' ? 0.8 : 0), green);
  collect('landuse', (p) => (['pitch', 'playground', 'stadium', 'track'].includes(p.class) ? 1 : 0), bare); // на спортплощадках деревьев нет
  collect('water', () => 1, bare);
  const addGround = (points, share, list) => {
    let ring = clipRing(points.map(([x, z]) => [(x - ox) / k, (z - oz) / k]));
    if (!ring) return;
    if (area(ring) < 0) ring = ring.reverse();
    const r = ring.map(meters), xs = r.map((p) => p[0]), zs = r.map((p) => p[1]);
    list.push({ r, share, size: area(ring) * k * k, box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] });
  };
  planGround.forEach(({ kind, ring }) => addGround(ring, 0.75, kind === 'green' ? green : bare));
  silhouettes.forEach((p) => addGround(p.ring, 1, bare));
  if (green.length) {
    // дорожки и улицы внутри зелёных зон остаются свободными: отмечаем их на сетке 3 м
    const cell = (x, z) => Math.floor(x / 3) * 100003 + Math.floor(z / 3), busy = new Set();
    const near = (b) => green.some((q) => b[2] > q.box[0] && b[0] < q.box[2] && b[3] > q.box[1] && b[1] < q.box[3]);
    [...out.roads, ...out.paths].filter((e) => near(e.box)).forEach((e) => {
      const half = (ROAD[e.kind] ? e.width / 2 : 1) + 1.6;
      for (let i = 1; i < e.points.length; i++) {
        const [ax, az] = e.points[i - 1], [bx, bz] = e.points[i], len = e.at[i] - e.at[i - 1];
        if (!len) continue;
        const dx = (bx - ax) / len, dz = (bz - az) / len;
        for (let q = 0; q <= len; q += 2.5) for (let w = -half; w <= half; w += 2.5) busy.add(cell(ax + dx * q - dz * w, az + dz * q + dx * w));
      }
    });
    const total = green.reduce((sum, q) => sum + q.size * q.share, 0);
    const step = Math.max(PHONE ? 12 : 9, Math.sqrt(total / LIMITS.park)), taken = new Set();
    green.sort((a, b) => b.share - a.share).forEach((q) => {
      for (let gx = Math.floor(q.box[0] / step); gx <= q.box[2] / step; gx++) for (let gz = Math.floor(q.box[1] / step); gz <= q.box[3] / step; gz++) {
        const key = gx * 100003 + gz;
        if (taken.has(key)) continue; // зоны накладываются друг на друга — второй раз не сажаем
        const x = (gx + 0.1 + rnd() * 0.8) * step, z = (gz + 0.1 + rnd() * 0.8) * step;
        if (!insideRing(x, z, q.r)) continue;
        taken.add(key);
        if (rnd() > q.share || busy.has(cell(x, z)) || blocked(x, z, 1.6)) continue;
        if (bare.some((w) => x > w.box[0] && x < w.box[2] && z > w.box[1] && z < w.box[3] && insideRing(x, z, w.r))) continue;
        out.park.push([x, z]);
      }
    });
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aWall', new THREE.Float32BufferAttribute(wall, 4));
  g.setAttribute('aMore', new THREE.Float32BufferAttribute(more, 2));
  g.setIndex(index);
  out.geometry = g;
  return out;
}

// куда повернуть фонарь, чтобы лампа смотрела на дорогу
function nearestSide(e, x, z) {
  let best = Infinity, angle = 0;
  e.points.forEach(([px, pz], i) => {
    if (!i) return;
    const [ax, az] = e.points[i - 1], dx = px - ax, dz = pz - az, l2 = dx * dx + dz * dz || 1;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / l2, 0, 1), cx = ax + dx * t, cz = az + dz * t, d = Math.hypot(cx - x, cz - z);
    if (d < best) { best = d; angle = Math.atan2(-(cx - x), -(cz - z)); }
  });
  return angle;
}

// точка на линии: место и направление
function along(e, s, from = 1) {
  let i = from;
  while (i < e.at.length - 1 && e.at[i] < s) i++;
  const [ax, az] = e.points[i - 1], [bx, bz] = e.points[i], len = e.at[i] - e.at[i - 1] || 1, t = (s - e.at[i - 1]) / len;
  return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, dx: (bx - ax) / len, dz: (bz - az) / len };
}

// ---------- сцена и подгрузка кусков ----------
const scene = new THREE.Scene();
const camera = new THREE.Camera();
const tiles = new Map(); // ключ → { mesh, details, data, born }
const waiting = new Set();
let tileUrl = null, delays = [], ringEdges = [];

const instanced = (geometry, material, list, place, color) => {
  const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, list.length));
  mesh.count = list.length;
  const d = new THREE.Object3D(), c = new THREE.Color();
  list.forEach((item, i) => {
    d.position.set(0, 0, 0); d.rotation.set(0, 0, 0); d.scale.set(1, 1, 1);
    place(d, item, i); d.updateMatrix(); mesh.setMatrixAt(i, d.matrix);
    mesh.setColorAt(i, color ? color(c, i) : c.set('#ffffff'));
  });
  mesh.frustumCulled = list.length > 0;
  return mesh;
};
const GREENS = ['#5f8a4a', '#6f9a52', '#527d47', '#7da25c', '#668b4f'];

function addTile(key, data) {
  const mesh = new THREE.Mesh(data.geometry, buildingMaterial);
  const entry = { mesh, data, born: performance.now() };
  mesh.onBeforeRender = () => {
    buildingMaterial.uniforms.uBorn.value = grow.playing ? 1 : smooth(0, 900, performance.now() - entry.born);
    buildingMaterial.uniformsNeedUpdate = true;
  };
  const rnd = seeded(key.length * 31 + data.trees.length + 7);
  const details = new THREE.Group();
  details.add(instanced(treeGeometry, materials.tree, data.trees, (d, [x, z]) => {
    const s = 0.8 + rnd() * 0.75; d.position.set(x, 0, z); d.rotation.y = rnd() * 6.3; d.scale.set(s, s * (0.9 + rnd() * 0.35), s);
  }, (c, i) => c.set(GREENS[i % GREENS.length])));
  details.add(instanced(lampGeometry, materials.lamp, data.lamps, (d, [x, z, a]) => { d.position.set(x, 0, z); d.rotation.y = a; }));
  entry.pools = instanced(poolGeometry, materials.pool, data.lamps, (d, [x, z, a]) => { d.position.set(x - Math.sin(a) * 2.4, 0, z - Math.cos(a) * 2.4); });
  details.add(entry.pools);
  // деревья парков: вблизи подробные, издалека простые, места у них общие
  const plant = (geometry, like) => {
    const mesh = instanced(geometry, materials.tree, like ? [] : data.park, (d, [x, z]) => {
      const s = 1.1 + rnd() * 0.95; d.position.set(x, 0, z); d.rotation.y = rnd() * 6.3; d.scale.set(s, s * (0.9 + rnd() * 0.4), s);
    }, (c, i) => c.set(GREENS[(i * 7) % GREENS.length]));
    if (like) { mesh.instanceMatrix = like.instanceMatrix; mesh.instanceColor = like.instanceColor; mesh.count = like.count; mesh.frustumCulled = like.count > 0; }
    return mesh;
  };
  entry.park = plant(treeGeometry); entry.parkFar = plant(farTreeGeometry, entry.park);
  const points = new THREE.BufferGeometry();
  points.setAttribute('position', new THREE.Float32BufferAttribute(data.glow.flatMap((p) => p.slice(0, 3)), 3));
  points.setAttribute('aRed', new THREE.Float32BufferAttribute(data.glow.map((p) => p[3]), 1));
  entry.points = new THREE.Points(points, materials.glow);
  entry.points.visible = data.glow.length > 0;
  entry.details = details;
  scene.add(mesh, details, entry.points, entry.park, entry.parkFar);
  tiles.set(key, entry);
  networkOld = true;
}
function dropTile(key) {
  const t = tiles.get(key);
  scene.remove(t.mesh, t.details, t.points, t.park, t.parkFar);
  t.park.dispose(); t.parkFar.dispose();
  t.mesh.geometry.dispose(); t.points.geometry.dispose();
  t.details.children.forEach((m) => m.dispose());
  tiles.delete(key);
}

// ---------- сеть улиц: где машина или пешеход может свернуть ----------
let network = new Map(), roads = [], walks = [], networkOld = false, networkAt = 0;
const node = ([x, z]) => `${Math.round(x / 2)},${Math.round(z / 2)}`;
function refreshNetwork() {
  networkOld = false; networkAt = performance.now();
  roads = []; walks = [...ringEdges]; network = new Map(); delays = [];
  tiles.forEach(({ data }) => {
    roads.push(...data.roads); walks.push(...data.roads.filter((e) => e.width < 20), ...data.paths);
    delays = delays.concat(data.delays);
  });
  delays.sort((a, b) => a - b);
  const join = (key, item) => (network.has(key) ? network.get(key).push(item) : network.set(key, [item]));
  roads.concat(walks.filter((e) => !ROAD[e.kind])).forEach((e) => { join(node(e.points[0]), [e, 1]); join(node(e.points[e.points.length - 1]), [e, -1]); });
}

function around(center, zoom) {
  const cx = tileX(center.lng), cy = tileY(center.lat), list = [];
  // при наклоне камеры видно дальше вперёд, чем назад
  const b = window.map.getBearing() * Math.PI / 180, ahead = smooth(30, 70, window.map.getPitch()) * (zoom < 15.5 ? 1.1 : 0.5);
  const fx = cx + Math.sin(b) * ahead, fy = cy - Math.cos(b) * ahead;
  for (let x = AREA.x1; x <= AREA.x2; x++) for (let y = AREA.y1; y <= AREA.y2; y++) {
    list.push({ key: `${x}/${y}`, x, y, d: Math.min(Math.hypot(x + 0.5 - fx, y + 0.5 - fy), Math.hypot(x + 0.5 - cx, y + 0.5 - cy) * 1.15) });
  }
  const reach = zoom < 14.8 ? 3.4 : zoom < 16.2 ? 2.7 : 1.9;
  return list.filter((t) => t.d < reach).sort((a, c) => a.d - c.d).slice(0, LIMITS.tiles);
}

let ready = false;
async function load(t) {
  waiting.add(t.key);
  try {
    const response = await fetch(tileUrl.replace('{z}', Z).replace('{x}', t.x).replace('{y}', t.y));
    if (!response.ok) throw new Error(`Кусок карты ${t.key}: ${response.status}`);
    const buffer = await response.arrayBuffer();
    await new Promise((r) => setTimeout(r, 0)); // не занимаем кадр сразу после ответа сети
    addTile(t.key, readTile(buffer, t.x, t.y));
    if (!ready) { ready = true; window.setBuildingFilter(); } // с этого момента дома города рисуем сами
    window.map.triggerRepaint();
  } finally { waiting.delete(t.key); }
}
let lastPick = 0;
function pickTiles(force) {
  const now = performance.now(), map = window.map;
  if (!tileUrl || (!force && now - lastPick < 250) || (map.getZoom() < MIN_ZOOM - 0.4 && !force)) return;
  lastPick = now;
  const near = around(map.getCenter(), map.getZoom());
  near.forEach((t, i) => { const e = tiles.get(t.key); if (e) { e.rank = i; e.seen = now; } });
  near.filter((t) => !tiles.has(t.key) && !waiting.has(t.key)).slice(0, Math.max(0, 3 - waiting.size))
    .forEach((t) => load(t).catch((e) => console.warn(e.message)));
  const wanted = new Set(near.map((t) => t.key));
  [...tiles].filter(([key]) => !wanted.has(key)).forEach(([, e]) => { e.rank = 99; });
  if (tiles.size > LIMITS.tiles + 8) {
    [...tiles].filter(([key]) => !wanted.has(key)).sort((a, b) => (a[1].seen || 0) - (b[1].seen || 0)).slice(0, tiles.size - LIMITS.tiles - 8).forEach(([key]) => dropTile(key));
    networkOld = true;
  }
}

// ---------- машины и пешеходы ----------
const CAR_COLORS = ['#f4f5f6', '#f4f5f6', '#dfe2e6', '#a9aeb6', '#6d737d', '#25272c', '#25272c', '#8f2420', '#234a7c', '#365a45', '#b98a3c'];
const COATS = ['#c9483b', '#2f5d8c', '#3f7a5a', '#d8a23c', '#7a4a86', '#e6e2da', '#33363f', '#99653f', '#4d8fa6', '#b5506f'];

function crowd(count, geometry, material, colors) {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.frustumCulled = false; mesh.count = 0;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const c = new THREE.Color();
  for (let i = 0; i < count; i++) mesh.setColorAt(i, c.set(colors[Math.floor(Math.random() * colors.length)]));
  scene.add(mesh);
  return mesh;
}
const BUSES = Math.round(LIMITS.cars * 0.07);
const carMesh = crowd(LIMITS.cars, carGeometry, materials.car, CAR_COLORS);
const busMesh = crowd(BUSES, busGeometry, materials.car, ['#f1f3f5', '#3f7fb8', '#4f9a63']);
const beamMesh = new THREE.InstancedMesh(headlightGeometry, materials.beam, LIMITS.cars + BUSES);
beamMesh.frustumCulled = false; beamMesh.renderOrder = 2; beamMesh.count = 0;
scene.add(beamMesh);
const peopleMesh = crowd(LIMITS.people, personGeometry, materials.person, COATS);

const cars = Array.from({ length: LIMITS.cars + BUSES }, (_, i) => ({ bus: i >= LIMITS.cars, e: null, r: Math.random() }));
const people = Array.from({ length: LIMITS.people }, () => ({ e: null, r: Math.random() }));

function pool(edges, focus, reach, weight) {
  const list = []; let total = 0;
  edges.forEach((e) => {
    const [a, b, c, d] = e.box;
    if (c < focus[0] - reach || a > focus[0] + reach || d < focus[1] - reach || b > focus[1] + reach) return;
    total += Math.min(e.length, reach * 2) * weight(e);
    list.push([total, e]);
  });
  return { list, total };
}
function spawn(actor, choice, focus, reach) {
  actor.e = null;
  for (let i = 0; i < 6 && choice.total; i++) {
    const r = Math.random() * choice.total;
    let lo = 0, hi = choice.list.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; choice.list[m][0] < r ? lo = m + 1 : hi = m; }
    const e = choice.list[lo][1], s = Math.random() * e.length, p = along(e, s);
    if (Math.hypot(p.x - focus[0], p.z - focus[1]) > reach) continue;
    actor.e = e; actor.s = s;
    actor.dir = e.oneway && ROAD[e.kind] && actor.car ? 1 : Math.random() < 0.5 ? 1 : -1;
    actor.angle = null; actor.lane = Math.random();
    return;
  }
}
// дошли до конца линии: сворачиваем на другую улицу из той же точки
function turn(actor, ok) {
  const e = actor.e, end = actor.dir > 0 ? e.points[e.points.length - 1] : e.points[0];
  if (e.loop) { actor.s = actor.dir > 0 ? 0 : e.length; return true; }
  const options = (network.get(node(end)) || []).filter(([next, dir]) => next !== e && ok(next, dir));
  if (!options.length) return false;
  const [next, dir] = options[Math.floor(Math.random() * options.length)];
  actor.e = next; actor.dir = dir; actor.s = dir > 0 ? 0 : next.length;
  return true;
}
const angleTo = (from, to, k) => { let d = (to - from) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return from + d * k; };

const dummy = new THREE.Object3D();
let choices = { at: 0 }, spread = 0;
function moveActors(dt, zoom) {
  const map = window.map, center = map.getCenter();
  const focus = toMeters(center.lng, center.lat);
  const b = map.getBearing() * Math.PI / 180;
  const reach = clamp(1900 * 2 ** (-(zoom - 15) * 0.62), PHONE ? 150 : 220, 2300);
  const shift = window.walkActive ? 0 : reach * 0.25;
  focus[0] += Math.sin(b) * shift; focus[1] -= Math.cos(b) * shift;
  const showCars = zoom >= 14.3 && grow.t >= 1, showPeople = zoom >= 16.1 && grow.t >= 1;
  carMesh.visible = busMesh.visible = beamMesh.visible = showCars;
  peopleMesh.visible = showPeople;
  const now = performance.now(), walkReach = Math.min(reach, 420);
  // камера отъехала — расселяем всех заново, иначе они остаются кучей на старом месте
  if (reach > spread * 1.5) { [...cars, ...people].forEach((a) => { a.e = null; }); choices.at = 0; }
  if (reach > spread * 1.5 || reach < spread) spread = reach;
  // на прогулке вокруг всего пара кварталов: столько машин и людей там не бывает
  const walking = !!window.walkActive, crowdOf = (i, all) => !walking || i < all;
  if (now - choices.at > 700) {
    choices = { at: now,
      roads: pool(roads, focus, reach, (e) => (e.width > 20 ? 3 : e.width > 10 ? 2.2 : 0.5)),
      walks: pool(walks, focus, walkReach, (e) => (e.loop ? 1.6 : e.kind === 'path' ? 1.5 : 1)) };
  }

  if (showCars) {
    const k = clamp(2 ** (16.4 - zoom), 1, 2.6); // издалека машины чуть крупнее, иначе их не видно
    const lanes = new Map(); // машины одной полосы держат дистанцию
    cars.forEach((c) => { if (c.e) { const key = c.e; (lanes.get(key) || lanes.set(key, []).get(key)).push(c); } });
    let n = 0, m = 0, all = 0;
    cars.forEach((c, i) => {
      c.car = true;
      if (!(c.bus ? crowdOf(i - LIMITS.cars, 2) : crowdOf(i, 40))) { c.e = null; return; }
      if (!c.e || c.e.width < (c.bus ? 10 : 0)) spawn(c, choices.roads, focus, reach);
      if (!c.e) return;
      const row = c.lane < 0.5 ? 0 : 1, wide = c.e.width > 10;
      const top = (c.e.width > 20 ? 14 : wide ? 11.5 : 7) * (0.8 + c.r * 0.35) * (c.bus ? 0.75 : 1) * (1 - 0.25 * shared.uSnow.value);
      let gap = Infinity;
      (lanes.get(c.e) || []).forEach((other) => {
        if (other === c || other.dir !== c.dir || (wide && (other.lane < 0.5 ? 0 : 1) !== row)) return;
        const ahead = (other.s - c.s) * c.dir;
        if (ahead > 0 && ahead < gap) gap = ahead;
      });
      if (walking) { // пешеход впереди — машина останавливается
        const at = along(c.e, clamp(c.s, 0, c.e.length)), hx = at.dx * c.dir, hz = at.dz * c.dir;
        const wx = focus[0] - (at.x - hz * (c.off || 0)), wz = focus[1] - (at.z + hx * (c.off || 0));
        const ahead = wx * hx + wz * hz;
        if (ahead > -2 && ahead < 24 && Math.abs(wx * -hz + wz * hx) < 2.6) gap = Math.min(gap, ahead);
      }
      const target = Math.min(top, Math.max(0, (gap - 8 * k) * 0.8));
      c.v = (c.v ?? top) + (target - (c.v ?? top)) * Math.min(1, dt * 2);
      c.s += c.v * dt * c.dir;
      if (c.s < 0 || c.s > c.e.length) {
        if (!turn(c, (next, dir) => !!ROAD[next.kind] && (!next.oneway || dir > 0))) spawn(c, choices.roads, focus, reach);
        if (!c.e) return;
      }
      const p = along(c.e, clamp(c.s, 0, c.e.length)), dx = p.dx * c.dir, dz = p.dz * c.dir;
      if (Math.hypot(p.x - focus[0], p.z - focus[1]) > reach * 1.15) { spawn(c, choices.roads, focus, reach); return; }
      // правостороннее движение: на двусторонней улице едем правее середины
      const w = c.e.width;
      const side = c.e.oneway ? (wide ? (row ? w * 0.22 : -w * 0.14) : 0) : wide ? w * (row ? 0.36 : 0.17) : w * 0.23;
      c.off = c.off === undefined || c.angle === null ? side : c.off + (side - c.off) * Math.min(1, dt * 1.5);
      const heading = Math.atan2(-dx, -dz);
      c.angle = c.angle === null || c.angle === undefined ? heading : angleTo(c.angle, heading, Math.min(1, dt * 5));
      dummy.position.set(p.x - dz * c.off, 0.1, p.z + dx * c.off);
      if (walking && Math.hypot(dummy.position.x - focus[0], dummy.position.z - focus[1]) < (c.bus ? 7 : 4)) { c.e = null; return; } // не появляемся на пешеходе
      dummy.rotation.set(0, c.angle, 0);
      const s = c.bus ? k : k * (0.94 + c.r * 0.14);
      dummy.scale.set(s, s, s); dummy.updateMatrix();
      if (c.bus) busMesh.setMatrixAt(m++, dummy.matrix); else carMesh.setMatrixAt(n++, dummy.matrix);
      if (c.bus) { dummy.scale.set(s * 1.3, s, s * 2.18); dummy.updateMatrix(); }
      beamMesh.setMatrixAt(all++, dummy.matrix);
    });
    carMesh.count = n; busMesh.count = m; beamMesh.count = shared.uNight.value > 0.02 ? all : 0;
    carMesh.instanceMatrix.needsUpdate = busMesh.instanceMatrix.needsUpdate = beamMesh.instanceMatrix.needsUpdate = true;
  }

  if (showPeople) {
    const k = clamp(2 ** (17.6 - zoom), 1, 1.9);
    let n = 0;
    people.forEach((h, i) => {
      if (!crowdOf(i, 70)) { h.e = null; return; }
      if (!h.e) spawn(h, choices.walks, focus, walkReach);
      if (!h.e) return;
      h.s += (1.05 + h.r * 0.55) * dt * h.dir;
      if (h.s < 0 || h.s > h.e.length) {
        if (!turn(h, (next) => next.width < 20)) { h.dir = -h.dir; h.s = clamp(h.s, 0, h.e.length); }
      }
      const p = along(h.e, clamp(h.s, 0, h.e.length)), dx = p.dx * h.dir, dz = p.dz * h.dir;
      if (Math.hypot(p.x - focus[0], p.z - focus[1]) > walkReach * 1.15) { spawn(h, choices.walks, focus, walkReach); return; }
      const road = ROAD[h.e.kind];
      const side = road ? (road / 2 + 0.9 + h.lane * 1.3) * (h.r < 0.5 ? 1 : -1) * h.dir : (h.lane - 0.5) * 2;
      const heading = Math.atan2(-dx, -dz);
      h.angle = h.angle === null || h.angle === undefined ? heading : angleTo(h.angle, heading, Math.min(1, dt * 4));
      dummy.position.set(p.x - dz * side, 0.12, p.z + dx * side);
      dummy.rotation.set(0, h.angle, 0);
      const s = k * (0.92 + h.r * 0.14);
      dummy.scale.set(s, s, s); dummy.updateMatrix();
      peopleMesh.setMatrixAt(n++, dummy.matrix);
    });
    peopleMesh.count = n;
    peopleMesh.instanceMatrix.needsUpdate = true;
  }
}

// ---------- слой карты ----------
let last = performance.now();
const layer = {
  id: "city", type: "custom", renderingMode: '3d',
  onAdd(map, gl) { this.renderer = sharedRenderer(map, gl); },
  render(gl, args) {
    const map = window.map, zoom = map.getZoom();
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    shared.uTime.value = (now / 1000) % 3600;
    const easing = easeShared(dt);
    pickTiles();
    if (networkOld && now - networkAt > 600) refreshNetwork(); // не на каждый кусок, а разом: меньше рывков
    if (zoom < MIN_ZOOM - 0.4 && !grow.playing) { if (easing) map.triggerRepaint(); return; }

    const night = shared.uNight.value, far = map.transform.cameraToCenterDistance;
    camera.projectionMatrix = new THREE.Matrix4().fromArray(args.defaultProjectionData.mainMatrix).multiply(placeAt(ANCHOR, GROUND));
    Object.assign(buildingMaterial.uniforms.uGrow, { value: grow.t });
    buildingMaterial.uniforms.uZoom.value = grow.playing ? 1 : clamp(zoom - 13, 0.02, 1);
    // на прогулке «центр» карты в 30 м, поэтому дымку считаем от другой меры
    buildingMaterial.uniforms.uFar.value = window.walkActive ? far * 9 : far;
    materials.glow.uniforms.uFar.value = far * 2 ** (zoom - 17);
    materials.glow.uniforms.uPixel.value = 3.4 * map.getPixelRatio();
    materials.glow.uniforms.uGrow.value = grow.t;
    const dim = 1 - 0.66 * night;
    materials.car.color.setScalar(dim + 0.04); materials.person.color.setScalar(dim + 0.1);
    materials.tree.color.setRGB(dim * (0.95 - 0.6 * night), dim * (1 - 0.1 * night), dim * (1 + 1.6 * night)); materials.lamp.color.setScalar(dim);
    materials.beam.color.setScalar(night); materials.pool.color.setScalar(night * 0.75);
    tiles.forEach((t) => {
      t.details.visible = zoom >= 14.7 && t.rank < LIMITS.detailTiles && grow.t >= 1;
      t.park.visible = t.details.visible && t.data.park.length > 0;
      t.parkFar.visible = !t.details.visible && zoom >= 13.4 && grow.t >= 1 && t.data.park.length > 0;
      t.pools.visible = night > 0.02;
      t.points.visible = night > 0.02 && zoom >= 14 && t.data.glow.length > 0;
    });
    moveActors(dt, zoom);
    this.renderer.resetState();
    this.renderer.render(scene, camera);
    map.triggerRepaint(); // машины и люди движутся всегда, пока город виден
  },
};

window.setBuildingFilter = () => {
  const map = window.map;
  if (!map.getLayer('buildings')) return;
  const lng = (x) => x / N * 360 - 180, lat = (y) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / N))) * 180 / Math.PI;
  const [w, e, n, s] = [lng(AREA.x1), lng(AREA.x2 + 1), lat(AREA.y1), lat(AREA.y2 + 1)];
  const city = { type: 'Polygon', coordinates: [[[w, s], [e, s], [e, n], [w, n], [w, s]]] };
  const parts = [window.siteFilter, ready && ['>', ['distance', city], 0]].filter(Boolean);
  map.setFilter('buildings', parts.length ? ['all', ...parts] : null);
};

// облёт дома: под каким наклоном смотреть с этой стороны, чтобы соседи его не закрывали
const silhouetteBoxes = silhouettes.map(({ h, ring }) => {
  const xs = ring.map((p) => p[0]), zs = ring.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs), h];
});
function clearPitch(o, bearing) {
  const [ox, oz] = toMeters(...o.coords), aim = (o.height || 40) * 0.3, REACH = 190, near = [];
  [silhouetteBoxes, ...[...tiles.values()].map(({ data }) => data.houses)].forEach((group) => group.forEach((b) => {
    if (b[4] > aim && b[0] < ox + REACH && b[2] > ox - REACH && b[1] < oz + REACH && b[3] > oz - REACH) near.push(b);
  }));
  let need = 0;
  // камера стоит с обратной стороны от взгляда; смотрим и чуть вперёд по ходу поворота
  for (let a = -24; a <= 40; a += 8) {
    const t = (bearing + 180 + a) * Math.PI / 180, dx = Math.sin(t), dz = -Math.cos(t);
    const weight = 1 - Math.max(0, Math.abs(a - 8) - 16) / 40;
    for (let d = 14; d <= REACH; d += 6) near.forEach((b) => {
      const x = ox + dx * d, z = oz + dz * d;
      if (x > b[0] && x < b[2] && z > b[1] && z < b[3]) need = Math.max(need, Math.atan2(b[4] - aim, d) * 180 / Math.PI * weight);
    });
  }
  return clamp(88 - need, 40, 80);
}

window.cityLife = {
  clearPitch,
  // сколько домов уже «выросло» и сколько всего рядом
  count: () => { let lo = 0, hi = delays.length; const t = grow.t - RISE * 0.3; while (lo < hi) { const m = (lo + hi) >> 1; delays[m] <= t ? lo = m + 1 : hi = m; } return lo; },
  total: () => { if (networkOld) refreshNetwork(); return delays.length; },
  loading: () => waiting.size > 0 || around(window.map.getCenter(), window.map.getZoom()).some((t) => !tiles.has(t.key)),
  setGrowth(t) { grow.playing = t < 1; grow.t = t; window.map.triggerRepaint(); },
  modelGrowth(id) {
    if (grow.t >= 1) return 1;
    const t = clamp((grow.t - 0.82 - (id % 9) * 0.008) / 0.1, 0, 1);
    return 1 - (1 - t) ** 3;
  },
  stats: () => ({ tiles: tiles.size, cars: carMesh.count, buses: busMesh.count, people: peopleMesh.count, parkTrees: [...tiles.values()].reduce((n, t) => n + t.data.park.length, 0), roads: roads.length, walks: walks.length, ground: GROUND }),
};

window.whenMapLoaded.then(async () => {
  const map = window.map;
  while (!window.siteRing) await new Promise((r) => setTimeout(r, 50)); // ждём model-layer.js
  // прохожие гуляют вокруг наших объектов
  [2.5, 5].forEach((margin) => sites(margin).forEach((ring) => ringEdges.push(Object.assign(edge(ring, 3, false, 'path'), { loop: true }))));
  const source = map.getSource('omt');
  tileUrl = (source.tiles && source.tiles[0]) || (await (await fetch('https://tiles.openfreemap.org/planet')).json()).tiles[0];
  map.addLayer(layer, 'house-numbers');
  map.on('move', () => pickTiles());
  pickTiles(true);
}).catch((e) => console.warn('Живой город не загрузился:', e.message)); // обычные дома карты остаются на месте
