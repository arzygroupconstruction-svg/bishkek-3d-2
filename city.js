// Город из data/city.bin (его собирает bake.mjs): дома, дороги, деревья, вода, рельеф. x — восток, z — юг, метры.
import * as THREE from 'three';

export const U = {
  uTime: { value: 0 }, uGrow: { value: 0 }, uPixel: { value: 0.001 },
  uFocus: { value: new THREE.Vector4(0, 0, 1, 0) }, // x, z, радиус площадки, сила: 1 — выбран объект, город погашен
};
const FADE = `
  uniform float uTime, uGrow, uPixel; uniform vec4 uFocus;
  float ease(float t) { t = clamp(t, 0.0, 1.0); return 1.0 - pow(1.0 - t, 3.0); }
  // 1 — внутри расчищенной площадки вокруг выбранного дома
  float stage(vec2 p) { return uFocus.w * (1.0 - smoothstep(uFocus.z, uFocus.z * 1.25, distance(p, uFocus.xy))); }
  // дома вокруг становятся прозрачными силуэтами шире площадки, чтобы не загораживать выбранный
  float flat_(vec2 p) { return uFocus.w * (1.0 - smoothstep(uFocus.z * 2.4, uFocus.z * 2.6, distance(p, uFocus.xy))); }
  float shore(vec2 p) { return 1.0 - smoothstep(8200.0, 11500.0, length(p)); } // к окраине город растворяется
`;
const GHOST = `
  // соседний проект у GREY большой: меняется целиком, иначе граница круга режет его дома пополам
  float whole() { return uFocus.w * step(distance(modelMatrix[3].xz, uFocus.xy), 600.0); }
  // силуэт перед выбранным домом слабее, чем позади него
  float ghost(float gone, vec2 p, float far) {
    float middle = (projectionMatrix * viewMatrix * vec4(uFocus.x, 20.0, uFocus.y, 1.0)).w;
    return gone * mix(0.35, 1.0, smoothstep(-uFocus.z * 0.7, 0.0, far - middle)) * smoothstep(20.0, 140.0, far) * shore(p);
  }
`;
const HAZE = `
  vec3 haze(vec3 c, float far) { return mix(c, vec3(0.0025, 0.008, 0.02), 1.0 - exp(-pow(max(far, 0.0) / 21000.0, 1.6))); }
`;
const { LITE } = window;
const PAINT = '\n#include <colorspace_fragment>\n'; // без свечения рисуем сразу на экран, цвет переводим здесь
const material = (o) => new THREE.ShaderMaterial({ ...o, uniforms: { ...U, ...o.uniforms }, vertexShader: FADE + GHOST + o.vertexShader, fragmentShader: FADE + HAZE + o.fragmentShader.replace(/\}\s*$/, PAINT + '}') });

const HOUSE_VERTEX = `
  varying vec4 vWall; varying float vSeed, vH, vFar, vStage; varying vec2 vPlace;
  vec4 raise(vec2 at, float y, float h, float seed) {
    float start = length(at) / 12000.0 * 0.5 + 0.18 + seed * 0.12;
    float k = ease((uGrow - start) / 0.22);
    vStage = flat_(at); vPlace = at; vSeed = seed; vH = h;
    #ifndef GHOST
      k *= 1.0 - vStage;
    #endif
    vec4 p = projectionMatrix * modelViewMatrix * vec4(at.x, y * h * k, at.y, 1.0);
    vFar = p.w; p.z -= seed * 3e-5 * p.w; // дома, наложенные друг на друга, не мерцают
    #ifdef GHOST
      vStage = ghost(vStage, at, p.w); if (vStage < 0.004) k = 0.0;
    #endif
    return k < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : p;
  }`;
