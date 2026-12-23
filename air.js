// Цифры в воздухе рядом с домом: собраны из светящихся точек и привязаны к краю здания, поэтому едут за ним при облёте.
import * as THREE from 'three';

const ROWS = 14, STEP = () => (innerWidth <= 760 ? 2.5 : 4.6), PAD = 16; // точек по высоте, шаг точки и запас вокруг цифр в px
const v = new THREE.Vector3(), clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// светящаяся точка нужного оттенка, готовая картинка
const GLOW = Array.from({ length: 8 }, (_, i) => {
  const c = document.createElement('canvas'), g = c.getContext('2d'), k = i / 7, rgb = [70 - 30 * k, 145 + 85 * k, 255].map(Math.round);
  c.width = c.height = 48;
  const r = g.createRadialGradient(24, 24, 0, 24, 24, 24);
  [[0, '255,255,255', 1], [0.16, rgb.map((x) => Math.round(x * 0.6 + 102)), 1], [0.3, rgb, 0.95], [0.38, rgb, 0.24], [1, rgb, 0]].forEach(([at, color, a]) => r.addColorStop(at, `rgba(${color},${a})`));
  g.fillStyle = r; g.fillRect(0, 0, 48, 48);
  return c;
});

// число → список точек [столбец, строка, горит ли, случайность]
function matrix(value) {
  const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }), cell = 8, font = `600 ${ROWS * cell * 1.4}px Oxanium, sans-serif`;
  g.font = font; const cols = Math.ceil(g.measureText(value).width / cell);
  c.width = cols * cell; c.height = ROWS * cell; g.font = font; g.textBaseline = 'alphabetic'; g.fillText(value, 0, c.height);
  const data = g.getImageData(0, 0, c.width, c.height).data, dots = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < cols; x++) {
    let sum = 0; for (let i = 0; i < cell; i++) for (let j = 0; j < cell; j++) sum += data[((y * cell + i) * c.width + x * cell + j) * 4 + 3];
    dots.push([x, y, sum / 255 / cell / cell > 0.42, Math.random()]);
  }
  return { cols, dots };
}

// крайние точки стен дома в плане: по ним видно, где сейчас его левый и правый край
function outline(item) {
  const all = [], best = Array.from({ length: 32 }, () => [-Infinity]);
  item.holder.updateMatrixWorld(true);
  item.holder.traverse((m) => { if (m.isLineSegments) { const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); if (v.y > item.height * 0.45) all.push([v.x, v.z]); } } });
  all.forEach(([x, z]) => best.forEach((b, i) => { const a = i / 32 * Math.PI * 2, d = x * Math.cos(a) + z * Math.sin(a); if (d > b[0]) best[i] = [d, x, z]; }));
  return best.map(([, x, z]) => [x, z]);
}

