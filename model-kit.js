// Общие инструменты 3D-моделей: холсты фасадов, повторяемая «случайность».
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';

export const PX = window.LITE ? (window.UHD ? 12 : 8) : Math.min(screen.width, screen.height) < 700 ? 12 : 24; // точек текстуры на метр; телефону хватает половины, памяти у него мало

const LOGO = new Path2D(document.querySelector('#logo path').getAttribute('d'));

export function seeded(seed) {
  let s = seed % 2147483647 || 1;
  return () => (s = s * 48271 % 2147483647) / 2147483647;
}

// цвета стёкол во всех моделях: по ним холст узнаёт окно и рисует в нём комнату
const LIT = new Set(['#fff1d0', '#ffe2a8', '#f6f7ff', '#ffd58f', '#ffe4b0', '#ffd798', '#fff1d4', '#e9efff', '#ffe3ae', '#ffd694', '#fff0cf', '#ffe9c0', '#ffe6b8', '#ffd9a0', '#fff0d2', '#f3d3a2']);
const UNLIT = new Set(['#252d3f', '#2b3345', '#1a2536', '#232a3a', '#222a39', '#222b3b']);

// комната за стеклом: x, y, w, h в точках холста
function room(ctx, x, y, w, h, color, lit, rnd) {
  const fill = (a, b, c, d, style) => { ctx.fillStyle = style; ctx.fillRect(x + a * w, y + b * h, c * w, d * h); };
  const fade = (stops, x2 = 0, y2 = h) => { const g = ctx.createLinearGradient(x, y, x + x2, y + y2); stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s)); return g; };
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  if (!lit) {
    fill(0, 0, 1, 1, fade(['#3a4a68', '#1b2436', '#10151f']));
    if (rnd() < 0.5) fill(rnd() < 0.5 ? 0 : 0.68, 0, 0.32, 1, 'rgba(150,165,195,0.16)'); // штора в тёмной комнате
    ctx.restore(); return;
  }
  fill(0, 0, 1, 1, color);
  fill(0, 0, 1, 1, fade(['rgba(60,30,8,0)', 'rgba(60,30,8,0.1)', 'rgba(50,24,8,0.42)']));
  const shop = w > 2.1 * PX;
  if (shop) { // витрина: полки, товар, ряд светильников
    for (let a = 0.03; a < 0.95; a += 0.35 * PX / w * 2) {
      const tall = 0.35 + rnd() * 0.3; fill(a, 1 - tall, 0.5 * PX / w, tall, 'rgba(45,26,14,0.55)');
      for (let b = 1 - tall + 0.05; b < 0.95; b += 0.12) fill(a, b, 0.5 * PX / w, 0.03, 'rgba(255,214,150,0.5)');
    }
  } else {
    fill(0, 0.7 + rnd() * 0.1, 0.25 + rnd() * 0.5, 0.3, 'rgba(50,28,16,0.6)'); // мебель
    if (rnd() < 0.4) fill(0.55 + rnd() * 0.2, 0.32, 0.16, 0.2, 'rgba(70,45,30,0.45)'); // картина
  }
  const lamps = shop ? Math.round(w / PX / 1.2) : 1;
  for (let i = 0; i < lamps; i++) {
    const lx = x + w * (shop ? (i + 0.5) / lamps : 0.3 + rnd() * 0.4), ly = y + h * 0.13, r = Math.max(h * 0.55, 6), g = ctx.createRadialGradient(lx, ly, 0, lx, ly, r);
    g.addColorStop(0, 'rgba(255,255,248,1)'); g.addColorStop(0.12, 'rgba(255,246,220,0.6)'); g.addColorStop(1, 'rgba(255,236,190,0)');
    ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  }
  if (!shop) {
    const kind = rnd(), folds = (from, wide) => { for (let a = 0; a < wide; a += 2.4 / w) fill(from + a, 0, 2.6 / w, 1, `rgba(${rnd() < 0.5 ? '236,206,164' : '178,136,96'},0.62)`); };
    if (kind < 0.55) { const k = 0.14 + rnd() * 0.16; folds(0, k); folds(1 - k, k); } // шторы по бокам
    else if (kind < 0.7) fill(0, 0, 1, 0.3 + rnd() * 0.35, 'rgba(214,180,136,0.75)'); // рулонная штора
    else if (kind < 0.82) folds(0, 1); // занавешено
    if (rnd() < 0.25) fill(0, 0, 1, 1, 'rgba(38,20,10,0.38)'); // приглушённый свет
  }
  fill(0, 0, 1, 1, fade(['rgba(12,14,24,0.5)', 'rgba(12,14,24,0)', 'rgba(12,14,24,0)', 'rgba(12,14,24,0)', 'rgba(12,14,24,0)', 'rgba(12,14,24,0)'])); // тень от перемычки
  ctx.restore();
}

