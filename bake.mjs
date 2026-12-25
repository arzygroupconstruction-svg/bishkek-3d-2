// Собирает data/city.bin и data/city.json для новой сцены: дома, дороги, деревья, вода, рельеф.
// Запуск: npm i @mapbox/vector-tile@2.0.4 pbf@5.0.0 pngjs && node bake.mjs <папка карты>
import { VectorTile } from '@mapbox/vector-tile'; import { PbfReader } from 'pbf'; import pngjs from 'pngjs'; import fs from 'fs'; import vm from 'vm';
const OUT = process.argv[2], win = {}; 
for (const f of ['objects', 'plan-roads', 'plan-quarter']) vm.runInNewContext(fs.readFileSync(`${OUT}/${f}.js`, 'utf8'), { window: win, Math });
const N = 2 ** 14, EXT = 4096, ANCHOR = [74.606, 42.86];
const tx = (l, n = N) => (l + 180) / 360 * n, ty = (l, n = N) => (1 - Math.asinh(Math.tan(l * Math.PI / 180)) / Math.PI) / 2 * n;
const TM = 2 * Math.PI * 6371008.8 * Math.cos(ANCHOR[1] * Math.PI / 180) / N, a0 = [tx(ANCHOR[0]), ty(ANCHOR[1])];
const M = (lng, lat) => [(tx(lng) - a0[0]) * TM, (ty(lat) - a0[1]) * TM];
const get = async (u) => { for (let i = 0; i < 5; i++) { try { const r = await fetch(u); if (r.ok) return Buffer.from(await r.arrayBuffer()); if (r.status === 404 || r.status === 204) return null; } catch {} await new Promise((r) => setTimeout(r, 600 * (i + 1))); } throw Error(u); };
const pool = async (list, n, f) => { const q = [...list.entries()], out = []; await Promise.all(Array.from({ length: n }, async () => { while (q.length) { const [i, x] = q.shift(); out[i] = await f(x); } })); return out; };
const area = (r) => r.reduce((s, a, i) => { const b = r[(i + 1) % r.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
const inside = (x, z, ring) => { let h = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [a, b] = ring[i], [c, d] = ring[j]; if ((b > z) !== (d > z) && x < (c - a) * (z - b) / (d - b) + a) h = !h; } return h; };
function clipRing(ring) { for (const [k, lim, s] of [[0, 0, 1], [0, EXT, -1], [1, 0, 1], [1, EXT, -1]]) { const o = []; ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length], da = (a[k] - lim) * s, db = (b[k] - lim) * s; if (da >= 0) o.push(a); if ((da >= 0) !== (db >= 0)) { const t = da / (da - db); o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } }); ring = o; if (ring.length < 3) return null; } return ring; }
function clipLine(p) { const out = []; let cur = null; for (let i = 0; i + 1 < p.length; i++) { const a = p[i], b = p[i + 1], d = [b[0] - a[0], b[1] - a[1]]; let t0 = 0, t1 = 1; for (const k of [0, 1]) { if (!d[k]) { if (a[k] < 0 || a[k] > EXT) t1 = -1; continue; } const u = -a[k] / d[k], v = (EXT - a[k]) / d[k]; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v)); } if (t0 >= t1) { cur = null; continue; } const at = (t) => [a[0] + d[0] * t, a[1] + d[1] * t]; if (!cur || t0 > 0) out.push(cur = [at(t0)]); cur.push(at(t1)); if (t1 < 1) cur = null; } return out; }
const simplify = (p, tol) => { if (p.length < 3) return p; const [a, b] = [p[0], p.at(-1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-9; let m = 0, k = 0; p.forEach((q, i) => { const d = L < 1e-6 ? Math.hypot(q[0] - a[0], q[1] - a[1]) : Math.abs((b[0] - a[0]) * (a[1] - q[1]) - (a[0] - q[0]) * (b[1] - a[1])) / L; if (d > m) { m = d; k = i; } }); return m <= tol ? [a, b] : [...simplify(p.slice(0, k + 1), tol).slice(0, -1), ...simplify(p.slice(k), tol)]; };
let s = 7; const rnd = () => (s = s * 48271 % 2147483647) / 2147483647;

// участки наших домов: чужие дома с них убираем
const sites = win.OBJECTS.map((o) => { const [x, z] = M(...o.coords), a = (o.heading || 0) * Math.PI / 180, [x1, z1, x2, z2] = o.site || [-o.size[0] / 2, -o.size[1] / 2, o.size[0] / 2, o.size[1] / 2];
  return [[x1 - 5, z1 - 5], [x2 + 5, z1 - 5], [x2 + 5, z2 + 5], [x1 - 5, z2 + 5]].map(([u, v]) => [x + u * Math.cos(a) + v * Math.sin(a), z - u * Math.sin(a) + v * Math.cos(a)]); });
const plan = win.PLAN_HOUSES.map(([h, ...r]) => ({ h, rings: r.map((q) => q.map((c) => M(...c))) }));
const gone = [...sites, ...plan.map((p) => p.rings[0]), ...win.PLAN_SILHOUETTES.map((q) => win.silhouetteRing(q).map((c) => M(...c)))];
const SOUTH = M(74.6, 42.793)[1];

const [x1, x2, y1, y2] = [Math.floor(tx(74.46)), Math.floor(tx(74.75)), Math.floor(ty(42.945)), Math.floor(ty(42.793))];
const url = JSON.parse(await get('https://tiles.openfreemap.org/planet')).tiles[0];
const cells = []; for (let y = y1; y <= y2; y++) for (let x = x1; x <= x2; x++) cells.push([x, y]);
const raw = await pool(cells, 16, ([x, y]) => get(url.replace('{z}', 14).replace('{x}', x).replace('{y}', y)));
const chunks = [], roads = [], trees = [], water = [], names = {}, local = {}, bright = [];
const round = (v) => Math.round(v * 2); // шаг 0,5 м
cells.forEach(([X, Y], n) => {
  const chunk = { boxes: [], polys: [] }; if (!raw[n]) return;
  const t = new VectorTile(new PbfReader(new Uint8Array(raw[n]))), k = TM / EXT, m = ([x, y]) => [(X - a0[0]) * TM + x * k, (Y - a0[1]) * TM + y * k];
  const each = (l, f) => { const L = t.layers[l]; if (L) for (let i = 0; i < L.length; i++) f(L.feature(i)); };
  const geo = (f) => f.loadGeometry().map((r) => r.map((p) => [p.x, p.y]));
  const open = (r) => (r[0][0] === r.at(-1)[0] && r[0][1] === r.at(-1)[1] ? r.slice(0, -1) : r);
  each('building', (f) => { if (f.properties.hide_3d) return; const h = Math.max(3, +f.properties.render_height || 5), houses = [];
    geo(f).forEach((r) => { r = open(r); if (r.length < 3) return; area(r) > 0 ? houses.push([r]) : houses.at(-1)?.push(r); });
    houses.forEach((rings) => {
      const xs = rings[0].map((p) => p[0]), ys = rings[0].map((p) => p[1]), big = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) * k > 25;
      const c = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
      if (big) { rings = rings.map(clipRing).filter(Boolean); if (!rings.length || area(rings[0]) * k * k < 4) return; } else if (c[0] < 0 || c[0] >= EXT || c[1] < 0 || c[1] >= EXT) return;
      const flat = rings.map((r) => simplify([...r, r[0]].map(m), 0.4).slice(0, -1)).filter((r) => r.length > 2); if (!flat.length) return;
      const [cx, cz] = m(c), ring = flat[0]; if (cz > SOUTH || gone.some((g) => inside(cx, cz, g) || ring.some(([x, z]) => inside(x, z, g)))) return;
      // небольшой прямоугольный дом храним как коробку
      let best = 0, ang = 0; ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L > best) { best = L; ang = Math.atan2(b[1] - a[1], b[0] - a[0]); } });
      const u = ring.map(([x, z]) => x * Math.cos(ang) + z * Math.sin(ang)), v = ring.map(([x, z]) => -x * Math.sin(ang) + z * Math.cos(ang));
      const w = Math.max(...u) - Math.min(...u), d = Math.max(...v) - Math.min(...v), A = Math.abs(area(ring)); if (A < 12) return;
      if (flat.length === 1 && (A / (w * d) > 0.93 || (h < 9 && A < 350 && A / (w * d) > 0.6))) { const mu = (Math.max(...u) + Math.min(...u)) / 2, mv = (Math.max(...v) + Math.min(...v)) / 2;
        chunk.boxes.push(round(mu * Math.cos(ang) - mv * Math.sin(ang)), round(mu * Math.sin(ang) + mv * Math.cos(ang)), Math.round(w * 10), Math.round(d * 10), Math.round(ang * 10000), Math.round(h * 10)); }
      else chunk.polys.push(Math.round(h * 10), flat.length, ...flat.flatMap((r) => [r.length, ...r.flatMap(([x, z]) => [round(x), round(z)])]));
    }); });
  const KIND = { motorway: 2, trunk: 2, primary: 2, secondary: 1, tertiary: 1, minor: 0 };
  each('transportation', (f) => { const c = KIND[f.properties.class]; if (c === undefined || f.type !== 2) return; geo(f).flatMap(clipLine).forEach((l) => { l = simplify(l.map(m), 1); if (l[0][1] < SOUTH) roads.push([c, l]); }); });
  each('transportation_name', (f) => { const name = (f.properties['name:ru'] || f.properties.name)?.replace(/^(Жукеев-Пудовкин көчөсү|Жукеева-Пудовкина улица)$/, 'улица Жукеева-Пудовкина').replace(/^(Ибраимов көчөсү|Ибраимова улица)$/, 'улица Ибраимова'),
    // улицы, которые просили сделать оранжевыми; Ибраимова — бывшая Правды
    own = /Садырбаев/.test(name) || /^улица (Медерова|Жукеева-Пудовкина|Ибраимова)$/.test(name) && /secondary|tertiary/.test(f.properties.class), c = own ? 2 : KIND[f.properties.class]; if (c === undefined || !name || f.type !== 2) return;
    geo(f).flatMap(clipLine).forEach((l) => { l = l.map(m); for (let i = 1; i < l.length; i++) { const [a, b] = [l[i - 1], l[i]]; if (own) bright.push([a, b]); const L = Math.hypot(b[0] - a[0], b[1] - a[1]); const one = [L, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.atan2(b[1] - a[1], b[0] - a[0]), c]; if (L > 60 && c) (names[name] ||= []).push(one); if (L > 25) (local[name] ||= []).push(one); } }); });
  const fill = (f, one) => geo(f).forEach((r) => { r = clipRing(open(r)); if (r && area(r) > 0) one(r.map(m)); });
  const plant = (f) => fill(f, (r) => { const xs = r.map((p) => p[0]), zs = r.map((p) => p[1]), [a, b, c, d] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]; for (let i = Math.round((b - a) * (d - c) / 260); i-- > 0;) { const x = a + rnd() * (b - a), z = c + rnd() * (d - c); if (z < SOUTH && inside(x, z, r) && !gone.some((g) => inside(x, z, g))) trees.push(round(x), round(z)); } });
  each('park', plant); each('landcover', (f) => ['wood', 'grass'].includes(f.properties.class) && plant(f));
  // реки и открытые каналы; ручьи, арыки и трубы под землёй не берём
  each('waterway', (f) => { const c = { river: 3, canal: 4 }[f.properties.class]; if (!c || f.properties.brunnel === 'tunnel') return; geo(f).flatMap(clipLine).forEach((q) => { const l = simplify(q.map(m), 2); if (l[0][1] < SOUTH) roads.push([c, l]); }); });
  each('water', (f) => fill(f, (r) => { r = simplify([...r, r[0]], 2).slice(0, -1); if (r.length > 2 && r[0][1] < SOUTH) water.push(r.length, ...r.flatMap(([x, z]) => [round(x), round(z)])); }));
  chunks.push(chunk);
});
// Садырбаева (RED TOWN, CALIFORNIA, Ала-Арча) рисуем как главную: в слое дорог нет названий, поэтому ищем её отрезки по линии с подписью
const isBright = ([x1, z1], [x2, z2]) => { const x = (x1 + x2) / 2, z = (z1 + z2) / 2; return bright.some(([a, b]) => { const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1, along = ((x - a[0]) * dx + (z - a[1]) * dz) / L; return along > -5 && along < L + 5 && Math.abs((x - a[0]) * dz - (z - a[1]) * dx) / L < 5 && Math.abs((x2 - x1) * dz - (z2 - z1) * dx) < 0.35 * L * Math.hypot(x2 - x1, z2 - z1); }); };
// участки, отмеченные красным на снимке (метры сцены): Иманалиева – Семетея, верх Абдрахманова вдоль реки, верх Айтматова
const MARKED = [[[483, 5736], [573, 6027], [16, 6027], [-528, 6094], [-1210, 6259], [-1482, 6272], [-1736, 6304], [-2296, 6204], [-2973, 6119]],
  [[-1400, 6255], [-1178, 5752], [-964, 5167], [-750, 4582], [-596, 4336], [-224, 4261], [-18, 4142], [64, 3781], [100, 3533]],
  [[-1780, 6267], [-1818, 5831], [-1769, 5108], [-1729, 4384], [-1699, 3411]]];