// vWall: x, y — место на грани в метрах; z, w — размеры грани (w < 0 — крыша без известных краёв)
const HOUSE_FRAGMENT = `
  varying vec4 vWall; varying float vSeed, vH, vFar, vStage; varying vec2 vPlace;
  float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  uniform float uRoof;
  void main() {
    float tall = smoothstep(8.0, 55.0, vH);
    bool roof = vWall.w < 0.0;
    float size = abs(vWall.w);
    vec2 w = fwidth(vWall.xy) + 0.0001;
    vec3 color;
    float line = 0.0;
    if (roof) {
      color = mix(vec3(0.008, 0.028, 0.06), vec3(0.03, 0.12, 0.23), tall);
      if (vWall.z > 0.0) {
        vec2 d = min(vWall.xy, vec2(vWall.z, size) - vWall.xy) / w;
        line = 1.0 - smoothstep(0.7, 1.7, min(d.x, d.y));
      }
    } else {
      float up = clamp(vWall.y / max(size, 0.1), 0.0, 1.0);
      color = mix(vec3(0.002, 0.007, 0.017), mix(vec3(0.008, 0.03, 0.065), vec3(0.015, 0.09, 0.2), tall), up * up);
      float top = (size - vWall.y) / w.y, side = min(vWall.x, vWall.z - vWall.x) / w.x;
      line = max(1.0 - smoothstep(0.7, 1.7, top), (1.0 - smoothstep(0.7, 1.7, side)) * 0.7);
      vec2 cell = vec2(vWall.x / 3.4, vWall.y / 3.2), id = floor(cell), f = fract(cell), cw = fwidth(cell);
      float near = 1.0 - smoothstep(0.25, 0.6, max(cw.x, cw.y));
      float pane = step(0.25, f.x) * step(f.x, 0.75) * step(0.28, f.y) * step(f.y, 0.75);
      float lit = step(hash(id + vSeed * 731.0), 0.16 + 0.1 * tall);
      color += pane * lit * near * mix(vec3(0.10, 0.38, 0.62), vec3(0.9, 0.42, 0.12), step(0.86, hash(id.yx + vSeed * 97.0)));
    }
    #ifdef GHOST
      gl_FragColor = vec4((vec3(0.004, 0.019, 0.036) + line * vec3(0.035, 0.15, 0.26)) * vStage * ${LITE ? 0.3 : '1.0'}, 1.0);${PAINT}return;
    #endif
    float crisp = 1.0 - smoothstep(2500.0, 9000.0, vFar) * 0.75;
    color += line * crisp * mix(vec3(0.02, 0.08, 0.16), vec3(0.10, 0.44, 0.75), tall);
    color *= mix(1.0, 0.22, uFocus.w) * shore(vPlace);
    gl_FragColor = vec4(haze(color, vFar), 1.0);
  }`;

function boxes(raw, seedAt) {
  // куб без дна: у каждой грани свои координаты для линий и окон
  const pos = [], side = [];
  const quad = (a, b, c, d, s) => [a, b, c, a, c, d].forEach((p) => { pos.push(...p); side.push(s); });
  const [l, r] = [-0.5, 0.5];
  quad([l, 0, r], [r, 0, r], [r, 1, r], [l, 1, r], 0); quad([r, 0, l], [l, 0, l], [l, 1, l], [r, 1, l], 0);
  quad([r, 0, r], [r, 0, l], [r, 1, l], [r, 1, r], 1); quad([l, 0, l], [l, 0, r], [l, 1, r], [l, 1, l], 1);
  quad([l, 1, r], [r, 1, r], [r, 1, l], [l, 1, l], 2);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 1));
  const n = raw.length / 6, a = new Float32Array(n * 4), b = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    a.set([raw[i * 6] / 2, raw[i * 6 + 1] / 2, raw[i * 6 + 2] / 10, raw[i * 6 + 3] / 10], i * 4);
    b.set([raw[i * 6 + 4] / 10000, raw[i * 6 + 5] / 10, (i * 0.618 + seedAt * 0.37) % 1], i * 3);
  }
  g.setAttribute('aBox', new THREE.InstancedBufferAttribute(a, 4));
  g.setAttribute('aTurn', new THREE.InstancedBufferAttribute(b, 3));
  g.instanceCount = n;
  return g;
}

