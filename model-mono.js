// 3D-модель жилого дома MONO по рабочему проекту (фасады, план этажа, генплан).
// Координаты в метрах: x на восток, y вверх, z на юг.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';
import { seeded, sheet, createKit, addYard } from './model-kit.js';

const W = 22.4;                 // фасады юг и север (оси 1–4)
const D = 21.5;                 // фасады запад и восток (оси А–Г)
const HX = W / 2, HZ = D / 2;
const ENTRY = 4.5;              // высота торгового этажа
const FLOOR = 3.3;
const LEVELS = Array.from({ length: 9 }, (_, i) => ENTRY + i * FLOOR); // 2–10 этажи
const ATTIC = 34.2;
const TOP = 37;
const BAY = { from: 7.45, to: 15.05, depth: 1.1 }; // выступ посередине южного и северного фасадов
const BALCONIES = [6.55, 15.95];                  // середины балконов вдоль фасада

const COLORS = {
  day: {
    light: '#ebeae6', joint: '#d6d5d0', dark: '#3c3d43', glass: ['#8ea5ba', '#9db3c5', '#7e95aa'],
    frame: '#24252a', rail: '#33343a', roof: '#6c7077', rim: '#f6f5f1', brand: '#2b2b30', gold: '#8d6c38',
    led: '#efe0bd', sconce: '#e5c48c', annex: '#2d2e33', play: '#5b95c4', wood: '#94694a', ground: '#8d8e90',
  },
  night: {
    light: '#9497a4', joint: '#838694', dark: '#23242c', glass: ['#fff1d0', '#ffe2a8', '#f6f7ff'],
    frame: '#3a3022', rail: '#15161b', roof: '#20232b', rim: '#c9ccd5', brand: '#2a2118', gold: '#4f3a18',
    led: '#ffdfa8', sconce: '#ffd190', annex: '#17181d', play: '#1f374c', wood: '#3b2b23', ground: '#2a2c34',
  },
};

function pane(rect, c, night, rnd, u, h, w, height) {
  const lit = !night || rnd() < 0.68;
  rect(u - 0.1, h - 0.1, w + 0.2, height + 0.2, c.frame);
  rect(u, h, w, height, lit ? c.glass[Math.floor(rnd() * c.glass.length)] : '#252d3f');
  rect(u + w * 0.55, h, 0.09, height, c.frame);
  rect(u, h + height * 0.24, w, 0.09, c.frame);
}

function sconce(rect, c, u, h) {
  rect.light(u, h, c.sconce);
}

// южный и северный фасады. u — метры слева направо для зрителя.
function whiteFacade(theme, south, from, to) {
  const c = COLORS[theme];
  const night = theme === 'night';
  return sheet(to - from, -1, TOP, (rect0, text0) => {
    const rect = (u, h, w, height, color) => rect0(u - from, h, w, height, color);
    rect.light = (u, h, color) => rect0.light(u - from, h, color);
    const text = (value, u, h, size, color) => text0(value, u - from, h, size, color);
    const rnd = seeded(south ? 411 : 977);
    rect(0, -1, W, TOP + 1, c.light);
    [ENTRY, ...LEVELS.filter((_, i) => i % 3 === 2).map((l) => l + FLOOR), ATTIC].forEach((h) => rect(0, h - 0.04, W, 0.08, c.joint));

    // узкие тёмные прорези: в каждом поясе из трёх этажей они смещаются
    [[1.0, 27.6, 9.4], [1.45, 30.9, 3], [2.7, 17.7, 9.9], [20.0, 27.6, 3], [21.0, 17.7, 9.9], [21.45, 27.6, 9.4],
      [1.45, 7.8, 9.9], [20.9, 4.5, 9.9], [2.9, 4.5, 3.3], [19.6, 14.4, 3.3]]
      .forEach(([u, h, height]) => rect(u - 0.1, h, 0.2, height, c.dark));

    BALCONIES.forEach((u) => LEVELS.forEach((level) => rect(u - 0.55, level, 1.1, 2.32, c.frame)));
    if (south) {
      LEVELS.forEach((level) => [3.68, 8.7, 12.07, 17.12].forEach((u) => {
        pane(rect, c, night, rnd, u, level, 1.65, 2.32);
        if (u > 7 && u < 15) { // корзины кондиционеров под центральными окнами
          rect(u, level - 0.75, 1.65, 0.65, c.rail);
          for (let x = u + 0.12; x < u + 1.6; x += 0.2) rect(x, level - 0.75, 0.05, 0.65, c.joint);
        }
      }));
      [[3.68, 1.65], [8.7, 5.05], [17.12, 1.65]].forEach(([u, w]) => pane(rect, c, night, rnd, u, 0.1, w, 3.4));
      [8.7, 12.07].forEach((u) => rect(u, ATTIC, 1.65, 1.55, c.frame));
    }
    [3.3, 8, 14.45, 19.15].forEach((u) => [3.1, 12.1, 22, 31.9].forEach((h) => sconce(rect, c, u, h)));

    const brand = night ? '#ffd9a0' : c.gold;
    text('ARZY', 3.4, 35.75, 1.5, brand);
    if (south) {
      const mono = night ? '#ffe9c4' : c.brand;
      text('mono', W - 3.1, 35.75, 1.75, mono);
      text('ЖИЛОЙ ДОМ', W - 3.1, 34.7, 0.42, mono);
    }
  });
}

