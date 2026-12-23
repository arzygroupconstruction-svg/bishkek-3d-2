// Наши здания в двух видах: голограмма и настоящий дом. Граница между ними — «линия сканирования» uScan (м от земли).
import * as THREE from 'three';

export const time = { value: 0 };
// вечерний свет: холодное небо сверху, закат сбоку, тёплая улица снизу; окна утоплены в стену и отражают небо
const LIGHT = `
  uniform float uScan, uTime, uRise; varying float vRise; varying vec3 vN, vW; float glassy = 0.0;
  float speck(vec3 p) { p = fract(mod(p, 64.0) * 0.1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
  vec3 dusk(vec3 n, float y) {
    return (vec3(1.02, 1.06, 1.16) * (0.95 + 0.25 * n.y) + vec3(0.95, 0.86, 0.84) * max(dot(n, normalize(vec3(-0.7, 0.25, -0.6))), 0.0)) * mix(1.12, 0.78, smoothstep(0.0, 60.0, y)) + vec3(1.0, 0.62, 0.30) * 0.7 * exp(-max(y, 0.0) / 6.0) * (1.0 - abs(n.y));
  }`;
const WINDOW = `
  vec3 ray = normalize(vW - cameraPosition), wall = normalize(vN);
  vec2 gx = dFdx(vMapUv), gy = dFdy(vMapUv), at = vMapUv;
  if (texture2D(uMask, at).r > 0.5) {
    vec2 deep = at + vec2(dot(ray, cross(vec3(0.0, 1.0, 0.0), wall)), ray.y) / max(-dot(ray, wall), 0.2) * 0.26 / uSize;
    glassy = step(0.5, texture2D(uMask, deep).r); at = deep;
  }
  vec4 sampledDiffuseColor = textureGrad(map, at, gx, gy);
  if (texture2D(uMask, vMapUv).r > 0.5 && glassy < 0.5) sampledDiffuseColor.rgb *= 0.55; // откос окна
  diffuseColor *= sampledDiffuseColor;`;

