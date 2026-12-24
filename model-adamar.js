// 3D-модель бизнес-центра ADAMAR на ул. Матросова: пять блоков, 15 и 21 этаж, кирпичный низ, тёмные пилястры, угловые рамы.
// План — по генплану М1:500, фасады — по рендерам, высота — оценка по числу этажей. Оси: +x — ул. Матросова, -z — север.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';
import { seeded, sheet, createKit, eachSide, parkingRow, addYard } from './model-kit.js';

const FLOOR = 3.4, PODIUM = 8.6, CROWN = 4.6, BAY = 2.9, W = 26, D = 32.5;

const COLORS = {
  day: {
    dark: '#454b56', deep: '#2f343d', brick: '#a84a36', brickDark: '#7f3627', copper: '#c67757', glass: ['#8fa8ba', '#b6c4cd', '#6d8397', '#d8d4c8'], shade: '#33404f', frame: '#22262e', roof: '#5a5f67', unit: '#2f343c',
    paving: '#b9b3aa', road: '#74777d', stripe: '#ebe9dd', lawn: '#5f8748', blue: '#4a94c4', sand: '#ddd3bf', pole: '#3b3f46', umbrella: '#f4f1ea', led: '#f0cf9c', sign: '#fffaf0', car1: '#e8e8e6', car2: '#33373e', car3: '#8d2f2b', car4: '#3d5f86',
  },
  night: {
    dark: '#2c313c', deep: '#161a22', brick: '#8a3a2a', brickDark: '#451d16', copper: '#b0603f', glass: ['#ffe4b0', '#ffd798', '#fff1d4', '#e9efff'], shade: '#222b3b', frame: '#0f1218', roof: '#24272f', unit: '#101218',
    paving: '#2e2d32', road: '#1f2128', stripe: '#77756c', lawn: '#1e2c21', blue: '#2b5f8c', sand: '#4d4940', pole: '#15161b', umbrella: '#8b8578', led: '#ffcf8c', sign: '#fff3d8', car1: '#6d6f74', car2: '#15171c', car3: '#431a19', car4: '#1d2c40',
  },
};

// центр блока, этажей, до какого этажа кирпич, вывеска и на каких сторонах, рамы: [угол x, угол z, с этажа, по этаж] (по 99 — до верха)
const TOWERS = [
  { x: -25.3, z: -44, floors: 15, red: 2, sign: 'ADAMAR', on: 'w', frames: [[-1, -1, 10, 99], [-1, 1, 4, 8], [1, 1, 9, 13], [1, -1, 3, 5]] }, // C
  { x: -25.3, z: 0.5, floors: 15, red: 6, sign: 'ARZY', on: 'w', frames: [[-1, -1, 10, 99], [-1, 1, 3, 6], [1, 1, 9, 13]] }, // B
  { x: -25.3, z: 45, floors: 15, red: 2, on: '', frames: [[-1, 1, 10, 99], [-1, -1, 4, 8], [1, 1, 3, 5]] }, // A
  { x: 38.6, z: -24.6, floors: 15, red: 6, sign: 'ADAMAR', on: 'e', frames: [[1, -1, 10, 99], [1, 1, 3, 6], [-1, -1, 5, 8], [-1, 1, 9, 13]] }, // E
  { x: 38.6, z: 36.8, floors: 21, red: 10, sign: 'ARZY', on: 'es', frames: [[1, 1, 14, 99], [-1, -1, 14, 99], [1, -1, 4, 12], [-1, 1, 3, 6]] }, // D
];
const range = (from, to, step) => Array.from({ length: Math.floor((to - from) / step + 0.001) + 1 }, (_, i) => from + i * step);
const level = (floor) => PODIUM + (floor - 2) * FLOOR; // верх этажа