// облегчённый режим: дальние низкие дома — одни крыши одним куском, это в разы легче отдельных коробок
function roofs(raw) {
  const at = new Int16Array(raw.length / 6 * 16), index = [];
  for (let i = 0, n = 0; i < raw.length; i += 6, n += 4) {
    const w = raw[i + 2] / 10, d = raw[i + 3] / 10, c = Math.cos(raw[i + 4] / 10000), s = Math.sin(raw[i + 4] / 10000);
    [[-w, -d], [w, -d], [w, d], [-w, d]].forEach(([x, z], k) => at.set([raw[i] + x * c - z * s, raw[i + 5], raw[i + 1] + x * s + z * c, 0], (n + k) * 4));
    index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(at, 4)); g.setIndex(index); return g;
}

function polygons(raw, seedAt) {
  const pos = [], wall = [], extra = [], index = [];
  for (let i = 0, n = 0; i < raw.length; n++) {
    const h = raw[i++] / 10, rings = Array.from({ length: raw[i++] }, () => {
      const ring = []; for (let k = raw[i++]; k-- > 0; i += 2) ring.push([raw[i] / 2, raw[i + 1] / 2]); return ring;
    });
    const seed = (n * 0.618 + seedAt * 0.37) % 1;
    const cx = rings[0].reduce((s, p) => s + p[0], 0) / rings[0].length, cz = rings[0].reduce((s, p) => s + p[1], 0) / rings[0].length;
    const point = (x, z, y, ...w) => { pos.push(x, y, z); wall.push(...w); extra.push(h, seed, cx, cz); };
    rings.forEach((ring) => ring.forEach(([x1, z1], j) => {
      const [x2, z2] = ring[(j + 1) % ring.length], long = Math.hypot(x2 - x1, z2 - z1), at = pos.length / 3;
      point(x1, z1, 0, 0, 0, long, h); point(x2, z2, 0, long, 0, long, h); point(x2, z2, 1, long, h, long, h); point(x1, z1, 1, 0, h, long, h);
      index.push(at, at + 1, at + 2, at, at + 2, at + 3);
    }));
    const flat = rings.map((r) => r.map(([x, z]) => new THREE.Vector2(x - cx, z - cz))), at = pos.length / 3;
    rings.flat().forEach(([x, z]) => point(x, z, 1, x - cx, z - cz, -1, -1));
    THREE.ShapeUtils.triangulateShape(flat[0], flat.slice(1)).forEach((t) => index.push(...t.map((k) => at + k)));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aWall', new THREE.Float32BufferAttribute(wall, 4));
  g.setAttribute('aExtra', new THREE.Float32BufferAttribute(extra, 4));
  g.setIndex(index);
  return g;
}

const ROADS = [
  { meters: 7, px: 0.55, color: [0.012, 0.075, 0.16], pulse: 0 },
  { meters: 11, px: 1.3, color: [0.03, 0.22, 0.42], pulse: 0.8 },
  { meters: 15, px: 2.1, color: [0.95, 0.24, 0.045], pulse: 1.6 },
  // реки и каналы: pulse 0 — вместо бегущих огней медленная рябь
  { meters: 34, px: 3.4, color: [0.09, 0.74, 0.86], pulse: 0 },
  { meters: 18, px: 2, color: [0.06, 0.52, 0.62], pulse: 0 },
];
function road(raw, { meters, px, color, pulse }, order) {
  const at = [], dir = [], side = [], index = [];
  for (let i = 0, n = 0; i < raw.length; n++) {
    let along = (n * 377) % 5000;
    const count = raw[i++];
    for (let k = 0; k + 1 < count; k++) {
      const [x1, z1, x2, z2] = [raw[i + k * 2] / 2, raw[i + k * 2 + 1] / 2, raw[i + k * 2 + 2] / 2, raw[i + k * 2 + 3] / 2];
      const long = Math.hypot(x2 - x1, z2 - z1); if (!long) continue;
      const first = at.length / 3, dx = (x2 - x1) / long, dz = (z2 - z1) / long;
      at.push(x1, along, z1, x1, along, z1, x2, along + long, z2, x2, along + long, z2);
      for (let q = 0; q < 4; q++) dir.push(dx, dz);
      side.push(-1, -1, 1, -1, 1, 1, -1, 1);
      index.push(first, first + 2, first + 1, first, first + 3, first + 2); along += long;
    }
    i += count * 2;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('aDir', new THREE.Float32BufferAttribute(dir, 2));
  g.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 2));
  g.setIndex(index);
  const mesh = new THREE.Mesh(g, material({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uLook: { value: new THREE.Vector4(...color, pulse) }, uWide: { value: new THREE.Vector2(meters, px) } },
    // ширина в метрах, но не тоньше px точек экрана: издалека сеть улиц не пропадает
    vertexShader: `attribute vec2 aDir, aSide; uniform vec2 uWide; varying float vAlong, vFar, vAcross; varying vec2 vPlace;
      void main() {
        float w = (projectionMatrix * modelViewMatrix * vec4(position.x, 0.0, position.z, 1.0)).w;
        float wide = max(uWide.x, uWide.y * w * uPixel) * 0.5;
        vPlace = position.xz + vec2(-aDir.y, aDir.x) * aSide.x * wide + aDir * aSide.y * wide * 0.8;
        vAlong = position.y; vAcross = aSide.x;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(vPlace.x, 0.3, vPlace.y, 1.0);
        vFar = gl_Position.w;
      }`,
    fragmentShader: `uniform vec4 uLook; varying float vAlong, vFar, vAcross; varying vec2 vPlace;
      void main() {
        float drawn = smoothstep(0.0, 700.0, uGrow * 30000.0 - length(vPlace));
        float run = pow(fract(vAlong / 900.0 - uTime * 0.09), 22.0) + pow(fract(-vAlong / 1300.0 - uTime * 0.06), 30.0);
        vec3 color = uLook.rgb * (0.62 + 0.38 * (1.0 - abs(vAcross))) + (uLook.rgb * 1.6 + 0.12) * run * uLook.w;
        if (uLook.w == 0.0) color *= 0.85 + 0.25 * sin(vAlong * 0.025 - uTime * 1.3);
        color += uLook.rgb * 2.0 * smoothstep(1500.0, 0.0, uGrow * 30000.0 - length(vPlace));
        color *= mix(1.0, 0.07, uFocus.w);
        gl_FragColor = vec4(haze(color, vFar), drawn * shore(vPlace) * (1.0 - stage(vPlace)));
      }`,
  }));
  mesh.frustumCulled = false; mesh.renderOrder = order;
  return mesh;
}

