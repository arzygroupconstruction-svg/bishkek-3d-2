// 3D-модель TOSCANA, 3 микрорайон (ул. Суеркулова): зелёный блок 56 м, бордовая башня, между ними одноэтажная коммерция с террасой.
// План — по генплану из КП, фасады — по рендерам, высота — оценка по числу этажей. Оси: -z — север.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';
import { seeded, sheet, createKit, parkingRow, addYard } from './model-kit.js';

const BASE = 4.6, FLOOR = 3.3, FLOORS = 14, CROWN = 4.4, OUT = 0.5;
const level = (floor) => BASE + (floor - 1) * FLOOR; // верх этажа
const ROOF = level(FLOORS), TOP = ROOF + CROWN;

const COLORS = {
  day: {
    green: '#22796a', greenDark: '#185448', red: '#98474c', redDark: '#6b3035', glass: ['#8fa8ba', '#b6c4cd', '#6d8397', '#d8d4c8'], shade: '#33404f', panel: '#343a45', frame: '#22262e', rail: '#8d9aa8', roof: '#5a5f67', unit: '#2f343c',
    paving: '#b9b3aa', road: '#74777d', stripe: '#ebe9dd', lawn: '#5f8748', sand: '#ddd3bf', blue: '#4a94c4', yellow: '#e2b13c', pole: '#3b3f46', umbrella: '#f4f1ea', led: '#f0cf9c', sign: '#fffaf0', car1: '#e8e8e6', car2: '#33373e', car3: '#8d2f2b', car4: '#3d5f86',
  },
  night: {
    green: '#1d6a5c', greenDark: '#0f3b34', red: '#6a2d35', redDark: '#3d1a20', glass: ['#ffe4b0', '#ffd798', '#fff1d4', '#e9efff'], shade: '#222b3b', panel: '#181c26', frame: '#0f1218', rail: '#46536a', roof: '#24272f', unit: '#101218',
    paving: '#2e2d32', road: '#1f2128', stripe: '#77756c', lawn: '#1e2c21', sand: '#4d4940', blue: '#22405f', yellow: '#7a6226', pole: '#15161b', umbrella: '#8b8578', led: '#ffcf8c', sign: '#fff3d8', car1: '#6d6f74', car2: '#15171c', car3: '#431a19', car4: '#1d2c40',
  },
};
const range = (from, to, step) => Array.from({ length: Math.floor((to - from) / step + 0.001) + 1 }, (_, i) => from + i * step);

