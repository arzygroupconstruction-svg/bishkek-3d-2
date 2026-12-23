// Два спокойных стиля, дневной и ночной: данные OpenFreeMap (OSM) + высоты AWS Terrain Tiles.
// Улицы подробные, как в городских картах, но цвета приглушены, чтобы выделялись объекты ARZY Group.
(function () {
  const DEM = 'flatcity://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';

  // Город делаем ровным: в данных высот там бугры (дома, деревья), и дороги по ним «плывут».
  // Всё ниже CITY_LEVEL становится плоскостью, дальше плавный переход в настоящие горы.
  // К югу от 3D-города предгорья начинаются уже с 930 м, поэтому там порог ниже: иначе холмы срезаются.
  const CITY_LEVEL = 1100;  // м
  const FOOTHILLS = { level: 930, from: 42.795, to: 42.79 }; // from — чуть южнее края 3D-домов (AREA в city.js)
  const BLEND = 100;        // м, ширина перехода
  window.CITY_LEVEL = CITY_LEVEL;
  function flatten(height, lat) {
    const south = Math.min(1, Math.max(0, (FOOTHILLS.from - lat) / (FOOTHILLS.from - FOOTHILLS.to)));
    const above = height - CITY_LEVEL + (CITY_LEVEL - FOOTHILLS.level) * south;
    if (above <= 0) return CITY_LEVEL;
    return CITY_LEVEL + (above < BLEND ? above * above / (2 * BLEND) : above - BLEND / 2);
  }

  // Внутри этой рамки (город и долина севернее) земля заведомо ниже CITY_LEVEL:
  // такие куски не скачиваем, а сразу рисуем ровными.
  const FLAT_AREA = { west: 74.2, south: 42.83, east: 75.0, north: 43.25 };
  const tileOf = (url) => url.match(/(\d+)\/(\d+)\/(\d+)\.png$/).slice(1).map(Number);
  const latOf = (row, z) => Math.atan(Math.sinh(Math.PI * (1 - 2 * row / 2 ** z))) * 180 / Math.PI;
  function insideFlatArea(url) {
    const [z, x, y] = tileOf(url);
    const lon = (column) => column / 2 ** z * 360 - 180;
    return lon(x) >= FLAT_AREA.west && lon(x + 1) <= FLAT_AREA.east
      && latOf(y + 1, z) >= FLAT_AREA.south && latOf(y, z) <= FLAT_AREA.north;
  }
  function flatTile() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext('2d');
    const value = CITY_LEVEL + 32768;
    ctx.fillStyle = `rgb(${Math.floor(value / 256)}, ${value % 256}, 0)`;
    ctx.fillRect(0, 0, 256, 256);
    return createImageBitmap(canvas);
  }

  maplibregl.addProtocol('flatcity', async ({ url }, abort) => {
    if (insideFlatArea(url)) return { data: await flatTile() };
    const response = await fetch(url.replace('flatcity:', 'https:'), { signal: abort.signal });
    if (!response.ok) throw new Error(`Высоты не загрузились: ${response.status}`);
    const image = await createImageBitmap(await response.blob());
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0);
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = pixels.data;
    // формат terrarium: высота = R * 256 + G + B / 256 - 32768
    const [z, , y] = tileOf(url);
    let lat;
    for (let i = 0; i < d.length; i += 4) {
      const column = i / 4 % canvas.width;
      if (!column) lat = latOf(y + i / 4 / canvas.width / canvas.height, z);
      const value = flatten(d[i] * 256 + d[i + 1] + d[i + 2] / 256 - 32768, lat) + 32768;
      d[i] = Math.floor(value / 256);
      d[i + 1] = Math.floor(value) % 256;
      d[i + 2] = Math.floor((value % 1) * 256);
    }
    ctx.putImageData(pixels, 0, 0);
    return { data: await createImageBitmap(canvas) };
  });
  const dem = {
    // tileSize 512 и maxzoom 11: берём рельеф грубее, зато в разы меньше файлов и быстрее открывается
    type: 'raster-dem', tiles: [DEM], encoding: 'terrarium', tileSize: 512, maxzoom: 11,
    attribution: 'Рельеф: AWS Terrain Tiles',
  };

  // relief: цвет земли на высотах 1100 (город), 1300, 2650, 3350, 3850 и 4450 м
  // roads: дворовые и жилые, районные, магистрали
  const THEMES = {
    night: {
      bg: '#061327', relief: ['#061327', '#0b2344', '#184272', '#4379b4', '#94c2ec', '#e4f3ff'],
      shadow: '#020814', highlight: '#5f9fe0', accent: '#0b2447', shade: 0.8,
      park: '#08283a', water: '#0a3566', river: '#1d69ad', runway: '#16335a',
      institution: '#0a1f3d', medical: '#101f42', cemetery: '#08253a',
      roads: ['#0c2442', '#113159', '#22304f'], casing: '#040d1c', path: '#235487', rail: '#2c5c92',
      core: ['#2f74b8', '#74c3ff', '#ffa25c'], glow: ['#0b2a50', '#0f3f74', '#6e3b1d'],
      buildings: ['#0d2748', '#14396a', '#1f5590'],
      street: '#8fb9e6', number: '#5f8dc0', poi: '#86b2e2', place: '#c4e0ff', peak: '#a5cdf5',
      sky: ['#030a18', '#17467f', '#0a1f3f'], light: 0.25,
    },
    day: {
      bg: '#e8eaed', relief: ['#e8eaed', '#dcdfe3', '#cbd0d6', '#d8dce1', '#eef0f3', '#ffffff'],
      shadow: '#848c97', highlight: '#ffffff', accent: '#a9afb8', shade: 0.5,
      park: '#cddccc', water: '#c3ced9', river: '#b3c1ce', runway: '#cdd1d7',
      institution: '#e1e2e8', medical: '#eee3e3', cemetery: '#d5ddd3',
      roads: ['#ffffff', '#ffffff', '#ffffff'], casing: '#b9bfc9', path: '#b4bac3', rail: '#a7adb7',
      core: ['#ffffff', '#ffffff', '#ffffff'], glow: ['#e8eaed', '#e8eaed', '#e8eaed'],
      buildings: ['#fbfbfc', '#eef0f2', '#d6dae0'],
      street: '#5d6470', number: '#7d848f', poi: '#5f6877', place: '#353b44', peak: '#56606e',
      sky: ['#c9d3df', '#eef1f4', '#e8eaed'], light: 0.35,
    },
  };
  // зима: снег на земле и в парках, дороги расчищены и потому темнее земли, вода подо льдом
  const WINTER = {
    night: {
      bg: '#123056', relief: ['#123056', '#1a4173', '#3268a4', '#6fa5da', '#b5d9f7', '#eef8ff'],
      park: '#16395f', water: '#0c3a6c', runway: '#0c2444',
      institution: '#15355e', medical: '#1a3563', cemetery: '#17395f',
      buildings: ['#1c4474', '#265689', '#356ea8'], sky: ['#06122a', '#2a5f9c', '#16365f'],
    },
    day: {
      bg: '#e3e9f0', relief: ['#e3e9f0', '#dde4ec', '#dfe6ee', '#e9eef4', '#f5f8fb', '#ffffff'],
      park: '#ebf0f5', water: '#c9d8e6', river: '#bfd0e0', runway: '#c2cad4',
      institution: '#dfe5ee', medical: '#e9e4ea', cemetery: '#dde5ec',
      roads: ['#ccd3dc', '#c3cbd5', '#b9c2cd'], core: ['#ccd3dc', '#c3cbd5', '#b9c2cd'], glow: ['#e3e9f0', '#e3e9f0', '#e3e9f0'], casing: '#f6f9fc', path: '#c0c9d4', rail: '#98a2b0',
      buildings: ['#f8fafc', '#f1f4f8', '#e0e6ed'], sky: ['#b7c4d3', '#e2e8ef', '#dfe6ee'],
    },
  };
  // закат между днём и ночью: розовое небо и тёплая земля
  const SUNSET = { sky: ['#6d6a94', '#f0a58e', '#d99a94'] };

  const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const mixColor = (a, b, k) => '#' + hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * k).toString(16).padStart(2, '0')).join('');
  const mix = (a, b, k) => Object.fromEntries(Object.keys(a).map((key) => {
    const x = a[key], y = b[key];
    if (typeof x === 'number') return [key, x + (y - x) * k];
    return [key, Array.isArray(x) ? x.map((c, i) => mixColor(c, y[i], k)) : mixColor(x, y, k)];
  }));
  window.mapPalette = (theme, season) => ({ ...THEMES[theme], ...(season === 'winter' ? WINTER[theme] : {}) });
  // k: 0 — старые цвета, 1 — новые; sunset — переход идёт через закат
  window.mixPalette = (from, to, k, sunset) => {
    const p = mix(from, to, k);
    if (sunset) {
      const glow = Math.sin(Math.PI * k);
      p.sky = p.sky.map((c, i) => mixColor(c, SUNSET.sky[i], glow));
      ['bg', 'park', 'water', 'casing'].forEach((key) => { p[key] = mixColor(p[key], '#c98a86', glow * 0.22); });
      p.relief = p.relief.map((c, i) => mixColor(c, i < 2 ? '#c98a86' : '#f0a090', glow * (i < 2 ? 0.22 : 0.45)));
    }
    return p;
  };
  const nameRu = ['coalesce', ['get', 'name:ru'], ['get', 'name']];
  const isClass = (list) => ['match', ['get', 'class'], list, true, false];
  const isLine = ['==', ['geometry-type'], 'LineString'];

  // ширина дороги задана в метрах: вблизи улицы занимают столько же места, сколько в жизни
  const width = (meters, far, extra = 0) => ['interpolate', ['exponential', 2], ['zoom'],
    10, far, 14, Math.max(meters * 0.29, 0.8) + extra, 18, meters * 4.6 + extra * 2];

  // порядок: от мелких к крупным
  const ROADS = [
    { id: 'service', classes: ['service', 'track'], tone: 0, meters: 4.5, far: 0, minzoom: 14 },
    { id: 'minor', classes: ['minor'], tone: 0, meters: 9, far: 0.2, minzoom: 12 },
    { id: 'mid', classes: ['secondary', 'tertiary'], tone: 1, meters: 16, far: 0.6 },
    { id: 'main', classes: ['motorway', 'trunk', 'primary'], tone: 2, meters: 24, far: 1.1 },
  ];

  const line = (id, sourceLayer, paint, extra) => Object.assign({
    id, type: 'line', source: 'omt', 'source-layer': sourceLayer,
    layout: { 'line-cap': 'round', 'line-join': 'round' }, paint,
  }, extra);

  // будущие дороги района (plan-roads.js): выглядят как обычные улицы
  const PLAN = [
    { id: 'minor', kinds: ['minor'], tone: 0, meters: 8, far: 0.2, minzoom: 12 },
    { id: 'mid', kinds: ['mid'], tone: 1, meters: 14, far: 0.6 },
    { id: 'main', kinds: ['avenue', 'ring'], tone: 2, meters: 11, far: 0.7 },
  ];
  const planData = { type: 'FeatureCollection', features: window.PLAN_ROADS.map(([kind, , coordinates]) =>
    ({ type: 'Feature', properties: { kind }, geometry: { type: 'LineString', coordinates } }))
    .concat(window.PLAN_HIDE.map(([green, coordinates]) => ({ type: 'Feature', properties: { kind: green ? 'hide-green' : 'hide-ground' }, geometry: { type: 'LineString', coordinates } }))) };
  const planLine = (id, kinds, paint, extra) => Object.assign({
    id, type: 'line', source: 'plan-roads', filter: ['match', ['get', 'kind'], kinds, true, false],
    layout: { 'line-cap': 'round', 'line-join': 'round' }, paint,
  }, extra);

  // застройка квартала у GREY (plan-quarter.js): зелень, площадки, поля и их разметка
  const closed = (ring) => [...ring, ring[0]];
  const quarterData = { type: 'FeatureCollection', features: [
    ...window.PLAN_GROUND.map(([kind, ring]) => ({ type: 'Feature', properties: { kind }, geometry: { type: 'Polygon', coordinates: [closed(ring)] } })),
    ...window.PLAN_MARKS.map((coordinates) => ({ type: 'Feature', properties: { kind: 'mark' }, geometry: { type: 'LineString', coordinates } })),
  ] };
  const quarterFill = (kind, color) => ({ id: `quarter-${kind}`, type: 'fill', source: 'plan-quarter', filter: ['==', ['get', 'kind'], kind], paint: { 'fill-color': color } });

  const fill = (id, sourceLayer, color, extra) => Object.assign({
    id, type: 'fill', source: 'omt', 'source-layer': sourceLayer, paint: { 'fill-color': color },
  }, extra);

  const label = (t, id, sourceLayer, color, layout, extra) => Object.assign({
    id, type: 'symbol', source: 'omt', 'source-layer': sourceLayer,
    layout: Object.assign({ 'text-field': nameRu, 'text-font': ['Noto Sans Regular'], 'text-size': 11 }, layout),
    paint: { 'text-color': color, 'text-halo-color': t.bg, 'text-halo-width': 1.3 },
  }, extra);

  // look — название темы или готовый набор цветов из mapPalette/mixPalette
  window.makeStyle = (look, season) => {
    const t = typeof look === 'string' ? window.mapPalette(look, season) : look;
    const roads = (kind) => ROADS.map((r) => line(`road-${r.id}-${kind}`, 'transportation',
      kind === 'edge'
        ? { 'line-color': t.casing, 'line-width': width(r.meters, r.far ? r.far + 0.4 : 0, 1.2) }
        : { 'line-color': t.roads[r.tone], 'line-width': width(r.meters, r.far) },
      Object.assign({ filter: ['all', isClass(r.classes), isLine] },
        r.minzoom || kind === 'edge' ? { minzoom: Math.max(r.minzoom || 0, kind === 'edge' ? 12.5 : 0) } : {})));

    const plan = (kind) => PLAN.map((r) => planLine(`road-plan-${r.id}-${kind}`, r.kinds,
      kind === 'edge'
        ? { 'line-color': t.casing, 'line-width': width(r.meters, r.far + 0.4, 1.2) }
        : { 'line-color': t.roads[r.tone], 'line-width': width(r.meters, r.far) },
      r.minzoom || kind === 'edge' ? { minzoom: Math.max(r.minzoom || 0, kind === 'edge' ? 12.5 : 0) } : {}));

    // ночью дороги светятся: широкое мягкое зарево под улицей и тонкая яркая нить по её оси
    const px = (far, mid, near) => ['interpolate', ['exponential', 1.5], ['zoom'], 10, far, 14, mid, 18, near];
    const GLOW = [null, [px(1.5, 8, 46), px(1, 5, 28)], [px(4, 16, 80), px(2.5, 10, 48)]];
    const CORE = [px(0.25, 0.9, 1.6), px(0.6, 1.5, 2.4), px(1.2, 2.3, 3.6)];
    const lit = (r) => [
      GLOW[r.tone] && ['glow', { 'line-color': t.glow[r.tone], 'line-width': GLOW[r.tone][0], 'line-blur': GLOW[r.tone][1] }],
      ['core', { 'line-color': t.core[r.tone], 'line-width': CORE[r.tone] }],
    ].filter(Boolean);
    const shine = (kind) => [
      ...ROADS.filter((r) => r.id !== 'service').flatMap((r) => lit(r).filter(([k]) => k === kind).map(([, paint]) =>
        line(`road-${r.id}-${kind}`, 'transportation', paint, Object.assign({ filter: ['all', isClass(r.classes), isLine] }, r.minzoom ? { minzoom: r.minzoom } : {})))),
      ...PLAN.flatMap((r) => lit(r).filter(([k]) => k === kind).map(([, paint]) =>
        planLine(`road-plan-${r.id}-${kind}`, r.kinds, paint, r.minzoom ? { minzoom: r.minzoom } : {}))),
    ];

    return {
      version: 8,
      glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
      sources: {
        omt: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' },
        'plan-roads': { type: 'geojson', data: planData },
        'plan-quarter': { type: 'geojson', data: quarterData },
        terrain: dem,
        shade: dem,
      },
      terrain: { source: 'terrain', exaggeration: 1.5 },
      sky: {
        'sky-color': t.sky[0], 'horizon-color': t.sky[1], 'fog-color': t.sky[2],
        'sky-horizon-blend': 0.7, 'horizon-fog-blend': 0.6, 'fog-ground-blend': 0.8,
      },
      light: { anchor: 'viewport', color: '#ffffff', intensity: t.light, position: [1.3, 210, 35] },
      layers: [
        { id: 'bg', type: 'background', paint: { 'background-color': t.bg } },
        // чем выше в горы, тем светлее: снежные вершины
        { id: 'relief', type: 'color-relief', source: 'shade', paint: {
          'color-relief-color': ['interpolate', ['linear'], ['elevation'],
            ...[CITY_LEVEL, 1300, 2650, 3350, 3850, 4450].flatMap((height, i) => [height, t.relief[i]])],
        } },

        fill('institutions', 'landuse', t.institution, { filter: isClass(['school', 'university', 'college', 'kindergarten', 'library']) }),
        fill('medical', 'landuse', t.medical, { filter: isClass(['hospital']) }),
        fill('cemetery', 'landuse', t.cemetery, { filter: isClass(['cemetery']) }),
        fill('pitches', 'landuse', t.park, { filter: isClass(['pitch', 'playground', 'stadium']) }),
        fill('park', 'park', t.park),
        fill('green', 'landcover', t.park, { filter: isClass(['wood', 'grass']) }),
        quarterFill('green', t.park), quarterFill('plaza', t.institution), quarterFill('pitch', mixColor(t.park, '#4f9a5f', 0.38)),
        { id: 'quarter-marks', type: 'line', source: 'plan-quarter', minzoom: 14.5, filter: ['==', ['get', 'kind'], 'mark'],
          paint: { 'line-color': mixColor(t.park, '#ffffff', 0.7), 'line-width': width(0.8, 0) } },
        // тени гор поверх зелени: иначе парки и леса закрашивают рельеф ровным пятном
        { id: 'hillshade', type: 'hillshade', source: 'shade', paint: {
          'hillshade-shadow-color': t.shadow, 'hillshade-highlight-color': t.highlight,
          'hillshade-accent-color': t.accent, 'hillshade-exaggeration': t.shade,
        } },
        fill('water', 'water', t.water),
        line('rivers', 'waterway', { 'line-color': t.river, 'line-width': width(6, 1) }),
        line('runway', 'aeroway', { 'line-color': t.runway, 'line-width': width(30, 1) }),

        fill('squares', 'transportation', t.roads[0], { filter: ['==', ['geometry-type'], 'Polygon'], minzoom: 14 }),
        line('paths', 'transportation', {
          'line-color': t.path, 'line-dasharray': [2, 2],
          'line-width': ['interpolate', ['linear'], ['zoom'], 15, 0.8, 18, 2.5],
        }, { filter: ['all', isClass(['path']), isLine], minzoom: 15 }),

        // сначала все обводки, потом все заливки: так перекрёстки сливаются
        ...shine('glow'), ...roads('edge'), roads('fill')[0],
        // старые грунтовки на месте будущих кварталов закрашиваем под цвет земли и зелени
        planLine('plan-hide-ground', ['hide-ground'], { 'line-color': t.bg, 'line-width': width(6, 0, 3) }, { minzoom: 14 }),
        planLine('plan-hide-green', ['hide-green'], { 'line-color': t.park, 'line-width': width(6, 0, 3) }, { minzoom: 14 }),
        planLine('plan-median', ['median'], { 'line-color': t.park, 'line-width': width(20, 0) }, { minzoom: 13 }),
        ...plan('edge'), ...roads('fill').slice(1), ...plan('fill'), ...shine('core'),
        line('rail', 'transportation', { 'line-color': t.rail, 'line-width': width(3, 0.4) }, { filter: isClass(['rail']) }),

        { id: 'buildings', type: 'fill-extrusion', source: 'omt', 'source-layer': 'building', minzoom: 13, paint: {
          'fill-extrusion-color': ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 6],
            0, t.buildings[0], 15, t.buildings[1], 60, t.buildings[2]],
          'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 13, 0, 14, ['coalesce', ['get', 'render_height'], 6]],
          'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
        } },

        // подписи: чем ниже в списке, тем важнее при нехватке места
        label(t, 'house-numbers', 'housenumber', t.number, { 'text-field': ['get', 'housenumber'], 'text-size': 10 }, { minzoom: 16 }),
        label(t, 'poi', 'poi', t.poi, { 'text-size': 10.5, 'text-max-width': 8 }, {
          minzoom: 15.5,
          filter: ['all', ['has', 'name'], ['<=', ['get', 'rank'], ['step', ['zoom'], 6, 16.5, 20, 17.5, 200]]],
        }),
        label(t, 'street-names', 'transportation_name', t.street, {
          'symbol-placement': 'line', 'symbol-spacing': 260,
          'text-size': ['interpolate', ['linear'], ['zoom'], 13, 10, 18, 14],
        }, { minzoom: 13 }),
        label(t, 'places', 'place', t.place, { 'text-size': ['match', ['get', 'class'], 'city', 18, 12] }, {
          filter: isClass(['city', 'town', 'village', 'suburb']),
        }),
        label(t, 'peaks', 'mountain_peak', t.peak,
          { 'text-field': ['concat', nameRu, '\n', ['to-string', ['get', 'ele']], ' м'], 'text-size': 10 }, { minzoom: 10 }),
      ],
    };
  };
})();