export function createAir(root, still) {
  let list = [], item = null, normal = 1, born = null;
  const lines = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); lines.setAttribute('aria-hidden', 'true');

  // far — обычное расстояние от камеры до этого дома
  function show(next, far) {
    item = next; normal = far; born = null; item.outline ||= outline(item); root.classList.remove('on');
    list = item.o.facts.map(([value, word], i, all) => {
      const box = document.createElement('div'), canvas = document.createElement('canvas'), dt = document.createElement('dt'), dd = document.createElement('dd');
      const row = all.length > 2 ? i >> 1 : i, pair = all[i ^ 1]; // слева места больше: туда более длинное число пары
      const side = all.length > 2 && pair && (value.length > pair[0].length || (value.length === pair[0].length && i % 2)) ? -1 : 1;
      dt.textContent = word; canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', value); dd.append(canvas); box.append(dt, dd); box.className = side < 0 ? 'left' : '';
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'polyline'), dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); dot.setAttribute('r', 3.5);
      return { box, canvas, line, dot, side, row, ...matrix(value) };
    });
    lines.replaceChildren(...list.flatMap((f) => [f.line, f.dot])); root.replaceChildren(...list.map((f) => f.box)); root.after(lines);
    list.forEach((f) => { const s = f.step = STEP(), k = f.k = Math.min(2, devicePixelRatio); f.w = f.cols * s; f.h = ROWS * s; f.canvas.width = (f.w + PAD * 2) * k; f.canvas.height = (f.h + PAD * 2) * k; Object.assign(f.canvas.style, { width: `${f.w + PAD * 2}px`, height: `${f.h + PAD * 2}px`, margin: `${-PAD}px` }); f.wide = Math.max(f.w, f.box.offsetWidth); });
  }

  // near — камера подлетела
  function update(camera, time, near) {
    const on = near && !!item; root.classList.toggle('on', on); lines.classList.toggle('on', on);
    if (!on) return;
    born ??= time;
    const small = innerWidth <= 760, normalSize = clamp(normal / Math.hypot(camera.position.x - item.x, camera.position.y - item.height * 0.42, camera.position.z - item.z), 0.62, 1.25), last = {};
    list.forEach((f) => {
      const h = item.height * (f.row ? 0.46 : 0.88); let edge = null;
      item.outline.forEach(([x, z]) => { v.set(x, h, z).project(camera); if (v.z < 1 && (!edge || v.x * f.side > edge[0] * f.side)) edge = [v.x, v.y]; });
      if (!edge) return;
      const ax = (edge[0] + 1) / 2 * innerWidth, ay = (1 - edge[1]) / 2 * innerHeight, gap = (small ? 14 : 48) * normalSize, room = (f.side > 0 ? innerWidth - ax : ax) - gap - (small ? 10 : 36);
      const size = clamp(room / f.wide, normalSize * 0.55, normalSize), wide = f.wide * size, tall = (f.h + 30) * size;
      const x = f.side > 0 ? Math.min(ax + gap, innerWidth - wide - (small ? 10 : 36)) : Math.max(ax - gap - wide, small ? 10 : 36);
      const y = last[f.side] = clamp(Math.max(ay - tall * 0.5, (last[f.side] ?? -1e4) + tall + 26 * size), 76, innerHeight - tall - 120);
      f.box.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${size.toFixed(3)}) perspective(700px) rotateY(${-14 * f.side}deg)`;
      const under = y + tall + 5 * size, from = f.side > 0 ? x : x + wide, to = f.side > 0 ? x + wide : x;
      f.line.setAttribute('points', `${ax.toFixed(1)},${ay.toFixed(1)} ${from.toFixed(1)},${under.toFixed(1)} ${to.toFixed(1)},${under.toFixed(1)}`);
      f.dot.setAttribute('cx', ax.toFixed(1)); f.dot.setAttribute('cy', ay.toFixed(1));
      draw(f, still ? 9 : time - born - f.row * 0.25 - (f.side < 0 ? 0.12 : 0), time);
    });
  }

  function draw(f, age, time) {
    const g = f.canvas.getContext('2d'), s = f.step; g.setTransform(f.k, 0, 0, f.k, PAD * f.k, PAD * f.k); g.clearRect(-PAD, -PAD, f.w + PAD * 2, f.h + PAD * 2);
    const sweep = still ? -99 : (time * 16) % (f.cols + 60); // блик пробегает по цифрам
    f.dots.forEach(([x, y, lit, r]) => {
      const a = clamp((age - r * 0.8 - x * 0.012) / 0.55, 0, 1), ease = 1 - (1 - a) ** 3, px = (x + 0.5) * s, py = (y + 0.5) * s;
      if (!lit) { g.globalAlpha = 0.16 * ease; g.fillStyle = '#4aa8ff'; g.fillRect(px - 0.6, py - 0.6, 1.2, 1.2); return; }
      const shine = Math.exp(-((x + y * 0.5 - sweep) ** 2) / 9), size = s * (2.35 + shine * 0.9), far = (1 - ease) * PAD;
      g.globalAlpha = ease * (still ? 1 : 0.86 + 0.14 * Math.sin(time * 3 + r * 40));
      g.drawImage(GLOW[Math.min(7, Math.floor((x / f.cols * 0.7 + y / ROWS * 0.3) * 8))], px - size / 2 + Math.cos(r * 99) * far, py - size / 2 + Math.sin(r * 99) * far, size, size);
    });
  }
  return { show, update };
}