const byLine = (p) => MARKED.some((l) => l.some((b, i) => { if (!i) return false; const a = l[i - 1], d = [b[0] - a[0], b[1] - a[1]], t = Math.min(1, Math.max(0, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / (d[0] ** 2 + d[1] ** 2))); return Math.hypot(p[0] - a[0] - t * d[0], p[1] - a[1] - t * d[1]) < 70; }));
roads.splice(0, Infinity, ...roads.flatMap(([c, l]) => {
  if (c > 1) return [[c, l]];
  const runs = []; for (let i = 1; i < l.length; i++) { const k = isBright(l[i - 1], l[i]) || c === 1 && byLine(l[i - 1]) && byLine(l[i]) ? 2 : c; runs.at(-1)?.[0] === k ? runs.at(-1)[1].push(l[i]) : runs.push([k, [l[i - 1], l[i]]]); }
  return runs;
}));
// квартал и дороги у GREY по плану застройки
chunks.push({ boxes: [], polys: plan.flatMap((p) => { return [p.h * 10, p.rings.length, ...p.rings.flatMap((r) => [r.length, ...r.flatMap(([x, z]) => [round(x), round(z)])])]; }) });
win.PLAN_ROADS.forEach(([kind, , pts]) => kind !== 'median' && roads.push([{ avenue: 2, ring: 2, mid: 1 }[kind] || 0, pts.map((c) => M(...c))]));