export function buildAdamar() {
  const kit = createKit(COLORS), { themed, basic, add, small, face, finish } = kit, shared = {};
  const once = (key, theme, make) => (shared[key + theme] ||= make()); // одинаковые фасады рисуются один раз

  const facade = (w, floors, red) => (theme) => once(`${w}|${floors}|${red}|`, theme, () => {
    const c = COLORS[theme], night = theme === 'night', rnd = seeded(w * 7 + floors * 31 + red), n = Math.round(w / BAY), step = w / n, top = level(floors);
    return sheet(w, 0, top, (rect) => {
      rect(0, 0, w, top, c.deep); rect(0, 0, w, PODIUM, c.brickDark);
      for (let i = 0; i < n / 2; i++) { // порталы первых двух этажей
        const wide = w / Math.ceil(n / 2), u = i * wide + 0.9, open = wide - 1.8;
        rect(u, 0.2, open, PODIUM - 1.6, c.frame); rect(u + 0.1, 0.25, open - 0.2, 3.6, c.glass[Math.floor(rnd() * 3)]); rect(u + 0.1, 4.7, open - 0.2, 2.2, c.glass[Math.floor(rnd() * 3)]);
      }
      for (let f = 2; f < floors; f++) for (let i = 0; i < n; i++) {
        const u = i * step + 0.5, h = level(f), open = step - 1;
        rect(u, h, open, FLOOR, c.frame); rect(u + 0.05, h + 0.75, open - 0.1, FLOOR - 0.85, !night || rnd() < 0.6 ? c.glass[Math.floor(rnd() * 4)] : c.shade); rect(u + 0.05, h + 0.08, open - 0.1, 0.6, c.deep);
      }
    });
  });
  const curtain = (w, h) => (theme) => once(`c${w}|${h.toFixed(1)}|`, theme, () => {
    const c = COLORS[theme], rnd = seeded(Math.round(h * 10)), n = 4, step = w / n;
    return sheet(w, 0, h, (rect) => { rect(0, 0, w, h, c.frame); for (let y = 0; y < h - 1; y += FLOOR) for (let i = 0; i < n; i++) rect(i * step + 0.05, y + 0.5, step - 0.1, Math.min(FLOOR - 0.55, h - y - 0.55), theme === 'day' || rnd() < 0.7 ? c.glass[Math.floor(rnd() * 4)] : c.shade); });
  });
  const walls = (x1, x2, z1, z2, y1, y2, draw) => [[(x1 + x2) / 2, z1, Math.PI, x2 - x1, 0.9], [(x1 + x2) / 2, z2, 0, x2 - x1, 0.95], [x1, (z1 + z2) / 2, -Math.PI / 2, z2 - z1, 0.86], [x2, (z1 + z2) / 2, Math.PI / 2, z2 - z1, 1]]
    .forEach(([x, z, turn, w, shade]) => face(draw(w), w, y1, y2, x, z, turn, shade));

  const board = (value, x, y, z, turn) => {
    const m = basic(), w = value === 'ARZY' ? 6 : 10, cache = {};
    themed.push((theme) => { m.map = cache[theme] ||= sheet(w, 0, 2.8, (rect, text) => { rect(0, 0, w, 2.8, COLORS[theme].dark); text(value, w / 2, value === 'ARZY' ? 1.7 : 1.4, 2, COLORS[theme].sign); }); m.needsUpdate = true; });
    const mesh = add(new THREE.Mesh(new THREE.PlaneGeometry(w, 2.8), m)); mesh.position.set(x, y, z); mesh.rotation.y = turn;
  };

  TOWERS.forEach(({ x, z, floors, red, sign, on, frames }) => {
    const [x1, x2, z1, z2] = [x - W / 2, x + W / 2, z - D / 2, z + D / 2], roof = level(floors), top = roof + CROWN;
    walls(x1, x2, z1, z2, 0, roof, (w) => facade(w, floors, red));
    eachSide(small, [x1, x2, z1, z2], 0.45, BAY, (box, u, i, n) => {
      if (level(red) > PODIUM) box('brick', u - 0.5, u + 0.5, PODIUM, level(red), 0, 0.45);
      box('dark', u - 0.5, u + 0.5, level(red), top - 0.05, 0, 0.45); box('dark', u - 0.5, u + 0.5, roof, top - 0.05, -0.4, 0);
      if (i % 2 === 0 || i === n) box('brick', u - 0.9, u + 0.9, 0, PODIUM - 0.5, 0, 0.6);
    });
    const ring = (name, y1, y2, out) => { small(name, x1 - out, x2 + out, y1, y2, z1 - out, z1 + 0.4); small(name, x1 - out, x2 + out, y1, y2, z2 - 0.4, z2 + out); small(name, x1 - out, x1 + 0.4, y1, y2, z1 + 0.4, z2 - 0.4); small(name, x2 - 0.4, x2 + out, y1, y2, z1 + 0.4, z2 - 0.4); };
    ring('brick', PODIUM - 1.3, PODIUM + 0.3, 0.7); ring('led', PODIUM - 1.42, PODIUM - 1.3, 0.6);
    for (let f = 4; f < floors; f += 2) ring(f <= red ? 'brick' : 'dark', level(f) - 0.35, level(f) + 0.35, 0.4);
    ring('dark', top - 0.9, top, 0.5);
    small('roof', x1 + 0.4, x2 - 0.4, roof, roof + 0.3, z1 + 0.4, z2 - 0.4); small('unit', x - 4, x + 4, roof + 0.3, roof + 2.8, z - 5, z + 5);

    // угловые стеклянные объёмы в медной раме
    frames.forEach(([sx, sz, from, to]) => {
      const full = to === 99, y1 = level(from), y2 = full ? top + 0.3 : level(to), size = 6, out = 0.9;
      const span = (edge, s, more) => [edge + s * (out + more), edge - s * size].sort((a, b) => a - b), ex = sx > 0 ? x2 : x1, ez = sz > 0 ? z2 : z1;
      const [a1, a2] = span(ex, sx, 0), [c1, c2] = span(ez, sz, 0), glassTop = full ? roof : y2, w = size + out;
      face(curtain(w, glassTop - y1), w, y1, glassTop, (a1 + a2) / 2, ez + sz * out, sz > 0 ? 0 : Math.PI, 0.95); face(curtain(w, glassTop - y1), w, y1, glassTop, ex + sx * out, (c1 + c2) / 2, sx * Math.PI / 2, 1);
      const [b1, b2] = span(ex, sx, 0.5), [d1, d2] = span(ez, sz, 0.5), cap = full ? 1.4 : 0.9;
      small('copper', b1, b2, y1 - 0.9, y1, d1, d2);
      if (full) { small('copper', b1, b2, y2 - cap, y2, ez + sz * (out + 0.5) - (sz > 0 ? 1.2 : 0), ez + sz * (out + 0.5) + (sz > 0 ? 0 : 1.2)); small('copper', ex + sx * (out + 0.5) - (sx > 0 ? 1.2 : 0), ex + sx * (out + 0.5) + (sx > 0 ? 0 : 1.2), y2 - cap, y2, d1, d2); } // верхняя рама открыта
      else small('copper', b1, b2, y2, y2 + cap, d1, d2);
      const px = ex - sx * size, pz = ez - sz * size; // стойки по краям рамы
      small('copper', px - 0.45, px + 0.45, y1, y2, Math.min(ez, ez + sz * (out + 0.5)), Math.max(ez, ez + sz * (out + 0.5)));
      small('copper', Math.min(ex, ex + sx * (out + 0.5)), Math.max(ex, ex + sx * (out + 0.5)), y1, y2, pz - 0.45, pz + 0.45);
      small('led', b1 + 0.1, b2 - 0.1, y1 - 1, y1 - 0.9, d1 + 0.1, d2 - 0.1);
    });
    if (on.includes('s')) board(sign, x, top - 1.6, z2 + 0.62, 0);
    if (on.includes('e')) board(sign, x2 + 0.62, top - 1.6, z, Math.PI / 2);
    if (on.includes('w')) board(sign, x1 - 0.62, top - 1.6, z, -Math.PI / 2);
  });

  // одноэтажные переходы между блоками западного ряда
  [[-27.7, -15.8], [16.8, 28.7]].forEach(([z1, z2]) => {
    small('brickDark', -36.5, -14.2, 0.1, 4.4, z1, z2); small('brick', -37, -13.7, 4.4, 5.1, z1, z2); small('roof', -36.6, -14.1, 5.1, 5.2, z1, z2);
    range(z1 + 1.6, z2 - 2, 2.8).forEach((z) => [-36.55, -14.15].forEach((x) => small('led', x - 0.03, x + 0.03, 0.4, 3.8, z, z + 1.8)));
  });

  const ground = (color, x1, x2, z1, z2, y) => {
    const m = basic(); themed.push((theme) => m.color.set(COLORS[theme][color]));
    const plane = add(new THREE.Mesh(new THREE.PlaneGeometry(x2 - x1, z2 - z1).rotateX(-Math.PI / 2), m)); plane.position.set((x1 + x2) / 2, y, (z1 + z2) / 2);
  };
  const lawn = (x1, x2, z1, z2) => small('lawn', x1, x2, 0.1, 0.4, z1, z2);
  ground('road', -54, 53.5, -64, 68, 0.07);
  ground('paving', -40.5, -10, -62, 63, 0.11); ground('paving', 23.4, 54, -43, -6, 0.11); ground('paving', 23.4, 54, 18.4, 55, 0.11); ground('paving', 0, 13, -54, 56, 0.11);
  [[-54, -40], [-34, -4], [2, 32], [38, 56]].forEach(([z1, z2]) => lawn(1, 3.6, z1, z2)); [[-54, -40], [-34, -4], [2, 32], [38, 56]].forEach(([z1, z2]) => lawn(9.4, 12, z1, z2));
  lawn(-53.6, -51.4, -62, 66); lawn(17, 28, 3.6, 8.4); lawn(38, 44, 3.6, 8.4); lawn(-40, -11, 63.4, 66);
  // фонтаны на аллее и на въездном островке, проходная
  const water = basic(), stone = basic(); themed.push((theme) => { water.color.set(COLORS[theme].blue); stone.color.set(COLORS[theme].sand); });
  [[6.5, -37, 2.6], [6.5, -1, 2.6], [6.5, 35, 2.6], [33, 6, 2.8]].forEach(([x, z, r]) => [[r, 0.6, stone, 0.35], [r - 0.35, 0.1, water, 0.68], [0.9, 1.4, stone, 0.9], [1.3, 0.12, water, 1.65]].forEach(([radius, h, m, y]) => {
    const mesh = add(new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, h, 24), m)); mesh.position.set(x, y, z);
  }));
  small('brick', 45.5, 49, 0.1, 3.2, 4.2, 7.8); small('dark', 40, 54, 4.6, 5.1, -3.5, 15.5); [[41, -3], [53, -3], [41, 15], [53, 15]].forEach(([x, z]) => small('dark', x - 0.3, x + 0.3, 0.1, 4.6, z - 0.3, z + 0.3));

  const rnd = seeded(919);
  parkingRow(small, rnd, -48.6, -60, 58); parkingRow(small, rnd, -9.8, -56, 60); parkingRow(small, rnd, 18.4, -41, -5); parkingRow(small, rnd, 18.4, 18, 54);
  const spots = [...[-34, -26, -16, 28, 38, 48].map((z) => [53, z]), ...[-32, -24, -16].map((x) => [x, 63.2])];
  const cloth = basic(); themed.push((theme) => cloth.color.set(COLORS[theme].umbrella));
  const cafe = add(new THREE.InstancedMesh(new THREE.ConeGeometry(1.5, 0.7, 8), cloth, spots.length));
  spots.forEach(([x, z], i) => { cafe.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 2.8, z)); small('pole', x - 0.05, x + 0.05, 0.1, 2.6, z - 0.05, z + 0.05); });

  addYard(kit, {
    benches: [[4.6, -46, 0], [4.6, -18, 0], [4.6, 16, 0], [4.6, 46, 0]],
    lamps: [...range(-50, 54, 17).flatMap((z) => [[0.4, z], [12.6, z]]), [-50.6, -50], [-50.6, -10], [-50.6, 30], [30, 13], [30, -1]],
    conifers: [...range(-50, 50, 25).map((z) => [2.2, z]), [19, 6], [41, 6]], shrubs: [...range(-52, 54, 7.5).flatMap((z) => (Math.abs(z + 37) < 3 || Math.abs(z + 1) < 3 || Math.abs(z - 35) < 3 ? [] : [[2.4, z], [10.6, z + 1]])), [23, 6], [26, 5]],
    trees: [...range(-60, 64, 10).map((z) => [-52.5, z]), ...[-51, -43, -30, -20, -10, 6, 16, 26, 42, 52].map((z) => [10.8, z]), ...range(-38, -14, 8).map((x) => [x, 64.7]), [22, 6]],
  });
  return finish();
}
