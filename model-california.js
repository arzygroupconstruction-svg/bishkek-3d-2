// 3D-модель CALIFORNIA: семь блоков, два садика и двор.
// План — по генплану М1:500 (сетка координат в чертеже), фасады — по рендерам, высота — оценка по числу этажей.
// Оси модели: -x — к ул. Садырбаева, +z — на юг.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';
import { seeded, sheet, createKit, addYard } from './model-kit.js';

const FLOOR = 3.2;
const GROUND = 4;                                  // первый этаж
const CROWN = 4.4;                                 // открытый венец над кровлей
const level = (n) => GROUND + (n - 1) * FLOOR;     // верх n-го этажа

const COLORS = {
  day: {
    brick: '#b0654c', brickDark: '#7f4535', stone: '#6d6a6b', stoneDark: '#4c4a4d', green: '#2f9079', greenDark: '#1f6656', greenLight: '#46ab93',
    panel: '#3f444f', panelLight: '#545a66', glass: ['#93a9ba', '#adbdc8', '#75899a', '#cbc4b2'], shade: '#36414e', frame: '#23262d',
    roof: '#43474e', unit: '#667688', paving: '#cbc5bb', road: '#7b7d83', stripe: '#ebe9dd', lawn: '#668a4b', deck: '#d9cdb8', play: '#d9763f', blue: '#4a94c4', yellow: '#e3b64a',
    glassBox: '#5d7f93', frame1: '#23262d', pole: '#4a4d54', umbrella: '#f4f1ea', lamp: '#f3cfa0', led: '#efd3a4', sign: '#fffaf0',
    car1: '#e8e8e6', car2: '#3a3f47', car3: '#8d2f2b', car4: '#3d5f86',
  },
  night: {
    brick: '#7a3f30', brickDark: '#43231c', stone: '#3f3f47', stoneDark: '#26262d', green: '#1c6d5e', greenDark: '#103f38', greenLight: '#2b9580',
    panel: '#1d212b', panelLight: '#2a2f3b', glass: ['#ffe4b0', '#ffd798', '#fff1d4', '#e9efff'], shade: '#222a39', frame: '#12141a',
    roof: '#1a1d24', unit: '#2b3442', paving: '#2f2e33', road: '#1f2128', stripe: '#77756c', lawn: '#1f2c22', deck: '#45403a', play: '#6a3a22', blue: '#22405f', yellow: '#6b5626',
    glassBox: '#7d8a80', frame1: '#0d0f13', pole: '#15161b', umbrella: '#8b8578', lamp: '#ffd092', led: '#ffcf8c', sign: '#fff3d8',
    car1: '#6d6f74', car2: '#15171c', car3: '#431a19', car4: '#1d2c40',
  },
};

const range = (from, to, step) => Array.from({ length: Math.floor((to - from) / step + 0.001) + 1 }, (_, i) => from + i * step);

// остекление эркеров: четыре варианта комнат и тёмный
const bayGlass = (theme, number) => sheet(3.2, 0, 2.6, (rect) => {
  const c = COLORS[theme];
  rect(0, 0, 3.2, 2.6, c.frame);
  [0.07, 1.11, 2.15].forEach((u) => rect(u, 0.08, 0.98, 2.44, number ? c.glass[number % 4] : c.shade));
});
Object.keys(COLORS).forEach((theme) => { [0, 1, 2, 3].forEach((i) => { COLORS[theme][`bay${i}`] = bayGlass(theme, 60 + i); }); COLORS[theme].bayDark = bayGlass(theme, 0); });