export function buildToscana() {
  const kit = createKit(COLORS), { themed, basic, add, small, face, finish } = kit;
  let seed = 7100;
  // стена: side — n, s, w, e; at — где стоит; a..b — вдоль; box(цвет, u1, u2, h1, h2, d1, d2), d — метры наружу
  const wall = (side, at, a, b) => {
    const out = side === 'n' || side === 'w' ? -1 : 1, across = side === 'n' || side === 's', turn = { n: Math.PI, s: 0, w: -Math.PI / 2, e: Math.PI / 2 }[side];
    const box = (name, u1, u2, h1, h2, d1, d2) => { const [lo, hi] = [at + out * d1, at + out * d2].sort((p, q) => p - q); across ? small(name, a + u1, a + u2, h1, h2, lo, hi) : small(name, lo, hi, h1, h2, a + u1, a + u2); };
    const paint = (y1, y2, draw) => { const id = seed += 17; face((theme) => { const c = COLORS[theme], rnd = seeded(id); return sheet(b - a, y1, y2, (rect) => draw(rect, c, (share = 0.62) => (theme === 'day' || rnd() < share ? c.glass[Math.floor(rnd() * 4)] : c.shade))); }, b - a, y1, y2, across ? (a + b) / 2 : at, across ? at : (a + b) / 2, turn, { n: 0.9, s: 0.96, w: 0.92, e: 1 }[side]); };
    const board = (u, y, d) => {
      const m = basic(), cache = {}, p = at + out * d; themed.push((theme) => { m.map = cache[theme] ||= sheet(6.4, 0, 2.7, (rect, text) => { rect(0, 0, 6.4, 2.7, COLORS[theme][side === 'w' || side === 'e' ? tint : 'red']); text('ARZY', 3.2, 1.6, 1.9, COLORS[theme].sign); }); m.needsUpdate = true; });
      const mesh = add(new THREE.Mesh(new THREE.PlaneGeometry(6.4, 2.7), m)); across ? mesh.position.set(a + u, y, p) : mesh.position.set(p, y, a + u); mesh.rotation.y = turn;
    };
    let tint = 'green';
    return { box, paint, w: b - a, board: (u, y, d, color) => { tint = color; board(u, y, d); } };
  };

  // длинный фасад: пилоны на всю высоту и пояса через три этажа; red — сколько этажей внизу бордовые
  function long(side, at, a, b, { n, color, red, top }) {
    const { box, paint, w } = wall(side, at, a, b), step = w / n, pier = step * 0.23;
    paint(0, ROOF, (rect, c, light) => {
      rect(0, 0, w, ROOF, c.panel);
      for (let i = 0; i < n; i++) {
        const u = i * step + pier + 0.05, open = step - pier * 2 - 0.1;
        rect(u, 0.2, open, BASE - 1.1, light(0.95));
        for (let f = 1; f < FLOORS; f++) { rect(u, level(f), open, FLOOR, c.frame); rect(u, level(f) + 0.85, open, FLOOR - 0.95, light()); }
      }
    });
    for (let i = 0; i <= n; i++) {
      const u1 = Math.max(0, i * step - pier), u2 = Math.min(w, i * step + pier);
      box('red', u1, u2, 0, level(red), 0, OUT + 0.02); box(color, u1, u2, level(red), top - 0.05, 0, OUT);
      if (top > ROOF + 2) box(color, u1, u2, ROOF, top - 0.05, -0.4, 0);
    }
    box('red', 0, w, level(red) - 0.75, level(red), 0, OUT + 0.1);
    for (let f = red + 3; f < FLOORS - 1; f += 3) {
      box(color, 0, w, level(f) - 0.35, level(f) + 0.35, 0, OUT + 0.12);
      range(1, n - 1, 2).forEach((i) => box('led', i * step - 0.12, i * step + 0.12, level(f) + 0.6, level(f) + 0.95, OUT, OUT + 0.18)); // светильники на пилонах
    }
    box(color, 0, w, top - 0.95, top, -0.4, OUT + 0.1);
  }

  // торец: окна по краям, балконы, в середине три пилона
  function end(side, at, a, b, { color, dark, red, top }) {
    const { box, paint, w } = wall(side, at, a, b), windows = [[2, 3.8], [w / 2 - 2.3, w / 2 - 0.6], [w / 2 + 0.6, w / 2 + 2.3], [w - 3.8, w - 2]];
    paint(0, ROOF, (rect, c, light) => {
      rect(0, 0, w, ROOF, c[dark]); rect(0, 0, w, level(red), c.redDark);
      windows.forEach(([u1, u2]) => { rect(u1, 0.2, u2 - u1, BASE - 1.1, light(0.95)); for (let f = 1; f < FLOORS; f++) { rect(u1, level(f), u2 - u1, FLOOR, c.panel); rect(u1, level(f) + 0.85, u2 - u1, FLOOR - 0.95, light()); } });
      for (let f = 1; f < FLOORS; f++) [4.7, w - 6.5].forEach((u) => rect(u, level(f) + 0.2, 1.8, 2.5, light(0.5))); // двери балконов
    });
    [[0, 2], [w - 2, w]].forEach(([u1, u2]) => { box('red', u1, u2, 0, level(red), 0, OUT + 0.02); box(color, u1, u2, level(red), top - 0.05, 0, OUT); box(color, u1, u2, ROOF, top - 0.05, -0.4, 0); });
    [w / 2 - 2.9, w / 2, w / 2 + 2.9].forEach((u) => { box('red', u - 0.55, u + 0.55, 0, level(red), 0, 1.02); box(color, u - 0.55, u + 0.55, level(red), ROOF + 0.9, 0, 1); });
    box(color, 4.1, w - 4.1, ROOF - 0.4, ROOF + 1, 0, 1.1); box(color, 0, w, top - 0.95, top, -0.4, OUT + 0.1);
    for (let f = red + 3; f < FLOORS - 1; f += 3) box(color, w / 2 - 3.4, w / 2 + 3.4, level(f) - 0.3, level(f) + 0.3, 0, 1.12);
    for (let f = 1; f < FLOORS; f++) [[4.1, w / 2 - 3.5], [w / 2 + 3.5, w - 4.1]].forEach(([u1, u2]) => { const h = level(f); box(f < red ? 'red' : color, u1, u2, h - 0.2, h + 0.1, 0, 1.5); box('rail', u1, u2, h + 0.1, h + 1.15, 1.4, 1.5); });
  }
  const roof = (x1, x2, z1, z2) => { small('roof', x1 + 0.4, x2 - 0.4, ROOF, ROOF + 0.3, z1 + 0.4, z2 - 0.4); small('unit', (x1 + x2) / 2 - 3, (x1 + x2) / 2 + 3, ROOF + 0.3, ROOF + 2.6, (z1 + z2) / 2 - 4, (z1 + z2) / 2 + 4); };

  // зелёный блок: северная половина ниже, южная — с открытым венцом
  const G = { x1: -26, x2: -4.7, z1: -14.8, mid: 13.5, z2: 41.9 }, LOW = ROOF + 1;
  ['w', 'e'].forEach((side) => {
    const at = side === 'w' ? G.x1 : G.x2;
    long(side, at, G.z1, G.mid, { n: 8, color: 'green', red: 1, top: LOW }); long(side, at, G.mid, G.z2, { n: 8, color: 'green', red: 2, top: TOP });
    wall(side, at, G.mid, G.z2).board(G.z2 - G.mid - 4.4, TOP - 2.1, OUT + 0.14, 'green');
  });
  end('n', G.z1, G.x1, G.x2, { color: 'green', dark: 'greenDark', red: 1, top: LOW }); end('s', G.z2, G.x1, G.x2, { color: 'green', dark: 'greenDark', red: 2, top: TOP });
  small('green', G.x1, G.x2, TOP - 0.95, TOP, G.mid, G.mid + 0.8); range(G.x1 + 0.6, G.x2 - 0.6, 3.35).forEach((x) => small('green', x - 0.5, x + 0.5, ROOF, TOP - 0.9, G.mid, G.mid + 0.8));
  roof(G.x1, G.x2, G.z1, G.mid); roof(G.x1, G.x2, G.mid, G.z2);

  // бордовая башня
  const R = { x1: -3.2, x2: 26, z1: -40.6, z2: -19.4 };
  [['n', R.z1], ['s', R.z2]].forEach(([side, at]) => long(side, at, R.x1, R.x2, { n: 8, color: 'red', red: 2, top: TOP }));
  [['w', R.x1], ['e', R.x2]].forEach(([side, at]) => { end(side, at, R.z1, R.z2, { color: 'red', dark: 'redDark', red: 2, top: TOP }); wall(side, at, R.z1, R.z2).board((R.z2 - R.z1) / 2, ROOF + 0.9, 1.16, 'red'); });
  roof(R.x1, R.x2, R.z1, R.z2);

  // одноэтажная коммерция: витрины, терраса на крыше и открытая рама до второго этажа
  const P = { x1: -26, x2: -3.2, z1: -40.6, z2: -14.8 };
  small('roof', P.x1 + 0.1, P.x2, 4.7, 4.9, P.z1 + 0.1, P.z2);
  [wall('w', P.x1, P.z1, P.z2), wall('n', P.z1, P.x1, P.x2)].forEach(({ box, paint, w }) => {
    const n = 4, step = w / n;
    paint(0, 4.9, (rect, c, light) => { rect(0, 0, w, 4.9, c.frame); for (let i = 0; i < n * 3; i++) rect(i * step / 3 + 0.08, 0.2, step / 3 - 0.16, 3.4, light(0.95)); });
    for (let i = 0; i <= n; i++) box('red', Math.max(0, i * step - 0.65), Math.min(w, i * step + 0.65), 0, 8.2, -0.4, 0.6);
    box('red', 0, w, 7.1, 8.2, -0.4, 0.7); box('rail', 0, w, 4.9, 6.1, -0.1, 0); box('led', 0, w, 6.98, 7.08, -0.2, 0.5);
  });
  wall('e', G.x2, -19.4, P.z2).paint(0, 4.9, (rect, c) => rect(0, 0, 10, 5, c.redDark));

  // двор и улицы вокруг
  const ground = (color, x1, x2, z1, z2, y) => {
    const m = basic(); themed.push((theme) => m.color.set(COLORS[theme][color]));
    const plane = add(new THREE.Mesh(new THREE.PlaneGeometry(x2 - x1, z2 - z1).rotateX(-Math.PI / 2), m)); plane.position.set((x1 + x2) / 2, y, (z1 + z2) / 2);
  };
  const lawns = [[-31.6, -28.8, -47, -30], [-31.6, -28.8, -25, -3], [-31.6, -28.8, 2, 25], [-34, -28.8, 31, 49], [-26, -17, -47, -43.8], [-12, 0, -47, -43.8], [5, 16.8, -47, -43.8], [22, 31.8, -47, -43.8], [26.7, 32.3, -40.6, -4], [-4.1, 4.3, 2.5, 24.8], [-4.1, 4.3, 28, 48.8], [-26, -4.1, 43.2, 48.8], [-37, 4, 51.6, 54], [10.4, 17.8, 51.6, 54]];
  lawns.forEach(([x1, x2, z1, z2]) => small('lawn', x1, x2, 0.1, 0.4, z1, z2));
  ground('paving', -35, 35, -49.6, -3, 0.08); ground('paving', -37, 4.4, -3, 54, 0.08); ground('paving', 10, 27.5, 3, 54, 0.08);
  ground('road', -41, -35, -56, 30, 0.07); ground('road', -41, 41, -56, -49.6, 0.07); ground('road', 35, 41, -49.6, 3, 0.07);
  ground('road', 4.4, 41, -3, 3.2, 0.12); ground('road', 4.4, 15.4, 3, 55, 0.12); ground('road', 18, 25, 46, 55, 0.12);
  ground('sand', -4.1, 11, -18.6, -0.5, 0.11); ground('sand', 14.2, 26.5, -18.6, -3.2, 0.11); ground('sand', 16, 27.5, 3.2, 22, 0.11);
  parkingRow(small, seeded(2901), 10.4, 11, 48.5);
  // въезд в подземный паркинг
  small('unit', 18, 25, 0.1, 0.2, 22, 45.5); [17.7, 25].forEach((x) => small('red', x, x + 0.3, 0.1, 1.3, 22, 45.5)); small('red', 17.7, 25.3, 0.1, 3.4, 22, 26);
  // детские площадки
  const play = {}; ['yellow', 'blue', 'green'].forEach((key) => { play[key] = basic(); themed.push((theme) => play[key].color.set(COLORS[theme][key])); });
  [[0, -13, 'yellow'], [6, -10, 'blue'], [1, -5, 'green'], [18, -14, 'blue'], [22.5, -8, 'yellow'], [21, 9, 'green'], [23, 16, 'yellow']].forEach(([x, z, key]) => {
    const disk = add(new THREE.Mesh(new THREE.CylinderGeometry(2, 2, 0.06, 24), play[key])); disk.position.set(x, 0.18, z);
    [-1.3, 1.3].forEach((d) => small('yellow', x + d - 0.1, x + d + 0.1, 0.16, 2.2, z - 0.1, z + 0.1)); small('yellow', x - 1.4, x + 1.4, 2.1, 2.25, z - 0.1, z + 0.1);
  });
  const spots = [...range(-37, 38, 7.5).map((z) => [-27.4, z]), ...range(-23, 24, 7.8).map((x) => [x, -42.4])], cloth = basic(); themed.push((theme) => cloth.color.set(COLORS[theme].umbrella));
  const cafe = add(new THREE.InstancedMesh(new THREE.ConeGeometry(1.3, 0.7, 8), cloth, spots.length));
  spots.forEach(([x, z], i) => { cafe.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 2.8, z)); small('pole', x - 0.05, x + 0.05, 0.1, 2.6, z - 0.05, z + 0.05); });
  addYard(kit, {
    benches: [[3, -16, 0], [16, -5, 0], [17.5, 13, 0], [-32.6, -14, 0], [-32.6, 14, 0]], lamps: [...range(-45, 45, 18).map((z) => [-34, z]), ...range(-20, 28, 16).map((x) => [x, -48.6]), [34, -28], [34, -8], [3.9, 26.4], [16.6, 6]],
    conifers: [...range(-34, 38, 12).map((z) => [-30.2, z]), [-14, -45.4], [14.5, -45.4], [2, 32], [2, 44]], shrubs: [...range(-45, 47, 8).map((z) => [-30.2, z]), [-20, 46], [-12, 46], [0, 8], [0, 18], [29, -34], [29, -20], [-8, -45.4], [10, -45.4]],
    trees: [[-30.2, -41], [-30.2, -20], [-30.2, -8], [-30.2, 7], [-30.2, 20], [-32, 36], [-31, 45], [-24, -45.4], [-2, -45.4], [7, -45.4], [25, -45.4], [30, -45.4], ...range(-37, -7, 7.5).map((z) => [30.6, z]), [-1, 5], [1, 13], [-1, 22], [0, 38], [-23, 46.5], [-16, 45.5], [-8, 46.5], ...range(-32, 0, 8).map((x) => [x, 52.8])],
  });
  return finish();
}
