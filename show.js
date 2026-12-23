// «Рост города», облёт «Тур» с записью видео и падающий снег.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';
import { sharedRenderer, shared } from './three-map.js';

const $ = (id) => document.getElementById(id);
const PHONE = window.innerWidth <= 700;
const GROUND = window.CITY_LEVEL * 1.5;
const map = window.map;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// ---------- снегопад: хлопья в плоскости экрана, сдвигаются при повороте камеры ----------
const FLAKES = PHONE ? 380 : 900;
const snowMaterial = new THREE.ShaderMaterial({
  uniforms: { ...shared, uTurn: { value: 0 }, uAspect: { value: 1 }, uPixel: { value: 1 } },
  transparent: true, depthTest: false, depthWrite: false,
  vertexShader: `
    uniform float uTime, uTurn, uAspect, uPixel, uSnow; varying float vA;
    void main() {
      float near = position.z;                         // 0 — далёкая снежинка, 1 — близкая
      float x = position.x + uTurn * (0.5 + near) + sin(uTime * (0.5 + near * 0.6) + position.y * 40.0) * 0.012 + uTime * 0.008;
      float y = position.y - uTime * (0.035 + near * 0.075);
      gl_Position = vec4(fract(x) * 2.1 - 1.05, fract(y) * 2.1 - 1.05, 0.0, 1.0);
      gl_PointSize = (1.6 + near * near * 5.5) * uPixel;
      vA = (0.4 + 0.5 * near) * uSnow;
    }`,
  fragmentShader: `
    varying float vA;
    void main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(1.0, 1.0, 1.0, vA * smoothstep(1.0, 0.25, d)); }`,
});
const flakes = new THREE.BufferGeometry();
flakes.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: FLAKES * 3 }, (_, i) => (i % 3 === 2 ? Math.random() ** 2 : Math.random())), 3));
const snowScene = new THREE.Scene();
const points = new THREE.Points(flakes, snowMaterial);
points.frustumCulled = false;
snowScene.add(points);
const snowCamera = new THREE.Camera();
const snowLayer = {
  id: 'snowfall', type: 'custom', renderingMode: '3d',
  onAdd(m, gl) { this.renderer = sharedRenderer(m, gl); },
  render() {
    if (shared.uSnow.value <= 0) return;
    shared.uTime.value = (performance.now() / 1000) % 3600;
    snowMaterial.uniforms.uTurn.value = -map.getBearing() / 90;
    snowMaterial.uniforms.uPixel.value = map.getPixelRatio();
    this.renderer.resetState();
    this.renderer.render(snowScene, snowCamera);
    map.triggerRepaint();
  },
};

// ---------- общий режим показа: интерфейс спрятан, внизу подпись и «Стоп» ----------
let running = null; // { stop } — идёт рост или тур
const caption = (title, text = '') => {
  $('show-title').textContent = title;
  $('show-text').textContent = text;
  $('show-caption').classList.toggle('on', !!title);
};
function begin(name) {
  if (running || window.walkActive) return null;
  window.ui.stopRotation();
  window.ui.closeCard();
  map.stop();
  document.body.classList.add('showing', name);
  document.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
  $('show').hidden = false;
  map.setPadding({ left: 0, right: 0, top: 0, bottom: 0 });
  map.setCenterClampedToGround(false);
  const run = { stopped: false };
  running = run;
  return run;
}
function finish(name) {
  running = null;
  document.body.classList.remove('showing', name);
  $('show').hidden = true;
  $('show-count').hidden = true;
  caption('');
  map.setCenterClampedToGround(true);
  window.ui.padMap();
}
$('show-stop').onclick = () => { if (running) running.stopped = true; };
window.addEventListener('keydown', (e) => { if (e.code === 'Escape' && running) running.stopped = true; });

// покадровый цикл: step(доля 0…1, секунды); прерывается кнопкой «Стоп»
const animate = (run, seconds, step) => new Promise((resolve) => {
  const start = performance.now();
  const frame = (now) => {
    if (run.stopped) return resolve(false);
    const t = clamp((now - start) / 1000 / seconds, 0, 1);
    step(t, t * seconds);
    if (t < 1) requestAnimationFrame(frame); else resolve(true);
  };
  requestAnimationFrame(frame);
});
async function untilLoaded(run, limit) {
  const start = performance.now();
  await wait(150);
  while (!run.stopped && performance.now() - start < limit && (window.cityLife.loading() || !map.areTilesLoaded())) await wait(120);
}
const look = (v) => map.jumpTo({ center: v.center, zoom: v.zoom, pitch: v.pitch, bearing: v.bearing, elevation: GROUND + (v.lift || 0) });

