// Общее для всех 3D-слоёв: один renderer на карту, снег, плавная смена дня и ночи.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';

let renderer;
export function sharedRenderer(map, gl) {
  if (!renderer) {
    renderer = new THREE.WebGLRenderer({ canvas: map.getCanvas(), context: gl, antialias: true });
    renderer.autoClear = false;
  }
  return renderer;
}

// матрица «метры вокруг точки (x — восток, y — вверх, z — юг) → экран»
export function placeAt(lngLat, ground) {
  const at = maplibregl.MercatorCoordinate.fromLngLat(lngLat, ground);
  const s = at.meterInMercatorCoordinateUnits();
  return new THREE.Matrix4().makeTranslation(at.x, at.y, at.z)
    .scale(new THREE.Vector3(s, -s, s))
    .multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2));
}

// эти величины видят все шейдеры сразу: 0 — день/лето, 1 — ночь/зима
export const shared = {
  uNight: { value: document.documentElement.dataset.theme === 'night' ? 1 : 0 },
  uSnow: { value: document.documentElement.dataset.season === 'winter' ? 1 : 0 },
  uTime: { value: 0 },
};

const wanted = {
  uNight: () => (document.documentElement.dataset.theme === 'night' ? 1 : 0),
  uSnow: () => (document.documentElement.dataset.season === 'winter' ? 1 : 0),
};
// один шаг перехода; возвращает true, пока переход не закончен
export function easeShared(dt) {
  let moving = false;
  for (const key of ['uNight', 'uSnow']) {
    const target = wanted[key](), u = shared[key];
    if (u.value === target) continue;
    const step = dt / 2.2;
    u.value = Math.abs(target - u.value) <= step ? target : u.value + Math.sign(target - u.value) * step;
    moving = true;
  }
  return moving;
}

// Снег на всём, что смотрит вверх: крыши, газоны, навесы, кроны.
// tint: детали с aTint = 1 красятся цветом экземпляра (кузов, куртка, крона);
// swing: шаг ног; winterCrown: зимой крона теряет зелень;
// holo: ночью деталь превращается в синюю голограмму с бегущей снизу вверх волной света.
export function snowy(material, { tint = false, swing = false, winterCrown = false, holo = false } = {}) {
  material.customProgramCacheKey = () => `snowy-${tint}-${swing}-${winterCrown}-${holo}`;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        varying float vUp; varying float vRise;
        uniform float uTime; uniform float uSnow;
        ${tint ? 'attribute float aTint;' : ''}
        ${swing ? 'attribute float aSwing;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 upN = normal;
        vec4 risen = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          risen = instanceMatrix * risen;
        #endif
        vRise = (modelMatrix * risen).y;
        #ifdef USE_INSTANCING
          mat3 im = mat3(instanceMatrix);
          upN = im * (upN / vec3(dot(im[0], im[0]), dot(im[1], im[1]), dot(im[2], im[2])));
        #endif
        vUp = normalize(mat3(modelMatrix) * upN).y;
        ${swing ? 'transformed.z += aSwing * sin(uTime * 7.0 + float(gl_InstanceID) * 1.7) * 0.34 * clamp(1.0 - position.y / 0.85, 0.0, 1.0);' : ''}`);
    if (tint) {
      shader.vertexShader = shader.vertexShader.replace('#include <color_vertex>', `
        vColor = color;
        if (aTint > 0.5) vColor *= ${winterCrown ? 'mix(instanceColor, vec3(0.16, 0.14, 0.13), uSnow * 0.85)' : 'instanceColor'};`);
    }
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vUp; varying float vRise;
        uniform float uSnow; uniform float uNight; uniform float uTime;`)
      .replace('#include <opaque_fragment>', `
        vec3 snowColor = mix(vec3(0.90, 0.93, 0.97), vec3(0.05, 0.16, 0.34), uNight);
        ${holo ? `
        float lum = dot(outgoingLight, vec3(0.3, 0.55, 0.15));
        vec3 beam = mix(vec3(0.004, 0.035, 0.13), vec3(0.02, 0.27, 0.80), smoothstep(0.0, 0.32, lum));
        beam = mix(beam, vec3(0.50, 0.90, 1.0), smoothstep(0.28, 0.9, lum));
        float wave = pow(fract(uTime * 0.11 - vRise / 95.0), 14.0);
        beam += vec3(0.02, 0.20, 0.36) * (wave * step(1.0, vRise) + 0.55 * exp(-max(vRise, 0.0) / 9.0));
        outgoingLight = mix(outgoingLight, beam, uNight * 0.88);` : ''}
        // ночью светящиеся линии и лампы снегом не гасим
        float bright = smoothstep(0.45, 0.75, max(outgoingLight.r, outgoingLight.g)) * uNight;
        outgoingLight = mix(outgoingLight, snowColor, uSnow * 0.9 * smoothstep(0.5, 0.9, vUp) * (1.0 - bright));
        #include <opaque_fragment>`);
  };
  return material;
}

export function snowModel(root) {
  root.traverse((mesh) => {
    if (!mesh.isMesh) return;
    (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach((m) => {
      if (m.isMeshBasicMaterial && !m.transparent && !m.userData.snowy) {
        m.userData.snowy = true;
        snowy(m, { holo: true });
      }
    });
  });
}
