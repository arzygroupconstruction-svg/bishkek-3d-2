// 3D-модель жилого дома ONIS по эскизному проекту и рендерам.
// Локальные оси: +z — фасад на ул. Тыныстанова, -x — северный (бирюзовый) торец, +x — южный (кирпичный).
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';
import { seeded, sheet, pane, sconce, createKit, addYard } from './model-kit.js';

const W = 43.2;                 // длинные фасады
const D = 21;                   // торцы
const HX = W / 2, HZ = D / 2;
const BASE = 8.4;               // два торговых этажа
const FLOOR = 3.3;
const LEVELS = Array.from({ length: 12 }, (_, i) => BASE + i * FLOOR); // 3–14 этажи
const CORNICES = [8.4, 15, 21.6, 28.2, 34.8, 41.4, 48];
const SPLIT = 25.4;             // где бирюза переходит в кирпич (метры от северного угла)
const TEAL_TOP = 50;
const CROWN = 53.5;
const BRICK_TOP = 51.3;
const BAY = { width: 13.6, depth: 1.2 }; // выступ на торцах
// позиции вдоль фасада на проспект, метры от северного угла
const WINDOWS = [2.68, 6.09, 9.54, 12.98, 16.4, 19.85, 23.29, 26.7, 30.15, 33.6, 36.98, 40.4];
const PILASTERS = [0.3, 4.46, 11.5, 18.4, 25.3, 28.8, 32.2, 35.6, 38.9, 42.9];
const SHOP_PILASTERS = [0.3, 7.9, 14.9, 21.9, 28.7, 35.5, 42.9];

const COLORS = {
  day: {
    teal: '#2f8d97', tealJoint: '#267780', tealTrim: '#56a8ad', brick: '#9a5843', bricks: ['#844734', '#ac6a53', '#8f503c', '#b3735a'],
    brickTrim: '#b58a7c', spandrel: '#2b303d', glass: ['#8ea5ba', '#9db3c5', '#7e95aa'], frame: '#222329', rail: '#33343a',
    roof: '#64666d', led: '#efe0bd', sconce: '#ffdcae', brand: '#ffffff', sign: '#f6ecd4', dark: '#2a2b30',
    play: '#4f86c0', toy: '#c25c52', wood: '#8e4f3c', ground: '#8d8e90',
  },
  night: {
    teal: '#1c545e', tealJoint: '#143f47', tealTrim: '#3a858c', brick: '#57302a', bricks: ['#4a2823', '#653a31', '#512c26', '#6b4035'],
    brickTrim: '#80594e', spandrel: '#151722', glass: ['#fff1d0', '#ffe2a8', '#ffd58f'], frame: '#2a231d', rail: '#121318',
    roof: '#22242c', led: '#ffdfa8', sconce: '#ffd190', brand: '#fff0d0', sign: '#ffe6ae', dark: '#17181d',
    play: '#203a58', toy: '#4d2723', wood: '#3a221d', ground: '#2a2c34',
  },
};

function brickwork(rect, c, rnd, u, h, width, height) {
  rect(u, h, width, height, c.brick);
  for (let y = h; y < h + height - 0.15; y += 0.22) {
    for (let x = u - rnd() * 0.5; x < u + width; x += 0.55) {
      const from = Math.max(x, u);
      const to = Math.min(x + 0.45, u + width);
      if (rnd() < 0.55 && to > from) rect(from, y, to - from, 0.16, c.bricks[Math.floor(rnd() * c.bricks.length)]);
    }
  }
}

function tealPanels(rect, c, u, h, width, height) {
  rect(u, h, width, height, c.teal);
  for (let x = u + 0.85; x < u + width; x += 0.86) rect(x, h, 0.04, height, c.tealJoint);
  for (let y = h + 1.65; y < h + height; y += 1.65) rect(u, y, width, 0.03, c.tealJoint);
}

