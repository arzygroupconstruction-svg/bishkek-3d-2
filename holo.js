// Наши здания в двух видах: голограмма и настоящий дом. Граница между ними — «линия сканирования» uScan (м от земли).
import * as THREE from 'three';

export const time = { value: 0 };
const MIN_EDGE = 5; // м: мелкие детали не обводим, иначе дом превращается в сетку

export function hologram(model) {
  const uniforms = { uScan: { value: -50 }, uTime: time, uRise: { value: 0 }, uGhost: { value: 0 } }; // uGhost: 1 — от дома остались только рёбра
  const patched = new Set();
  model.object.updateMatrixWorld(true);
  const points = [], size = new THREE.Vector3(), v = new THREE.Vector3();
  model.object.traverse((mesh) => {
    if (!mesh.isMesh) return;
    (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach((m) => {
      if (!m.isMeshBasicMaterial || m.transparent || patched.has(m)) return;
      patched.add(m);
      // у деталей в одной плоскости свой порядок: фасад с окнами поверх коробок, поздние поверх ранних — иначе они мерцают
      m.polygonOffset = true; m.polygonOffsetUnits = -4 * (patched.size + (m.map ? 60 : 0));
      m.customProgramCacheKey = () => 'hologram';
      m.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, uniforms);
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying float vRise;')
          .replace('#include <begin_vertex>', `#include <begin_vertex>
            vec4 risen = vec4(position, 1.0);
            #ifdef USE_INSTANCING
              risen = instanceMatrix * risen;
            #endif
            vRise = (modelMatrix * risen).y;`);
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying float vRise; uniform float uScan, uTime, uRise;')
          .replace('#include <opaque_fragment>', `
            if (vRise > uRise) discard;
            float lum = dot(outgoingLight, vec3(0.3, 0.55, 0.15));
            vec3 beam = mix(vec3(0.002, 0.02, 0.06), vec3(0.01, 0.16, 0.42), smoothstep(0.0, 0.3, lum));
            beam = mix(beam, vec3(0.30, 0.78, 1.0), smoothstep(0.25, 0.9, lum));
            beam += vec3(0.02, 0.22, 0.4) * pow(fract(uTime * 0.13 - vRise / 90.0), 16.0);
            beam *= 0.82 + 0.18 * step(0.5, fract(vRise * 0.9));
            float real = 1.0 - smoothstep(uScan - 1.0, uScan, vRise);
            outgoingLight = mix(beam, outgoingLight * 0.95, real);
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
    fragmentShader: 'uniform float uScan, uRise, uGhost; varying float vY; void main() { if (vY > max(uRise, uGhost * 140.0)) discard; gl_FragColor = vec4(vec3(0.10, 0.52, 1.0) * (1.0 - 0.55 * uGhost) * mix(0.75, 0.0, 1.0 - smoothstep(uScan - 6.0, uScan, vY)), 1.0); }',
  }));
  model.object.add(edges);
  return uniforms;
}