export function buildCalifornia() {
  const kit = createKit(COLORS);
  const { themed, basic, add, block, small, face, line, finish } = kit;
  let seed = 7300;

  const sides = (x1, x2, z1, z2) => ({
    east: { turn: Math.PI / 2, width: z2 - z1, at: (u, out) => [x2 + out, z2 - u], shade: 1 },
    west: { turn: -Math.PI / 2, width: z2 - z1, at: (u, out) => [x1 - out, z1 + u], shade: 0.9 },
    south: { turn: 0, width: x2 - x1, at: (u, out) => [x1 + u, z2 + out], shade: 0.95 },
    north: { turn: Math.PI, width: x2 - x1, at: (u, out) => [x2 - u, z1 - out], shade: 0.84 },
  });
  const boxAt = (side, color, u1, u2, h1, h2, from, to) => {
    const [ax, az] = side.at(u1, from);
    const [bx, bz] = side.at(u2, to);
    small(color, Math.min(ax, bx), Math.max(ax, bx), h1, h2, Math.min(az, bz), Math.max(az, bz));
  };
  const edge = (side, h, out, thick) => {
    const [ax, az] = side.at(0, out);
    const [bx, bz] = side.at(side.width, out);
    line((ax + bx) / 2, h, (az + bz) / 2, Math.abs(bx - ax) + 0.08, thick, Math.abs(bz - az) + 0.08);
  };

  // тёмная стена: в каждой ячейке окно — панель — окно
  const wall = (theme, width, floors, bays, number) => sheet(width, -1, level(floors), (rect) => {
    const c = COLORS[theme], night = theme === 'night', rnd = seeded(number), bay = width / bays;
    rect(0, -1, width, level(floors) + 1, c.panel);
    for (let i = 0; i < bays; i++) {
      const u = i * bay + 0.85, inner = bay - 1.7, w = inner * 0.34;
      rect(u + w + 0.15, 0, inner - 2 * w - 0.3, level(floors), c.panelLight);
      for (let n = 1; n <= floors; n++) {
        const h = n === 1 ? 0.2 : level(n - 1) + 0.55, high = n === 1 ? GROUND - 0.7 : FLOOR - 0.95;
        [u, u + inner - w].forEach((at) => {
          rect(at - 0.1, h - 0.1, w + 0.2, high + 0.2, c.frame);
          rect(at, h, w, high, n === 1 || !night || rnd() < 0.6 ? c.glass[Math.floor(rnd() * 4)] : c.shade);
          rect(at + w * 0.52, h, 0.09, high, c.frame);
        });
      }
    }
  });

  // зелёный венец с арками (или кирпичный с прямыми проёмами рисуется пилонами)
  const material = (key, k) => {
    const m = basic();
    themed.push((theme) => m.color.set(COLORS[theme][key]).multiplyScalar(theme === 'night' ? 0.55 + 0.45 * k : k));
    return m;
  };
  function arches(side, bays, roof, top, solid) {
    const w = side.width, bay = w / bays, shape = new THREE.Shape();
    [[-1.1, 0], [w + 1.1, 0], [w + 1.1, top - roof], [-1.1, top - roof]].forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
    for (let i = 0; i < bays; i++) {
      if (i === solid) continue;
      const a = i * bay + 0.85, b = (i + 1) * bay - 0.85, r = (b - a) / 2, spring = Math.max(0.1, top - roof - 0.9 - r);
      const hole = new THREE.Path();
      hole.moveTo(a, 0.02); hole.lineTo(b, 0.02); hole.lineTo(b, spring);
      hole.absarc((a + b) / 2, spring, r, 0, Math.PI, false);
      hole.lineTo(a, 0.02);
      shape.holes.push(hole);
    }
    const mesh = add(new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 1.1, bevelEnabled: false, curveSegments: 14 }),
      [material('green', side.shade), material('greenDark', 1)]));
    const [x, z] = side.at(0, 0);
    mesh.position.set(x, roof, z);
    mesh.rotation.y = side.turn;
  }

  const sign = (side, u, h, width, height, lines, out = 1.16) => {
    const [x, z] = side.at(u, out);
    const mat = basic({ transparent: true, depthWrite: false });
    const cache = {};
    themed.push((theme) => {
      mat.map = cache[theme] ||= sheet(width, 0, height, (rect, text) => lines.forEach(([value, at, size]) => text(value, width / 2, at, size, COLORS[theme].sign)));
      mat.needsUpdate = true;
    });
    const mesh = add(new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat));
    mesh.position.set(x, h, z);
    mesh.rotation.y = side.turn;
  };
  const ARZY = [['ARZY', 1.95, 2.2]];
  const NAME = [['CALIFORNIA', 1.25, 1.34]];

  // signs: { сторона: ['ARZY' | 'NAME', номер ячейки] }
  function tower(x1, x2, z1, z2, { floors = 17, base = 'brick', green = false, bays = 4, signs = {} }) {
    const all = sides(x1, x2, z1, z2), roof = level(floors), top = roof + CROWN + (green ? 0.8 : 0);
    const belts = [4, 8, 12].map(level), split = belts[2];
    Object.entries(all).forEach(([name, side]) => {
      const long = name === 'east' || name === 'west', n = long ? bays : 3, bay = side.width / n, w = side.width;
      const number = seed += 17, [x, z] = side.at(w / 2, 0);
      face((t) => wall(t, w, floors, n, number), w, -1, roof, x, z, side.turn, side.shade);
      const solid = signs[name] ? signs[name][1] : -1;
      const high = green ? split : top;
      for (let i = 0; i <= n; i++) {
        const u = i * bay, corner = i === 0 || i === n, u1 = corner && !i ? -0.6 : u - 0.75, u2 = corner && i ? w + 0.6 : u + 0.75;
        boxAt(side, base, u1, u2, -1, high, 0, 0.6);
        if (green) boxAt(side, 'green', corner && !i ? -1.1 : u - 0.85, corner && i ? w + 1.1 : u + 0.85, split, roof, 0, 1.1);
        // светильники на пилонах у поясов
        [...belts, ...(green ? [roof - 5] : [])].forEach((h) => { const o = green && h >= split ? 1.1 : 0.6; boxAt(side, 'lamp', u - 0.16, u + 0.16, h + 1.2, h + 1.75, o, o + 0.14); });
      }
      belts.slice(0, green ? 2 : 3).forEach((h) => boxAt(side, base, -0.7, w + 0.7, h - 0.45, h + 0.45, 0, 0.72));
      if (green) {
        boxAt(side, 'greenLight', -1.25, w + 1.25, split - 0.6, split + 0.6, 0, 1.25);
        edge(side, split - 0.7, 1.2, 0.09);
        arches(side, n, roof, top, solid);
      } else {
        boxAt(side, base, -0.7, w + 0.7, top - 1.1, top, -0.5, 0.72);
        if (solid >= 0) boxAt(side, base, solid * bay, (solid + 1) * bay, roof - 0.3, top, 0, 0.62);
      }
      edge(side, top + 0.05, green ? 1.05 : 0.65, 0.08);
      // на торцах — остеклённые балконы-эркеры
      if (!long) [bay * 0.5, w - bay * 0.5].forEach((u) => {
        const paint = green ? [[0, split, base === 'brick' ? 'brickDark' : 'stoneDark'], [split, roof, 'greenDark']] : [[0, roof, base === 'brick' ? 'brickDark' : 'stoneDark']];
        paint.forEach(([from, to, color]) => {
          for (let f = 2; f <= floors; f++) {
            const h = level(f - 1);
            if (h < from - 0.1 || h >= to - 0.1) continue;
            boxAt(side, color, u - 1.75, u + 1.75, h, h + 0.55, 0, 1.7);
            const [bx, bz] = [side.at(u - 1.6, 0), side.at(u + 1.6, 1.5)];
            small(seedLit() ? `bay${f % 4}` : 'bayDark', Math.min(bx[0], bz[0]), Math.max(bx[0], bz[0]), h + 0.55, h + FLOOR, Math.min(bx[1], bz[1]), Math.max(bx[1], bz[1]));
          }
        });
      });
      if (signs[name]) sign(side, (solid + 0.5) * bay, top - (green ? 1.9 : 2.1), 8.6, green && signs[name][0] === 'NAME' ? 2.5 : 3.3, signs[name][0] === 'NAME' ? NAME : ARZY, green ? 1.16 : 0.78);
    });
    small('roof', x1, x2, roof, roof + 0.3, z1, z2);
    const rnd = seeded(seed);
    for (let i = 0; i < (x2 - x1) * (z2 - z1) / 70; i++) {
      const x = x1 + 3 + rnd() * (x2 - x1 - 7), z = z1 + 3 + rnd() * (z2 - z1 - 7);
      small('unit', x, x + 1 + rnd() * 1.6, roof + 0.3, roof + 1.4 + rnd(), z, z + 0.8 + rnd() * 2.4);
    }
  }
  const lights = seeded(515);
  const seedLit = () => lights() < 0.55;

  tower(-67.5, -48, -26.9, 1.3, { signs: { west: ['ARZY', 3], north: ['ARZY', 0] } });                          // блок 1
  tower(-67.5, -48, 6.5, 34.7, { green: true, signs: { west: ['NAME', 3], south: ['ARZY', 2] } });              // блок 2
  tower(-14.4, 5, -48, -19.6, { green: true });                                                                // блок 3
  tower(-14.5, 5.1, -9.7, 46.6, { base: 'stone', bays: 8 });                                                   // блок 4
  tower(36.4, 58.1, -48.8, -19.3, { floors: 20, base: 'stone', green: true, signs: { east: ['NAME', 3] } });    // блок 5
  tower(38.6, 57.9, -14.7, 13.5, {});                                                                          // блок 6
  tower(38.4, 57.9, 18.3, 46.6, { green: true, signs: { east: ['ARZY', 0] } });                                // блок 7

  // перемычки между блоками: витрины и терраса
  const shops = (theme, width, top, number) => sheet(width, 0, top, (rect) => {
    const c = COLORS[theme], rnd = seeded(number);
    rect(0, 0, width, top, c.panel);
    for (let u = 0.3; u < width - 1; u += 2) rect(u, 0.3, Math.min(1.7, width - u - 0.3), top - 1.2, c.glass[Math.floor(rnd() * 4)]);
  });
  [[-67, -48.4, 1.3, 6.5, 7.4], [-14, 4.6, -19.6, -9.7, 4.6], [38.8, 57.6, -19.3, -14.7, 4.6], [38.8, 57.6, 13.5, 18.3, 4.6]].forEach(([x1, x2, z1, z2, top], k) => {
    block('panel', x1, x2, -1, top, z1, z2);
    const all = sides(x1, x2, z1, z2);
    ['east', 'west'].forEach((name) => {
      const side = all[name], [x, z] = side.at(side.width / 2, 0.05);
      face((t) => shops(t, side.width, top, 40 + k), side.width, 0, top, x, z, side.turn, side.shade);
      boxAt(side, 'brick', 0, side.width, top - 0.6, top + 0.5, 0, 0.5);
      edge(side, top - 0.7, 0.55, 0.07);
    });
    small('deck', x1 + 0.6, x2 - 0.6, top, top + 0.15, z1, z2);
  });

  // садики: зелёные и серые вертикальные полосы
  const nursery = (theme, width, number) => sheet(width, 0, 10.6, (rect) => {
    const c = COLORS[theme], rnd = seeded(number);
    rect(0, 0, width, 10.6, c.panelLight);
    for (let u = 0; u < width; u += 2.4) {
      rect(u, 0, 1.15, 10.6, c.green);
      [0.5, 3.9, 7.2].forEach((h) => rect(u + 1.3, h, 0.95, 2.5, theme === 'night' && rnd() < 0.4 ? c.shade : c.glass[Math.floor(rnd() * 4)]));
      if (rnd() < 0.55) rect(u + 0.5, 3 + rnd() * 3, 0.14, 4, c.lamp);
    }
  });
  [[-43.8, -31.8, -54.8, -36.8], [45, 70, 56.2, 66.2]].forEach(([x1, x2, z1, z2], k) => {
    block('greenDark', x1, x2, -1, 10.6, z1, z2);
    Object.values(sides(x1, x2, z1, z2)).forEach((side) => {
      const [x, z] = side.at(side.width / 2, 0.05);
      face((t) => nursery(t, side.width, 90 + k), side.width, 0, 10.6, x, z, side.turn, side.shade);
      boxAt(side, 'green', -0.3, side.width + 0.3, 10.2, 11.3, -0.3, 0.3);
      edge(side, 11.35, 0.25, 0.07);
    });
    small('roof', x1, x2, 10.6, 10.75, z1, z2);
  });

  // входы в подземный паркинг и лестницы
  [[5.7, 11.5, -17.5, -14.6], [5.8, 11.8, 12.6, 15.5], [-47.4, -41.6, 4.8, 7.6], [-47.4, -41.5, 23.2, 26], [58.6, 64.4, -8, -5], [58.6, 64.4, 12.6, 15.4]]
    .forEach(([x1, x2, z1, z2]) => { block('glassBox', x1, x2, 0, 2.7, z1, z2); small('brick', x1 - 0.2, x2 + 0.2, 2.7, 3, z1 - 0.2, z2 + 0.2); });
  block('glassBox', -72, -48.3, 0, 3.2, -35.4, -28.4);
  small('brick', -72.2, -48.1, 3.2, 3.6, -35.6, -28.2);

  // земля: асфальт, плитка, газоны
  const ground = (color, x1, x2, z1, z2, y) => {
    const m = material(color, 1);
    const plane = add(new THREE.Mesh(new THREE.PlaneGeometry(x2 - x1, z2 - z1).rotateX(-Math.PI / 2), m));
    plane.position.set((x1 + x2) / 2, y, (z1 + z2) / 2);
  };
  ground('road', -45, 77.5, -56, 52, 0.08);
  ground('road', -72.5, -45, -36.5, 43, 0.08);
  ground('road', 21.5, 77.5, 52, 67, 0.08);
  [[-72.5, -37.5, -28, 36.5], [-22, 10.2, -48.5, 48], [27.4, 62.2, -49.5, 48], [22, 72, 53, 67]].forEach(([x1, x2, z1, z2]) => ground('paving', x1, x2, z1, z2, 0.14));
  [[10.4, 16.2, -48.5, -20.4], [10.4, 16.4, -11.7, 10.2], [10.3, 16.2, 19.3, 46], [62.4, 66.4, -48.3, -9.7], [62.2, 66, -0.8, 10.6], [62.3, 66, 19.1, 46.6],
    [-72.3, -69.8, -25.3, 2.7], [-72.3, -70, 5.5, 33], [33.6, 36, -48, -20], [34, 38, -12, 12], [-49, -44.4, -48, -37], [-31, -22, -55.5, -53.6], [-6, 76, -55.8, -54.2]]
    .forEach(([x1, x2, z1, z2]) => small('lawn', x1, x2, 0.1, 0.42, z1, z2));

  // стоянки: разметка и машины
  const rnd = seeded(2027);
  const parking = (x1, x2, z1, z2) => range(z1, z2, 2.7).forEach((z) => {
    small('stripe', x1, x2, 0.1, 0.13, z, z + 0.12);
    if (z + 2.7 > z2 || rnd() > 0.62) return;
    const color = `car${1 + Math.floor(rnd() * 4)}`, a = x1 + 0.3, b = a + 4.3;
    small(color, a, b, 0.4, 1, z + 0.5, z + 2.3);
    small('frame1', a + 1, b - 0.8, 1, 1.5, z + 0.62, z + 2.18);
  });
  parking(-29.3, -24.7, -14, 37.7); parking(22.6, 27.2, -42.8, 40.7); parking(72.3, 76.9, -53, 47);

  // детские площадки: цветное покрытие, во дворах — навес второго уровня
  const spots = (x1, x2, z1, z2, y) => {
    for (let z = z1 + 2; z < z2 - 1.5; z += 5.2) {
      const r = 1.3 + rnd() * (Math.min(x2 - x1, 7) / 2 - 1.5);
      const x = x1 + r + rnd() * (x2 - x1 - 2 * r);
      const disk = add(new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.06, 24), material(['play', 'blue', 'yellow'][Math.floor(rnd() * 3)], 1)));
      disk.position.set(x, y + rnd() * 0.04, z);
    }
  };
  [[-47.4, -37.8, -29.7, -13], [-47, -37.8, -9.7, 20.2], [-47.4, -38, 26.5, 34], [22.4, 41, 53, 66.8]].forEach(([x1, x2, z1, z2]) => {
    small('deck', x1, x2, 0.14, 0.2, z1, z2);
    spots(x1, x2, z1, z2, 0.24);
  });
  [[-21.6, -18, -47, 44], [27.8, 33, -46, 44]].forEach(([x1, x2, z1, z2]) => {
    small('deck', x1, x2, 3.1, 3.4, z1, z2);
    range(z1 + 0.4, z2, 6.4).forEach((z) => [x1 + 0.2, x2 - 0.4].forEach((x) => small('pole', x, x + 0.2, 0.1, 3.1, z, z + 0.2)));
    [x1, x2 - 0.08].forEach((x) => small('greenLight', x, x + 0.08, 3.4, 4.3, z1, z2));
    spots(x1, x2, z1, z2, 3.45);
  });

  // зонты кафе вдоль улицы и внутреннего проезда
  const cloth = material('umbrella', 1);
  const at = [...[-22, -16, -10, -4, 11, 17, 23, 29].map((z) => [-69.4, z]), ...[-44, -34, -24, 22, 32, 42].map((z) => [60.4, z])];
  const umbrellas = add(new THREE.InstancedMesh(new THREE.ConeGeometry(1.5, 0.7, 8), cloth, at.length));
  at.forEach(([x, z], i) => {
    umbrellas.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 2.8, z));
    small('pole', x - 0.05, x + 0.05, 0.1, 2.6, z - 0.05, z + 0.05);
  });

  addYard({ themed, basic, add }, {
    benches: [[-36.5, -24, 0], [-36.5, 0, 0], [-36.5, 12, 0], [8.2, -30, 0], [8.2, 2, 0], [8.2, 30, 0]],
    lamps: [[-36.8, -18], [-36.8, 6], [-36.8, 30], [8, -40], [8, -4], [8, 24], [17.5, -34], [17.5, 0], [17.5, 34], [67.4, -40], [67.4, 0], [67.4, 36], [-73, -12], [-73, 20]],
    pergolas: [],
    conifers: [[-71, -20], [-71, 0], [-71, 10], [-71, 30], [64, -30], [64, 30]],
    shrubs: [[12, -44], [14, -36], [12, -26], [14, -8], [12, 5], [14, 22], [12, 34], [14, 43], [35, -40], [36, 0], [64, -44], [64, -20], [64, 5], [64, 40], [-47, -40]],
    trees: [[13, -42], [13, -32], [13.5, -23], [13, -8], [13.5, 0], [13, 7], [13, 23], [13, 32], [13, 41], [64.3, -42], [64.3, -34], [64.3, -24], [64.3, -14], [64, 4], [64, 23], [64, 34], [64, 43],
      [-71.2, -12], [-71.2, -5], [-71.2, 16], [-71.2, 24], [-47, -44], [-28, -54.6], [8, -55], [22, -55], [36, -55], [50, -55], [64, -55], [24, 65], [32, 65.5], [40, 65]],
  });

  return finish();
}