// ---------- рост города ----------
// сначала магистрали, потом районные и дворовые улицы, затем дома
const ROAD_STAGES = [['main', 0], ['plan-main', 0.3], ['mid', 0.9], ['plan-mid', 1.1], ['minor', 1.7], ['plan-minor', 1.9], ['service', 2.3]];
function drawRoads(seconds) {
  ROAD_STAGES.forEach(([id, from]) => ['glow', 'edge', 'fill', 'core'].forEach((kind) => {
    const layer = `road-${id}-${kind}`;
    if (map.getLayer(layer)) map.setPaintProperty(layer, 'line-opacity', clamp((seconds - from) / 0.8, 0, 1));
  }));
  window.refreshGround();
}
async function playGrowth() {
  const run = begin('growing');
  if (!run) return;
  const from = { center: [74.606, 42.866], zoom: PHONE ? 13.5 : 13.9, pitch: 58, bearing: -28 };
  try {
    window.cityLife.setGrowth(0);
    drawRoads(0);
    look(from);
    caption('Бишкек', 'Готовим город…');
    await untilLoaded(run, 9000);
    if (run.stopped) return;
    caption('Бишкек', 'Как растёт город');
    $('show-count').hidden = false;
    const ROADS = 3, RISE = 10.5;
    let painted = -1, shown = 0;
    await animate(run, ROADS + RISE, (t, seconds) => {
      // дороги перекрашиваем 10 раз в секунду: чаще — лишняя работа для карты
      const tick = Math.floor(seconds * 10);
      if (seconds < ROADS + 0.3 && tick !== painted) { painted = tick; drawRoads(seconds); }
      window.cityLife.setGrowth(clamp((seconds - ROADS) / RISE, 0, 1));
      look({ ...from, bearing: from.bearing + t * 26, zoom: from.zoom + t * 0.25 });
      shown = Math.max(shown, window.cityLife.count()); // дальние куски карты могут смениться по пути — назад не считаем
      $('show-number').textContent = shown.toLocaleString('ru-RU');
    });
    if (run.stopped) return;
    document.body.classList.remove('growing'); // названия наших объектов появляются последними
    caption('ARZY Group', `${window.OBJECTS.length} объектов на карте города`);
    await animate(run, 3.5, (t, s) => look({ ...from, bearing: from.bearing + 26 + s * 1.9 * (1 - t / 2), zoom: from.zoom + 0.25 }));
  } finally {
    window.cityLife.setGrowth(1);
    drawRoads(99);
    finish('growing');
  }
}

