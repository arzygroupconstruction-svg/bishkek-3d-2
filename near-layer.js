// «Что рядом»: круг вокруг объекта и точки из nearby.js.
(function () {
  window.NEAR_RADIUS = 600; // метров по прямой

  // порядок здесь = порядок строк в карточке
  window.CATEGORIES = [
    ['school', 'Школы', '#7aa7e8'],
    ['kindergarten', 'Детские сады', '#e89ac0'],
    ['study', 'Вузы и колледжи', '#a996e8'],
    ['park', 'Парки', '#76bf8a'],
    ['shop', 'Магазины и рынки', '#e3b45f'],
    ['pharmacy', 'Аптеки', '#5fc4bd'],
    ['health', 'Клиники и больницы', '#e58679'],
    ['food', 'Кафе и рестораны', '#e8955c'],
    ['sport', 'Спорт', '#9ec45a'],
    ['worship', 'Мечети и храмы', '#c2a98a'],
    ['bus', 'Остановки', '#95a1b5'],
  ];

  const COLORS = {
    night: { text: '#e8ebf2', halo: '#061327', ring: '#6fd0ff' },
    day: { text: '#222831', halo: '#ffffff', ring: '#a8682f' },
  };

  const metersPerDegree = (lat) => [111320 * Math.cos(lat * Math.PI / 180), 110540];

  window.distance = (a, b) => {
    const [kx, ky] = metersPerDegree(a[1]);
    return Math.hypot((a[0] - b[0]) * kx, (a[1] - b[1]) * ky);
  };

  function ring([lng, lat], radius) {
    const [kx, ky] = metersPerDegree(lat);
    return Array.from({ length: 97 }, (_, i) => {
      const angle = i / 96 * 2 * Math.PI;
      return [lng + radius * Math.cos(angle) / kx, lat + radius * Math.sin(angle) / ky];
    });
  }

  const empty = { type: 'FeatureCollection', features: [] };

  window.addNearLayer = function (map, theme) {
    const c = COLORS[theme];
    const color = ['match', ['get', 'category'],
      ...window.CATEGORIES.flatMap(([key, , value]) => [key, value]), '#95a1b5'];

    map.addSource('near', { type: 'geojson', data: empty });
    map.addSource('near-ring', { type: 'geojson', data: empty });
    map.addLayer({ id: 'near-ring', type: 'line', source: 'near-ring',
      paint: { 'line-color': c.ring, 'line-width': 1.5, 'line-opacity': 0.7, 'line-dasharray': [3, 3] } },
    // круг лежит на земле вместе с дорогами: линия поверх домов заставляла карту перерисовывать землю каждый кадр
    map.getLayer('buildings') ? 'buildings' : undefined);
    map.addLayer({ id: 'near-dots', type: 'circle', source: 'near',
      paint: { 'circle-radius': 5, 'circle-color': color, 'circle-stroke-width': 1.5, 'circle-stroke-color': c.halo } });
    map.addLayer({ id: 'near-names', type: 'symbol', source: 'near',
      layout: {
        'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 11.5, 'text-max-width': 9,
        'text-variable-anchor': ['top', 'bottom', 'left', 'right'], 'text-radial-offset': 0.8,
        'symbol-sort-key': ['get', 'meters'],
      },
      paint: { 'text-color': c.text, 'text-halo-color': c.halo, 'text-halo-width': 1.4 } });

    return {
      show(center, items) {
        map.getSource('near-ring').setData({ type: 'Feature', properties: {},
          geometry: { type: 'LineString', coordinates: ring(center, window.NEAR_RADIUS) } });
        map.getSource('near').setData({ type: 'FeatureCollection', features: items.map((p) => ({
          type: 'Feature', properties: { category: p.category, name: p.name, meters: p.meters },
          geometry: { type: 'Point', coordinates: p.coords },
        })) });
      },
      clear() {
        map.getSource('near').setData(empty);
        map.getSource('near-ring').setData(empty);
      },
      theme(name) {
        const next = COLORS[name];
        map.setPaintProperty('near-ring', 'line-color', next.ring);
        map.setPaintProperty('near-dots', 'circle-stroke-color', next.halo);
        map.setPaintProperty('near-names', 'text-color', next.text);
        map.setPaintProperty('near-names', 'text-halo-color', next.halo);
      },
    };
  };
})();