// западный и восточный фасады: две тёмные панели и светлая середина
function darkFacade(theme, seed) {
  const c = COLORS[theme];
  const night = theme === 'night';
  return sheet(D, -1, TOP, (rect) => {
    const rnd = seeded(seed);
    rect(0, -1, D, TOP + 1, c.light);
    [[0.7, 6.5], [14.3, 6.5]].forEach(([u, w]) => rect(u, ENTRY, w, TOP - 0.9 - ENTRY, c.dark));
    rect(0, ENTRY - 0.04, D, 0.08, c.joint);
    rect(0, ATTIC - 0.04, D, 0.08, c.joint);
    LEVELS.forEach((level) => {
      [2.07, 5.08, 11.66, 14.85, 17.85].forEach((u) => pane(rect, c, night, rnd, u, level, 1.62, 2.32));
      rect(8.2, level, 1.7, 2.32, c.frame); // ниша с решёткой
      for (let x = 8.35; x < 9.8; x += 0.24) rect(x, level, 0.07, 2.32, c.joint);
    });
    [2.07, 5.08, 8.2, 11.66, 14.85, 17.85].forEach((u) => rect(u, ATTIC, 1.62, 1.55, c.frame));
    [3.75, 4.9, 16.55, 17.7].forEach((u) => rect(u - 0.08, ENTRY, 0.16, ATTIC + 1.4 - ENTRY, c.led));
    [[2, 4.7], [8.2, 1.7], [11.66, 1.62], [14.8, 4.7]].forEach(([u, w]) => pane(rect, c, night, rnd, u, 0.1, w, 3.4));
  });
}

// низкие тёмные пристройки: въезд в паркинг и вход
function annexFront(theme, width, height, kind) {
  const c = COLORS[theme];
  const night = theme === 'night';
  return sheet(width, -1, height, (rect, text) => {
    rect(0, -1, width, height + 1, c.annex);
    if (kind === 'parking') {
      rect(1, 0, width - 2, 3.1, '#101114');
      for (let h = 0.4; h < 3.1; h += 0.45) rect(1, h, width - 2, 0.05, '#2a2b30');
      text('ПАРКИНГ', width / 2, 3.95, 0.8, '#f1ede4');
    } else {
      for (let u = 0.6; u < width - 1.4; u += 1.25) rect(u, 0.1, 1.1, 2.8, night ? '#ffe2a8' : '#6f859a');
      text('жилой дом  mono', width / 2, 3.65, 0.75, '#f1ede4');
    }
  });
}

