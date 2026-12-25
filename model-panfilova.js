// 3D-модели домов со скруглёнными углами: HUDSON (14 этажей, Панфилова / Московская), пара 17 + 20 этажей у Токтогула, GENEVA (Рыскулова / Тимирязева) и Байтик Баатыра (25 + 21 + 21).
// План — по генпланам М1:500, фасады — по рендерам, высота — оценка по числу этажей.
// Оси моделей: -z — север; Панфилова идёт с востока от «Московской» и с запада от пары домов.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';
import { seeded, sheet, createKit, createRounded, eachSide, parkingRow, addYard } from './model-kit.js';

const FLOOR = 3.3;
const R = 2.8; // скругление углов

const palette = (day, night) => ({
  day: {
    panel: '#343a45', glass: ['#8fa8ba', '#b6c4cd', '#6d8397', '#d8d4c8'], shade: '#33404f', frame: '#22262e', roof: '#5a5f67', unit: '#2f343c', paving: '#b9b3aa', road: '#74777d', stripe: '#ebe9dd',
    lawn: '#5f8748', red: '#b5523f', sand: '#ddd3bf', blue: '#4a94c4', yellow: '#e2b13c', pole: '#3b3f46', umbrella: '#f4f1ea', led: '#f0cf9c', sign: '#fffaf0', car1: '#e8e8e6', car2: '#33373e', car3: '#8d2f2b', car4: '#3d5f86', ...day,
  },
  night: {
    panel: '#181c26', glass: ['#ffe4b0', '#ffd798', '#fff1d4', '#e9efff'], shade: '#222b3b', frame: '#0f1218', roof: '#24272f', unit: '#101218', paving: '#2e2d32', road: '#1f2128', stripe: '#77756c',
    lawn: '#1e2c21', red: '#5c2a22', sand: '#4d4940', blue: '#22405f', yellow: '#7a6226', pole: '#15161b', umbrella: '#8b8578', led: '#ffcf8c', sign: '#fff3d8', car1: '#6d6f74', car2: '#15171c', car3: '#431a19', car4: '#1d2c40', ...night,
  },
});
const CLAY = palette({ wall: '#a9543f', wallLight: '#c06a52', wallDark: '#7c3a2c' }, { wall: '#8c3f2f', wallLight: '#a85440', wallDark: '#4d211a' });
const BRONZE = palette({ wall: '#b87546', wallLight: '#d29a68', wallDark: '#87502e' }, { wall: '#94552f', wallLight: '#b87a4c', wallDark: '#55301c' });

const GENEVA = palette({ wall: '#b4533f', wallLight: '#c9705a', wallDark: '#7c3a2c', white: '#eceae6', brick: '#9c4430', ink: '#2b2f38' }, { wall: '#974534', wallLight: '#a85440', wallDark: '#4d211a', white: '#b4b6bd', brick: '#7c3424', ink: '#14161c' });

const BAYTIK = palette({ wall: '#8a2f3c', wallLight: '#a8434f', wallDark: '#55202a', green: '#1f6b4a', black: '#4a4140' }, { wall: '#74293a', wallLight: '#8c3a4a', wallDark: '#431a22', green: '#185a40', black: '#4d4443' });

const range = (from, to, step) => Array.from({ length: Math.floor((to - from) / step + 0.001) + 1 }, (_, i) => from + i * step);

