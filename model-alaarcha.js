// 3D-модель «Ала-Арча»: два дома (17 и 20 этажей) со скруглёнными углами и медными поясами.
// План — по генплану М1:500 (сетка координат в чертеже), фасады — по рендерам, высота — оценка по числу этажей.
// Оси модели: -x — к ул. Садырбаева, +z — к ул. Магистральной.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';
import { seeded, sheet, createKit, createRounded, addYard } from './model-kit.js';

const FLOOR = 3.3;
const PODIUM = 8;      // два нижних этажа с витринами
const R = 3.2;         // скругление углов

const COLORS = {
  day: {
    copper: '#b9643f', copperDark: '#8a4630', copperLight: '#cf7d55', fin: '#a94f36', panel: '#3c4350', glass: ['#8fa8ba', '#b6c4cd', '#6d8397', '#d8d4c8'], shade: '#33404f', frame: '#262b34',
    roof: '#474b53', unit: '#2f343c', paving: '#b9b3aa', road: '#74777d', stripe: '#ebe9dd', yellow: '#e2b13c', lawn: '#5f8748', red: '#b5523f', sand: '#ddd3bf', blue: '#4a94c4',
    pole: '#3b3f46', planter: '#4f9c92', umbrella: '#f4f1ea', led: '#f0cf9c', sign: '#fffaf0', plate: '#3a3f49', car1: '#e8e8e6', car2: '#33373e', car3: '#8d2f2b', car4: '#3d5f86',
  },
  night: {
    copper: '#8a452c', copperDark: '#4a251a', copperLight: '#a65b3a', fin: '#8f3d29', panel: '#1b202b', glass: ['#ffe4b0', '#ffd798', '#fff1d4', '#e9efff'], shade: '#222b3b', frame: '#12151c',
    roof: '#1b1e25', unit: '#101218', paving: '#2e2d32', road: '#1f2128', stripe: '#77756c', yellow: '#7a6226', lawn: '#1e2c21', red: '#5c2a22', sand: '#4d4940', blue: '#22405f',
    pole: '#15161b', planter: '#1f4541', umbrella: '#8b8578', led: '#ffcf8c', sign: '#fff3d8', plate: '#171a21', car1: '#6d6f74', car2: '#15171c', car3: '#431a19', car4: '#1d2c40',
  },
};

const range = (from, to, step) => Array.from({ length: Math.floor((to - from) / step + 0.001) + 1 }, (_, i) => from + i * step);

