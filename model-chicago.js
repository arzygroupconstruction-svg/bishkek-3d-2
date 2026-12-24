// 3D-модель ЖК CHICAGO (9 блоков) по генплану (ЭП, ул. Исакеева 6) и рендерам.
// Оси модели повёрнуты вместе с домами на 10°: +z — к ул. Исакеева (юг), +x — восток.
// Позиции взяты из геодезической сетки генплана.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';
import { seeded, sheet, pane, sconce, createKit, parkingRow } from './model-kit.js';

const BASE = 8.7;               // два торговых этажа
const FLOOR = 3.3;
const SHOPS = ['SUPERMARKET', 'COFFEE', 'ARZY', 'RESTAURANT', 'BAKERY', 'CLOTHES', 'SHOES & BAGS'];

const COLORS = {
  day: {
    red: '#9a4a32', redInfill: '#3c302f', dark: '#3b3d43', darkInfill: '#23252b', cream: '#e3d6ba', creamInfill: '#cbbd9f',
    white: '#eae7df', whiteInfill: '#d8d4c9', glass: ['#8fa6bb', '#a2b7c9', '#7e93a8'], frame: '#23242a', slab: '#d9d3c4',
    roof: '#474a51', vent: '#656971', ground: '#b9b5ac', road: '#8d8e93', stripe: '#eeeeea', green: '#6f8f55', tree: '#557a41',
    play: '#c4664a', pool: '#5f9ccc', sun: '#d8b04a', wood: '#a9744a', led: '#efe0bd', sign: '#ffffff', chrome: '#ffffff', shopSign: '#f6e3b4',
    unit: '#2f343c', car1: '#e8e8e6', car2: '#33373e', car3: '#8d2f2b', car4: '#3d5f86',
  },
  night: {
    red: '#4a2620', redInfill: '#1c171a', dark: '#1e2027', darkInfill: '#121319', cream: '#8d8577', creamInfill: '#6f695f',
    white: '#9a9aa6', whiteInfill: '#7b7c89', glass: ['#fff1d0', '#ffe2a8', '#f6f7ff'], frame: '#211d1a', slab: '#8f8c88',
    roof: '#1d2028', vent: '#2c303a', ground: '#2b2c33', road: '#1f2128', stripe: '#6d6f78', green: '#1f2c22', tree: '#1c3124',
    play: '#4b2c28', pool: '#203c5c', sun: '#54462a', wood: '#46311f', led: '#ffd99a', sign: '#ffe9bd', chrome: '#6d7894', shopSign: '#ffe2a8',
    unit: '#101218', car1: '#6d6f74', car2: '#15171c', car3: '#431a19', car4: '#1d2c40',
  },
};

const STYLE = {
  red: { wall: 'red', infill: 'redInfill', base: 'red', pier: 0.75, depth: 0.45 },
  dark: { wall: 'dark', infill: 'darkInfill', base: 'red', pier: 0.75, depth: 0.45 },
  cream: { wall: 'cream', infill: 'creamInfill', base: 'red', pier: 0.65, depth: 0.35 },
  white: { wall: 'white', infill: 'whiteInfill', base: 'white', pier: 0.55, depth: 0.4 },
};

const bays = (width) => Math.max(1, Math.round(width / 3.5));