// podium — высота двух нижних этажей; belt — поясов через сколько этажей; crown — высота открытого венца
function setup(COLORS, { podium, bay, pier, belt, crown, wide }) {
  const kit = createKit(COLORS), { themed, basic, add, small } = kit, { outline, band, skin } = createRounded(kit, COLORS, R);
  let seed = 5300;
  const bays = (w) => Math.max(1, Math.round(w / bay));

  const upper = (floors) => (rect, c, night, w, corner, rnd) => {
    const n = corner ? 3 : bays(w), step = w / n;
    rect(0, podium, w, floors * FLOOR, c.panel);
    for (let f = 0; f < floors; f++) for (let i = 0; i < n; i++) {
      const u = i * step + (corner ? 0.05 : pier / 2), open = step - (corner ? 0.1 : pier), h = podium + f * FLOOR, color = () => (!night || rnd() < 0.62 ? c.glass[Math.floor(rnd() * 4)] : c.shade);
      rect(u, h, open, FLOOR, c.frame);
      if (corner) rect(u, h + 0.8, open, FLOOR - 0.9, color());
      else { rect(u + 0.05, h + 0.75, open * 0.6 - 0.08, FLOOR - 0.85, color()); rect(u + open * 0.6 + 0.03, h + 0.75, open * 0.4 - 0.08, FLOOR - 0.85, c.shade); }
      rect(u + 0.05, h + 0.08, open - 0.1, 0.6, c.panel);
    }
  };
  const shops = (rect, c, night, w, corner, rnd) => {
    const n = corner ? 1 : Math.max(1, Math.round(bays(w) / wide)), step = w / n, side = corner ? 0.2 : 0.75;
    rect(0, 0, w, podium, c.wallDark);
    for (let i = 0; i < n; i++) {
      rect(i * step + side, 0.2, step - side * 2, podium - 1.1, c.frame);
      rect(i * step + side + 0.1, 0.25, step - side * 2 - 0.2, podium * 0.45, c.glass[Math.floor(rnd() * 3)]);
      rect(i * step + side + 0.1, podium * 0.45 + 0.9, step - side * 2 - 0.2, podium * 0.55 - 2.1, c.glass[Math.floor(rnd() * 3)]);
    }
  };

  function house(x1, x2, z1, z2, floors, wall = 'wall', base = wall, every = belt) {
    const points = outline(x1, x2, z1, z2), roof = podium + (floors - 2) * FLOOR, top = roof + crown;
    skin(points, 0, podium, shops, seed += 200);
    skin(points, podium, roof, upper(floors - 2), seed += 200);
    range(podium, roof - FLOOR, every * FLOOR).forEach((h, i) => { band(points, -0.2, i ? 0.6 : 1, h - 0.45, h + 0.45, wall); band(points, 0.4, i ? 0.55 : 0.9, h - 0.55, h - 0.45, 'led'); });
    band(points, -0.4, 0.6, top - 0.9, top, wall);
    eachSide(small, [x1, x2, z1, z2], R, bay, (box, u, i, n) => {
      box(wall, u - pier / 2, u + pier / 2, podium, top - 0.05, 0, 0.5);
      box(wall, u - pier / 2, u + pier / 2, roof, top - 0.05, -0.35, 0);
      if (i % wide === 0 || i === n) box(base, u - 0.7, u + 0.7, 0, podium - 0.4, 0, 0.75);
    });
    small('roof', x1 + 0.4, x2 - 0.4, roof, roof + 0.3, z1 + 1, z2 - 1); small('roof', x1 + 1, x2 - 1, roof, roof + 0.31, z1 + 0.4, z2 - 0.4);
    small('unit', (x1 + x2) / 2 - 3, (x1 + x2) / 2 + 3, roof + 0.3, roof + 2.4, (z1 + z2) / 2 - 4, (z1 + z2) / 2 + 4);
    return { roof, top };
  }

  const material = (key) => { const m = basic(); themed.push((theme) => m.color.set(COLORS[theme][key])); return m; };
  const ground = (color, x1, x2, z1, z2, y) => { const plane = add(new THREE.Mesh(new THREE.PlaneGeometry(x2 - x1, z2 - z1).rotateX(-Math.PI / 2), material(color))); plane.position.set((x1 + x2) / 2, y, (z1 + z2) / 2); };
  const lawns = (list) => list.forEach(([x1, x2, z1, z2]) => small('lawn', x1, x2, 0.1, 0.4, z1, z2));
  const sign = (x, y, z, turn, back = 'wallDark', ink = 'sign') => {
    const m = basic(), cache = {};
    themed.push((theme) => { m.map = cache[theme] ||= sheet(6, 0, 2.6, (rect, text) => { rect(0, 0, 6, 2.6, COLORS[theme][back]); text('ARZY', 3, 1.55, 1.8, COLORS[theme][ink]); }); m.needsUpdate = true; });
    const mesh = add(new THREE.Mesh(new THREE.PlaneGeometry(6, 2.6), m)); mesh.position.set(x, y, z); mesh.rotation.y = turn;
  };
  const cafe = (spots) => {
    const cloth = add(new THREE.InstancedMesh(new THREE.ConeGeometry(1.5, 0.7, 8), material('umbrella'), spots.length));
    spots.forEach(([x, z], i) => { cloth.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 2.8, z)); small('pole', x - 0.05, x + 0.05, 0.1, 2.6, z - 0.05, z + 0.05); });
  };
  // детская площадка: цветные круги, качели
  const play = (x, z1, z2) => range(z1, z2, 6).forEach((z, i) => {
    const disk = add(new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 0.06, 24), material(['yellow', 'blue', 'sand'][i % 3]))); disk.position.set(x, 0.2, z);
    [0, 2.6].forEach((d) => small('yellow', x - 1.4 + d, x - 1.2 + d, 0.16, 2.2, z + 2.6, z + 2.8)); small('yellow', x - 1.4, x + 1.4, 2.1, 2.25, z + 2.6, z + 2.8);
  });
  return { ...kit, house, shops, ground, lawns, sign, cafe, play, range };
}