// крона из листьев вместо гранёного шара
const LEAVES = (() => {
  let s = 77; const rnd = () => (s = s * 48271 % 2147483647) / 2147483647, pos = [], nor = [], v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
  for (let i = 0; i < 240; i++) {
    v.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(); const r = 0.62 + rnd() * 0.42;
    a.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(0.2); b.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(0.2);
    [[1, 0], [-0.5, 0.9], [-0.5, -0.9]].forEach(([p, q]) => { pos.push(v.x * r + a.x * p + b.x * q, v.y * r + a.y * p + b.y * q, v.z * r + a.z * p + b.z * q); nor.push(v.x, v.y, v.z); });
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return g;
})();
const MIN_EDGE = 5; // м: мелкие детали не обводим, иначе дом превращается в сетку

export function hologram(model) {
  const uniforms = { uScan: { value: -50 }, uTime: time, uRise: { value: 0 }, uGhost: { value: 0 } }; // uGhost: 1 — от дома остались только рёбра
  const patched = new Set();
  model.object.updateMatrixWorld(true);
  const points = [], size = new THREE.Vector3(), v = new THREE.Vector3();
  model.object.traverse((mesh) => {
    if (!mesh.isMesh) return;
    if (mesh.geometry.type === 'IcosahedronGeometry') { mesh.geometry = LEAVES; mesh.material.side = THREE.DoubleSide; }
    if (mesh.material.blending === THREE.AdditiveBlending && !patched.has(mesh.material)) { // ореолы: у фонарей мягкие, у подсветки тоньше
      const m = mesh.material; patched.add(m);
      if (mesh.geometry.type === 'SphereGeometry') { m.opacity *= 2; m.customProgramCacheKey = () => 'halo'; m.onBeforeCompile = (shader) => {
        shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vEye, vNo;').replace('#include <project_vertex>', '#include <project_vertex>\nvEye = mvPosition.xyz; vNo = normalMatrix * normal;');
        shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vEye, vNo;').replace('#include <opaque_fragment>', 'diffuseColor.a *= pow(abs(dot(normalize(vEye), normalize(vNo))), 5.0);\n#include <opaque_fragment>');
      }; } else m.opacity *= 0.3;
    }
    (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach((m) => {
      if (!m.isMeshBasicMaterial || m.transparent || patched.has(m)) return;
      patched.add(m);
      // у деталей в одной плоскости свой порядок: фасад с окнами поверх коробок, поздние поверх ранних — иначе они мерцают
      m.polygonOffset = true; m.polygonOffsetUnits = -4 * (patched.size + (m.map ? 60 : 0));
      const mask = m.map?.userData.mask;
      m.customProgramCacheKey = () => (mask ? 'facade' : 'hologram');
      m.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, uniforms, mask && { uMask: { value: mask }, uSize: { value: m.map.userData.size } });
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying float vRise; varying vec3 vN, vW;')
          .replace('#include <begin_vertex>', `#include <begin_vertex>
            vec4 risen = vec4(position, 1.0);
            vN = normal;
            #ifdef USE_INSTANCING
              risen = instanceMatrix * risen; vN = mat3(instanceMatrix) * vN;
            #endif
            vN = mat3(modelMatrix) * vN; vW = (modelMatrix * risen).xyz; vRise = vW.y;`);
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', `#include <common>\n${mask ? 'uniform sampler2D uMask; uniform vec2 uSize;' : ''}${LIGHT}`)
          .replace('#include <map_fragment>', mask ? WINDOW : '#include <map_fragment>')
          .replace('#include <opaque_fragment>', `
            if (vRise > uRise) discard;
            float lum = dot(outgoingLight, vec3(0.3, 0.55, 0.15));
            vec3 beam = mix(vec3(0.002, 0.02, 0.06), vec3(0.01, 0.16, 0.42), smoothstep(0.0, 0.3, lum));
            beam = mix(beam, vec3(0.30, 0.78, 1.0), smoothstep(0.25, 0.9, lum));
            beam += vec3(0.02, 0.22, 0.4) * pow(fract(uTime * 0.13 - vRise / 90.0), 16.0);
            beam *= 0.82 + 0.18 * step(0.5, fract(vRise * 0.9));
            float real = 1.0 - smoothstep(uScan - 1.0, uScan, vRise);
            vec3 n = normalize(vN), eye = normalize(vW - cameraPosition);
            float own = max(glassy, smoothstep(0.45, 0.7, lum)); // окна и лампы светят сами
            float grain = mix(0.86 + 0.28 * speck(floor(vW * 7.0)), 1.0, smoothstep(0.05, 0.3, fwidth(vW.y) + fwidth(vW.x)));
            vec3 lived = outgoingLight * mix(vec3(1.0), vec3(1.25), glassy) * mix(dusk(n, vRise) * grain, vec3(1.0), own);
            lived /= 1.0 + 1.1 * (1.0 - own) * dot(lived, vec3(0.3, 0.55, 0.15)); // светлые стены не пересвечены
            vec3 back = reflect(eye, n);
            vec3 sky = mix(vec3(0.16, 0.20, 0.32), vec3(0.03, 0.06, 0.14), smoothstep(0.0, 0.5, back.y)) + vec3(0.30, 0.17, 0.10) * exp(-abs(back.y) * 9.0);
            lived += glassy * sky * (0.10 + 0.9 * pow(1.0 - abs(dot(n, eye)), 4.0));
            outgoingLight = mix(beam, lived, real);
            outgoingLight += vec3(0.5, 1.6, 2.2) * exp(-abs(vRise - uScan) * 1.6);
            #include <opaque_fragment>`);
      };
    });
    if (mesh.isInstancedMesh || mesh.material.transparent) return;
    mesh.geometry.computeBoundingBox();
    mesh.geometry.boundingBox.getSize(size);
    if (Math.max(size.x, size.z) < MIN_EDGE || size.y < 2.5) return;
    const edge = new THREE.EdgesGeometry(mesh.geometry, 30).attributes.position;
    for (let i = 0; i < edge.count; i++) points.push(...v.fromBufferAttribute(edge, i).applyMatrix4(mesh.matrixWorld).toArray());
  });
  const edges = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(points, 3)), new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying float vY; void main() { vY = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z -= 1e-4 * gl_Position.w; }', // рёбра чуть ближе стен, на которых лежат
    fragmentShader: 'uniform float uScan, uRise, uGhost; varying float vY; void main() { if (vY > max(uRise, uGhost * 140.0)) discard; gl_FragColor = vec4(vec3(' + (window.LITE ? '0.01, 0.12, 0.35' : '0.10, 0.52, 1.0') + ') * (1.0 - 0.55 * uGhost) * mix(0.75, 0.0, 1.0 - smoothstep(uScan - 6.0, uScan, vY)), 1.0);\n#include <colorspace_fragment>\n}',
  }));
  model.object.add(edges);
  return uniforms;
}
