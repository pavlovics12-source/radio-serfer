'use strict';
// The globe: drawn on a canvas from bundled borders, so it needs no map service, key or payment.
const globe = (() => {
  const cv = document.getElementById('globe'), cx = cv.getContext('2d'), note = document.getElementById('mapnote');
  const land = topojson.feature(GEO.land, GEO.land.objects.land);
  const countries = topojson.feature(GEO.world, GEO.world.objects.countries).features;
  const borders = topojson.mesh(GEO.world, GEO.world.objects.countries);
  const proj = d3.geoOrthographic().clipAngle(90).precision(.5), path = d3.geoPath(proj, cx);
  let W = 0, H = 0, k = 1.7, rot = [-15, -50], pts = [], key = '', moving = false, frame = 0, calm = 0, flight = 0, ask = 0;

  // A country's middle is that of its largest piece, so France is not pulled towards Guiana.
  const middles = {};
  function middle(cc) {
    if (cc in middles) return middles[cc];
    const f = countries.find(c => c.id === cc);
    if (!f) return middles[cc] = null;
    const parts = f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates.map(c => ({ type: 'Polygon', coordinates: c })) : [f.geometry];
    return middles[cc] = d3.geoCentroid(parts.reduce((a, b) => d3.geoArea(b) > d3.geoArea(a) ? b : a));
  }
  const place = s => s && (s.at || middle(s.cc));
  const faces = p => d3.geoDistance(p, [-rot[0], -rot[1]]) < Math.PI / 2 - .02;

  function draw() {
    frame = 0;
    const r = { width: cv.clientWidth, height: cv.clientHeight }, dpr = Math.min(devicePixelRatio || 1, 2);
    if (!r.width) return;
    if (r.width !== W || r.height !== H || cv.width !== Math.round(r.width * dpr)) { W = r.width; H = r.height; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    proj.translate([W / 2, H / 2]).scale(Math.min(W, H) * .46 * k).rotate(rot).clipExtent([[-5, -5], [W + 5, H + 5]]);
    cx.fillStyle = '#0a1a6b'; cx.fillRect(0, 0, W, H);
    cx.beginPath(); path({ type: 'Sphere' }); cx.fillStyle = '#1636c9'; cx.fill();
    cx.beginPath(); path(moving ? land : { type: 'FeatureCollection', features: countries }); cx.fillStyle = '#7f95f5'; cx.fill();
    if (!moving) {
      const home = current && countries.find(c => c.id === current.cc);
      if (home) { cx.beginPath(); path(home); cx.fillStyle = '#b9c6ff'; cx.fill(); }
      cx.beginPath(); path(borders); cx.strokeStyle = '#1636c9'; cx.lineWidth = .8; cx.stroke();
    }
    const size = Math.min(2 + k * .25, 4.5);
    cx.beginPath();
    for (const s of pts) if (faces(s.at)) { const p = proj(s.at); if (p) { cx.moveTo(p[0] + size, p[1]); cx.arc(p[0], p[1], size, 0, 7); } }
    cx.fillStyle = '#fff'; cx.fill(); cx.strokeStyle = '#0e2596'; cx.lineWidth = 1; cx.stroke();
    const here = place(current), p = here && faces(here) && proj(here);
    if (p) {
      cx.beginPath(); cx.arc(p[0], p[1], 9, 0, 7);
      if (current.at) { cx.fillStyle = '#ffd60a'; cx.fill(); cx.lineWidth = 2.5; cx.strokeStyle = '#0c1238'; }
      else { cx.lineWidth = 4; cx.strokeStyle = '#ffd60a'; }
      cx.stroke();
      cx.font = '600 15px "Golos Text",system-ui,sans-serif'; cx.textAlign = 'center'; cx.lineJoin = 'round';
      const name = current.name.length > 32 ? current.name.slice(0, 31) + '…' : current.name;
      cx.lineWidth = 4; cx.strokeStyle = '#0c1238'; cx.strokeText(name, p[0], p[1] - 17); cx.fillStyle = '#fff'; cx.fillText(name, p[0], p[1] - 17);
    }
  }
  const redraw = () => { frame = frame || requestAnimationFrame(draw); };
  function stir() { moving = true; clearTimeout(calm); calm = setTimeout(() => { moving = false; redraw(); }, 160); redraw(); }
  const turn = (dx, dy) => { const f = 57.3 / proj.scale(); rot = [rot[0] + dx * f, Math.max(-85, Math.min(85, rot[1] - dy * f))]; stir(); };
  const zoom = f => { k = Math.max(1, Math.min(24, k * f)); stir(); };

  function tell() {
    note.textContent = current && place(current)
      ? `${current.name}: ${current.at ? T('место отмечено на карте') : T('точного места в каталоге нет, показана страна')}.`
      : pts.length ? T('На карте {0} самых популярных станций с известным местом.', pts.length.toLocaleString(LOCALE)) : T('Загружаю точки…');
  }
  function go() {
    if (tab !== 'map') return;
    tell(); const to = place(current); if (!to) return redraw();
    cancelAnimationFrame(flight);
    const from = rot, spin = d3.geoInterpolate([-from[0], -from[1]], to), t0 = performance.now();
    if (matchMedia('(prefers-reduced-motion:reduce)').matches) { rot = [-to[0], -to[1]]; return redraw(); }
    const fly = now => {
      const t = Math.min(1, (now - t0) / 700), p = spin(t * t * (3 - 2 * t));
      rot = [-p[0], -p[1]]; stir(); if (t < 1) flight = requestAnimationFrame(fly);
    };
    flight = requestAnimationFrame(fly);
  }

  async function refresh() {
    const p = filterParams(), want = JSON.stringify([p, $('country').value]);
    if (want === key) return;
    key = want; const my = ++ask; note.textContent = T('Загружаю точки…');
    try {
      const raw = await api('stations/search', { ...p, has_geo_info: true, limit: 2500 });
      if (my !== ask) return;
      const eu = $('country').value === 'EU';
      pts = raw.filter(s => !eu || EUROPE.includes(s.countrycode)).map(clean).filter(s => s.at && isWeb(s.url));
      tell(); if (!pts.length) note.textContent = T('По этим условиям нет станций с известным местом.');
    } catch { if (my === ask) { key = ''; note.textContent = T('Не удалось загрузить точки. Откройте карту ещё раз.'); } }
    redraw();
  }
  async function pick(x, y) {
    const near = pts.filter(s => faces(s.at)).map(s => { const p = proj(s.at); return [s, Math.hypot(p[0] - x, p[1] - y)]; }).filter(e => e[1] < 15);
    if (near.length) {
      const seen = new Set();
      mapList = near.map(e => e[0]).filter(s => !seen.has(s.url) && seen.add(s.url)).slice(0, 100);
      const first = near.reduce((a, b) => b[1] < a[1] - 3 ? b : a)[0];
      render(); stopSurf(); return tune(first, 0);
    }
    const at = proj.invert([x, y]);
    if (!at || !(d3.geoDistance(at, [-rot[0], -rot[1]]) < Math.PI / 2)) return;
    const c = countries.find(f => d3.geoContains(f, at)); if (!c?.id) return;
    const my = ++ask; note.textContent = T('{0}: загружаю станции…', countryName(c.id));
    try {
      const raw = await api('stations/search', { ...filterParams(), countrycode: c.id, limit: 100 });
      if (my !== ask) return;
      const seen = new Set();
      mapList = raw.map(clean).filter(s => isWeb(s.url) && !seen.has(s.url) && seen.add(s.url)); render();
      note.textContent = mapList.length ? T('{0}: станции страны в списке под картой.', countryName(c.id)) : T('{0}: по этим условиям станций нет.', countryName(c.id));
    } catch { if (my === ask) note.textContent = T('Каталог не отвечает.'); }
  }

  // Pointer position in the canvas's own pixels, also when the page is enlarged.
  const spotOf = e => { const b = cv.getBoundingClientRect(), f = cv.clientWidth / b.width; return [(e.clientX - b.left) * f, (e.clientY - b.top) * f]; };
  const fingers = new Map(); let travel = 0;
  cv.addEventListener('pointerdown', e => { cancelAnimationFrame(flight); cv.setPointerCapture(e.pointerId); if (!fingers.size) travel = 0; fingers.set(e.pointerId, spotOf(e)); });
  cv.addEventListener('pointermove', e => {
    const was = fingers.get(e.pointerId); if (!was) return;
    const now = spotOf(e), other = [...fingers].find(f => f[0] !== e.pointerId)?.[1];
    travel += Math.hypot(now[0] - was[0], now[1] - was[1]);
    if (other) { travel += 99; zoom(Math.hypot(now[0] - other[0], now[1] - other[1]) / (Math.hypot(was[0] - other[0], was[1] - other[1]) || 1)); }
    else if (travel > 5) turn(now[0] - was[0], now[1] - was[1]);
    fingers.set(e.pointerId, now);
  });
  cv.addEventListener('pointerup', e => { if (fingers.delete(e.pointerId) && !fingers.size && travel <= 5) pick(...spotOf(e)); });
  cv.addEventListener('pointercancel', e => fingers.delete(e.pointerId));
  cv.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-e.deltaY * .0015)); }, { passive: false });
  cv.addEventListener('keydown', e => {
    const f = { ArrowLeft: () => turn(40, 0), ArrowRight: () => turn(-40, 0), ArrowUp: () => turn(0, 40), ArrowDown: () => turn(0, -40), '+': () => zoom(1.4), '=': () => zoom(1.4), '-': () => zoom(.7) }[e.key];
    if (f) { e.preventDefault(); e.stopPropagation(); f(); }
  });
  document.getElementById('zin').onclick = () => zoom(1.6);
  document.getElementById('zout').onclick = () => zoom(1 / 1.6);
  new ResizeObserver(redraw).observe(cv);
  return { open() { refresh(); go(); redraw(); }, refresh, go, spot: s => { const p = proj(place(s)); return p; } };
})();