export function buildMoskovskaya() {
  const m = setup(CLAY, { podium: 8.2, bay: 2.85, pier: 0.95, belt: 2, crown: 3.4, wide: 2 }), { small } = m;
  const { top } = m.house(-10.5, 10.5, -18, 18, 14);
  // вывески у северо-восточного угла: на Панфилова и на Московскую
  m.sign(11.2, top - 1.3, -11.5, Math.PI / 2); m.sign(4, top - 1.3, -18.7, Math.PI);

  m.ground('paving', -33, 16, -23.5, 26, 0.1);
  m.ground('road', -22, -14.5, -30, 25, 0.13); m.ground('road', -22, 16, 19.8, 25, 0.13);
  small('red', -32.5, -23, 0.1, 0.16, -19, 30);
  m.lawns([[-14, 10, -29, -24], [16.6, 24.4, -24, 19], [-14, -11.6, 3, 18], [-14, -11.6, -18, -8]]);
  // вход со двора и навес над въездом
  small('wall', -14.2, -10.5, 0.1, 4, -6, 1); small('wallLight', -14.6, -10.5, 4, 4.4, -6.4, 1.4);
  m.range(-18, -8, 2).forEach((z) => small('wallLight', -32, -23.6, 3, 3.2, z, z + 0.6)); [-32, -23.8].forEach((x) => [-18, -13, -7.6].forEach((z) => small('pole', x, x + 0.2, 0.1, 3, z, z + 0.2)));
  m.play(-27.5, 0, 24);
  m.cafe([[14, -14], [14, -7], [14, 0], [14, 7], [-6, -21.4], [0, -21.4], [6, -21.4]]);
  addYard(m, {
    benches: [[-24, 4, 0], [-24, 14, 0]], lamps: [[-13.5, -21], [15.4, -20], [15.4, 3], [15.4, 18], [-23, -4], [-23, 18]],
    conifers: [[-12.8, 6], [-12.8, 15]], shrubs: [[-12.8, -15], [-12.8, -10], [-12.8, 10], [-8, -26], [2, -27], [19, -10], [20, 6]],
    trees: [...m.range(-22, 18, 8).flatMap((z, i) => [[18.4, z], [22.6, z + 3 + i % 2]]), [-12, -26.5], [-5, -26.5], [4, -26.5], [9, -26], [-31.8, 31], [-26, 31]],
  });
  return m.finish();
}

