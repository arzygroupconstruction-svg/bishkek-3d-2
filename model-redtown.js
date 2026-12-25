// 3D-модель ЖК RED TOWN (ул. Садырбаева, 89): три башни по рендерам, место — по генплану.
// Оси модели повёрнуты вместе с домом на 8°: +x — к ул. Садырбаева (восток), +z — юг.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';
import { seeded, sheet, pane, createKit, addYard } from './model-kit.js';

const SHOP = 8.4;                 // два торговых этажа
const FLOOR = 3.3;
const SHOPS = ['SUPERMARKET', 'RESTAURANT', 'BAKERY', 'SPORT', 'COFFEE', 'SWEET', 'SHOES & BAGS', 'BANK'];

const COLORS = {
  day: {
    red: '#8f3d36', redDark: '#6d2b27', dark: '#3a3d47', white: '#e9e7e2', joint: '#cfcdc7', louvre: '#8e9bab',
    glass: ['#93a9c0', '#a9bdd0', '#7d93aa'], frame: '#202229', roof: '#4a4d55', paving: '#b9b5ac', road: '#86878d',
    stripe: '#eeeeea', green: '#638548', tree: '#557a41', wood: '#a9744a', blue: '#4a9bcb', yellow: '#dcb83f', coral: '#c25a44',
    lamp: '#7a342e', led: '#efe0bd', sign: '#fff3dc', shopSign: '#f6e3b4',
  },
  night: {
    red: '#6a2b2b', redDark: '#4a1e20', dark: '#191b23', white: '#9b9ca8', joint: '#83848f', louvre: '#4a5266',
    glass: ['#fff1d0', '#ffe2a8', '#f6f7ff'], frame: '#241f1c', roof: '#1c1f27', paving: '#2b2c33', road: '#1f2128',
    stripe: '#6d6f78', green: '#1f2c22', tree: '#1c3124', wood: '#46311f', blue: '#203c5c', yellow: '#54462a', coral: '#4b2c28',
    lamp: '#ffcf96', led: '#ffd99a', sign: '#ffe9bd', shopSign: '#ffe2a8',
  },
};

// колонки одной секции шириной 7 м: простенок, окно, узкий простенок, окно
const bays = (width) => Math.round(width / 7);
const range = (from, to, step) => Array.from({ length: Math.floor((to - from) / step + 0.001) + 1 }, (_, i) => from + i * step);

function paintWall(theme, width, roof, base, seed) {
  const c = COLORS[theme];
  const night = theme === 'night';
  const n = bays(width), bay = width / n;
  return sheet(width, -1, roof, (rect, text) => {
    const rnd = seeded(seed);
    rect(0, -1, width, roof + 1, c.dark);
    for (let level = SHOP; level < roof - 1; level += FLOOR) {
      const white = level < base - 1;
      if (white) rect(0, level, width, FLOOR, c.white);
      for (let i = 0; i < n; i++) {
        [0.9, 4.45].forEach((u) => {
          const x = i * bay + u * bay / 7;
          rect(x - 0.12, level, 1.89 * bay / 7, FLOOR, c.dark);
          pane(rect, c, night, rnd, x + 0.05, level + 0.75, 1.55 * bay / 7, 1.9, 0.62);
        });
      }
      if (white) rect(0, level, width, 0.06, c.joint);
    }
    // торговые этажи в белом камне
    rect(0, -1, width, SHOP + 1, c.white);
    for (let i = 0; i < n * 2; i++) {
      const u = i * width / (n * 2) + 0.45;
      const w = width / (n * 2) - 0.9;
      pane(rect, c, night, rnd, u, 0.2, w, 3.3, 0.95);
      pane(rect, c, night, rnd, u, 4.9, w, 2.9, 0.8);
      rect(u - 0.1, 3.65, w + 0.2, 0.95, c.frame);
      text(SHOPS[(i + seed) % SHOPS.length], u + w / 2, 4.12, 0.42, c.shopSign);
    }
  });
}

// белый «куб» из двух этажей
function paintCube(theme, width, from, to, seed) {
  const c = COLORS[theme];
  return sheet(width, from, to, (rect) => {
    const rnd = seeded(seed);
    rect(0, from, width, to - from, c.white);
    for (let u = 1.6; u < width; u += 1.6) rect(u, from, 0.04, to - from, c.joint);
    for (let h = from; h < to - 1; h += FLOOR) {
      for (let u = 0.9; u < width - 1.6; u += 3.4) pane(rect, c, theme === 'night', rnd, u, h + 0.75, 1.55, 1.9, 0.62);
      for (let u = 2.7; u < width - 1.2; u += 6.8) rect(u, h, 0.8, FLOOR, c.louvre);
    }
  });
}

