// 3D-модель ЖК GREY по рендерам и плану этажа: три башни на общем основании.
// Координаты в метрах: x вдоль ряда башен, y вверх, +z — фасад с узкими пилонами (юго-запад на карте),
// -z — стеклянный фасад с вывесками (северо-восток, двор).
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';
import { seeded, sheet, createKit, addYard, parkingRow } from './model-kit.js';

const W = 15.5;        // ширина башни вдоль ряда
const D = 21.5;        // глубина башни
const BASE = 8.6;      // два торговых этажа внизу
const FLOOR = 3.9;     // жилой этаж
const FLOORS = 14;     // жилых этажей
const ROOF = BASE + FLOORS * FLOOR;
const CROWN = 68;      // верх рамы над крышей
const PODIUM = 10.6;   // крыша основания между башнями
const CORNICES = [3, 6, 9];
const GAPS = [[-18.5, -3], [12.5, 18.5]];

// третья башня зеркальна двум первым
const TOWERS = [
  { x: -26.25, mirror: false, sign: 'GREY' },
  { x: 4.75, mirror: false },
  { x: 26.25, mirror: true, sign: 'ARZY' },
];

const COLORS = {
  day: {
    brick: '#55565b', speck: '#66676d', pier: '#494a50', metal: '#838b96', glass: ['#8397ab', '#96a9bb', '#74879b'],
    mullion: '#333943', slab: '#3b3d43', cornice: '#a18768', roof: '#47484e', deck: '#8f6749', green: '#6c8a58',
    sign: '#fbf0da', led: '#e9d9bd', sconce: '#e9c48a', panel: '#393b41',
    road: '#74777d', stripe: '#ebe9dd', lawn: '#5f8748', paving: '#b9b3aa', play: '#c98f7a', unit: '#2f343c', car1: '#e8e8e6', car2: '#33373e', car3: '#8d2f2b', car4: '#3d5f86',
  },
  night: {
    brick: '#2a2b34', speck: '#353640', pier: '#22232c', metal: '#4c5261', glass: ['#fff1d0', '#ffe2a8', '#f6f7ff'],
    mullion: '#4a3d2c', slab: '#1b1c23', cornice: '#57462f', roof: '#1b1d24', deck: '#3d2b22', green: '#203024',
    sign: '#ffe0ad', led: '#ffdfa8', sconce: '#ffd190', panel: '#14151b',
    road: '#1f2128', stripe: '#77756c', lawn: '#1e2c21', paving: '#2e2d32', play: '#5a3a33', unit: '#101218', car1: '#6d6f74', car2: '#15171c', car3: '#431a19', car4: '#1d2c40',
  },
};

// кирпичная крошка, чтобы стены не были плоскими
function bricks(rect, c, rnd, width, bottom, top) {
  rect(0, bottom, width, top - bottom, c.brick);
  for (let i = 0; i < width * (top - bottom) * 0.9; i++) {
    rect(rnd() * width, bottom + rnd() * (top - bottom), 0.45, 0.16, rnd() < 0.5 ? c.speck : c.pier);
  }
}

function glazing(rect, c, night, rnd, u, h, w, height, step) {
  const lit = !night || rnd() < 0.66;
  const color = lit ? c.glass[Math.floor(rnd() * c.glass.length)] : '#252d3f';
  rect(u, h, w, height, color);
  for (let x = u + step; x < u + w - 0.3; x += step) rect(x, h, 0.09, height, c.mullion);
  rect(u, h + height * 0.66, w, 0.08, c.mullion);
}

// бра на кирпичном пилоне: свет вверх и вниз
function sconce(rect, c, u, h) {
  rect.light(u, h, c.sconce);
}

// фасад задаётся расстоянием s от «стеклянного» края; flip переворачивает его для нужной стороны
const placed = (rect, width, flip) => (s, h, w, height, color) => rect(flip ? width - s - w : s, h, w, height, color);