export function buildPanfilova() {
  const m = setup(BRONZE, { podium: 9, bay: 3.1, pier: 1.15, belt: 4, crown: 4.4, wide: 1 }), { small, add, themed, basic } = m, flares = [];
  const pair = [[-13.6, 7.4, -46.3, -17.5, 17], [-13.8, 7.2, -0.1, 55.9, 20]].map((box) => {
    const [x1, x2, z1, z2] = box;
    // пилоны внизу расширяются
    eachSide((name, a, b, y1, y2, c, d) => flares.push([(a + b) / 2, (c + d) / 2]), box, R, 3.1, (put, u) => put('', u, u, 0, 0, 0.35, 0.35));
    small('wallLight', x1 - 0.9, x2 + 0.9, 8.5, 9.4, z1 + 2, z2 - 2);
    return m.house(x1, x2, z1, z2, box[4]);
  });
  const bronze = basic(); themed.push((theme) => bronze.color.set(BRONZE[theme].wallLight));
  const flare = add(new THREE.InstancedMesh(new THREE.CylinderGeometry(0.82, 1.45, 5.6, 4).rotateY(Math.PI / 4), bronze, flares.length));
  flares.forEach(([x, z], i) => flare.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 12.2, z)));
  m.sign(-14.5, pair[0].top - 1.5, -42, -Math.PI / 2); m.sign(-14.7, pair[1].top - 1.5, 5, -Math.PI / 2); m.sign(3, pair[1].top - 1.5, 56.8, 0);

  m.ground('paving', -24.3, 36, -56, 63, 0.08);
  m.ground('road', 15.5, 22, -47, 63, 0.12); m.ground('road', -24.3, 32, -10, -2.4, 0.13); m.ground('road', -24.3, 22, 58.2, 63, 0.13);
  m.lawns([[-31.4, -24.4, -56, -34], [-31.4, -24.4, -29, -11], [-31.4, -24.4, -2, 12], [-31.4, -24.4, 17, 39], [-31.4, -24.4, 44, 57], [-13.6, 14, -55, -48.6],
    [9.4, 14, -46, -33], [9.4, 14, -28, -11.4], [-13.6, 9.4, -15.4, -11.4], [9.4, 13, 1, 12], [9.4, 13, 17, 39], [9.4, 13, 44, 56]]);
  const rnd = seeded(616);
  parkingRow(small, rnd, 22.1, -46, -15.5); parkingRow(small, rnd, 22.1, 32, 62);
  // двухуровневая детская площадка, площадки вдоль восточной границы, въезд в паркинг
  small('sand', 27.4, 36.5, 0.1, 0.16, -46, -7); small('wallLight', 27.6, 36.4, 3.4, 3.7, -45, -30); m.range(-45, -31, 4.6).forEach((z) => [27.8, 36].forEach((x) => small('pole', x, x + 0.2, 0.1, 3.4, z, z + 0.2)));
  m.play(32, -26, -12); small('sand', 27.4, 32, 0.1, 0.16, 32, 63); m.play(29.8, 35, 58);
  small('unit', 24.6, 30.6, 0.1, 0.2, 0, 31); [24.4, 30.6].forEach((x) => small('wall', x, x + 0.3, 0.1, 1.3, 0, 31)); small('wall', 24.4, 30.9, 0.1, 3.4, 27, 31);
  m.cafe([...m.range(-42, -21, 7), ...m.range(5, 54, 8)].map((z) => [-17.2, z]));
  addYard(m, {
    benches: [[-20.5, -36, 0], [-20.5, 14, 0], [-20.5, 40, 0]], lamps: [...m.range(-50, 54, 17).map((z) => [-23.4, z]), [14.6, -40], [14.6, -14], [14.6, 14], [14.6, 42]],
    conifers: [[11.5, -44], [11.5, -14], [11.2, 26], [11.2, 52]], shrubs: [[11.5, -37], [11.5, -24], [-6, -13.4], [2, -13.4], [11.2, 4], [11.2, 20], [11.2, 34], [11.2, 47], [-27, -20], [-27, 4], [-27, 30]],
    trees: [...m.range(-54, 54, 9).flatMap((z, i) => (z > -11 && z < -2 ? [] : [[-29.4 + (i % 2) * 2.4, z]])), [-19, -31], [-19, -12.5], [-19, 1], [-18.6, 23], [-18.4, 49], [-10, -51.5], [-2, -52], [7, -51.5], [11.5, -30.5], [11.4, 9], [11.2, 37]],
  });
  return m.finish();
}

