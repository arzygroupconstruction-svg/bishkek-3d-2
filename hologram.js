// Ночная «голограмма» вокруг наших зданий: светящиеся рёбра, круги на земле и световая ограда участка.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';
import { shared } from './three-map.js';

const MIN_EDGE = 5; // м: мелкие детали не обводим, иначе дом превращается в сетку

const glowing = (options) => new THREE.ShaderMaterial({
  uniforms: shared, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, ...options,
});
const edgeMaterial = glowing({
  vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'uniform float uNight; void main() { gl_FragColor = vec4(vec3(0.22, 0.70, 1.0) * uNight * 0.75, 1.0); }',
});
// круги: ровное свечение, два кольца, пунктирное кольцо и расходящаяся волна
const discMaterial = glowing({
  vertexShader: 'varying vec2 vP; void main() { vP = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform float uNight, uTime; varying vec2 vP;
    float ring(float d, float r, float w) { float a = fwidth(d); return 1.0 - smoothstep(w, w + a * 1.5, abs(d - r)); }
    void main() {
      float d = length(vP), turn = atan(vP.y, vP.x) / 6.28318;
      if (d > 1.0) discard;
      float wave = fract(uTime * 0.14);
      float light = 0.34 * pow(1.0 - d, 1.6)
        + 0.55 * ring(d, 0.66, 0.003) + 0.4 * ring(d, 0.97, 0.002)
        + 0.6 * ring(d, 0.82, 0.014) * step(0.5, fract(turn * 90.0 + uTime * 0.25))
        + 0.5 * ring(d, 0.74, 0.004) * step(0.62, fract(turn * 3.0 - uTime * 0.05))
        + 0.45 * (1.0 - wave) * smoothstep(0.10, 0.0, wave - d) * step(d, wave);
      gl_FragColor = vec4(vec3(0.10, 0.55, 1.0) * light * uNight, 1.0);
    }`,
});
const fenceMaterial = glowing({
  vertexShader: 'varying float vUpward; void main() { vUpward = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'uniform float uNight; varying float vUpward; void main() { gl_FragColor = vec4(vec3(0.08, 0.50, 1.0) * (0.42 * pow(1.0 - vUpward, 2.0) + step(vUpward, 0.03) * 0.6) * uNight, 1.0); }',
});

// corners — углы участка [x, z] в осях модели
export function addHologram(root, corners) {
  root.updateMatrixWorld(true);
  const points = [], size = new THREE.Vector3(), v = new THREE.Vector3();
  root.traverse((mesh) => {
    if (!mesh.isMesh || mesh.isInstancedMesh || mesh.material.transparent) return;
    mesh.geometry.computeBoundingBox();
    mesh.geometry.boundingBox.getSize(size);
    if (Math.max(size.x, size.z) < MIN_EDGE || size.y < 2.5) return;
    const edge = new THREE.EdgesGeometry(mesh.geometry, 30).attributes.position;
    for (let i = 0; i < edge.count; i++) points.push(...v.fromBufferAttribute(edge, i).applyMatrix4(mesh.matrixWorld).toArray());
  });
  const edges = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(points, 3)), edgeMaterial);

  const xs = corners.map((c) => c[0]), zs = corners.map((c) => c[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
  const radius = Math.max(...corners.map(([x, z]) => Math.hypot(x - cx, z - cz))) * 1.55 + 12;
  const disc = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2).rotateX(-Math.PI / 2), discMaterial);
  disc.position.set(cx, 0.4, cz);

  const fence = new THREE.Group();
  corners.forEach(([x1, z1], i) => {
    const [x2, z2] = corners[(i + 1) % corners.length];
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(Math.hypot(x2 - x1, z2 - z1), 9), fenceMaterial);
    wall.position.set((x1 + x2) / 2, 4.6, (z1 + z2) / 2);
    wall.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
    fence.add(wall);
  });

  root.add(edges, disc, fence);
  // свет не мешает нажимать на дом и ходить по участку
  [edges, disc, ...fence.children].forEach((item) => { item.raycast = () => {}; });
}