// узкий фасад с пилонами
function pilasterFace(theme, mirror, seed) {
  const c = COLORS[theme];
  const night = theme === 'night';
  return sheet(W, BASE, ROOF, (rect) => {
    const rnd = seeded(seed);
    bricks(rect, c, rnd, W, BASE, ROOF);
    const put = placed(rect, W, mirror);
    const at = (s) => (mirror ? W - s : s);
    for (let f = 0; f < FLOORS; f++) {
      const h = BASE + f * FLOOR + 0.5;
      [[1.7, 3.2], [8.8, 2.1], [12.3, 1.8]].forEach(([s, w]) => {
        glazing((u, y, width, height, color) => put(mirror ? W - u - width : u, y, width, height, color),
          c, night, rnd, s, h, w, 2.9, 1.05);
      });
      if (f % 2 === 0) [0.8, 7.5, 14.8].forEach((s) => sconce(rect, c, at(s), h + 1.5));
    }
    [[4.95, 1], [11.05, 1]].forEach(([s, w]) => put(s, BASE, w, ROOF - BASE, c.panel));
  });
}

// широкий стеклянный фасад с балконами
function glassFace(theme, mirror, seed, sign) {
  const c = COLORS[theme];
  const night = theme === 'night';
  return sheet(W, BASE, ROOF, (rect, text) => {
    const rnd = seeded(seed);
    bricks(rect, c, rnd, W, BASE, ROOF);
    const flip = !mirror; // на этой стороне фасад виден «сзади»
    const put = placed(rect, W, flip);
    const at = (s) => (flip ? W - s : s);
    for (let f = 0; f < FLOORS; f++) {
      const h = BASE + f * FLOOR + 0.35;
      glazing((u, y, width, height, color) => put(u, y, width, height, color), c, night, rnd, 0.35, h, 8.7, 3.25, 1.45);
      [10.2, 13].forEach((s) => glazing((u, y, width, height, color) => put(u, y, width, height, color),
        c, night, rnd, s, h + 0.2, 1.1, 2.8, 0.55));
      if (f % 2 === 1) [12.1, 14.9].forEach((s) => sconce(rect, c, at(s), h + 1.6));
    }
    if (sign) {
      put(1.6, ROOF - 3.5, 6.2, 3, c.panel);
      text(sign, at(4.7), ROOF - 2, 1.75, c.sign);
    }
  });
}

// боковой фасад башни: t — расстояние от стеклянного угла
function sideFace(theme, plusSide, seed) {
  const c = COLORS[theme];
  const night = theme === 'night';
  return sheet(D, BASE, ROOF, (rect) => {
    const rnd = seeded(seed);
    bricks(rect, c, rnd, D, BASE, ROOF);
    const put = placed(rect, D, plusSide);
    const at = (t) => (plusSide ? D - t : t);
    for (let f = 0; f < FLOORS; f++) {
      const h = BASE + f * FLOOR + 0.5;
      [[1.4, 2.8], [7.4, 1.15], [9.7, 1.15], [13.6, 1.15], [18.4, 1.15]].forEach(([t, w]) => {
        glazing((u, y, width, height, color) => put(u, y, width, height, color), c, night, rnd, t, h, w, 2.8, 0.9);
      });
      if (f % 2 === 0) [5.6, 16].forEach((t) => sconce(rect, c, at(t), h + 1.5));
      else sconce(rect, c, at(12), h + 1.5);
    }
  });
}

// нижние торговые этажи и основание между башнями
function shopFace(theme, width, top, seed) {
  const c = COLORS[theme];
  return sheet(width, -2, top, (rect) => {
    const rnd = seeded(seed);
    bricks(rect, c, rnd, width, -2, top);
    const count = Math.max(1, Math.round(width / 5));
    const step = width / count;
    for (let i = 0; i < count; i++) {
      [[0.25, 3.4], [4.6, 3.2]].forEach(([h, height]) => {
        const u = i * step + 0.55;
        rect(u, h, step - 1.1, height, c.glass[Math.floor(rnd() * 2)]);
        for (let x = u + 1.2; x < u + step - 1.3; x += 1.2) rect(x, h, 0.09, height, c.mullion);
      });
    }
    rect(0, 3.8, width, 0.5, c.panel);
  });
}