// GENEVA: белый дом вдоль Тимирязева, терракотовый вдоль Рыскулова, между ними магазины с террасой на крыше
export function buildGeneva() {
  const m = setup(GENEVA, { podium: 8.4, bay: 3.3, pier: 1.5, belt: 3, crown: 3.2, wide: 2 }), { small, face } = m;
  const { top } = m.house(14, 35, -23.9, 27.5, 14, 'white', 'brick');
  m.house(-37.2, -6, -22, -3, 14, 'wall', 'brick', 2);
  m.sign(28, top - 1.7, -24.6, Math.PI, 'white', 'ink'); m.sign(35.7, top - 1.7, -17, Math.PI / 2, 'white', 'ink'); m.sign(-37.9, top - 1.7, -12.5, -Math.PI / 2);

  const P = { x1: -6, x2: 14, z1: -21.4, z2: -9.2 }, w = P.x2 - P.x1;
  [[P.z1, Math.PI, 31], [P.z2, 0, 57]].forEach(([z, turn, seed]) => {
    face((theme) => sheet(w, 0, 7.6, (rect) => m.shops(rect, GENEVA[theme], theme === 'night', w, false, seeded(seed))), w, 0, 7.6, (P.x1 + P.x2) / 2, z, turn, 0.95);
    const [near, far] = turn ? [z - 0.7, z] : [z, z + 0.7];
    m.range(P.x1, P.x2, w / 3).forEach((x) => small('brick', x - 0.7, x + 0.7, 0, 7.6, near, far));
    small('brick', P.x1, P.x2, 7.5, 8.6, near, far); small('pole', P.x1, P.x2, 9.5, 9.6, near + 0.3, near + 0.4);
  });
  small('roof', P.x1, P.x2, 7.6, 8, P.z1, P.z2);
  [-2, 4, 10].forEach((x) => { small('white', x - 1.5, x + 1.5, 10.5, 10.7, -17, -14); small('pole', x - 0.06, x + 0.06, 8, 10.5, -15.6, -15.5); });

  // участок по генплану
  m.ground('paving', -42, 45, -34, 31, 0.08);
  m.ground('road', -43.5, -37.8, -40, 6, 0.12); m.ground('road', -42, 6, 5, 14, 0.12); m.ground('road', 0.5, 6, -7, 26, 0.12);
  [[-37, -23, -3, 3.6], [-19.5, 0, -3, 3.6], [6.4, 14, -7, 27.5], [3, 35, 28.2, 31.5], [-42, -30, 16, 25]].forEach(([x1, x2, z1, z2]) => small('sand', x1, x2, 0.1, 0.16, z1, z2));
  // навесы над площадками во дворе
  [[-37, -23, -2.4, 3.6], [-19.5, 0, -2.4, 3.6], [6.6, 13.2, -7, 11], [6.6, 13.2, 14.5, 27]].forEach(([x1, x2, z1, z2]) => {
    m.range(x1, x2 - 0.4, 1.6).forEach((x) => small('wallLight', x, x + 0.4, 3.2, 3.4, z1, z2));
    [x1, x2 - 0.2].forEach((x) => [z1, z2 - 0.2].forEach((z) => small('pole', x, x + 0.2, 0.1, 3.2, z, z + 0.2)));
  });
  m.play(-37.5, 18, 23);
  parkingRow(small, seeded(2210), -48.6, -24.5, 3);
  parkingRow((name, a, b, y1, y2, c, d) => small(name, c, d, y1, y2, a, b), seeded(4), 14.2, -42, -31);
  small('unit', -29, -8, 0.1, 0.2, 16.6, 24); [16.3, 24].forEach((z) => small('brick', -29, -8, 0.1, 1.3, z, z + 0.3)); small('brick', -29, -25, 0.1, 3.4, 16.3, 24.3); // въезд в паркинг
  m.lawns([[-34, -1, -34, -28.5], [-34, 0, -38.5, -36], [7, 35, -34, -28.5], [7, 44, -38.5, -36], [40, 44, -33, -27], [39.5, 44.5, -20, 1], [39.5, 44.5, 6, 24], [48, 52.5, -34, 40], [-25, 0, 25, 28]]);
  m.cafe([...m.range(-32, -8, 8).map((x) => [x, -25]), [0, -24.6], [8, -24.6], ...m.range(-16, 24, 8).map((z) => [37.6, z])]);
  addYard(m, {
    benches: [[-30, 0.6, Math.PI / 2], [-10, 0.6, Math.PI / 2], [10, 2, 0], [10, 20, 0]], lamps: [...m.range(-33, 33, 16.5).map((x) => [x, -27.2]), ...m.range(-24, 26, 16).map((z) => [38.6, z]), [-30, 15], [-6, 15], [1, 24]],
    conifers: [...m.range(-28, -6, 11).map((x) => [x, -29.6]), [12, -29.6], [40.6, -10], [40.6, 14]], shrubs: [...m.range(-32, -4, 7).map((x) => [x, -32.4]), ...m.range(10, 33, 7).map((x) => [x, -32.4]), [42, -16], [42, -3], [42, 9], [42, 20]],
    trees: [...m.range(-31, -3, 7).map((x) => [x, -31]), ...m.range(10, 34, 8).map((x) => [x, -31]), ...m.range(-18, 22, 8).map((z) => [43, z]), ...m.range(-30, 36, 9).map((z) => [50.2, z]), [42, -30], [-20, 26.5], [-10, 26.5], [-3, 26.5]],
  });
  return m.finish();
}