function ground(info, raw) {
  const step = LITE ? 2 : 1, nx = Math.ceil(info.nx / step), nz = Math.ceil(info.nz / step);
  const g = new THREE.PlaneGeometry(1, 1, nx - 1, nz - 1), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const c = i % nx * step, r = Math.floor(i / nx) * step;
    p.setXYZ(i, info.x1 + (info.x2 - info.x1) * c / (info.nx - 1), raw[r * info.nx + c] * 1.5, info.z1 + (info.z2 - info.z1) * r / (info.nz - 1));
  }
  const mesh = new THREE.Mesh(g, material({
    side: THREE.DoubleSide,
    vertexShader: `varying vec3 vP; varying float vFar;
      void main() { vP = position; vec3 q = vec3(position.x, position.y * ease((uGrow - 0.25) / 0.6) - 1.0, position.z); gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 1.0); vFar = gl_Position.w; }`,
    // горы — линиями высот, как на карте топографа; равнина — сеткой точек
    fragmentShader: `varying vec3 vP; varying float vFar;
      float level(float h, float step_, float px) { float v = h / step_, w = fwidth(v) + 1e-5; return (1.0 - smoothstep(px * 0.5, px * 0.5 + 1.0, abs(fract(v - 0.5) - 0.5) / w)) * (1.0 - smoothstep(0.25, 0.6, w)); }
      void main() {
        vec3 n = normalize(cross(dFdx(vP), dFdy(vP)) + vec3(0.0, 1e-6, 0.0)); if (n.y < 0.0) n = -n;
        float h = vP.y, high = smoothstep(200.0, 4800.0, h), light = clamp(dot(n, normalize(vec3(-0.6, 0.5, -0.5))), 0.0, 1.0);
        vec3 color = mix(vec3(0.0016, 0.0055, 0.014), vec3(0.006, 0.026, 0.06), high) + light * light * mix(vec3(0.0), vec3(0.02, 0.075, 0.15), high) * step(1.0, h);
        float lines = max(level(h, 150.0, 0.8) * 0.4, level(h, 750.0, 1.4)) * step(3.0, h);
        color += lines * mix(vec3(0.01, 0.075, 0.15), vec3(0.40, 0.72, 1.0), high);
        vec2 cell = vP.xz / 50.0, w = fwidth(cell);
        float dots = (1.0 - smoothstep(0.05, 0.05 + max(w.x, w.y), length(fract(cell) - 0.5))) * (1.0 - smoothstep(0.12, 0.4, max(w.x, w.y)));
        color += dots * vec3(0.02, 0.09, 0.17) * (1.0 - 0.75 * uFocus.w) * (1.0 - step(3.0, h));
        color *= mix(1.0, 0.3, uFocus.w);
        // площадка выбранного дома: кольца, засечки и расходящаяся волна
        float d = distance(vP.xz, uFocus.xy) / uFocus.z, a = atan(vP.z - uFocus.y, vP.x - uFocus.x) / 6.28318, dw = fwidth(d);
        #define RING(r, t) (1.0 - smoothstep(t, t + dw * 1.5, abs(d - r)))
        float mark = RING(1.0, 0.0015) + RING(0.62, 0.001) * 0.6 + RING(0.93, 0.02) * step(0.55, fract(a * 120.0)) * 0.7 + RING(1.08, 0.006) * step(0.7, fract(a * 4.0 + uTime * 0.03));
        mark += smoothstep(0.12, 0.0, abs(d - fract(uTime * 0.16) * 1.1)) * 0.10;
        color += uFocus.w * vec3(0.04, 0.32, 0.62) * (mark + 0.16 * exp(-d * d * 5.0));
        color *= smoothstep(0.0, 2500.0, uGrow * 60000.0 - length(vP.xz));
        gl_FragColor = vec4(haze(color, vFar * 0.42), 1.0);
      }`,
  }));
  mesh.frustumCulled = false;
  return mesh;
}