export function buildGrey() {
  const kit = createKit(COLORS);
  const { block, small, face, line, finish } = kit;
  // обод вокруг башни на высоте y
  const ring = (cx, y, out, thick, name) => {
    const x1 = cx - W / 2 - out, x2 = cx + W / 2 + out, z = D / 2 + out;
    block(name, x1, x2, y, y + thick, D / 2, z);
    block(name, x1, x2, y, y + thick, -z, -D / 2);
    block(name, x1, cx - W / 2, y, y + thick, -D / 2, D / 2);
    block(name, cx + W / 2, x2, y, y + thick, -D / 2, D / 2);
  };

  TOWERS.forEach((t, i) => {
    const left = t.x - W / 2, right = t.x + W / 2;
    // координата x по расстоянию s от стеклянного края
    const x = (s) => (t.mirror ? right - s : left + s);
    const span = (s1, s2) => [Math.min(x(s1), x(s2)), Math.max(x(s1), x(s2))];

    face((th) => pilasterFace(th, t.mirror, 101 + i), W, BASE, ROOF, t.x, D / 2, 0, 0.95);
    face((th) => glassFace(th, t.mirror, 211 + i, t.sign), W, BASE, ROOF, t.x, -D / 2, Math.PI, 0.9);
    face((th) => sideFace(th, false, 307 + i), D, BASE, ROOF, left, 0, -Math.PI / 2, 0.84);
    face((th) => sideFace(th, true, 401 + i), D, BASE, ROOF, right, 0, Math.PI / 2, 1);

    // торговые этажи по кругу
    [[W, t.x, D / 2 + 0.2, 0, 0.95], [W, t.x, -D / 2 - 0.2, Math.PI, 0.9]].forEach(([w, cx, z, turn, shade], k) =>
      face((th) => shopFace(th, w + 0.4, BASE, 503 + i * 7 + k), w + 0.4, -2, BASE, cx, z, turn, shade));
    face((th) => shopFace(th, D + 0.4, BASE, 601 + i), D + 0.4, -2, BASE, left - 0.2, 0, -Math.PI / 2, 0.84);
    face((th) => shopFace(th, D + 0.4, BASE, 701 + i), D + 0.4, -2, BASE, right + 0.2, 0, Math.PI / 2, 1);
    ring(t.x, BASE - 0.1, 0.5, 0.4, 'cornice');

    // пилоны узкого фасада и металлические полосы
    [[0, 1.6], [6.2, 8.7], [14.1, W]].forEach(([s1, s2]) => block('pier', ...span(s1, s2), BASE, CROWN, D / 2, D / 2 + 0.3));
    [5.45, 11.55].forEach((s) => block('metal', ...span(s - 0.12, s + 0.12), BASE, ROOF, D / 2, D / 2 + 0.45));
    // пилоны стеклянного фасада
    [[9.2, 10], [14.6, W]].forEach(([s1, s2]) => block('pier', ...span(s1, s2), BASE, CROWN, -D / 2 - 0.3, -D / 2));
    block('pier', ...span(0, 0.35), BASE, CROWN, -D / 2 - 0.3, -D / 2);

    // балконные плиты
    for (let f = 1; f <= FLOORS; f++) {
      const y = BASE + f * FLOOR;
      block('slab', ...span(0, 9.2), y - 0.14, y + 0.12, -D / 2 - 0.75, -D / 2);
    }

    CORNICES.forEach((floor) => {
      const y = BASE + floor * FLOOR;
      ring(t.x, y - 0.2, 0.55, 0.4, 'cornice');
      line(t.x, y - 0.24, D / 2 + 0.6, W + 1.1, 0.09, 0.09);
      line(t.x, y - 0.24, -D / 2 - 0.8, W + 1.1, 0.09, 0.09);
      [left - 0.6, right + 0.6].forEach((lx) => line(lx, y - 0.24, 0, 0.09, 0.09, D + 1.2));
    });

    // крыша и терраса
    block('roof', left + 0.1, right - 0.1, ROOF - 0.3, ROOF, -D / 2 + 3.2, D / 2 - 6);
    block('deck', left + 0.1, right - 0.1, ROOF - 0.3, ROOF + 0.02, D / 2 - 6, D / 2 - 0.1);
    block('deck', left + 0.1, right - 0.1, ROOF - 0.3, ROOF + 0.02, -D / 2 + 0.1, -D / 2 + 3.2);
    [[3, -2], [6, 1], [10, -4]].forEach(([s, z]) => block('slab', ...span(s, s + 1.1), ROOF, ROOF + 1.3, z, z + 1.1));
    block('brick', left, right, ROOF, ROOF + 0.9, -D / 2 + 3.2, -D / 2 + 3.5);
    block('brick', left, right, ROOF, ROOF + 3, D / 2 - 6.3, D / 2 - 6);

    // открытая рама над крышей
    [[D / 2 - 6, D / 2 + 0.3], [-D / 2 - 0.3, -D / 2 + 3.2]].forEach(([z1, z2]) => {
      block('pier', left, right, CROWN - 1, CROWN, z2 - 0.5, z2);
      block('pier', left, right, CROWN - 1, CROWN, z1, z1 + 0.5);
      [left, right - 0.5].forEach((px) => {
        block('pier', px, px + 0.5, CROWN - 1, CROWN, z1, z2);
        [z1, z2 - 0.6].forEach((pz) => block('pier', px, px + 0.5, ROOF, CROWN - 1, pz, pz + 0.6));
      });
    });
    [-D / 2 - 0.45, D / 2 + 0.45].forEach((z) => line(t.x, CROWN, z, W, 0.1, 0.1));
    [left - 0.1, right + 0.1].forEach((lx) => [-D / 2 - 0.35, D / 2 + 0.35].forEach((lz) => line(lx, (CROWN + BASE) / 2, lz, 0.09, CROWN - BASE, 0.09)));
  });

  // основание между башнями с садом на крыше
  GAPS.forEach(([x1, x2], i) => {
    const width = x2 - x1, cx = (x1 + x2) / 2;
    face((th) => shopFace(th, width, PODIUM, 809 + i), width, -2, PODIUM, cx, D / 2 - 0.3, 0, 0.95);
    face((th) => shopFace(th, width, PODIUM, 907 + i), width, -2, PODIUM, cx, -D / 2 + 4, Math.PI, 0.9);
    block('deck', x1, x2, PODIUM - 0.3, PODIUM - 0.05, -D / 2 + 4, D / 2 - 0.3);
    block('pier', x1, x2, PODIUM - 0.3, PODIUM + 0.5, D / 2 - 0.7, D / 2 - 0.3);
    [[-4, 2], [3, 2]].forEach(([z, size]) => block('green', cx - width * 0.3, cx + width * 0.3, PODIUM, PODIUM + 0.9, z, z + size));
    line(cx, PODIUM + 0.5, D / 2 - 0.25, width, 0.09, 0.09);
  });

  // участок по генплану: со стороны проезда тротуар и косая стоянка, со стороны двора газоны, входы, детская площадка и въезд в паркинг
  small('paving', -37, 38, 0.05, 0.1, D / 2, 13.4); small('road', -37, 38, 0.05, 0.08, 13.4, 23); small('lawn', -34, 38, 0.05, 0.35, 23, 26);
  parkingRow((name, a, b, y1, y2, c, d) => small(name, c, d, y1, y2, a, b), seeded(29), 13.6, -23, 34);
  small('lawn', 37, 42, 0.05, 0.35, -10, 12); small('lawn', -41, -35.4, 0.05, 0.35, -18, 10);
  [[-34, -19], [-14, 13], [18.4, 31]].forEach(([x1, x2]) => small('lawn', x1, x2, 0.07, 0.35, -18.6, -11.4));
  [-16.5, 15.7].forEach((x) => { small('panel', x - 2.2, x + 2.2, 0.1, 3.6, -14.4, -10.9); small('cornice', x - 2.5, x + 2.5, 3.6, 3.9, -14.8, -10.7); });
  small('play', -24, 17, 0.07, 0.16, -33, -27.2);
  small('panel', 18, 34, 0.1, 1.1, -33.2, -32.8); small('panel', 18, 34, 0.1, 1.1, -27.4, -27); small('road', 18, 34, 0.07, 0.1, -32.8, -27.4); small('panel', 17.6, 24, 3, 3.4, -33.2, -27); // пандус
  small('panel', 33.4, 36.8, 0.1, 3, -17.5, -14.5);

  // двор со стороны стеклянного фасада
  addYard({ themed: kit.themed, basic: kit.basic, add: kit.add }, {
    pavers: [[-36, 36, -33, -11.6, 0.06]],
    benches: [-28, -8, 6, 24].map((x) => [x, -19.8, Math.PI / 2]),
    lamps: [-34, -20, -4, 12, 32].map((x) => [x, -26]).concat([-34, -18, -2, 14, 30].map((x) => [x, 12.6])),
    pergolas: [[-16, -30.1, 2.2], [6, -30.1, 2]],
    conifers: [[-38, -14], [-38, 4], [40, -6], [40, 8]],
    shrubs: [-31, -24, -10, -2, 9, 21, 28].map((x) => [x, -13]),
    trees: [-33, -27, -21, -11, -5, 1, 7, 11, 21, 29].map((x) => [x, -17]).concat([-32, -26, -20, -14, -8, -2, 4, 10, 16, 22, 28, 34].map((x) => [x, 24.5])),
  });

  return finish();
}