// ---------- тур ----------
const ORDER = ['Mono', 'OPTIMUM', 'Munchen', 'Medina', 'METROPOLE', 'CHICAGO', 'DOWNTOWN', 'NEON', 'ONIS', 'CALIFORNIA', 'RED TOWN', 'Ала-Арча', 'GREY'];
// насколько повернуться от курса a к курсу b кратчайшим путём (курс после облётов бывает больше 360°)
const turnTo = (a, b) => ((((b - a) % 360) + 540) % 360) - 180;
// full — подробный тур: летим медленнее и вокруг каждого дома делаем полный круг
function route(full) {
  const slow = full ? 1.6 : 1.2;
  const wide = PHONE ? -0.7 : 0;
  const stops = [
    { center: [74.6, 42.835], zoom: 11.9, pitch: 66, bearing: 180, sec: 0, title: 'Бишкек', text: 'Город у подножия Ала-Тоо' },
    { center: [74.6, 42.862], zoom: 13.3, pitch: 62, bearing: 150, sec: 4 },
    { center: [74.604, 42.8757], zoom: 15.6, pitch: 62, bearing: 100, sec: 4, title: 'Центр города' },
  ];
  const objects = ORDER.map((name) => window.OBJECTS.find((o) => o.name === name)).filter(Boolean);
  objects.forEach((o, i) => {
    const before = stops[stops.length - 1];
    const km = window.distance(before.center, o.coords) / 1000;
    const next = objects[i + 1] || objects[i - 1];
    // смотрим примерно туда, куда летим дальше: камера не крутится на месте
    const ahead = Math.atan2((next.coords[0] - o.coords[0]) * Math.cos(o.coords[1] * Math.PI / 180), next.coords[1] - o.coords[1]) * 180 / Math.PI;
    const turn = clamp(turnTo(before.bearing, objects[i + 1] ? ahead : before.bearing), -75, 75);
    const bearing = before.bearing + turn;
    // между далёкими объектами поднимаемся повыше
    if (km > 1.3 && i) stops.push({ center: [(before.center[0] + o.coords[0]) / 2, (before.center[1] + o.coords[1]) / 2],
      zoom: 15.4 - Math.min(1.2, (km - 1.3) * 0.35), pitch: 62, bearing: before.bearing + turn / 2, sec: 1.6 + km * 0.25 });
    stops.push({ center: o.coords, zoom: 17.15 - Math.min(0.5, (o.lookOut || 0) * 0.4), pitch: i % 3 === 2 ? 74 : 69, bearing,
      sec: km > 1.3 && i ? 1.8 + km * 0.25 : 2.9 + km * 0.6, title: o.name, text: o.address });
    if (full) {
      // подлетаем ближе, поднимаем взгляд на середину дома и облетаем его по кругу
      const stop = stops[stops.length - 1], CIRCLE = 17, parts = 6;
      const close = { ...stop, title: undefined, zoom: 18.15 - (o.lookOut || 0) - (PHONE ? 0.35 : 0), pitch: 68, lift: (o.height || 40) * 0.42, fixed: true };
      Object.assign(stop, { zoom: close.zoom - 0.35, lift: close.lift * 0.8, pitch: 64, fixed: true });
      for (let p = 1; p <= parts; p++) stops.push({ ...close, bearing: bearing + 360 * p / parts, sec: CIRCLE / parts, pitch: 66 + 5 * Math.sin(Math.PI * p / parts), exact: true });
      stop.stay = CIRCLE; stop.object = o;
    }
  });
  const last = stops[stops.length - 1].bearing;
  const south = last + turnTo(last, 180); // к общему виду на горы — кратчайшим поворотом
  stops.push({ center: [74.603, 42.84], zoom: 13.2, pitch: 62, bearing: (last + south) / 2, sec: 4 });
  stops.push({ center: [74.595, 42.853], zoom: 12.05, pitch: 64, bearing: south, sec: 4, title: 'ARZY Group', text: `${objects.length} объектов в Бишкеке` });
  let at = 0;
  stops.forEach((s) => { at += s.sec * (s.exact ? 1 : slow); s.at = at; if (s.zoom < 17 && !s.fixed) s.zoom += wide; });
  return stops;
}
// плавная кривая через точки (касательные учитывают разную длительность участков)
function curve(stops, t, get) {
  let i = 1;
  while (i < stops.length - 1 && stops[i].at < t) i++;
  const a = stops[i - 1], b = stops[i], h = b.at - a.at, u = clamp((t - a.at) / h, 0, 1);
  const slope = (k) => {
    if (k === 0 || k === stops.length - 1) return 0; // старт и финиш без рывка
    const p = stops[k - 1], q = stops[k], n = stops[k + 1];
    const d1 = (get(q) - get(p)) / (q.at - p.at), d2 = (get(n) - get(q)) / (n.at - q.at);
    return d1 * d2 <= 0 ? 0 : 2 * d1 * d2 / (d1 + d2);  // без «перелётов» за точку
  };
  const m1 = slope(i - 1) * h, m2 = slope(i) * h, u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * get(a) + (u3 - 2 * u2 + u) * m1 + (3 * u2 - 2 * u3) * get(b) + (u3 - u2) * m2;
}