export function buildMono() {
  const { basic, themed, add, block, face, line, finish } = createKit(COLORS);
  const x = (u) => u - HX;

  // южный и северный фасады: крылья и выступающая середина
  [[true, 0, 1], [false, Math.PI, -1]].forEach(([south, turn, side]) => {
    [[0, BAY.from, 0], [BAY.from, BAY.to, BAY.depth], [BAY.to, W, 0]].forEach(([from, to, depth]) => {
      const middle = (from + to) / 2 - HX;
      face((t) => whiteFacade(t, south, from, to), to - from, -1, TOP, south ? middle : -middle, side * (HZ + depth), turn, south ? 0.97 : 0.9);
    });
    const z = (a, b) => [Math.min(side * a, side * b), Math.max(side * a, side * b)];
    [BAY.from, BAY.to].forEach((u) => {
      const px = south ? x(u) : -x(u);
      block('light', px - 0.05, px + 0.05, -1, TOP, ...z(HZ, HZ + BAY.depth - 0.02));
    });
    block('rim', x(BAY.from), x(BAY.to), TOP - 0.3, TOP, ...z(HZ, HZ + BAY.depth + 0.05));
    // балконы: плита и ограждение
    BALCONIES.forEach((u) => {
      const px = south ? x(u) : -x(u);
      LEVELS.forEach((level) => {
        block('light', px - 0.9, px + 0.9, level - 0.18, level, ...z(HZ, HZ + 1.15));
        block('rail', px - 0.9, px + 0.9, level + 0.95, level + 1.05, ...z(HZ + 1.05, HZ + 1.15));
        for (let k = -0.85; k <= 0.86; k += 0.34) {
          block('rail', px + k - 0.03, px + k + 0.03, level, level + 1, ...z(HZ + 1.08, HZ + 1.12));
        }
        line(px, level - 0.2, side * (HZ + 1.14), 1.8, 0.05, 0.05);
      });
    });
  });

  // западный (u растёт с севера) и восточный (u растёт с юга) фасады
  face((t) => darkFacade(t, 613), D, -1, TOP, -HX, 0, -Math.PI / 2, 0.86);
  face((t) => darkFacade(t, 829), D, -1, TOP, HX, 0, Math.PI / 2, 1);
  [-1, 1].forEach((side) => {
    const out = (d) => [Math.min(side * HX, side * (HX + d)), Math.max(side * HX, side * (HX + d))];
    const z = (u) => (side < 0 ? u - HZ : HZ - u);
    [0.7, 7.2, 14.3, 20.8].forEach((u) => block('rim', ...out(0.35), ENTRY, TOP - 0.9, z(u) - 0.18, z(u) + 0.18));
    [3.75, 4.9, 16.55, 17.7].forEach((u) => line(side * (HX + 0.08), (ENTRY + ATTIC + 1.4) / 2, z(u), 0.1, ATTIC + 1.4 - ENTRY, 0.12));
    line(side * (HX + 0.12), ENTRY - 0.3, 0, 0.1, 0.1, D);
  });

  // крыша: белый парапет и серая вальма
  block('roof', -HX, HX, TOP - 1.2, TOP - 0.7, -HZ, HZ);
  [[-HX, HX, -HZ, -HZ + 0.45], [-HX, HX, HZ - 0.45, HZ], [-HX, -HX + 0.45, -HZ, HZ], [HX - 0.45, HX, -HZ, HZ]]
    .forEach(([x1, x2, z1, z2]) => block('rim', x1, x2, TOP - 0.7, TOP, z1, z2));
  const slope = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1, true).rotateY(Math.PI / 4);
  const roofing = basic();
  themed.push((theme) => roofing.color.set(COLORS[theme].roof).multiplyScalar(1.18));
  const hip = add(new THREE.Mesh(slope, roofing));
  hip.scale.set(W - 1, 1.3, D - 1);
  hip.position.set(0, TOP - 0.1, 0);
  block('roof', -0.12, 0.12, TOP + 0.45, TOP + 0.65, -3.5, 3.5);
  [-1, 1].forEach((side) => {
    line(0, TOP + 0.05, side * HZ, W, 0.08, 0.08);
    line(side * HX, TOP + 0.05, 0, 0.08, 0.08, D);
  });

  // двор и пристройки с западной стороны
  block('ground', -27, -HX, -1, 0.2, -10.5, 11.3);
  const annex = (x1, x2, height, z1, z2, kind) => {
    block('annex', x1, x2, -1, height, z1, z2 - 0.03);
    face((t) => annexFront(t, x2 - x1, height, kind), x2 - x1, -1, height, (x1 + x2) / 2, z2, 0, 1);
    line((x1 + x2) / 2, height, z2 + 0.03, x2 - x1, 0.08, 0.08);
  };
  annex(-27, -19, 5.2, 4, 11.3, 'parking');
  annex(-19, -HX, 4.6, 8.6, 11.3, 'entrance');

  // навес над детской площадкой
  block('play', -17.6, -HX - 0.3, 0.2, 0.32, -10, -2.6);
  [-17.4, -HX - 0.6].forEach((px) => [-9.8, -2.8].forEach((pz) => block('annex', px - 0.14, px + 0.14, 0.2, 4.6, pz - 0.14, pz + 0.14)));
  block('rim', -18, -HX, 4.6, 5.1, -10.4, -2.2);
  block('roof', -17.6, -HX - 0.2, 5.1, 5.16, -10, -2.6);
  line((-18 - HX) / 2, 4.62, -2.15, 18 - HX, 0.06, 0.06);

  // перголы вдоль западной границы
  [-9.5, -6, -2.5, 1].forEach((z0) => {
    [-26.4, -23.6].forEach((px) => [z0, z0 + 2.6].forEach((pz) => block('annex', px - 0.09, px + 0.09, 0.2, 3.3, pz - 0.09, pz + 0.09)));
    for (let k = 0; k < 2.7; k += 0.42) block('wood', -26.6, -23.4, 3.3, 3.42, z0 + k, z0 + k + 0.2);
  });

  // двор: плитка, скамьи, фонари, зелень
  addYard({ themed, basic, add }, {
    pavers: [[-27, -11.3, -10.5, 4, 0.21]],
    benches: [[-14, 1, Math.PI / 2], [-14, -12.5, 0], [-23, -12.5, 0]],
    lamps: [[-12.5, -11.5], [-12.5, 3.5], [-25.5, -11.5], [-25.5, 3.5]],
    conifers: [[-27.5, -5], [-27.5, 1]],
    shrubs: [[-26, -10], [-24, -8], [-26, 2], [-13, -11], [-20, 3], [-16, 3.2]],
    trees: [[-21, -11.5]],
  });

  return finish();
}
