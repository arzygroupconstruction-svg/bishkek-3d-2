// Ставит 3D-модели объектов на карту (three.js поверх MapLibre).
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';
import { sharedRenderer, snowModel } from './three-map.js';
import { addHologram } from './hologram.js';
import { buildMunchen } from './model-munchen.js';
import { buildGrey } from './model-grey.js';
import { buildMono } from './model-mono.js';
import { buildOptimum } from './model-optimum.js';
import { buildOnis } from './model-onis.js';
import { buildMetropole } from './model-metropole.js';
import { buildChicago } from './model-chicago.js';
import { buildMedina } from './model-medina.js';
import { buildRedtown } from './model-redtown.js';
import { buildNeon } from './model-neon.js';
import { buildDowntown } from './model-downtown.js';
import { buildCalifornia } from './model-california.js';
import { buildAlaarcha } from './model-alaarcha.js';

const BUILDERS = { munchen: buildMunchen, grey: buildGrey, mono: buildMono, optimum: buildOptimum, onis: buildOnis, metropole: buildMetropole, chicago: buildChicago,
  medina: buildMedina, redtown: buildRedtown, downtown: buildDowntown, neon: buildNeon, california: buildCalifornia, alaarcha: buildAlaarcha };
const theme = () => document.documentElement.dataset.theme;

function siteCorners(o) {
  // site — участок в осях модели [x1, z1, x2, z2], если он не по центру дома
  const [x1, z1, x2, z2] = o.site || [-o.size[0] / 2, -o.size[1] / 2, o.size[0] / 2, o.size[1] / 2];
  // outline — участок сложной формы: углы [x, z] по часовой стрелке на плане, все углы прямые
  return o.outline || [[x1, z1], [x2, z1], [x2, z2], [x1, z2]];
}

function footprint(o, margin) {
  const [lng, lat] = o.coords;
  const kx = 111320 * Math.cos(lat * Math.PI / 180);
  const corners = siteCorners(o);
  const grown = corners.map(([x, z], i) => {
    const a = corners.at(i - 1), b = corners[(i + 1) % corners.length];
    // наружу от каждой из двух сторон угла
    const out = [[x - a[0], z - a[1]], [b[0] - x, b[1] - z]].map(([dx, dz]) => [Math.sign(dz), -Math.sign(dx)]);
    return [x + (out[0][0] + out[1][0]) * margin, -(z + (out[0][1] + out[1][1]) * margin)];
  }).reverse();
  const turn = (o.heading || 0) * Math.PI / 180;
  return [...grown, grown[0]].map(([dx, dy]) => [
    lng + (dx * Math.cos(turn) - dy * Math.sin(turn)) / kx,
    lat + (dx * Math.sin(turn) + dy * Math.cos(turn)) / 110540,
  ]);
}

function layerFor(map, o) {
  const model = BUILDERS[o.model]();
  const scene = new THREE.Scene();
  const camera = new THREE.Camera();
  let renderer;
  scene.add(model.object);
  model.setTheme(theme());
  snowModel(model.body);
  addHologram(model.object, siteCorners(o));

  // нажатие по дому: луч из точки экрана в модель
  const ray = new THREE.Raycaster();
  const hit = (point) => {
    const canvas = map.getCanvas();
    const x = point.x / canvas.clientWidth * 2 - 1;
    const y = 1 - point.y / canvas.clientHeight * 2;
    const back = camera.projectionMatrix.clone().invert();
    const from = new THREE.Vector3(x, y, -1).applyMatrix4(back);
    const to = new THREE.Vector3(x, y, 1).applyMatrix4(back);
    ray.set(from, to.sub(from).normalize());
    return ray.intersectObject(model.body).length > 0;
  };

  // прогулка: упирается ли шаг в стену, забор или дерево (два луча — у земли и на уровне груди)
  const walker = new THREE.Raycaster();
  const probe = (x, north, dx, dNorth, far) => {
    const dir = new THREE.Vector3(dx, 0, -dNorth).normalize();
    walker.far = far;
    return [0.35, 1.3].some((h) => {
      walker.set(new THREE.Vector3(x, h, -north), dir);
      return walker.intersectObject(model.body, true).length > 0;
    });
  };

  return {
    model,
    hit,
    probe,
    layer: {
      id: `model-${o.model}`, type: 'custom', renderingMode: '3d',
      onAdd(_, gl) {
        renderer = sharedRenderer(map, gl);
      },
      render(gl, args) {
        const ground = map.queryTerrainElevation(o.coords) || 0;
        const at = maplibregl.MercatorCoordinate.fromLngLat(o.coords, ground);
        const s = at.meterInMercatorCoordinateUnits();
        const place = new THREE.Matrix4()
          .makeTranslation(at.x, at.y, at.z)
          .scale(new THREE.Vector3(s, -s, s))
          .multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2));
        camera.projectionMatrix = new THREE.Matrix4().fromArray(args.defaultProjectionData.mainMatrix).multiply(place);
        model.update(o.heading || 0);
        // «Рост города»: наши дома поднимаются последними
        const grown = window.cityLife ? window.cityLife.modelGrowth(o.id) : 1;
        if (grown <= 0) return;
        model.object.scale.y = grown;
        renderer.resetState();
        renderer.render(scene, camera);
      },
    },
  };
}

window.whenMapLoaded.then(() => {
  const map = window.map;
  const objects = window.OBJECTS.filter((o) => BUILDERS[o.model]);
  const added = objects.map((o) => {
    const entry = layerFor(map, o);
    // дом закрывает подписи карты позади себя, а точки «Рядом» остаются поверх
    map.addLayer(entry.layer, map.getLayer('near-dots') ? 'near-dots' : undefined);
    return entry;
  });

  // на участке стройки старые домики с карты убираем
  if (objects.length) {
    const site = { type: 'MultiPolygon', coordinates: objects.map((o) => [footprint(o, 4)]) };
    window.siteFilter = ['>', ['distance', site], 0];
    window.setBuildingFilter ? window.setBuildingFilter() : map.setFilter('buildings', window.siteFilter);
  }

  window.siteRing = footprint;
  window.walkProbe = (o, x, north, dx, dNorth, far) => {
    const i = objects.indexOf(o);
    return i >= 0 && added[i].probe(x, north, dx, dNorth, far);
  };

  map.on('click', (e) => {
    if (window.walkActive) return;
    const i = added.findIndex((entry) => entry.hit(e.point));
    if (i >= 0) window.selectObject(objects[i]);
  });

  new MutationObserver(() => {
    added.forEach(({ model }) => model.setTheme(theme()));
    map.triggerRepaint();
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
});