async function playTour({ full = false, record = false, clean = false, from = 0 } = {}) {
  const run = begin('touring');
  if (!run) return;
  if (clean) window.ui.hideText(true);
  const stops = route(full), total = stops[stops.length - 1].at;
  const view = (t) => ({
    center: [curve(stops, t, (s) => s.center[0]), curve(stops, t, (s) => s.center[1])],
    zoom: curve(stops, t, (s) => s.zoom), pitch: curve(stops, t, (s) => s.pitch), bearing: curve(stops, t, (s) => s.bearing), lift: curve(stops, t, (s) => s.lift || 0),
  });
  let film = null;
  try {
    look(view(from));
    caption(record ? 'Готовим запись…' : 'Готовим облёт…');
    await untilLoaded(run, 7000);
    if (run.stopped) return;
    caption('');
    if (record) { film = startFilm(full); $('show').classList.add('recording'); $('show-stop-text').textContent = 'Остановить и сохранить'; }
    const named = stops.filter((s) => s.title);
    let shown = null;
    let tilt = 0, before = from, checked = -1, wanted = 0;
    await animate(run, total - from, (_, passed) => {
      const seconds = passed + from, v = view(seconds), dt = Math.min(0.1, seconds - before);
      before = seconds;
      const at = full && stops.find((s) => s.object && seconds > s.at - 3 && seconds < s.at + s.stay - 0.5);
      if (seconds - checked > 0.2) { checked = seconds; wanted = at ? Math.min(0, window.cityLife.clearPitch(at.object, v.bearing) - v.pitch) : 0; }
      tilt += (wanted - tilt) * Math.min(1, dt * 1.1); // поднимаемся и опускаемся плавно
      look({ ...v, pitch: v.pitch + tilt });
      const now = named.find((s) => seconds > s.at - (s.at === total ? 3 : 1.5) && seconds < s.at + (s.stay || (s.at === 0 ? 3 : 1.5))) || null;
      if (now !== shown) { shown = now; caption(now ? now.title : '', now ? now.text : ''); }
    });
    if (!run.stopped && record) await animate(run, 1.2, () => map.triggerRepaint());
  } catch (e) {
    console.warn('Тур:', e.message);
  } finally {
    $('show').classList.remove('recording');
    $('show-stop-text').textContent = 'Стоп';
    const file = film && await film.stop(); // остановили раньше — сохраняем то, что успели снять
    if (clean) window.ui.hideText(false);
    finish('touring');
    if (file) announce(file);
  }
}

// ---------- запись: кадр карты + названия + подпись складываем на отдельный холст ----------
const FORMATS = [['video/mp4;codecs=avc1.640033', 'mp4'], ['video/mp4;codecs=avc1.4D0028', 'mp4'], ['video/mp4', 'mp4'], ['video/webm;codecs=vp9', 'webm'], ['video/webm', 'webm']];
const format = window.MediaRecorder && HTMLCanvasElement.prototype.captureStream && FORMATS.find(([type]) => MediaRecorder.isTypeSupported(type));