// луч настенного светильника: мягкий конус, белая заготовка красится в нужный цвет
const cones = {};
function cone(color) {
  if (cones[color]) return cones[color];
  const canvas = document.createElement('canvas'), n = 96; canvas.width = canvas.height = n;
  const ctx = canvas.getContext('2d'), image = ctx.createImageData(n, n), rgb = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = (x + 0.5) / n * 2 - 1, dy = (y + 0.5) / n, far = Math.hypot(dx * 0.5, dy), side = Math.abs(dx * 0.5) / (dy + 0.04);
    const a = Math.max(0, 1 - far) ** 2 * Math.exp(-side * side * 4.5) * Math.min(1, 0.1 / (far * far + 0.05) + 0.35);
    image.data.set([...rgb, 255 * Math.min(1, a)], (y * n + x) * 4);
  }
  ctx.putImageData(image, 0, 0);
  return (cones[color] = canvas);
}

// холст фасада: координаты задаются в метрах (u слева направо, h от земли)
let sheets = 0; // у каждого холста свои комнаты
export function sheet(width, bottom, top, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * PX);
  canvas.height = Math.round((top - bottom) * PX);
  const ctx = canvas.getContext('2d'), more = seeded(++sheets * 7919);
  const mask = document.createElement('canvas'); mask.width = Math.ceil(canvas.width / 2); mask.height = Math.ceil(canvas.height / 2); // где стекло: окна утоплены в стену
  const glass = mask.getContext('2d'); glass.scale(mask.width / canvas.width, mask.height / canvas.height);
  const rect = (u, h, w, height, color) => {
    const box = [u * PX, (top - h - height) * PX, w * PX, height * PX], lit = LIT.has(color);
    if ((lit || UNLIT.has(color)) && w >= 0.45 && height >= 0.8) {
      const parts = w > 2.1 && h >= 8 ? Math.round(w / 1.5) : 1; // широкое окно квартиры — несколько створок, внизу — витрина
      for (let i = 0; i < parts; i++) room(ctx, box[0] + box[2] * i / parts, box[1], box[2] / parts, box[3], color, lit, more);
      glass.fillStyle = '#fff'; glass.fillRect(...box); return;
    }
    ctx.fillStyle = color; ctx.fillRect(...box);
    if (w > 0.4 && height > 0.4 && color.length === 7) { glass.fillStyle = '#000'; glass.fillRect(...box); }
  };
  rect.light = (u, h, color, reach = 3) => { // свет вверх и вниз по стене
    const r = reach * PX, x = u * PX, y = (top - h) * PX;
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.translate(x, y);
    ctx.drawImage(cone(color), -r / 2, 0, r, r); ctx.scale(1, -1); ctx.drawImage(cone(color), -r / 2, 0, r, r);
    ctx.restore();
    ctx.fillStyle = '#14141a'; ctx.fillRect(x - 0.07 * PX, y - 0.16 * PX, 0.14 * PX, 0.32 * PX);
  };
  const text = (value, u, h, size, color, align = 'center') => {
    ctx.fillStyle = color;
    if (value === 'ARZY') { // вместо букв — логотип целиком, вместе со строкой GROUP
      const k = size * PX / 224;
      ctx.setTransform(k, 0, 0, k, u * PX - 307.2 * k, (top - h - size * 0.39) * PX);
      ctx.fill(LOGO);
      ctx.resetTransform();
      return;
    }
    ctx.font = `700 ${size * PX}px "Helvetica Neue", Arial, sans-serif`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(value, u * PX, (top - h) * PX);
  };
  draw(rect, text);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.userData.mask = new THREE.CanvasTexture(mask); texture.userData.mask.format = THREE.RedFormat; texture.userData.mask.anisotropy = 4;
  texture.userData.size = new THREE.Vector2(width, top - bottom);
  return texture;
}