function cloud(list, look) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(list, 3));
  const p = new THREE.Points(g, material({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uLook: { value: new THREE.Vector4(...look) } }, vertexShader: `
    uniform vec4 uLook; varying float vA, vFar; void main() {
      vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p; vFar = p.w;
      float s = uLook.w / (p.w * uPixel); gl_PointSize = clamp(s, 1.2, 8.0);
      vA = min(1.0, s / 1.2) * smoothstep(0.45, 0.8, uGrow) * shore(position.xz) * (1.0 - stage(position.xz)) * mix(1.0, 0.16, uFocus.w); }`,
    fragmentShader: 'uniform vec4 uLook; varying float vA, vFar; void main() { float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; gl_FragColor = vec4(uLook.rgb * vA * (1.0 - d), 1.0); }',
  }));
  p.frustumCulled = false; p.renderOrder = 5;
  return p;
}

// редкие нити света над городом: по ним бегут точки
function streams() {
  const list = [], seed = []; let s = 11; const rnd = () => (s = s * 48271 % 2147483647) / 2147483647;
  for (let i = 0; i < 70; i++) { const a = rnd() * 6.283, r = 1200 + rnd() * 8500, r0 = rnd(); for (let k = 0; k < 46; k++) { list.push(Math.cos(a) * r, k / 46, Math.sin(a) * r); seed.push(r0); } }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(list, 3)); g.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 1));
  const p = new THREE.Points(g, material({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float aSeed; varying float vA; void main() { float y = fract(position.y + uTime * 0.012 * (0.5 + aSeed)); gl_Position = projectionMatrix * modelViewMatrix * vec4(position.x, y * (900.0 + aSeed * 1800.0), position.z, 1.0);
      gl_PointSize = clamp(9.0 / (gl_Position.w * uPixel), 1.2, 2.6); vA = (1.0 - y) * smoothstep(300.0, 2500.0, distance(cameraPosition.xz, position.xz)) * smoothstep(0.7, 1.0, uGrow) * (1.0 - uFocus.w) * step(0.35, fract(y * 23.0 + aSeed * 7.0)); }`,
    fragmentShader: 'varying float vA; void main() { gl_FragColor = vec4(vec3(0.05, 0.19, 0.32) * vA, 1.0); }' }));
  p.frustumCulled = false; p.renderOrder = 6;
  return p;
}

export function streetNames(streets, gap = 46) {
  const group = new THREE.Group();
  streets.forEach(([name, places]) => {
    const canvas = document.createElement('canvas'), c = canvas.getContext('2d'), font = '500 44px Manrope, sans-serif';
    c.font = font; canvas.width = Math.ceil(c.measureText(name).width) + 16; canvas.height = 64;
    c.font = font; c.fillStyle = '#fff'; c.textBaseline = 'middle'; c.fillText(name, 8, 34);
    const map = new THREE.CanvasTexture(canvas); map.anisotropy = 8;
    places.forEach(([x, z, angle, kind]) => {
      if (Math.hypot(x, z) > 8500) return;
      const turn = Math.abs(angle) > Math.PI / 2 ? angle + Math.PI : angle;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(canvas.width * 0.9, 58).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, depthTest: false, color: 0x9fd0ff, opacity: 0 }));
      mesh.position.set(x + Math.sin(turn) * gap, 1, z - Math.cos(turn) * gap); mesh.rotation.y = -turn; mesh.renderOrder = 7; mesh.userData = { turn: -turn, kind };
      group.add(mesh);
    });
  });
  return group;
}

export async function buildCity() {
  const v = new URL(import.meta.url).search;
  const load = async (name) => { const r = await fetch(`data/${name}${v}`); if (!r.ok) throw new Error(`${name}: ${r.status}`); return r; };
  const [info, raw] = await Promise.all([load('city.json').then((r) => r.json()), load('city.bin').then((r) => r.arrayBuffer())]);
  const all = new Int16Array(raw), part = ([at, length]) => all.subarray(at, at + length);
  const group = new THREE.Group();
  const boxMaterial = material({ side: THREE.DoubleSide, vertexShader: `attribute float aSide; attribute vec4 aBox; attribute vec3 aTurn; ${HOUSE_VERTEX}
    void main() {
      vec2 q = position.xz * aBox.zw, at = aBox.xy + vec2(q.x * cos(aTurn.x) - q.y * sin(aTurn.x), q.x * sin(aTurn.x) + q.y * cos(aTurn.x));
      vWall = aSide > 1.5 ? vec4((position.xz + 0.5) * aBox.zw, aBox.z, -aBox.w) : aSide > 0.5 ? vec4((position.z + 0.5) * aBox.w, position.y * aTurn.y, aBox.w, aTurn.y) : vec4((position.x + 0.5) * aBox.z, position.y * aTurn.y, aBox.z, aTurn.y);
      gl_Position = raise(aBox.xy, position.y, aTurn.y, aTurn.z);
      vec4 p = projectionMatrix * modelViewMatrix * vec4(at.x, 0.0, at.y, 1.0) - projectionMatrix * modelViewMatrix * vec4(aBox.x, 0.0, aBox.y, 1.0);
      if (gl_Position.x != 2.0) gl_Position += p;
    }`, fragmentShader: HOUSE_FRAGMENT });
  const polyMaterial = material({ side: THREE.DoubleSide, vertexShader: `attribute vec4 aWall, aExtra; ${HOUSE_VERTEX}
    void main() {
      vWall = aWall; gl_Position = raise(aExtra.zw, position.y, aExtra.x, aExtra.y);
      vec4 p = projectionMatrix * modelViewMatrix * vec4(position.x, 0.0, position.z, 1.0) - projectionMatrix * modelViewMatrix * vec4(aExtra.z, 0.0, aExtra.w, 1.0);
      if (gl_Position.x != 2.0) gl_Position += p;
    }`, fragmentShader: HOUSE_FRAGMENT });
  const roofMaterial = material({ side: THREE.DoubleSide,
    vertexShader: `varying float vFar, vTone; void main() { vec3 p = position * vec3(0.5, 0.1, 0.5); float k = ease((uGrow - length(p.xz) / 24000.0 - 0.24) / 0.22) * (1.0 - flat_(p.xz)); gl_Position = k < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * modelViewMatrix * vec4(p.x, p.y * k, p.z, 1.0); vFar = gl_Position.w; vTone = mix(1.0, 0.22, uFocus.w) * shore(p.xz); }`,
    fragmentShader: 'varying float vFar, vTone; void main() { gl_FragColor = vec4(haze(vec3(0.016, 0.055, 0.11) * vTone, vFar), 1.0); }' });
  const ghosts = [], glass = (m) => { const g = m.clone(); g.uniforms = m.uniforms; Object.assign(g, { defines: { GHOST: '' }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }); return g; };
  const boxGlass = glass(boxMaterial), polyGlass = glass(polyMaterial);
  const low = [], houses = (g, solid, clear) => { const m = new THREE.Mesh(g, clear), near = new THREE.Mesh(g, solid); m.renderOrder = 4; m.visible = false; ghosts.push(m); group.add(near, m); return near; };
  info.chunks.forEach((c, i) => {
    const b = part(c.boxes), sphere = (g, xs) => { let [x1, z1, x2, z2] = [1e9, 1e9, -1e9, -1e9]; xs((x, z) => { x1 = Math.min(x1, x); x2 = Math.max(x2, x); z1 = Math.min(z1, z); z2 = Math.max(z2, z); });
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3((x1 + x2) / 2, 30, (z1 + z2) / 2), Math.hypot(x2 - x1, z2 - z1) / 2 + 120); return g; };
    const box = (b) => { const g = sphere(boxes(b, i), (f) => { for (let k = 0; k < b.length; k += 6) f(b[k] / 2, b[k + 1] / 2); }); return houses(g, boxMaterial, boxGlass); };
    // низкие дома отдельно: издалека от них рисуем только крыши
    const pick = (want) => { const out = []; for (let k = 0; k < b.length; k += 6) if (b[k + 5] < 90 === want) out.push(...b.subarray(k, k + 6)); return out; };
    if (LITE) { const [small, tall] = [pick(true), pick(false)]; if (small.length) { const near = box(small), g = roofs(small), far = new THREE.Mesh(g, roofMaterial); g.boundingSphere = near.geometry.boundingSphere; group.add(far); low.push([near, far]); } if (tall.length) box(tall); } else if (b.length) box(b);
    if (c.polys[1]) { const g = polygons(part(c.polys), i), p = g.attributes.position; houses(sphere(g, (f) => { for (let k = 0; k < p.count; k++) f(p.getX(k), p.getZ(k)); }), polyMaterial, polyGlass); }
  });
  info.roads.forEach((r, k) => group.add(road(part(r), ROADS[k], k > 2 ? 0 : k + 1)));
  const spots = part(info.trees), trees = []; for (let i = 0; i < spots.length; i += 2) trees.push(spots[i] / 2, 3 + (i * 7 % 11) / 2, spots[i + 1] / 2);
  group.add(cloud(trees, LITE && !window.UHD ? [0.035, 0.21, 0.095, 8] : window.UHD ? [0.05, 0.33, 0.15, 16] : [0.08, 0.45, 0.24, 8]), streams());

  const w = part(info.water), pos = [], index = [];
  for (let i = 0; i < w.length;) { const ring = []; for (let k = w[i++]; k-- > 0; i += 2) ring.push(new THREE.Vector2(w[i] / 2, w[i + 1] / 2)); const at = pos.length / 3; ring.forEach((p) => pos.push(p.x, 0, p.y)); THREE.ShapeUtils.triangulateShape(ring, []).forEach((t) => index.push(...t.map((k) => at + k))); }
  const lake = new THREE.BufferGeometry(); lake.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); lake.setIndex(index);
  const water = new THREE.Mesh(lake, material({ transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vP; varying float vFar; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); vFar = gl_Position.w; }',
    fragmentShader: 'varying vec2 vP; varying float vFar; void main() { float s = 0.5 + 0.5 * sin(vP.y * 0.09 + sin(vP.x * 0.03) * 2.0 + uTime); gl_FragColor = vec4(haze(vec3(0.03, 0.32, 0.41) * (0.8 + 0.4 * s) * mix(1.0, 0.3, uFocus.w), vFar), shore(vP) * smoothstep(0.3, 0.6, uGrow) * (1.0 - stage(vP))); }' }));
  water.frustumCulled = false;
  const land = ground(info.ground, part(info.ground.at));
  const names = streetNames(info.streets);
  group.add(land, water, names);
  if (LITE) group.traverse((m) => { if (!m.geometry || names.children.includes(m)) return; if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere(); Object.values({ ...m.geometry.attributes, index: m.geometry.index }).forEach((a) => a?.onUpload(function () { this.array = null; })); }); // копия в видеопамяти есть, вторая не нужна

  const N = 2 ** 14, col = (l) => (l + 180) / 360 * N, row = (l) => (1 - Math.asinh(Math.tan(l * Math.PI / 180)) / Math.PI) / 2 * N;
  const at = (lng, lat) => [(col(lng) - col(info.anchor[0])) * info.meters, (row(lat) - row(info.anchor[1])) * info.meters];
  return { group, names, at, silhouette, outline, ghosts, low };
}

// тот же соседний проект, когда выбран GREY: только рёбра
const outline = () => material({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: `varying float vA; void main() { vec4 p = modelMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * viewMatrix * p; vA = ghost(whole(), p.xz, gl_Position.w); }`,
  fragmentShader: 'varying float vA; void main() { gl_FragColor = vec4(vec3(0.035, 0.15, 0.26) * vA' + (LITE ? ' * 0.3' : '') + ', 1.0); }' });

// соседний проект у GREY — готовая форма, краски города
const silhouette = () => material({ side: THREE.DoubleSide,
  vertexShader: `attribute float aTone; attribute vec3 aWin; varying float vTone, vFar, vGone; varying vec3 vWin;
    void main() { vTone = aTone; vWin = aWin; vGone = whole(); vec4 p = modelMatrix * vec4(position, 1.0); p.y *= ease((uGrow - 0.5) / 0.3) * (1.0 - vGone * 0.985); gl_Position = projectionMatrix * viewMatrix * p; vFar = gl_Position.w; }`,
  fragmentShader: `varying float vTone, vFar, vGone; varying vec3 vWin;
    void main() { if (vGone > 0.97) discard; vec3 c = mix(vec3(0.004, 0.016, 0.036), vec3(0.03, 0.13, 0.25), smoothstep(0.72, 1.0, vTone)); gl_FragColor = vec4(haze(c * mix(1.0, 0.2, uFocus.w), vFar), 1.0); }` });