// длинные фасады: проспект (yard = false) и двор. u — слева направо для зрителя.
function longFacade(theme, yard, from, to, top) {
  const c = COLORS[theme];
  const night = theme === 'night';
  return sheet(to - from, -1, top, (rect0, text0) => {
    const rect = (u, h, w, height, color) => rect0(u - from, h, w, height, color);
    rect.light = (u, h, color) => rect0.light(u - from, h, color);
    const text = (value, u, h, size, color) => text0(value, u - from, h, size, color);
    const at = (s) => (yard ? W - s : s);
    const rnd = seeded(yard ? 2203 : 2111);
    const tealFrom = yard ? W - SPLIT : 0;
    const tealTo = yard ? W : SPLIT;
    brickwork(rect, c, rnd, from, -1, to - from, top + 1);
    if (to > tealFrom && from < tealTo) tealPanels(rect, c, tealFrom, BASE, tealTo - tealFrom, TEAL_TOP - BASE);

    LEVELS.forEach((level) => WINDOWS.forEach((s) => {
      const u = at(s) - 0.75;
      pane(rect, c, night, rnd, u, level + 0.15, 1.5, 2.2);
      rect(u, level + 2.45, 1.5, 0.75, c.spandrel);
    }));
    // решётки чердака
    WINDOWS.forEach((s) => {
      const u = at(s) - 0.7;
      rect(u, 48.3, 1.4, 1.5, c.spandrel);
      for (let x = u + 0.2; x < u + 1.4; x += 0.28) rect(x, 48.3, 0.07, 1.5, c.rail);
    });

    if (yard) {
      WINDOWS.forEach((s) => {
        pane(rect, c, night, rnd, at(s) - 0.7, 5.1, 1.4, 2.3);
        pane(rect, c, night, rnd, at(s) - 0.7, 1.1, 1.4, 2.2);
      });
      pane(rect, c, night, rnd, W / 2 - 2.2, 0.1, 4.4, 3.2, 1);
      [1, 7.8, 14.9, 21.7, 28.6, 35.5].forEach((s) => [12, 25.2, 38.4].forEach((h) => sconce(rect, c.sconce, at(s + 0.9), h)));
    } else {
      WINDOWS.forEach((s) => pane(rect, c, night, rnd, s - 0.75, 4.9, 1.5, 2.5, 0.85));
      rect(2, 0, 4.6, 4.3, c.dark); // въезд в паркинг
      for (let h = 0.5; h < 4.3; h += 0.55) rect(2, h, 4.6, 0.05, c.rail);
      [['H&N', 8.9, 10.3], ['H&N', 12.2, 13.7], ['SHOES AND BAGS', 15.7, 20.9], ['COFFEE', 22.8, 27.4],
        ['BAR', 29.6, 31.3], ['BAR', 33, 34.7], ['RESTAURANT', 36.4, 41.9]].forEach(([name, a, b]) => {
        pane(rect, c, night, rnd, a, 0.15, b - a, 2.95, 1);
        for (let x = a + 1; x < b - 0.3; x += 1) rect(x, 0.15, 0.06, 2.95, c.frame);
        rect(a - 0.1, 3.2, b - a + 0.2, 0.95, c.dark);
        text(name, (a + b) / 2, 3.67, 0.55, c.sign);
      });
      SHOP_PILASTERS.forEach((s) => sconce(rect, c.sconce, s, 2.6));
      text('ONIS', 39.2, 50.15, 1.35, c.brand);
      text('ЖИЛОЙ КОМПЛЕКС', 39.2, 49.15, 0.3, c.brand);
    }
  });
}

// торец: стена за выступом
function endWall(theme, teal) {
  const c = COLORS[theme];
  const night = theme === 'night';
  const top = teal ? TEAL_TOP : BRICK_TOP;
  return sheet(D, -1, top, (rect) => {
    const rnd = seeded(teal ? 2309 : 2411);
    brickwork(rect, c, rnd, 0, -1, D, top + 1);
    if (teal) tealPanels(rect, c, 0, BASE, D, top - BASE);
    [1.6, D - 1.6].forEach((u) => [12, 25.2, 38.4].forEach((h) => sconce(rect, c.sconce, u, h)));
    [1.8, D - 1.8].forEach((u) => [1.2, 4.9].forEach((h) => pane(rect, c, night, rnd, u - 0.6, h, 1.2, 2.2)));
  });
}

// торец: выступ с двумя колонками окон и логотипом
function endBay(theme, teal) {
  const c = COLORS[theme];
  const night = theme === 'night';
  const top = teal ? TEAL_TOP : BRICK_TOP;
  return sheet(BAY.width, -1, top, (rect, text) => {
    const rnd = seeded(teal ? 2503 : 2609);
    brickwork(rect, c, rnd, 0, -1, BAY.width, top + 1);
    if (teal) tealPanels(rect, c, 0, BASE, BAY.width, top - BASE);
    [1.9, 11.7].forEach((u) => {
      LEVELS.forEach((level) => {
        pane(rect, c, night, rnd, u - 1.1, level + 0.15, 1.02, 2.2);
        pane(rect, c, night, rnd, u + 0.08, level + 0.15, 1.02, 2.2);
      });
      [1.2, 4.9].forEach((h) => pane(rect, c, night, rnd, u - 1.1, h, 2.2, 2.2));
    });
    [6.8].forEach((u) => [12, 18.6, 25.2, 31.8, 38.4].forEach((h) => sconce(rect, c.sconce, u, h)));
    text('ARZY', BAY.width / 2, 49.1, 1.35, c.brand);
  });
}