win.PLAN_MAIN.forEach((pts) => roads.push([2, pts.map((c) => M(...c))]));

// рельеф: сетка высот от города до снежных вершин
const G = { west: 74.12, east: 75.09, north: 43.0, south: 42.4, nx: 560, nz: 470 }, Z = 11, n11 = 2 ** Z, dem = new Map(), want = [];
for (let y = Math.floor(ty(G.north, n11)); y <= Math.floor(ty(G.south, n11)); y++) for (let x = Math.floor(tx(G.west, n11)); x <= Math.floor(tx(G.east, n11)); x++) want.push([x, y]);
await pool(want, 12, async ([x, y]) => dem.set(`${x},${y}`, pngjs.PNG.sync.read(await get(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${Z}/${x}/${y}.png`))));
const px = (x, y) => { const T = dem.get(`${x >> 8},${y >> 8}`); if (!T) return 0; const i = ((y & 255) * 256 + (x & 255)) * 4; return T.data[i] * 256 + T.data[i + 1] + T.data[i + 2] / 256 - 32768; };
const [gx1, gz1] = M(G.west, G.north), [gx2, gz2] = M(G.east, G.south), heights = new Int16Array(G.nx * G.nz);
for (let j = 0; j < G.nz; j++) for (let i = 0; i < G.nx; i++) { const X = gx1 + (gx2 - gx1) * i / (G.nx - 1), Zm = gz1 + (gz2 - gz1) * j / (G.nz - 1), fx = (X / TM + a0[0]) / 8 * 256, fy = (Zm / TM + a0[1]) / 8 * 256; let h = 0; for (const [a, b] of [[-.5, -.5], [.5, -.5], [-.5, .5], [.5, .5]]) h += px(Math.floor(fx + a), Math.floor(fy + b)) / 4;
  const lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * (Zm / TM + a0[1]) / N))) * 180 / Math.PI, south = Math.min(1, Math.max(0, (42.793 - lat) / 0.006)), up = h - 1100 + 170 * south; heights[j * G.nx + i] = up <= 0 ? 0 : up < 100 ? up * up / 200 : up - 50; }

// крупные улицы: одна-две подписи, где отрезок самый длинный
const streets = Object.entries(names).map(([name, l]) => { l.sort((a, b) => b[0] - a[0]); const len = l.reduce((q, a) => q + a[0], 0), two = l.find((a) => Math.hypot(a[1] - l[0][1], a[2] - l[0][2]) > 3000); return { name, len, at: [l[0], two].filter(Boolean).map((a) => a.slice(1).map((v) => +v.toFixed(3))) }; }).filter((q) => q.len > 1800 && !/көчөсү|жол$|проспекти|улциа|1-я|Чуй проспект|Жибек-Жолу/.test(q.name)).sort((a, b) => b.len - a.len).slice(0, 45).map(({ name, at }) => [name, at]);

// вид сверху: улицы вокруг каждого нашего дома, сначала крупные; подписи не ближе 130 м друг к другу
// в OSM одна улица записана по-разному («Кулатова улица», «улица Кулатова»): сводим по самому длинному слову
const KINDS = { улица: 'ул.', проспект: 'пр.', переулок: 'пер.', бульвар: 'бул.' }, same = {};
Object.entries(local).filter(([name]) => !/көчөсү|жол$|проспекти|улциа/.test(name)).forEach(([name, l]) => {
  const words = name.split(/\s+/), kind = words.find((w) => KINDS[w]), rest = words.filter((w) => w !== kind), key = (kind || '') + [...rest].sort((a, b) => b.length - a.length || a.localeCompare(b))[0]?.toLowerCase().slice(0, 6);
  (same[key] ||= []).push([`${KINDS[kind] || ''} ${rest.join(' ')}`.trim(), l]); });
const merged = Object.values(same).map((v) => { const len = (l) => l.reduce((n, q) => n + q[0], 0); v.sort((a, b) => len(b[1]) - len(a[1])); return [v[0][0], v.flatMap((q) => q[1])]; });
const near = Object.fromEntries(win.OBJECTS.map((o) => { const [x, z] = M(...o.coords), at = [], far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  merged.map(([name, l]) => [name, l.filter((q) => far([q[1], q[2]], [x, z]) < 1000 && far([q[1], q[2]], [x, z]) > 70)]).filter(([, l]) => l.length)
    .sort(([, a], [, b]) => Math.max(...b.map((q) => q[4])) - Math.max(...a.map((q) => q[4])) || b.reduce((n, q) => n + q[0], 0) - a.reduce((n, q) => n + q[0], 0))
    .forEach(([name, l]) => { const mine = []; l.sort((a, b) => b[0] - far([b[1], b[2]], [x, z]) * 0.3 - a[0] + far([a[1], a[2]], [x, z]) * 0.3); for (const q of l) if (at.length < 34 && mine.length < 3 && mine.every((p) => far(p, [q[1], q[2]]) > 650) && at.every((p) => far(p[1], [q[1], q[2]]) > 130)) { mine.push([q[1], q[2]]); at.push([name, q.slice(1).map((v) => +v.toFixed(2))]); } });
  return [o.name, at]; }));

const parts = [], put = (list) => { const at = parts.reduce((q, p) => q + p.length, 0); parts.push(list); return [at, list.length]; };
const head = { anchor: ANCHOR, meters: TM, chunks: chunks.filter((c) => c.boxes.length || c.polys.length).map((c) => ({ boxes: put(c.boxes), polys: put(c.polys) })),
  roads: [0, 1, 2, 3, 4].map((k) => put(roads.filter((r) => r[0] === k).flatMap(([, l]) => [l.length, ...l.flatMap(([x, z]) => [round(x), round(z)])]))), trees: put(trees), water: put(water),
  ground: { x1: gx1, z1: gz1, x2: gx2, z2: gz2, nx: G.nx, nz: G.nz, at: put([...heights]) }, streets };
const all = Int16Array.from(parts.flat()); if (parts.flat().some((v) => Math.abs(v) > 32767)) throw Error('число не помещается');
fs.mkdirSync(`${OUT}/data`, { recursive: true }); fs.writeFileSync(`${OUT}/data/city.bin`, Buffer.from(all.buffer)); fs.writeFileSync(`${OUT}/data/city.json`, JSON.stringify(head)); fs.writeFileSync(`${OUT}/data/near.json`, JSON.stringify(near));
console.log('МБ', all.byteLength / 1e6, 'коробок', chunks.reduce((q, c) => q + c.boxes.length / 6, 0), 'полигоны', chunks.reduce((q, c) => q + c.polys.length, 0), 'дорог', roads.length, 'деревьев', trees.length / 2, 'макс. высота', heights.reduce((a, b) => Math.max(a, b)), streets.map((q) => q[0]).join('; '));