export function buildAlaarcha() {
  const kit = createKit(COLORS);
  const { themed, basic, add, small, finish } = kit;
  let seed = 9100;

  const material = (key, k = 1) => {
    const m = basic({ side: THREE.DoubleSide });
    themed.push((theme) => m.color.set(COLORS[theme][key]).multiplyScalar(theme === 'night' ? 0.55 + 0.45 * k : k));
    return m;
  };

  const { outline, band, skin } = createRounded(kit, COLORS, R);

  const bays = (w) => Math.max(1, Math.round(w / 5.4));
  const upper = (floors) => (rect, c, night, w, corner, rnd) => {
    const n = bays(w), bay = w / n, top = PODIUM + (floors - 2) * FLOOR;
    rect(0, PODIUM, w, top - PODIUM, c.panel);
    for (let f = 0; f < floors - 2; f++) {
      const h = PODIUM + f * FLOOR;
      const pane = (u, width) => {
        rect(u, h, width, FLOOR, c.frame);
        rect(u + 0.07, h + 0.5, width - 0.14, FLOOR - 0.55, !night || rnd() < 0.62 ? c.glass[Math.floor(rnd() * 4)] : c.shade);
        rect(u + 0.07, h + 0.06, width - 0.14, 0.4, c.shade);
      };
      if (corner) range(0, w - 0.5, w / 4).forEach((u) => pane(u, w / 4));
      else for (let i = 0; i < n; i++) { const u = i * bay; pane(u + 0.5, 0.85); pane(u + 1.35, 0.85); pane(u + bay - 2.2, 0.85); pane(u + bay - 1.35, 0.85); }
    }
    if (!corner) for (let i = 0; i <= n; i++) rect(i * bay - 0.45, PODIUM, 0.9, top - PODIUM, c.copper);
  };
  const shops = (rect, c, night, w, corner, rnd) => {
    rect(0, 0, w, PODIUM, c.copperDark);
    const n = corner ? 1 : bays(w), bay = w / n;
    for (let i = 0; i < n; i++) range(0.9, bay - 1.6, 1.3).forEach((u) => {
      rect(i * bay + u, 0.2, 1.2, 3.5, c.glass[Math.floor(rnd() * 4)]);
      rect(i * bay + u, 4.3, 1.2, 3, night && rnd() < 0.2 ? c.shade : c.glass[Math.floor(rnd() * 4)]);
      rect(i * bay + u, 3.7, 1.2, 0.6, c.frame);
    });
  };

  function house(x1, x2, z1, z2, floors, raised) {
    const points = outline(x1, x2, z1, z2), roof = PODIUM + (floors - 2) * FLOOR;
    skin(points, 0, PODIUM, shops, seed += 200);
    skin(points, PODIUM, roof, upper(floors), seed += 200);
    // медные пояса через два этажа, под ними — тёплая подсветка
    const levels = range(PODIUM, roof - 3 * FLOOR + 0.01, 2 * FLOOR);
    levels.forEach((h) => { band(points, -0.2, 0.75, h - 0.45, h + 0.45, 'copper'); band(points, 0.55, 0.7, h - 0.56, h - 0.45, 'led'); });
    band(points, -0.2, 0.8, roof - 0.3, roof + 1.5, 'copper');
    band(points, 0.6, 0.75, roof - 0.42, roof - 0.3, 'led');
    // венец: стойки и тонкое кольцо, на одном конце кольцо выше
    band(points, -0.5, 0.75, roof + 4, roof + 4.7, 'copperLight');
    const [side, limit] = raised;
    const inside = (p) => (side === 'z' ? p[1] < limit : p[0] > limit);
    const start = points.findIndex((p, i) => inside(p) && !inside(points.at(i - 1)));
    const arc = points.map((_, i) => points[(start + i) % points.length]).filter(inside);
    const cut = (p) => (side === 'z' ? [p[0], limit, p[2], p[3]] : [limit, p[1], p[2], p[3]]);
    band([cut(arc[0]), ...arc, cut(arc.at(-1))], -0.6, 0.85, roof + 5.9, roof + 6.8, 'copperLight', false);
    // стойки и рёбра
    [[x1, x2, z1, 'x'], [x1, x2, z2, 'x'], [z1, z2, x1, 'z'], [z1, z2, x2, 'z']].forEach(([a, b, fixed, axis]) => {
      const from = a + R, w = b - a - 2 * R, n = bays(w), out = fixed === z1 || fixed === x1 ? -1 : 1;
      const box = (name, u1, u2, h1, h2, d1, d2) => {
        const near = fixed + out * d1, far = fixed + out * d2, lo = Math.min(near, far), hi = Math.max(near, far);
        axis === 'x' ? small(name, u1, u2, h1, h2, lo, hi) : small(name, lo, hi, h1, h2, u1, u2);
      };
      for (let i = 0; i <= n; i++) {
        const u = from + i * w / n;
        box('copper', u - 0.42, u + 0.42, PODIUM, roof, 0, 0.45);
        const middle = axis === 'x' ? [u, fixed] : [fixed, u];
        box('plate', u - 0.4, u + 0.4, roof + 1.5, inside(middle) ? roof + 5.9 : roof + 4, -0.35, 0.3);
        // «рёбра» первого этажа
        range(-1.1, 1.1, 0.55).forEach((d) => box('fin', u + d - 0.13, u + d + 0.13, 0, PODIUM - 0.4, 0, 0.6));
      }
    });
    small('roof', x1 + 0.5, x2 - 0.5, roof, roof + 0.3, z1 + 1.2, z2 - 1.2);
    small('roof', x1 + 1.2, x2 - 1.2, roof, roof + 0.31, z1 + 0.5, z2 - 0.5);
    const rnd = seeded(seed);
    for (let i = 0; i < (x2 - x1) * (z2 - z1) / 45; i++) {
      const x = x1 + 3 + rnd() * (x2 - x1 - 8), z = z1 + 3 + rnd() * (z2 - z1 - 8);
      small('unit', x, x + 1 + rnd() * 2, roof + 0.3, roof + 1.1 + rnd() * 0.9, z, z + 0.8 + rnd() * 2);
    }
    return roof;
  }

  const low = house(-18.8, 2.4, -45.1, 8.5, 17, ['z', -30]);
  const high = house(-5, 23, 12.2, 33.3, 20, ['x', 9]);
  // стык между домами
  small('panel', -4, 2, 0, PODIUM, 8.2, 12.6);

  // вывески ARZY на венце
  const sign = (x, y, z, turn) => {
    const m = basic(), cache = {};
    themed.push((theme) => {
      m.map = cache[theme] ||= sheet(7, 0, 3, (rect, text) => {
        rect(0, 0, 7, 3, COLORS[theme].plate);
        text('ARZY', 3.5, 1.8, 2, COLORS[theme].sign);
      });
      m.needsUpdate = true;
    });
    const mesh = add(new THREE.Mesh(new THREE.PlaneGeometry(7, 3), m));
    mesh.position.set(x, y, z);
    mesh.rotation.y = turn;
  };
  sign(-19.75, low + 2.6, 0.8, -Math.PI / 2);   // к ул. Садырбаева
  sign(-1.2 - 3, low + 2.6, -46.05, Math.PI);   // северный торец
  sign(23.95, high + 2.6, 26, Math.PI / 2);     // восточный торец высокого дома

  // земля
  const ground = (color, x1, x2, z1, z2, y) => {
    const plane = add(new THREE.Mesh(new THREE.PlaneGeometry(x2 - x1, z2 - z1).rotateX(-Math.PI / 2), material(color)));
    plane.position.set((x1 + x2) / 2, y, (z1 + z2) / 2);
  };
  ground('road', -43.2, 31, -50, 62, 0.08);
  ground('paving', -26, 17, -46, 19, 0.13);
  ground('paving', -14, 25, 8, 37, 0.13);
  small('lawn', -50, -43.2, 0, 0.35, -47, 63);
  small('lawn', -50, 19, 0, 0.35, 61, 66);
  small('red', -53, -50.6, 0, 0.1, -48, 66);
  [[-31.6, -26.8, -45.5, -38.6], [-31.4, -21.8, 55.4, 60], [-14.4, -4.8, 60.2, 63], [1.1, 10.7, 60.4, 63], [3, 6.2, -45, -34], [3, 5.5, -28, -7], [8.5, 11.4, -32, -8], [3, 7, -3, 8], [11, 16, 3, 6], [24, 28, 13, 40]]
    .forEach(([x1, x2, z1, z2]) => small('lawn', x1, x2, 0.1, 0.45, z1, z2));
  range(-36, 6, 7.4).forEach((z) => small('lawn', -26.4, -23.8, 0.1, 0.45, z, z + 2.2));

  // стоянки
  const rnd = seeded(808);
  const parking = (x1, z1, z2) => range(z1, z2, 2.55).forEach((z) => {
    small('stripe', x1, x1 + 4.8, 0.1, 0.13, z, z + 0.12);
    if (z + 2.6 > z2 || rnd() > 0.55) return;
    const color = `car${1 + Math.floor(rnd() * 4)}`, a = x1 + 0.3, b = a + 4.3;
    small(color, a, b, 0.4, 1, z + 0.45, z + 2.2);
    small('unit', a + 1, b - 0.8, 1, 1.5, z + 0.57, z + 2.08);
  });
  parking(-42.9, -39, 60); parking(-31.5, -38, 55); parking(-26.7, 20, 55); parking(-14.4, 20, 60); parking(-9.6, 37.5, 60); parking(1.1, 38, 60); parking(5.9, 38, 60); parking(15, 38, 60);

  // двор: красное покрытие, площадки, навесы
  small('red', 17, 29.5, 0.1, 0.16, -45, 11);
  small('red', 6.6, 16, 0.13, 0.17, -5, 2);
  range(-22, 8, 7).forEach((z, i) => {
    const disk = add(new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 0.06, 24), material(['yellow', 'blue', 'sand'][i % 3])));
    disk.position.set(20.5 + (i % 2) * 4.5, 0.2, z);
    range(0, 3, 1).forEach((k) => small('yellow', 24.5 - (i % 2) * 4 + k * 0.8, 24.7 - (i % 2) * 4 + k * 0.8, 0.16, 2.1 + (k % 2) * 0.5, z + 2, z + 2.2));
    small('yellow', 24.5 - (i % 2) * 4, 27.1 - (i % 2) * 4, 1.9, 2.05, z + 2, z + 2.2);
  });
  range(-44, -28, 4).forEach((z) => small(z % 8 ? 'planter' : 'copper', 24, 29, 2.6, 2.8, z, z + 3.4));
  range(-44, -26, 4).forEach((z) => [24.1, 28.7].forEach((x) => small('pole', x, x + 0.18, 0.1, 2.6, z, z + 0.18)));

  // кафе: зонты и бирюзовые кадки
  const cloth = material('umbrella');
  const spots = [...[-40, -31, -22, -13, -4, 5].map((z) => [-21.6, z]), ...[-1, 6, 13, 20].map((x) => [x, 35.6])];
  const umbrellas = add(new THREE.InstancedMesh(new THREE.ConeGeometry(1.5, 0.7, 8), cloth, spots.length));
  spots.forEach(([x, z], i) => {
    umbrellas.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 2.8, z));
    small('pole', x - 0.05, x + 0.05, 0.1, 2.6, z - 0.05, z + 0.05);
    small('planter', x + 1.8, x + (x < -20 ? 2.3 : 3.6), 0.1, 0.8, z + 1.6, z + (x < -20 ? 3.4 : 2.1));
  });

  addYard({ themed, basic, add }, {
    benches: [[14, -28, 0], [14, -16, 0], [14, -4, 0], [22, -8, 0]],
    lamps: [[-36, -30], [-36, 0], [-36, 30], [-18, 45], [-2, 45], [12.5, 45], [7, -38], [7, -20], [15.5, -10], [-44, -44], [-44, 56], [20, 9]],
    pergolas: [],
    conifers: [[-25, -34], [-25, -20], [-25, -4], [4.5, -40], [9.8, -20]],
    shrubs: [[-29, -42], [4.6, -36], [4.2, -24], [4.2, -14], [10, -28], [10, -12], [5, 4], [13, 4.5], [26, 18], [26, 30], [-26, 57.6], [-10, 61.5], [6, 61.6]],
    trees: [...range(-44, 58, 8.5).flatMap((z, i) => [[-48.4 + (i % 2) * 1.6, z], [-45 - (i % 3), z + 4]]), ...range(-40, 14, 9).map((x) => [x, 63.5]),
      [-25.1, -28], [-25.1, -13], [-25.1, 1.5], [-29, -44], [4.4, -31], [4.3, -19], [4.3, -9], [10, -24], [10, -15], [5, 1], [26, 15], [26, 23], [26, 36], [-27, 58], [-9, 62], [5.5, 62]],
  });

  return finish();
}