function paintFacade(theme, style, width, floors) {
  const c = COLORS[theme];
  const night = theme === 'night';
  const s = STYLE[style];
  const roof = BASE + floors * FLOOR;
  const n = bays(width);
  const bay = width / n;
  return sheet(width, -1, roof, (rect, text) => {
    const rnd = seeded(5000 + Math.round(width * 10) + floors + style.length * 97);
    rect(0, -1, width, roof + 1, c[s.infill]);
    for (let f = 0; f < floors; f++) {
      const h = BASE + f * FLOOR;
      const arched = style === 'cream' && f === floors - 1;
      for (let i = 0; i < n; i++) {
        const u = i * bay + s.pier / 2 + 0.15;
        const w = (bay - s.pier - 0.45) / 2;
        [0, 1].forEach((k) => pane(rect, c, night, rnd, u + k * (w + 0.15), h + 0.45, w, arched ? 2.1 : 2.45));
        if (arched) {
          const full = bay - s.pier - 0.3;
          for (let j = 0; j < 5; j++) {
            const half = (full / 2) * Math.sqrt(1 - (j / 5) ** 2);
            rect(i * bay + bay / 2 - half, h + 2.6 + j * 0.13, half * 2, 0.15, c.frame);
          }
        }
      }
      // кирпичные пояса через этаж, карнизы у «белых»
      if ((style === 'red' || style === 'dark') && f % 2 === 0) rect(0, h - 0.3, width, 0.55, c[s.wall]);
      if (style === 'cream') rect(0, h - 0.18, width, 0.3, c.cream);
      if (style === 'white') rect(0, h - 0.12, width, f % 3 === 0 ? 0.6 : 0.2, c.white);
    }
    // торговые этажи
    rect(0, -1, width, BASE + 1, c[s.base]);
    for (let h = 0.3; h < BASE; h += 0.3) rect(0, h, width, 0.03, c.frame + '55');
    for (let i = 0; i < n; i++) {
      const u = i * bay + s.pier / 2 + 0.1;
      const w = bay - s.pier - 0.2;
      pane(rect, c, night, rnd, u, 0.2, w, 3.6, 0.95);
      pane(rect, c, night, rnd, u, 5.3, w, 2.6, 0.75);
      rect(u - 0.05, 4.0, w + 0.1, 0.85, c.frame);
      if (i % 2 === 0 && width > 10) {
        const shop = SHOPS[(i / 2 + Math.round(width)) % SHOPS.length];
        text(shop, u + w / 2, 4.42, shop === 'ARZY' ? 0.75 : 0.42, c.shopSign);
      }
    }
    if (night) for (let i = 0; i <= n; i++) sconce(rect, COLORS.night.led, i * bay, 3.4);
  });
}

function paintPlate(theme, width, height, bg, lines) {
  return sheet(width, 0, height, (rect, text) => {
    rect(0, 0, width, height, COLORS[theme][bg] || bg);
    lines.forEach(([value, h, size]) => text(value, width / 2, h, size, COLORS[theme].sign));
  });
}