// три дома на общем участке: бордовый 25 этажей и зелёный 21 стоят на улицу, между ними торговый этаж, чёрный 21 — в глубине
export function buildBaytik() {
  const m = setup(BAYTIK, { podium: 4.8, bay: 3, pier: 1.1, belt: 4, crown: 6.6, wide: 2 }), { small, face } = m;
  // здесь внизу один торговый этаж, а house вычитает два — отсюда +1
  m.house(-43.8, -22.8, -36.3, -7.5, 25 + 1);
  m.house(23.1, 44.1, -36.4, 5.6, 21 + 1, 'green');
  m.house(-29.9, -8.9, 15.3, 64.3, 21 + 1, 'black', 'black', 7);

  const P = { x1: -22.8, x2: 23.1, z1: -36.1, z2: -14.8 }, w = P.x2 - P.x1;
  [[P.z1, Math.PI, 71], [P.z2, 0, 83]].forEach(([z, turn, seed]) => {
    face((theme) => sheet(w, 0, 4.8, (rect) => m.shops(rect, BAYTIK[theme], theme === 'night', w, false, seeded(seed))), w, 0, 4.8, (P.x1 + P.x2) / 2, z, turn, 0.95);
    const [near, far] = turn ? [z - 0.7, z] : [z, z + 0.7];
    m.range(P.x1, P.x2, w / 8).forEach((x) => small('wall', x - 0.6, x + 0.6, 0, 4.8, near, far));
    small('wall', P.x1, P.x2, 4.7, 5.8, near, far);
  });
  small('roof', P.x1, P.x2, 4.8, 5.1, P.z1, P.z2);
  small('lawn', P.x1 + 2, P.x2 - 2, 5.1, 5.4, P.z1 + 1, P.z1 + 8); // зелёная кровля вдоль улицы

  // участок по генплану
  [[-52, 53, -64, 8], [-46, 44, 8, 50], [-33, 10, 50, 82]].forEach(([x1, x2, z1, z2]) => m.ground('paving', x1, x2, z1, z2, 0.08));
  [[-51, 53, -62.5, -45.5], [-49, 8.5, -2, 4.5], [2, 8.5, -11, 80], [8.5, 50, 15, 21]].forEach(([x1, x2, z1, z2]) => m.ground('road', x1, x2, z1, z2, 0.12));
  [-62.2, -50.5].forEach((z, i) => parkingRow((name, a, b, y1, y2, c, d) => small(name, c, d, y1, y2, a, b), seeded(90 + i), z, -50, 51));
  [[8.8, 20, -1, 14], [23, 44, 6.6, 13.6], [9, 36, 22, 49.5]].forEach(([x1, x2, z1, z2]) => small('sand', x1, x2, 0.1, 0.16, z1, z2));
  m.play(14, 1, 8); m.play(16, 26, 44); m.play(28, 26, 44);
  m.lawns([[-44, -23, -44, -39.8], [-20, -1.5, -44, -39.8], [1.5, 20, -44, -39.8], [23, 44, -44, -39.8], [-52, -47, -36, -6], [47, 52, -37, 2], [-43, -23.5, -6.6, -4.4], [-20, 1, -13.6, -5], [9.5, 20, -13.6, -5],
    [-29, -1.5, 8, 14], [-7, -0.5, 18, 36], [-7, -0.5, 39, 60], [-45, -33.5, 9, 26], [-41, -33.5, 32, 48], [-28, 0, 67, 80]]);
  m.cafe([...m.range(-40, 40, 10).map((x) => [x, -38]), ...m.range(20, 60, 10).map((z) => [-32, z])]);
  addYard(m, {
    benches: [[10, -3, 0], [21, 10, 0], [10, 30, 0], [10, 42, 0], [-32, 29, 0]], lamps: [...m.range(-45, 45, 18).map((x) => [x, -38.6]), ...m.range(-30, 0, 15).map((z) => [46, z]), ...m.range(12, 66, 18).map((z) => [0.8, z]), [22, 24], [22, 47]],
    conifers: [[-49.5, -30], [-49.5, -12], [49.5, -30], [49.5, -8], [-39, 14], [-14, 73]], shrubs: [...m.range(-42, -25, 6).map((x) => [x, -42]), ...m.range(25, 43, 6).map((x) => [x, -42]), [-18, -7], [-10, -7], [12, -7], [-4, 22], [-4, 44], [-22, 70]],
    trees: [...m.range(-18, -3, 5).map((x) => [x, -42]), ...m.range(3, 19, 5).map((x) => [x, -42]), ...m.range(-34, -8, 8).map((z) => [-49.5, z]), ...m.range(-34, 0, 8).map((z) => [49.5, z]), ...m.range(-26, -4, 7).map((x) => [x, 11]), ...m.range(20, 58, 8).map((z) => [-4, z]), [-14, -10], [-5, -10], [15, -10], [-42, 12], [-39, 20], [-37, 36], [-37, 44], [-24, 76], [-14, 69], [-6, 75]],
  });
  return m.finish();
}