export function buildRedtown() {
  const kit = createKit(COLORS);
  const { themed, basic, add, block, small, face, line, finish } = kit;
  let seed = 7000;

  const sides = (cx, cz, w, d) => ({
    east: { turn: Math.PI / 2, width: d, at: (u, out) => [cx + w / 2 + out, cz + d / 2 - u], shade: 1 },
    west: { turn: -Math.PI / 2, width: d, at: (u, out) => [cx - w / 2 - out, cz - d / 2 + u], shade: 0.88 },
    south: { turn: 0, width: w, at: (u, out) => [cx - w / 2 + u, cz + d / 2 + out], shade: 0.95 },
    north: { turn: Math.PI, width: w, at: (u, out) => [cx + w / 2 - u, cz - d / 2 - out], shade: 0.85 },
  });

  const boxAt = (side, color, u1, u2, h1, h2, from, to) => {
    const [ax, az] = side.at(u1, from);
    const [bx, bz] = side.at(u2, to);
    small(color, Math.min(ax, bx), Math.max(ax, bx), h1, h2, Math.min(az, bz), Math.max(az, bz));
  };

  function cube(side, u1, u2, from, to) {
    const w = u2 - u1;
    boxAt(side, 'white', u1, u2, from, to, 0, 0.75);
    const [x, z] = side.at((u1 + u2) / 2, 0.77);
    const number = seed += 13;
    face((t) => paintCube(t, w, from, to, number), w, from, to, x, z, side.turn, side.shade);
    [from, to].forEach((h) => {
      boxAt(side, 'white', u1 - 0.35, u2 + 0.35, h - 0.22, h + 0.18, 0, 1.15);
      const [ax, az] = side.at(u1 - 0.35, 1.18);
      const [bx, bz] = side.at(u2 + 0.35, 1.18);
      line((ax + bx) / 2, h, (az + bz) / 2, Math.abs(bx - ax) + 0.08, 0.08, Math.abs(bz - az) + 0.08);
    });
  }

  function tower(cx, cz, w, d, floors, extra, base, cubes) {
    const roof = SHOP + floors * FLOOR;
    const top = roof + extra;
    const all = sides(cx, cz, w, d);
    Object.entries(all).forEach(([name, side]) => {
      const { turn, width, at, shade } = side;
      const [x, z] = at(width / 2, 0);
      const number = seed += 17;
      face((t) => paintWall(t, width, roof, base, number), width, -1, roof, x, z, turn, shade);
      const n = bays(width), bay = width / n;
      const main = name === 'east' || name === 'west';
      // простенки: широкие до венца, узкие с острым верхом
      for (let i = 0; i <= n; i++) {
        const u = i * bay;
        const u1 = Math.max(0, u - 0.8), u2 = Math.min(width, u + 0.8);
        boxAt(side, 'white', u1, u2, -1, base, 0, 0.55);
        boxAt(side, 'red', u1, u2, base, top, 0, 0.5);
        for (let h = base + 2; h < roof - 2; h += FLOOR * 3) boxAt(side, 'lamp', u - 0.14, u + 0.14, h, h + 0.55, 0.5, 0.68);
      }
      for (let i = 0; i < n; i++) {
        const u = i * bay + bay / 2;
        boxAt(side, 'white', u - 0.5, u + 0.5, SHOP, base, 0, 0.35);
        boxAt(side, 'redDark', u - 0.5, u + 0.5, base, roof - 0.6, 0, 0.32);
        boxAt(side, 'redDark', u - 0.3, u + 0.3, roof - 0.6, roof + 0.4, 0, 0.26);
      }
      // перемычка открытого венца и карниз белого низа
      boxAt(side, 'red', 0, width, top - 0.8, top, 0, 0.5);
      boxAt(side, 'red', 0, width, roof - 0.2, roof + 0.3, 0, 0.3);
      boxAt(side, 'white', -0.3, width + 0.3, base - 0.3, base + 0.2, 0, 0.8);
      boxAt(side, 'white', -0.3, width + 0.3, SHOP - 0.25, SHOP + 0.2, 0, 0.9);
      const [ax, az] = at(0, 0.95);
      const [bx, bz] = at(width, 0.95);
      line((ax + bx) / 2, SHOP, (az + bz) / 2, Math.abs(bx - ax) + 0.1, 0.1, Math.abs(bz - az) + 0.1);
      const [cx1, cz1] = at(0, 0.55);
      const [cx2, cz2] = at(width, 0.55);
      line((cx1 + cx2) / 2, top + 0.02, (cz1 + cz2) / 2, Math.abs(cx2 - cx1) + 0.1, 0.07, Math.abs(cz2 - cz1) + 0.1);
      // стеклянная колонна балконов на торцах
      if (!main) {
        const from = name === 'north' ? 2.2 : width - 6.2;
        boxAt(side, 'frame', from, from + 4, base, roof - 1, 0, 0.9);
        const [gx, gz] = at(from + 2, 0.93);
        face((t) => sheet(4, base, roof - 1, (rect) => {
          const c = COLORS[t];
          const rnd = seeded(number + 3);
          rect(0, base, 4, roof - base, c.frame);
          for (let h = base; h < roof - 3; h += FLOOR) [0.15, 2.05].forEach((u) => pane(rect, c, t === 'night', rnd, u, h + 0.4, 1.8, 2.6, 0.6));
        }), 4, base, roof - 1, gx, gz, turn, shade);
      }
    });
    cubes.forEach(([name, u1, u2, from, to]) => {
      const side = all[name];
      cube(side, u1, u2, from, to);
      // куб у края заворачивает на торец
      if (name === 'east') {
        if (u1 < 0.1) cube(all.south, w - 5.5, w, from, to);
        if (u2 > d - 0.1) cube(all.north, 0, 5.5, from, to);
      }
      if (name === 'west') {
        if (u1 < 0.1) cube(all.north, w - 5.5, w, from, to);
        if (u2 > d - 0.1) cube(all.south, 0, 5.5, from, to);
      }
    });
    small('roof', cx - w / 2, cx + w / 2, roof + 0.3, roof + 0.7, cz - d / 2, cz + d / 2);
    const roofing = basic();
    themed.push((theme) => roofing.color.set(COLORS[theme].roof).multiplyScalar(1.15));
    const hip = add(new THREE.Mesh(new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1, true).rotateY(Math.PI / 4), roofing));
    hip.scale.set(w - 1.6, 1.6, d - 1.6);
    hip.position.set(cx, roof + 1.5, cz);
    return { all, roof, top };
  }

  const h = (floor) => SHOP + floor * FLOOR;
  // южная башня (21×21), средняя (выше всех) и северная, чуть отступившая во двор
  const south = tower(0, 30.8, 21, 21, 18, 4.5, h(3), [['east', 0, 11, h(14), h(16)], ['east', 10, 21, h(6), h(8)], ['west', 10, 21, h(13), h(15)]]);
  const middle = tower(0, 0, 21, 28.8, 18, 3.6, h(5), [['east', 0, 11.4, h(12), h(14)], ['west', 17.4, 28.8, h(13), h(15)], ['west', 0, 11.4, h(5), h(7)]]);
  const north = tower(-4, -33, 21, 28.8, 18, 3.6, h(2), [
    ['east', 17.4, 28.8, h(13), h(15)], ['east', 0, 11.4, h(7), h(9)], ['east', 17.4, 28.8, h(4), h(5)], ['west', 0, 11.4, h(10), h(12)],
  ]);

  // низкие белые перемычки между башнями
  [[-17.5, -15.5, -12, 6], [15.5, 19.5, -10, 8]].forEach(([z1, z2, x1, x2]) => {
    block('white', x1, x2, -1, 11.7, z1, z2);
    small('joint', x1 - 0.2, x2 + 0.2, 11.7, 12.1, z1, z2);
  });

  // надписи
  const sign = (side, u, width, y, height, lines) => {
    const [x, z] = side.at(u, 0.62);
    const cache = {};
    face((t) => (cache[t] ||= sheet(width, 0, height, (rect, text) => {
      rect(0, 0, width, height, COLORS[t].redDark);
      lines.forEach(([value, at, size]) => text(value, width / 2, at, size, COLORS[t].sign));
    })), width, y, y + height, x, z, side.turn, 1);
  };
  sign(north.all.east, 6, 11, north.roof + 0.3, 2.9, [['RED TOWN', 1.85, 1.9], ['ЖИЛОЙ КОМПЛЕКС', 0.5, 0.5]]);
  sign(north.all.north, 5, 7, north.roof - 0.2, 3.4, [['ARZY', 2.1, 2]]);
  sign(middle.all.west, 14.4, 11, middle.roof + 0.3, 2.9, [['RED TOWN', 1.85, 1.9], ['ЖИЛОЙ КОМПЛЕКС', 0.5, 0.5]]);

  // участок по рендеру сверху и генплану
  const outline = [[-23, 24], [-41, 16], [-49, 0], [-35, -39], [-15, -40], [-13, -49], [12, -49], [23, -40], [23, 44], [-11, 44], [-12, 27]];
  const shape = new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, -z)));
  const paving = basic();
  themed.push((theme) => paving.color.set(COLORS[theme].paving));
  add(new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), paving)).position.y = 0.12;

  // стоянка перед домом (восток) и проезд во двор (запад)
  small('road', 11, 22, 0.12, 0.2, -40, 43);
  for (let z = -38; z <= 42; z += 2.8) small('stripe', 11.3, 16, 0.2, 0.23, z, z + 0.14);
  small('road', -23, -18, 0.12, 0.2, -36, 25);
  [[-18, -14.6, -30, -20], [-18, -14.6, -10, 0], [-18, -14.6, 10, 22]].forEach(([x1, x2, z1, z2]) => small('green', x1, x2, 0.12, 0.6, z1, z2));
  small('green', -40, -23, 0.12, 0.3, -30, 14);

  // детские площадки: цветные круги
  const disc = (color, x, z, r, height) => {
    const material = basic();
    themed.push((theme) => material.color.set(COLORS[theme][color]));
    add(new THREE.Mesh(new THREE.CylinderGeometry(r, r, height, 24), material)).position.set(x, height / 2, z);
  };
  [['yellow', -43, -3, 4.2, 0.6], ['blue', -43, -3, 2.6, 0.75], ['blue', -31, -6, 3.6, 0.55], ['coral', -28.5, 3, 3.4, 0.55], ['yellow', -28.5, 3, 1.8, 0.7],
    ['yellow', -30, -16, 3.6, 0.55], ['coral', -27, -19, 1.8, 0.7], ['blue', -31, 12, 2.6, 0.55], ['coral', -28, 18, 3, 0.55]].forEach((spec) => disc(...spec));
  // навесы в углу двора
  for (let z = -35; z <= -18; z += 4.2) {
    [[-36, z], [-30, z], [-36, z + 3], [-30, z + 3]].forEach(([x, pz]) => small('frame', x, x + 0.2, 0.3, 3, pz, pz + 0.2));
    small('wood', -36.3, -29.6, 3, 3.3, z - 0.2, z + 3.4);
  }

  // деревья во дворе и вдоль стоянки
  const spots = [];
  for (let z = -30; z <= 24; z += 4.6) spots.push([-16, z]);
  for (let z = -40; z <= 40; z += 7) spots.push([24, z]);
  const rnd = seeded(57);
  for (let i = 0; i < 34; i++) spots.push([-38 + rnd() * 14, -16 + rnd() * 36]);
  const foliage = basic();
  themed.push((theme) => foliage.color.set(COLORS[theme].tree));
  const trees = add(new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), foliage, spots.length));
  const dummy = new THREE.Object3D();
  spots.forEach(([x, z], i) => {
    const size = 1.2 + rnd() * 0.8;
    dummy.position.set(x, 1.1 + size, z);
    dummy.scale.set(size, size * 1.15, size);
    dummy.updateMatrix();
    trees.setMatrixAt(i, dummy.matrix);
  });

  // двор: плитка, скамьи, фонари, зелень
  addYard({ themed, basic, add }, {
    benches: [[-24.6, -31, 0], [-24.6, -22, 0], [-24.6, -10, 0], [-24.6, 8, 0], [-24.6, 17, 0], [-34, 21, Math.PI / 2], [-41, 14, Math.PI / 2]],
    lamps: [[-21, -32], [-21, -20], [-21, -8], [-21, 4], [-21, 16], [-33, 22], [-38, -22], [-26, -37]],
    pergolas: [[-36, -27, 2.4]],
    conifers: [[-46, -6], [-44, 6], [-40, -30], [-37, 18], [-20, 38]],
    shrubs: [[-24, -28], [-24, -16], [-24, -4], [-24, 12], [-26, 22], [-34, 17], [-37, 6], [-44, -12], [-40, 10], [-33, -8], [-27, -12], [-31, 8], [-39, -20]],
    trees: [[-33, 20], [-26, -34], [-42, 8]],
  });

  return finish();
}