export function buildChicago() {
  const kit = createKit(COLORS);
  const { themed, basic, add, block, face, line, finish } = kit;

  // одинаковые мелкие коробки (пилястры, вентшахты, разметка) рисуются пачкой
  const batches = {};
  const small = (name, x1, x2, y1, y2, z1, z2) => (batches[name] ||= []).push([x1, x2, y1, y2, z1, z2]);
  const textures = {};
  const facade = (style, width, floors) => (theme) => (textures[`${theme}-${style}-${width}-${floors}`] ||= paintFacade(theme, style, width, floors));

  const sides = (cx, cz, w, d) => ({
    south: { turn: 0, width: w, at: (u, out) => [cx - w / 2 + u, cz + d / 2 + out], shade: 1 },
    north: { turn: Math.PI, width: w, at: (u, out) => [cx + w / 2 - u, cz - d / 2 - out], shade: 0.86 },
    west: { turn: -Math.PI / 2, width: d, at: (u, out) => [cx - w / 2 - out, cz - d / 2 + u], shade: 0.95 },
    east: { turn: Math.PI / 2, width: d, at: (u, out) => [cx + w / 2 + out, cz + d / 2 - u], shade: 0.9 },
  });

  function sign(cx, cz, w, d, name, width, y, height, bg, lines, out = 0.55) {
    const side = sides(cx, cz, w, d)[name];
    const [x, z] = side.at(side.width / 2, out);
    const cache = {};
    face((t) => (cache[t] ||= paintPlate(t, width, height, bg, lines)), width, y, y + height, x, z, side.turn, 1);
  }

  function building(cx, cz, w, d, floors, style, seed) {
    const s = STYLE[style];
    const roof = BASE + floors * FLOOR;
    const x1 = cx - w / 2, x2 = cx + w / 2, z1 = cz - d / 2, z2 = cz + d / 2;
    const crown = style === 'red' || style === 'dark' ? 4.7 : style === 'white' ? 2.6 : 1.6;

    Object.values(sides(cx, cz, w, d)).forEach(({ turn, width, at, shade }) => {
      const [x, z] = at(width / 2, 0);
      face(facade(style, width, floors), width, -1, roof, x, z, turn, shade);
      const n = bays(width);
      for (let i = 0; i <= n; i++) {
        const u = i * width / n;
        const pier = (color, from, to, wide, deep) => {
          const [ax, az] = at(Math.max(0, u - wide / 2), 0);
          const [bx, bz] = at(Math.min(width, u + wide / 2), deep);
          small(color, Math.min(ax, bx), Math.max(ax, bx), from, to, Math.min(az, bz), Math.max(az, bz));
        };
        pier(s.base, -1, BASE, s.pier + 0.15, s.depth + 0.12);
        pier(s.wall, BASE, roof + crown, s.pier, s.depth);
        if (style === 'white') pier('white', roof + crown, roof + crown + 1.1, 0.35, 0.35);
      }
    });

    // венец: открытая рама у кирпичных, сплошной парапет у светлых
    const ring = (color, y1, y2, out) => {
      small(color, x1 - out, x2 + out, y1, y2, z1 - out, z1 + 0.4);
      small(color, x1 - out, x2 + out, y1, y2, z2 - 0.4, z2 + out);
      small(color, x1 - out, x1 + 0.4, y1, y2, z1, z2);
      small(color, x2 - 0.4, x2 + out, y1, y2, z1, z2);
    };
    if (crown > 3) ring(s.wall, roof + crown - 0.65, roof + crown, s.depth);
    else ring(s.wall, roof, roof + crown, 0.25);
    ring(s.wall, roof - 0.3, roof + 0.7, s.depth * 0.8);
    if (style === 'cream' || style === 'white') ring('slab', roof + crown - 0.2, roof + crown + 0.1, s.depth + 0.15);
    if (style === 'white') ring('slab', roof - FLOOR * 3 - 0.2, roof - FLOOR * 3 + 0.15, 0.6);
    ring('slab', BASE - 0.15, BASE + 0.25, s.depth + 0.2);

    small('roof', x1, x2, roof + 0.1, roof + 0.45, z1, z2);
    const rnd = seeded(seed);
    for (let i = 0; i < 16; i++) {
      const px = x1 + 2 + rnd() * (w - 5), pz = z1 + 2 + rnd() * (d - 5);
      small('vent', px, px + 1 + rnd() * 1.4, roof + 0.45, roof + 1.2 + rnd(), pz, pz + 1 + rnd() * 1.4);
    }
    // свет по карнизу торговых этажей
    line(cx, BASE + 0.05, z2 + s.depth + 0.25, w + 0.8, 0.12, 0.12);
    line(cx, BASE + 0.05, z1 - s.depth - 0.25, w + 0.8, 0.12, 0.12);
    line(x1 - s.depth - 0.25, BASE + 0.05, cz, 0.12, 0.12, d + 0.8);
    line(x2 + s.depth + 0.25, BASE + 0.05, cz, 0.12, 0.12, d + 0.8);
    return roof;
  }

  // узкая вставка между секциями
  function joint(cx, cz, w, d, style, out) {
    const roof = BASE + 15 * FLOOR;
    Object.entries(sides(cx, cz, w + out * 2, d)).forEach(([name, side]) => {
      if (name !== 'west' && name !== 'east') return;
      const [x, z] = side.at(side.width / 2, 0);
      face(facade(style, d, 15), d, -1, roof, x, z, side.turn, side.shade * 0.9);
    });
    small(STYLE[style].wall, cx - w / 2 - out, cx + w / 2 + out, roof, roof + 1.2, cz - d / 2, cz + d / 2);
    small('roof', cx - w / 2, cx + w / 2, roof + 1.2, roof + 1.4, cz - d / 2, cz + d / 2);
  }

  const EAST = 28.5, WEST = -40.5;
  // восточный ряд, с севера на юг
  building(EAST, -68, 19, 28, 15, 'dark', 11);
  building(EAST, -35.4, 19, 28, 15, 'white', 12);
  building(EAST, -2.8, 19, 28, 15, 'red', 13);
  building(EAST, 29.8, 19, 28, 15, 'cream', 14);
  joint(EAST, -51.7, 15, 4.6, 'white', 0);
  joint(EAST, -19.1, 15, 4.6, 'white', 0);
  joint(EAST, 13.5, 19, 4.6, 'red', 0.5);
  // западный ряд
  building(WEST, -22.5, 19, 28, 15, 'red', 21);
  building(WEST, 10.1, 19, 28, 15, 'cream', 22);
  building(WEST, 42.7, 19, 28, 15, 'dark', 23);
  joint(WEST, -6.2, 15, 4.6, 'red', 0);
  joint(WEST, 26.4, 19, 4.6, 'dark', 0.5);
  // две башни 21 этаж у ул. Исакеева
  building(-19.2, 81.5, 21, 28.8, 19, 'red', 31);
  building(23, 81.5, 21, 28.8, 19, 'dark', 32);

  // двухэтажные общественные блоки
  const podium = (cx, cz, w, d) => {
    Object.values(sides(cx, cz, w, d)).forEach(({ turn, width, at, shade }) => {
      const [x, z] = at(width / 2, 0);
      face(facade('red', width, 0), width, -1, BASE, x, z, turn, shade);
    });
    block('roof', cx - w / 2, cx + w / 2, BASE - 0.4, BASE - 0.1, cz - d / 2, cz + d / 2);
    [[0, d / 2, w, 0.5], [0, -d / 2, w, 0.5], [w / 2, 0, 0.5, d], [-w / 2, 0, 0.5, d]]
      .forEach(([px, pz, sx, sz]) => small('red', cx + px - sx / 2, cx + px + sx / 2, BASE - 0.4, BASE + 0.8, cz + pz - sz / 2, cz + pz + sz / 2));
    line(cx, BASE + 0.85, cz + d / 2, w, 0.1, 0.1);
    for (let i = 0; i < 4; i++) small('green', cx - w / 2 + 2, cx + w / 2 - 2, BASE - 0.1, BASE + 0.6, cz - d / 2 + 2 + i * (d - 6) / 3, cz - d / 2 + 4 + i * (d - 6) / 3);
  };
  podium(2, 82.5, 21, 25);
  podium(-40.5, 76.2, 19, 38.6);

  // подписи
  const logo = [['ARZY', 2.7, 2.6]];
  const towerRoof = BASE + 19 * FLOOR;
  const wingRoof = BASE + 15 * FLOOR;
  sign(-19.2, 81.5, 21, 28.8, 'west', 11, towerRoof + 0.4, 4.2, 'red', logo, 0.6);
  sign(-19.2, 81.5, 21, 28.8, 'south', 11, towerRoof + 0.4, 4.2, 'red', logo, 0.6);
  sign(23, 81.5, 21, 28.8, 'east', 11, towerRoof + 0.4, 4.2, 'dark', logo, 0.6);
  sign(23, 81.5, 21, 28.8, 'south', 11, towerRoof + 0.4, 4.2, 'dark', logo, 0.6);
  sign(EAST, -68, 19, 28, 'east', 10, wingRoof + 0.4, 4.2, 'dark', logo, 0.6);
  sign(WEST, -22.5, 19, 28, 'north', 10, wingRoof + 0.4, 4.2, 'red', logo, 0.6);
  sign(EAST, 13.5, 20, 4.6, 'east', 4.5, wingRoof - 1.2, 2.4, 'red', [['CHICAGO', 1.2, 1]], 0.08);
  sign(WEST, 26.4, 20, 4.6, 'west', 4.5, wingRoof - 1.2, 2.4, 'dark', [['CHICAGO', 1.2, 1]], 0.08);
  // вертикальная вывеска на углу у ул. Исакеева
  const letters = [...'CHICAGO'].map((value, i) => [value, 12.6 - i * 1.8, 1.55]);
  sign(-48.7, 96, 2.4, 1, 'south', 2.4, 1.5, 14, '#3a1c16', letters, 0.1);
  line(-49.95, 8.5, 96.6, 0.14, 14, 0.14);
  line(-47.45, 8.5, 96.6, 0.14, 14, 0.14);

  // детский сад, 3 этажа
  Object.values(sides(-15.5, -46.7, 32, 18)).forEach(({ turn, width, at, shade }) => {
    const [x, z] = at(width / 2, 0);
    face((t) => sheet(width, -1, 11, (rect) => {
      const c = COLORS[t];
      const rnd = seeded(77);
      rect(0, -1, width, 12, c.cream);
      for (let h = 0.6; h < 9; h += 3.4) for (let u = 0.8; u < width - 1.5; u += 2.6) pane(rect, c, t === 'night', rnd, u, h, 1.4, 2.3, 0.5);
    }), width, -1, 11, x, z, turn, shade);
  });
  block('roof', -31.5, 0.5, 10.6, 11.1, -55.7, -37.7);

  // въезд в паркинг
  block('darkInfill', 19, 38, 3.4, 4.6, 45, 52);
  [19.4, 37.6].forEach((x) => small('dark', x - 0.3, x + 0.3, 0, 3.4, 51, 51.6));
  sign(28.5, 48.5, 19, 7, 'east', 6, 3.5, 1, 'darkInfill', [['PARKING', 0.5, 0.7]], 0.05);
  sign(28.5, 48.5, 19, 7, 'south', 8, 3.5, 1, 'darkInfill', [['PARKING', 0.5, 0.7]], 0.05);

  // участок по границе из генплана
  const outline = [[40.8, -106.1], [72, -100.1], [59.8, -48.4], [58.7, -38.5], [49.1, 87.8], [55.3, 109.1], [54, 116.5], [-52.5, 99], [-54, 47.7], [-60, -26.2], [-40.5, -54.6], [39.9, -101.2]];
  const shape = new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, -z)));
  const paving = basic();
  themed.push((theme) => paving.color.set(COLORS[theme].ground));
  const floor = add(new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), paving));
  floor.position.y = 0.15;

  // восточный проезд: у домов газон, стоянка вдоль границы участка
  const cars = seeded(47), lot = (name, a, b, y1, y2, c, d) => small(name, a, b, y1 + 0.13, y2 + 0.13, c, d);
  small('green', 40.5, 45.5, 0.15, 0.45, -78, 42);
  small('road', 40, 49, 0.15, 0.22, 42, 100);
  for (let z = -89; z < 42; z += 3) {
    const edge = 66.5 - (z + 86) * 0.134; // граница идёт наискосок
    small('road', 46, edge, 0.15, 0.22, z, z + 3);
    if (z < -3) parkingRow(lot, cars, edge - 4.9, z, z + 2.65);
  }
  // четыре подстанции у северной границы
  [43.2, 50, 56.9, 63.8].forEach((x, i) => { small('red', x - 2.9, x + 2.9, 0.15, 3.2, -103.8 + i * 1.3, -98.2 + i * 1.3); small('roof', x - 3.1, x + 3.1, 3.2, 3.5, -104 + i * 1.3, -98 + i * 1.3); });

  // двор: зелёный остров с площадками, по бокам стоянка, у домов газоны
  const yard = (x) => -5.75 + (x + 2.5) * 0.55, LEFT = yard(-14), RIGHT = yard(9), SLIM = 0.62;
  small('green', LEFT, RIGHT, 0.15, 0.55, -24, 54);
  small('green', -30.5, -25.6, 0.15, 0.45, -34, 54); small('green', 13.6, 18.4, 0.15, 0.45, -80, 42);
  parkingRow(lot, cars, LEFT - 5.2, -22, 52); parkingRow(lot, cars, RIGHT + 0.4, -22, 52);
  const disc = (color, x, z, r, height = 0.75) => {
    const material = basic();
    themed.push((theme) => material.color.set(COLORS[theme][color]));
    add(new THREE.Mesh(new THREE.CylinderGeometry(r, r, height, 24), material)).position.set(x, height / 2, z);
  };
  [['pool', -5, -15, 5], ['play', 1, -2, 6], ['sun', 1, -2, 2.4, 0.9], ['wood', -7, 10, 3], ['pool', 1, 20, 4.5], ['play', -8, 27, 2.6], ['wood', 2, 34, 3], ['pool', -5, 43, 5.5], ['sun', -6, 43, 2, 0.9]]
    .forEach(([color, x, z, r, height]) => disc(color, yard(x), z, r * SLIM, height));
  // большие шахматы
  for (let i = 0; i < 36; i++) small((i + Math.floor(i / 6)) % 2 ? 'darkInfill' : 'white', -6.6 + (i % 6) * 0.6, -6 + (i % 6) * 0.6, 0.55, 0.8, 12.6 + Math.floor(i / 6) * 0.6, 13.2 + Math.floor(i / 6) * 0.6);

  // деревья
  const spots = [];
  for (let z = -24; z <= 56; z += 6.5) spots.push([-28, z], [16, z]);
  for (let z = -30; z <= 90; z += 8) spots.push([-55, z]);
  for (let x = -48; x <= 46; x += 8.5) spots.push([x, 107]);
  for (let z = -76; z <= 40; z += 9) spots.push([43, z]);
  for (let z = 0; z <= 90; z += 9) spots.push([51.5, z]);
  const rnd = seeded(91);
  for (let i = 0; i < 46; i++) spots.push([yard(-13 + rnd() * 21), -22 + rnd() * 74]);
  const foliage = basic();
  themed.push((theme) => foliage.color.set(COLORS[theme].tree));
  const trees = add(new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), foliage, spots.length));
  const dummy = new THREE.Object3D();
  spots.forEach(([x, z], i) => {
    const size = 1.3 + rnd() * 0.9;
    dummy.position.set(x, 1.2 + size, z);
    dummy.scale.set(size, size * 1.15, size);
    dummy.updateMatrix();
    trees.setMatrixAt(i, dummy.matrix);
  });

  // ---------- двор подробнее (по рендеру двора) ----------
  const solid = (name, k = 1) => {
    const material = basic();
    themed.push((theme) => material.color.set(COLORS[theme][name]).multiplyScalar(k));
    return material;
  };

  // проезд вокруг острова
  small('road', -25.6, 13.6, 0.15, 0.22, -28, 58);

  // низкая стенка острова и перила вдоль пандусов
  small('slab', LEFT - 0.3, LEFT, 0.15, 1.0, -24, 54);
  small('slab', RIGHT, RIGHT + 0.3, 0.15, 1.0, -24, 54);
  small('slab', LEFT, RIGHT, 0.15, 1.0, -24.4, -24);
  small('slab', LEFT, RIGHT, 0.15, 1.0, 54, 54.4);

  // скамьи под деревянными навесами вдоль обеих дорожек
  for (let z = -22; z <= 52; z += 6.5) {
    [[-24.6, -1], [12.6, 1]].forEach(([x, side]) => {
      small('wood', x - 0.3, x + 0.3, 0.17, 0.55, z, z + 1.9);              // сиденье
      small('wood', x - 0.3 + side * 0.28, x + side * 0.4, 0.55, 1.0, z, z + 1.9); // спинка
      small('frame', x - 0.3, x - 0.22, 0.17, 2.3, z, z + 0.1);              // стойки навеса
      small('frame', x - 0.3, x - 0.22, 0.17, 2.3, z + 1.8, z + 1.9);
      small('play', x - 0.95, x + 0.65, 2.3, 2.42, z - 0.1, z + 2.0);        // кровля навеса
    });
  }

  // фонари вдоль дорожек: столб и светящийся плафон
  const lampHead = basic();
  const lampGlow = basic({ transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false });
  themed.push((theme) => { lampHead.color.set(COLORS[theme].led); lampGlow.color.set(COLORS.night.led); lampGlow.visible = theme === 'night'; });
  const lamps = [];
  for (let z = -26; z <= 56; z += 9) lamps.push([-23.4, z], [11.4, z]);
  for (let z = -24; z <= 52; z += 8) lamps.push([LEFT + 0.3, z], [RIGHT - 0.3, z]);
  lamps.forEach(([x, z]) => {
    small('frame', x - 0.06, x + 0.06, 0.17, 3.6, z - 0.06, z + 0.06);
    const head = add(new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), lampHead));
    head.position.set(x, 3.75, z);
    const glow = add(new THREE.Mesh(new THREE.SphereGeometry(1.2, 10, 8), lampGlow));
    glow.position.set(x, 3.75, z);
  });

  // круглые деревянные перголы и жёлтые арки площадки
  const arch = (cx, cz, r, y, color, thick, tilt = 0) => {
    const mesh = add(new THREE.Mesh(new THREE.TorusGeometry(r, thick, 8, 40), solid(color)));
    mesh.position.set(cx, y, cz);
    mesh.rotation.set(Math.PI / 2 - tilt, 0, 0);
    return mesh;
  };
  [[-7, 10, 3], [4.5, 8.5, 2.8], [-6, 18.5, 2.4]].map(([x, z, r]) => [yard(x), z, r * SLIM]).forEach(([x, z, r]) => {
    arch(x, z, r, 3.0, 'play', 0.12);
    arch(x, z, r * 0.55, 3.0, 'play', 0.1);
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4;
      small('wood', x + Math.cos(a) * r - 0.07, x + Math.cos(a) * r + 0.07, 0.17, 3.0, z + Math.sin(a) * r - 0.07, z + Math.sin(a) * r + 0.07);
      small('wood', Math.min(x, x + Math.cos(a) * r) - 0.05, Math.max(x, x + Math.cos(a) * r) + 0.05, 2.95, 3.08, Math.min(z, z + Math.sin(a) * r) - 0.05, Math.max(z, z + Math.sin(a) * r) + 0.05);
    }
  });
  [[1, -2, 4.6, 3.6], [1, -2, 3.2, 4.4], [1, -2, 1.7, 5.1], [-5, -15, 3.8, 3.2], [-5, -15, 2.4, 3.8]].forEach(([x, z, r, y]) => arch(yard(x), z, r * SLIM, y, 'sun', 0.07));
  small('sun', yard(1) - 0.1, yard(1) + 0.1, 0.9, 5.4, -2.1, -1.9);                              // фонтан-«дерево» в центре площадки

  // деревья: стволы, высокие кроны, хвойные и кусты разных оттенков
  const trunkMaterial = solid('wood', 0.7);
  const treeTrunks = add(new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.28, 1, 7), trunkMaterial, spots.length));
  const shrubMaterial = solid('green', 1.15);
  const coniferMaterial = solid('tree', 0.8);
  const tallCount = 30;
  const conifers = add(new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 9), coniferMaterial, tallCount));
  const shrubCount = 90;
  const shrubs = add(new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), shrubMaterial, shrubCount));
  const rr2 = seeded(303);
  spots.forEach(([x, z], i) => {
    const h = 1.8 + rr2() * 0.8;
    dummy.position.set(x, 0.15 + h / 2, z);
    dummy.scale.set(1, h, 1);
    dummy.updateMatrix();
    treeTrunks.setMatrixAt(i, dummy.matrix);
  });
  for (let i = 0; i < tallCount; i++) {
    const x = yard(-12 + rr2() * 19), z = -22 + rr2() * 74, h = 3.6 + rr2() * 3.2, w = 0.9 + rr2() * 0.7;
    dummy.position.set(x, 0.55 + h / 2, z);
    dummy.scale.set(w, h, w);
    dummy.updateMatrix();
    conifers.setMatrixAt(i, dummy.matrix);
  }
  for (let i = 0; i < shrubCount; i++) {
    const onIsland = i < 60;
    const x = onIsland ? yard(-13 + rr2() * 21) : (rr2() < 0.5 ? -26.2 - rr2() * 3.6 : 14.2 + rr2() * 3.6);
    const z = onIsland ? -23 + rr2() * 76 : -24 + rr2() * 78;
    const r = 0.35 + rr2() * 0.55;
    dummy.position.set(x, 0.3 + r * 0.6, z);
    dummy.scale.set(r * 1.3, r, r * 1.3);
    dummy.updateMatrix();
    shrubs.setMatrixAt(i, dummy.matrix);
  }

  // зеркальный «боб» на углу
  const chrome = document.createElement('canvas');
  chrome.width = 4; chrome.height = 128;
  const ctx = chrome.getContext('2d');
  const gradient = ctx.createLinearGradient(0, 0, 0, 128);
  [[0, '#9fc0e4'], [0.34, '#ffffff'], [0.52, '#4a5260'], [0.62, '#b9a68c'], [0.85, '#55565c'], [1, '#d9dce2']].forEach(([at, color]) => gradient.addColorStop(at, color));
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 4, 128);
  const mirror = new THREE.CanvasTexture(chrome);
  mirror.colorSpace = THREE.SRGBColorSpace;
  const steel = basic({ map: mirror });
  themed.push((theme) => steel.color.set(COLORS[theme].chrome));
  const bean = add(new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), steel));
  bean.scale.set(7, 4.2, 3.8);
  bean.position.set(42, 3.9, 104);
  bean.rotation.y = 0.5;

  // собранные коробки: по одному объекту на цвет
  const cube = new THREE.BoxGeometry(1, 1, 1);
  Object.entries(batches).forEach(([name, list]) => {
    const materials = [0.82, 0.92, 1.1, 0.6, 0.9, 1].map((k) => {
      const material = basic();
      themed.push((theme) => material.color.set(COLORS[theme][name]).multiplyScalar(k));
      return material;
    });
    const mesh = add(new THREE.InstancedMesh(cube, materials, list.length));
    list.forEach(([x1, x2, y1, y2, z1, z2], i) => {
      dummy.position.set((x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2);
      dummy.scale.set(x2 - x1, y2 - y1, z2 - z1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
  });

  return finish();
}