function startFilm(full) {
  const source = map.getCanvas();
  const k = Math.min(1, 1920 / Math.max(source.width, source.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(source.width * k / 2) * 2; // кодеку нужны чётные размеры
  canvas.height = Math.round(source.height * k / 2) * 2;
  const ctx = canvas.getContext('2d', { alpha: false });
  const px = canvas.width / source.clientWidth; // пикселей видео на пиксель страницы
  const css = getComputedStyle(document.documentElement);
  const color = (name) => css.getPropertyValue(name).trim();
  const font = '-apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, sans-serif';
  let alpha = 0, title = '', text = '';

  const pill = (x, y, w, h) => {
    ctx.beginPath(); ctx.roundRect(x, y, w, h, h / 2);
    ctx.fillStyle = document.documentElement.dataset.theme === 'day' ? 'rgba(255,255,255,.82)' : 'rgba(14,46,100,.8)';
    ctx.fill();
  };
  const draw = () => {
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    ctx.textBaseline = 'middle';
    if (!document.body.classList.contains('no-names') && !document.body.classList.contains('no-text')) [...document.querySelectorAll('.marker')].sort((a, b) => a.style.zIndex - b.style.zIndex).forEach((el) => {
      const r = el.firstElementChild.getBoundingClientRect(), l = el.lastElementChild.getBoundingClientRect();
      if (!r.width || r.right < 0 || r.left > innerWidth || l.bottom < 0 || r.top > innerHeight) return;
      ctx.globalAlpha = Number(getComputedStyle(el).opacity);
      ctx.fillStyle = color('--accent');
      ctx.fillRect(l.left * px, l.top * px, Math.max(1, l.width * px), l.height * px);
      pill(r.left * px, r.top * px, r.width * px, r.height * px);
      ctx.fillStyle = color('--text');
      ctx.font = `700 ${12 * px}px ${font}`; ctx.textAlign = 'left';
      ctx.letterSpacing = `${0.72 * px}px`;
      ctx.fillText(el.textContent.toUpperCase(), (r.left + 14) * px, (r.top + r.height / 2) * px);
      ctx.letterSpacing = '0px';
    });
    ctx.globalAlpha = 1;
    const on = $('show-caption').classList.contains('on') && !document.body.classList.contains('no-text');
    if (on) { title = $('show-title').textContent; text = $('show-text').textContent; }
    alpha = clamp(alpha + (on ? 0.06 : -0.06), 0, 1);
    if (alpha > 0 && title) {
      const size = 17 * px, small = 13 * px;
      ctx.font = `700 ${size}px ${font}`; const w1 = ctx.measureText(title).width;
      ctx.font = `400 ${small}px ${font}`; const w2 = text ? ctx.measureText(text).width : 0;
      const w = Math.max(w1, w2) + 52 * px, h = (text ? 60 : 42) * px, x = (canvas.width - w) / 2, y = canvas.height - h - 40 * px;
      ctx.globalAlpha = alpha;
      pill(x, y, w, h);
      ctx.fillStyle = color('--text'); ctx.textAlign = 'center';
      ctx.font = `700 ${size}px ${font}`; ctx.fillText(title, canvas.width / 2, y + (text ? 22 : 21) * px);
      if (text) { ctx.globalAlpha = alpha * 0.7; ctx.font = `400 ${small}px ${font}`; ctx.fillText(text, canvas.width / 2, y + 42 * px); }
      ctx.globalAlpha = 1;
    }
  };
  // событие render приходит сразу после отрисовки кадра, пока картинка ещё в памяти
  map.on('render', draw);
  const recorder = new MediaRecorder(canvas.captureStream(30), { mimeType: format[0], videoBitsPerSecond: full ? 9_000_000 : 14_000_000 /* длинный ролик — легче файл */ });
  const chunks = [];
  recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  recorder.start(1000);
  return {
    stop: () => new Promise((resolve) => {
      recorder.onstop = () => {
        map.off('render', draw);
        const blob = new Blob(chunks, { type: format[0].split(';')[0] });
        window.lastFilm = { size: blob.size, type: blob.type };
        resolve(blob.size ? { blob, name: `arzy-bishkek-${full ? 'podrobnyj-tur' : 'tur'}.${format[1]}` } : null);
      };
      recorder.stop();
    }),
  };
}

// готовое видео: скачиваем и говорим, где его искать
let filmUrl = null;
function announce({ blob, name }) {
  if (filmUrl) URL.revokeObjectURL(filmUrl);
  filmUrl = URL.createObjectURL(blob);
  const link = $('saved-again');
  link.href = filmUrl; link.download = name;
  $('saved-text').textContent = `Файл ${name}, ${Math.max(1, Math.round(blob.size / 1e6))} МБ. Ищите его в папке «Загрузки».`;
  $('saved').hidden = false;
  link.click();
}
$('saved-close').onclick = () => { $('saved').hidden = true; };

// меню тура
const menu = (open) => { $('tours').hidden = !open; $('tour').setAttribute('aria-expanded', open); };
const minutes = (full) => { const list = route(full), s = list[list.length - 1].at; return s < 100 ? `${Math.round(s / 5) * 5} секунд` : `${String(Math.round(s / 30) / 2).replace('.', ',')} мин`; };
function openMenu() {
  if (!$('tours').hidden) return menu(false);
  $('tour-fast-note').textContent = `Около ${minutes(false)}, пролёт мимо всех объектов`;
  $('tour-full-note').textContent = `Около ${minutes(true)}, полный круг вокруг каждого здания`;
  $('record-row').hidden = !format; // браузер не умеет записывать — строку не показываем
  menu(true);
}
const startTour = (full) => { menu(false); $('saved').hidden = true; playTour({ full, record: !!format && $('tour-record').checked, clean: $('tour-clean').checked }); };
document.addEventListener('pointerdown', (e) => { if (!e.target.closest('#tours, #tour')) menu(false); });
window.addEventListener('keydown', (e) => { if (e.code === 'Escape') menu(false); });

window.whenMapLoaded.then(async () => {
  while (!window.cityLife || !map.getLayer('city')) await wait(80);
  map.addLayer(snowLayer);
  // модели домов добавляются отдельно: снег должен остаться самым верхним слоем
  const top = () => { const order = map.getLayersOrder(); if (order[order.length - 1] !== 'snowfall') map.moveLayer('snowfall'); };
  setTimeout(top, 1500);
  $('grow').onclick = () => { menu(false); playGrowth(); };
  $('tour').onclick = openMenu;
  $('tour-fast').onclick = () => startTour(false);
  $('tour-full').onclick = () => startTour(true);
  $('play').classList.add('ready');
});
window.show = { playGrowth, playTour, route };