// окно с переплётом; ночью часть окон горит
export function pane(rect, c, night, rnd, u, h, w, height, share = 0.68) {
  const lit = !night || rnd() < share;
  rect(u - 0.1, h - 0.1, w + 0.2, height + 0.2, c.frame);
  rect(u, h, w, height, lit ? c.glass[Math.floor(rnd() * c.glass.length)] : '#252d3f');
  rect(u + w * 0.55, h, 0.09, height, c.frame);
  rect(u, h + height * 0.24, w, 0.09, c.frame);
}

// настенный светильник «вверх-вниз»
export function sconce(rect, color, u, h) {
  rect.light(u, h, color);
}

// Заготовка модели: коробки, фасады, светящиеся линии. COLORS = { day: {...}, night: {...} }.
export function createKit(COLORS) {
  const group = new THREE.Group();
  const themed = [];    // функции, которые перекрашивают части модели
  const basic = (options) => new THREE.MeshBasicMaterial(options);
  const add = (mesh) => { group.add(mesh); return mesh; };

  // грани деталей освещены по-разному, иначе объём не читается
  const shades = {};
  const shaded = (name) => (shades[name] ||= [0.82, 0.92, 1.1, 0.6, 0.9, 1].map((k) => {
    const material = basic();
    themed.push((theme) => {
      const paint = COLORS[theme][name];
      if (paint.isTexture) { material.map = paint; material.color.setScalar(k); } else material.color.set(paint).multiplyScalar(k);
    });
    return material;
  }));

  // деталь по границам: x1..x2, высота y1..y2, z1..z2
  const block = (name, x1, x2, y1, y2, z1, z2) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(x2 - x1, y2 - y1, z2 - z1), shaded(name));
    mesh.position.set((x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2);
    return add(mesh);
  };

  // плоский фасад с нарисованной текстурой
  const face = (textureFor, width, bottom, top, x, z, turn, shade) => {
    const material = basic();
    const cache = {};
    themed.push((theme) => {
      material.map = cache[theme] ||= textureFor(theme);
      material.color.setScalar(theme === 'night' ? 0.45 + shade * 0.55 : shade);
      material.needsUpdate = true;
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, top - bottom), material);
    mesh.position.set(x, (top + bottom) / 2, z);
    mesh.rotation.y = turn;
    return add(mesh);
  };

  // светодиодные линии и их свечение (только ночью)
  const led = basic();
  const bloom = basic({ transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false });
  const nightOnly = [];
  themed.push((theme) => {
    led.color.set(COLORS[theme].led);
    bloom.color.set(COLORS.night.led);
    nightOnly.forEach((mesh) => { mesh.visible = theme === 'night'; });
  });
  const line = (x, y, z, sx, sy, sz) => {
    [[0, led], [0.7, bloom]].forEach(([grow, material]) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx + grow, sy + grow, sz + grow), material);
      mesh.position.set(x, y, z);
      nightOnly.push(mesh);
      add(mesh);
    });
  };

  // много мелких коробок (пилястры, разметка, ограды) рисуются пачкой — по одному объекту на цвет
  const batches = {};
  const small = (name, x1, x2, y1, y2, z1, z2) => (batches[name] ||= []).push([x1, x2, y1, y2, z1, z2]);
  const flush = () => {
    const cube = new THREE.BoxGeometry(1, 1, 1);
    const dummy = new THREE.Object3D();
    Object.entries(batches).forEach(([name, list]) => {
      const mesh = add(new THREE.InstancedMesh(cube, shaded(name), list.length));
      list.forEach(([x1, x2, y1, y2, z1, z2], i) => {
        dummy.position.set((x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2);
        dummy.scale.set(x2 - x1, y2 - y1, z2 - z1);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
    });
  };

  function finish() {
    flush();
    return {
      object: group,
      body: group,
      setTheme(theme) { themed.forEach((apply) => apply(theme)); },
      // heading — поворот дома в градусах
      update(heading) { group.rotation.y = heading * Math.PI / 180; },
    };
  }

  return { themed, basic, add, block, small, face, line, finish };
}

// Дома со скруглёнными углами радиуса R: контур, пояса вдоль него и фасад-лента.
export function createRounded({ themed, basic, add }, COLORS, R) {
  // контур дома со скруглёнными углами: точки и направление «наружу»
  function outline(x1, x2, z1, z2) {
    const points = [];
    [[x2 - R, z1 + R, -90], [x2 - R, z2 - R, 0], [x1 + R, z2 - R, 90], [x1 + R, z1 + R, 180]].forEach(([cx, cz, from]) => {
      for (let i = 0; i <= 6; i++) {
        const a = (from + i * 15) * Math.PI / 180, nx = Math.cos(a), nz = Math.sin(a);
        points.push([cx + nx * R, cz + nz * R, nx, nz]);
      }
    });
    return points;
  }

  // пояс вдоль контура: от in до out метров от стены, по высоте y1..y2; грани светлее и темнее по сторонам света
  function band(points, from, out, y1, y2, key, closed = true) {
    const list = closed ? [...points, points[0]] : points, position = [], colors = [];
    const push = (...corners) => [0, 1, 2, 0, 2, 3].forEach((i) => position.push(...corners[i]));
    const tone = (k) => { for (let i = 0; i < 6; i++) colors.push(k, k, k); };
    for (let i = 0; i < list.length - 1; i++) {
      const [a, b] = [list[i], list[i + 1]];
      const at = (p, d, y) => [p[0] + p[2] * d, y, p[1] + p[3] * d];
      const nx = (a[2] + b[2]) / 2, nz = (a[3] + b[3]) / 2, k = 0.9 + nx * 0.1 + nz * 0.05;
      push(at(a, out, y1), at(b, out, y1), at(b, out, y2), at(a, out, y2)); tone(k);
      push(at(a, from, y1), at(b, from, y1), at(b, from, y2), at(a, from, y2)); tone(0.7);
      push(at(a, from, y2), at(b, from, y2), at(b, out, y2), at(a, out, y2)); tone(1.12);
      push(at(a, from, y1), at(b, from, y1), at(b, out, y1), at(a, out, y1)); tone(0.6);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    const m = basic({ side: THREE.DoubleSide, vertexColors: true });
    themed.push((theme) => m.color.set(COLORS[theme][key]));
    return add(new THREE.Mesh(geometry, m));
  }

  // остекление: по контуру натянута одна лента с рисунком окон
  function skin(points, y1, y2, draw, number) {
    const list = [...points, points[0]];
    const length = [0];
    for (let i = 1; i < list.length; i++) length.push(length[i - 1] + Math.hypot(list[i][0] - list[i - 1][0], list[i][1] - list[i - 1][1]));
    // четыре стены с углами: каждая — свой холст, чтобы рисунок оставался чётким
    for (let s = 0; s < 8; s++) {
      const corner = s % 2 === 0, first = Math.floor(s / 2) * 7 + (corner ? 0 : 6), last = corner ? first + 6 : first + 1;
      const w = length[last] - length[first], position = [], uv = [];
      for (let i = first; i < last; i++) {
        const [a, b] = [list[i], list[i + 1]], u1 = (length[i] - length[first]) / w, u2 = (length[i + 1] - length[first]) / w;
        // вид снаружи: слева направо контур идёт в обратную сторону
        [[b, y1, 1 - u2, 0], [a, y1, 1 - u1, 0], [a, y2, 1 - u1, 1], [b, y1, 1 - u2, 0], [a, y2, 1 - u1, 1], [b, y2, 1 - u2, 1]].forEach(([p, y, u, v]) => { position.push(p[0], y, p[1]); uv.push(u, v); });
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geometry.computeVertexNormals();
      const m = basic({ side: THREE.DoubleSide }), cache = {}, id = number + s * 13, middle = list[Math.floor((first + last) / 2)];
      const shade = corner ? 1 : 0.94 + middle[2] * 0.06;
      themed.push((theme) => {
        m.map = cache[theme] ||= sheet(w, y1, y2, (rect) => draw(rect, COLORS[theme], theme === 'night', w, corner, seeded(id)));
        m.color.setScalar(shade);
        m.needsUpdate = true;
      });
      add(new THREE.Mesh(geometry, m));
    }
  }

  return { outline, band, skin };
}

// Четыре стены дома: draw(box, u, i, n) для каждой границы пролёта; box(цвет, u1, u2, h1, h2, d1, d2), d — метры наружу от стены.
export function eachSide(small, [x1, x2, z1, z2], inset, step, draw) {
  [[x1, x2, z1, -1, 'x'], [x1, x2, z2, 1, 'x'], [z1, z2, x1, -1, 'z'], [z1, z2, x2, 1, 'z']].forEach(([a, b, fixed, out, axis]) => {
    const w = b - a - 2 * inset, n = Math.max(1, Math.round(w / step));
    const box = (name, u1, u2, h1, h2, d1, d2) => {
      const lo = Math.min(fixed + out * d1, fixed + out * d2), hi = Math.max(fixed + out * d1, fixed + out * d2);
      axis === 'x' ? small(name, u1, u2, h1, h2, lo, hi) : small(name, lo, hi, h1, h2, u1, u2);
    };
    for (let i = 0; i <= n; i++) draw(box, a + inset + i * w / n, i, n);
  });
}

// Стоянка вдоль оси z: разметка и машины через одну.
export function parkingRow(small, rnd, x, z1, z2) {
  for (let z = z1; z <= z2; z += 2.55) {
    small('stripe', x, x + 4.8, 0.1, 0.13, z, z + 0.12);
    if (z + 2.6 > z2 || rnd() > 0.55) continue;
    small(`car${1 + Math.floor(rnd() * 4)}`, x + 0.3, x + 4.6, 0.4, 1, z + 0.45, z + 2.2);
    small('unit', x + 1.3, x + 3.8, 1, 1.5, z + 0.57, z + 2.08);
  }
}

// Обстановка двора: плитка, скамьи под навесами, фонари, перголы, деревья со стволами, хвойные и кусты.
// Ничего не зависит от палитры дома — свои цвета на день и ночь.
const YARD = {
  day: { wood: '#a9744a', roofWood: '#c4664a', pole: '#3b3d43', lamp: '#fff1cf', trunk: '#6b4a30', crown: '#557a41', conifer: '#436a3a', shrub: '#6f9456', tile: 0.95 },
  night: { wood: '#46311f', roofWood: '#4b2c28', pole: '#15161b', lamp: '#ffd99a', trunk: '#2a1d14', crown: '#1c3124', conifer: '#17281d', shrub: '#223a29', tile: 0.26 },
};

export function addYard({ themed, basic, add }, spec) {
  const dummy = new THREE.Object3D();
  const material = (key, k = 1) => {
    const m = basic();
    themed.push((theme) => m.color.set(YARD[theme][key]).multiplyScalar(k));
    return m;
  };
  const instances = (geometry, mat, list, place) => {
    if (!list || !list.length) return;
    const mesh = add(new THREE.InstancedMesh(geometry, mat, list.length));
    list.forEach((item, i) => {
      place(dummy, item, i);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
  };
  const cube = new THREE.BoxGeometry(1, 1, 1);
  const box = (dummy_, x1, x2, y1, y2, z1, z2) => {
    dummy_.position.set((x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2);
    dummy_.scale.set(x2 - x1, y2 - y1, z2 - z1);
    dummy_.rotation.set(0, 0, 0);
  };

  // плитка двух тонов серого
  if (spec.pavers && spec.pavers.length) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const t = canvas.getContext('2d');
    const rnd = seeded(5);
    t.fillStyle = '#bdbdbd'; t.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) {
      const shade = 150 + Math.floor(rnd() * 70);
      t.fillStyle = `rgb(${shade},${shade},${shade + 4})`;
      t.fillRect(x * 32 + (y % 2) * 16 + 1, y * 16 + 1, 30, 14);
    }
    spec.pavers.forEach(([x1, x2, z1, z2, y]) => {
      const map = new THREE.CanvasTexture(canvas);
      map.wrapS = map.wrapT = THREE.RepeatWrapping;
      map.repeat.set((x2 - x1) / 3, (z2 - z1) / 3);
      map.colorSpace = THREE.SRGBColorSpace;
      const m = basic({ map });
      themed.push((theme) => m.color.setScalar(YARD[theme].tile));
      const plane = add(new THREE.Mesh(new THREE.PlaneGeometry(x2 - x1, z2 - z1).rotateX(-Math.PI / 2), m));
      plane.position.set((x1 + x2) / 2, y, (z1 + z2) / 2);
    });
  }

  // скамьи: [x, z, поворот] — сиденье, спинка и навес на двух стойках
  const benchSeat = material('wood'), benchRoof = material('roofWood'), pole = material('pole');
  const parts = [];
  (spec.benches || []).forEach(([x, z, turn = 0]) => {
    const c = Math.cos(turn), s = Math.sin(turn);
    const at = (dx, dz) => [x + dx * c + dz * s, z - dx * s + dz * c];
    [[-0.3, 0.3, 0.17, 0.55, -0.95, 0.95, benchSeat], [0.25, 0.4, 0.55, 1.0, -0.95, 0.95, benchSeat],
      [-0.3, -0.22, 0.17, 2.3, -0.95, -0.85, pole], [-0.3, -0.22, 0.17, 2.3, 0.85, 0.95, pole],
      [-0.9, 0.65, 2.3, 2.42, -1.05, 1.05, benchRoof]].forEach(([a, b, y1, y2, c1, c2, mat]) => {
      const [px, pz] = at((a + b) / 2, (c1 + c2) / 2);
      parts.push([px, pz, b - a, y2 - y1, c2 - c1, (y1 + y2) / 2, turn, mat]);
    });
  });
  [benchSeat, benchRoof, pole].forEach((mat) => {
    instances(cube, mat, parts.filter((p) => p[7] === mat), (d, [px, pz, sx, sy, sz, py, turn]) => {
      d.position.set(px, py, pz);
      d.scale.set(sx, sy, sz);
      d.rotation.set(0, turn, 0);
    });
  });

  // фонари
  const lamps = spec.lamps || [];
  instances(cube, pole, lamps, (d, [x, z]) => { box(d, x - 0.06, x + 0.06, 0.17, 3.6, z - 0.06, z + 0.06); });
  if (lamps.length) {
    const head = material('lamp');
    const glow = basic({ transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false });
    themed.push((theme) => { glow.color.set(YARD.night.lamp); glow.visible = theme === 'night'; });
    instances(new THREE.SphereGeometry(0.22, 10, 8), head, lamps, (d, [x, z]) => { d.position.set(x, 3.75, z); d.scale.setScalar(1); d.rotation.set(0, 0, 0); });
    instances(new THREE.SphereGeometry(1.2, 10, 8), glow, lamps, (d, [x, z]) => { d.position.set(x, 3.75, z); d.scale.setScalar(1); d.rotation.set(0, 0, 0); });
  }

  // круглые перголы: [x, z, радиус]
  (spec.pergolas || []).forEach(([x, z, r]) => {
    [r, r * 0.55].forEach((rad) => {
      const ring = add(new THREE.Mesh(new THREE.TorusGeometry(rad, 0.11, 8, 36), benchRoof));
      ring.position.set(x, 3, z);
      ring.rotation.x = Math.PI / 2;
    });
    const posts = [];
    for (let k = 0; k < 8; k++) posts.push([x + Math.cos(k * Math.PI / 4) * r, z + Math.sin(k * Math.PI / 4) * r]);
    instances(cube, benchSeat, posts, (d, [px, pz]) => { box(d, px - 0.07, px + 0.07, 0.17, 3, pz - 0.07, pz + 0.07); });
  });

  // деревья: [x, z] — ствол и ещё одна крона; хвойные и кусты
  const trees = spec.trees || [];
  const rnd2 = seeded(303);
  instances(new THREE.CylinderGeometry(0.18, 0.28, 1, 7), material('trunk'), trees, (d, [x, z]) => {
    const h = 1.8 + rnd2() * 0.8;
    d.position.set(x, 0.15 + h / 2, z); d.scale.set(1, h, 1); d.rotation.set(0, 0, 0);
  });
  instances(new THREE.IcosahedronGeometry(1, 1), material('crown'), trees, (d, [x, z]) => {
    const size = 1.5 + rnd2() * 0.9;
    d.position.set(x, 1.6 + size, z); d.scale.set(size, size * 1.1, size); d.rotation.set(0, 0, 0);
  });
  instances(new THREE.ConeGeometry(1, 1, 9), material('conifer'), spec.conifers, (d, [x, z]) => {
    const h = 3.6 + rnd2() * 3, w = 0.9 + rnd2() * 0.7;
    d.position.set(x, 0.3 + h / 2, z); d.scale.set(w, h, w); d.rotation.set(0, 0, 0);
  });
  instances(new THREE.IcosahedronGeometry(1, 1), material('shrub'), spec.shrubs, (d, [x, z]) => {
    const r = 0.35 + rnd2() * 0.55;
    d.position.set(x, 0.3 + r * 0.6, z); d.scale.set(r * 1.3, r, r * 1.3); d.rotation.set(0, 0, 0);
  });
}