export function buildOnis() {
  const { basic, themed, add, block, face, line, finish } = createKit(COLORS);
  const x = (s) => s - HX; // позиция от северного угла

  const teal = -HX + SPLIT / 2;
  const brick = HX - (W - SPLIT) / 2;
  face((t) => longFacade(t, false, 0, SPLIT, TEAL_TOP), SPLIT, -1, TEAL_TOP, teal, HZ, 0, 0.97);
  face((t) => longFacade(t, false, SPLIT, W, BRICK_TOP), W - SPLIT, -1, BRICK_TOP, brick, HZ, 0, 0.97);
  face((t) => longFacade(t, true, 0, W - SPLIT, BRICK_TOP), W - SPLIT, -1, BRICK_TOP, brick, -HZ, Math.PI, 0.9);
  face((t) => longFacade(t, true, W - SPLIT, W, TEAL_TOP), SPLIT, -1, TEAL_TOP, teal, -HZ, Math.PI, 0.9);

  // торцы с выступами, карнизы на них
  [-1, 1].forEach((side) => {
    const isTeal = side < 0;
    const top = isTeal ? TEAL_TOP : BRICK_TOP;
    const out = (d) => [side * HX, side * (HX + d)].sort((a, b) => a - b);
    const turn = side * Math.PI / 2;
    face((t) => endWall(t, isTeal), D, -1, top, side * HX, 0, turn, side > 0 ? 1 : 0.86);
    block(isTeal ? 'tealJoint' : 'brick', ...out(BAY.depth), -1, top - 0.02, -BAY.width / 2, BAY.width / 2);
    face((t) => endBay(t, isTeal), BAY.width, -1, top, side * (HX + BAY.depth + 0.02), 0, turn, side > 0 ? 1 : 0.86);
    CORNICES.forEach((h) => {
      block(isTeal ? 'tealTrim' : 'brickTrim', ...out(BAY.depth + 0.3), h - 0.15, h + 0.2, -BAY.width / 2 - 0.25, BAY.width / 2 + 0.25);
      block(isTeal ? 'tealTrim' : 'brickTrim', ...out(0.3), h - 0.15, h + 0.2, -HZ - 0.3, HZ + 0.3);
    });
  });

  // сетка на длинных фасадах: пилястры и карнизы
  [-1, 1].forEach((side) => {
    const z = (d) => [side * HZ, side * (HZ + d)].sort((a, b) => a - b);
    PILASTERS.forEach((s) => {
      const isTeal = s < SPLIT + 0.1;
      block(isTeal ? 'tealTrim' : 'brickTrim', x(s) - 0.24, x(s) + 0.24, BASE, isTeal ? TEAL_TOP + 0.2 : BRICK_TOP, ...z(0.34));
    });
    SHOP_PILASTERS.forEach((s) => block('brickTrim', x(s) - 0.3, x(s) + 0.3, -1, BASE, ...z(0.34)));
    CORNICES.forEach((h) => {
      if (h === BASE) return block('brickTrim', -HX - 0.3, HX + 0.3, h - 0.2, h + 0.2, ...z(0.55));
      block('tealTrim', -HX - 0.3, x(SPLIT), h - 0.15, h + 0.2, ...z(0.42));
      block('brickTrim', x(SPLIT), HX + 0.3, h - 0.15, h + 0.2, ...z(0.42));
    });
  });

  // корона над бирюзовой частью: открытые рамы
  [-HZ + 0.2, HZ - 0.2].forEach((z) => {
    [0.3, 4.46, 7.9, 11.5, 14.9, 18.4, 21.6, 25.2].forEach((s) => block('tealTrim', x(s) - 0.2, x(s) + 0.2, TEAL_TOP, CROWN, z - 0.2, z + 0.2));
    block('tealTrim', -HX, x(SPLIT), CROWN - 0.45, CROWN, z - 0.25, z + 0.25);
  });
  [-7, 0, 7].forEach((z) => block('tealTrim', -HX, -HX + 0.4, TEAL_TOP, CROWN, z - 0.2, z + 0.2));
  block('tealTrim', -HX, -HX + 0.45, CROWN - 0.45, CROWN, -HZ, HZ);

  // щит с логотипом на проспект
  block('teal', x(4.7), x(11.3), TEAL_TOP, CROWN - 0.45, HZ - 0.35, HZ + 0.05);
  face((t) => sheet(6.6, TEAL_TOP, CROWN - 0.45, (rect, text) => {
    const c = COLORS[t];
    rect(0, TEAL_TOP, 6.6, CROWN - TEAL_TOP, c.teal);
    text('ARZY', 3.3, 51.85, 1.55, c.brand);
  }), 6.6, TEAL_TOP, CROWN - 0.45, x(8), HZ + 0.07, 0, 1);

  // крыша: вальма, вентшахты и два фонаря
  block('roof', -HX, HX, 48.6, 49, -HZ, HZ);
  const roofing = basic();
  themed.push((theme) => roofing.color.set(COLORS[theme].roof).multiplyScalar(1.15));
  const hip = add(new THREE.Mesh(new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1, true).rotateY(Math.PI / 4), roofing));
  hip.scale.set(W - 1.2, 1.5, D - 1.2);
  hip.position.set(0, 49.7, 0);
  [-15, -9, -3, 3, 9, 15].forEach((px) => [-4, 4].forEach((pz) => block('dark', px - 0.5, px + 0.5, 49, 50.6, pz - 0.35, pz + 0.35)));

  // подсветка: верх и граница торговых этажей
  [-1, 1].forEach((side) => {
    line((x(SPLIT) - HX) / 2, CROWN + 0.05, side * (HZ + 0.06), SPLIT, 0.08, 0.08);
    line((x(SPLIT) + HX) / 2, BRICK_TOP, side * (HZ + 0.06), W - SPLIT, 0.08, 0.08);
    line(0, BASE - 0.3, side * (HZ + 0.55), W, 0.08, 0.08);
  });
  line(-HX - 0.06, CROWN + 0.05, 0, 0.08, 0.08, D);
  line(HX + 0.06, BRICK_TOP, 0, 0.08, 0.08, D);

  // двор: асфальт, навесы, детская площадка и ворота на Радищева
  block('ground', -16.6, 15.6, -1, 0.15, -HZ - 11.8, -HZ);
  block('ground', -8.2, 3.2, -1, 0.15, -HZ - 37, -HZ - 11.8);
  [[7, 15.4], [-16.4, -8.4]].forEach(([a, b]) => {
    block('dark', a, b, 3.1, 3.4, -HZ - 7.2, -HZ - 1.4);
    [a + 0.2, b - 0.2].forEach((px) => [-HZ - 7, -HZ - 1.6].forEach((pz) => block('dark', px - 0.1, px + 0.1, 0.1, 3.1, pz - 0.1, pz + 0.1)));
  });
  block('wood', -3.4, 2.2, 3.3, 3.55, -HZ - 5.4, -HZ);
  [-3.2, 2].forEach((px) => block('dark', px - 0.1, px + 0.1, 0.1, 3.3, -HZ - 5.2, -HZ - 5));
  block('play', -7.9, -3, 0.15, 0.28, -HZ - 35.5, -HZ - 13);
  [[-5.4, -15, 3.2], [-6, -20, 2], [-4.6, -25, 2.6], [-5.8, -31, 2.2]]
    .forEach(([px, pz, size]) => block('toy', px - size / 2, px + size / 2, 0.28, 0.36, -HZ + pz - size / 2, -HZ + pz + size / 2));
  const gate = -HZ - 37;
  [-8.2, -2.4, 3.2].forEach((px) => block('dark', px - 0.45, px + 0.45, -1, 5, gate - 0.45, gate + 0.45));
  block('dark', -8.65, 3.65, 5, 6.3, gate - 0.45, gate + 0.45);
  face((t) => sheet(12.3, 5, 6.3, (rect, text) => {
    rect(0, 5, 12.3, 1.3, COLORS[t].dark);
    text('ONIS', 6.15, 5.65, 0.9, COLORS[t].sign);
  }), 12.3, 5, 6.3, -2.5, gate - 0.47, Math.PI, 1);
  for (let px = -7.6; px < 2.8; px += 0.45) block('dark', px - 0.04, px + 0.04, -1, 3.6, gate - 0.04, gate + 0.04);
  line(-2.5, 5, gate - 0.5, 12.3, 0.07, 0.07);

  // двор: плитка, скамьи, фонари, зелень
  addYard({ themed, basic, add }, {
    pavers: [[-8.2, 3.2, -47, -12, 0.17]],
    benches: [[-1.5, -18, Math.PI / 2], [-1.5, -26, Math.PI / 2], [-1.5, -34, Math.PI / 2], [-1.5, -42, Math.PI / 2]],
    lamps: [[-8, -14], [3, -14], [-8, -24], [3, -24], [-8, -34], [3, -34], [-8, -44], [3, -44]],
    conifers: [[-10.5, -20], [-10.5, -36], [5.5, -28], [5.5, -42]],
    shrubs: [[-9, -17], [-9, -29], [-9, -41], [4.2, -20], [4.2, -32], [-6, -46], [0, -46], [3.5, -16]],
    trees: [[-11, -28], [6, -18], [6, -34]],
  });

  return finish();
}
