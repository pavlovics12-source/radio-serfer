'use strict';
// One set of favourites on every device, kept in the owner's own private GitHub repository.
// Each station carries the time of its last change, and a removed one leaves a dated mark, so two devices merge without losses.
const sync = (() => {
  const REPO = 'pavlovics12-source/radio-serfer-data', FILE = 'favorites.json', SITE = 'https://pavlovics12-source.github.io/radio-serfer/';
  const URL_ = `https://api.github.com/repos/${REPO}/contents/${FILE}`;
  let key = store.get('synckey', ''), log = store.get('favlog', {}), busy = false, again = false, timer = 0, state = '';

  // log: id -> { t: last change, a: when added, s: null if removed }
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  function record(before, after) {
    const now = Date.now(), old = new Map(before.map(s => [s.id, s])), ids = new Set(after.map(s => s.id));
    after.forEach((s, i) => { const o = old.get(s.id); if (!o) log[s.id] = { t: now, a: now - i }; else if (!same(o, s)) log[s.id] = { t: now, a: log[s.id]?.a ?? 1e6 - i }; });
    before.forEach(s => { if (!ids.has(s.id)) log[s.id] = { t: now, a: 0, gone: true }; });
    store.set('favlog', log);
  }
  // Favourites saved before syncing existed have no times: keep their order, and let any dated change win over them.
  const mine = () => Object.fromEntries([
    ...Object.entries(log).filter(e => e[1].gone).map(([id, l]) => [id, { t: l.t, a: 0, s: null }]),
    ...favs.map((s, i) => [s.id, { t: log[s.id]?.t ?? 1, a: log[s.id]?.a ?? 1e6 - i, s }])]);
  function merge(x, y) {
    const out = { ...x };
    for (const [id, e] of Object.entries(y)) {
      const o = out[id]; if (!o || e.t > o.t) out[id] = e;
      else if (e.t === o.t && o.s && e.s && !same(o.s, e.s)) out[id] = { ...o, s: { ...e.s, ...o.s, g: [...new Set([...groupsOf(o.s), ...groupsOf(e.s)])].sort() } };
    }
    return out;
  }
  const valid = items => Object.fromEntries(Object.entries(items && typeof items === 'object' ? items : {}).filter(([id, e]) =>
    e && Number.isFinite(e.t) && (e.s === null || (e.s && e.s.id === id && typeof e.s.name === 'string' && isWeb(e.s.url)))));
  function apply(items) {
    const list = Object.values(items).filter(e => e.s).sort((a, b) => b.a - a.a || (a.s.id < b.s.id ? -1 : 1)).map(e => e.s);
    log = Object.fromEntries(Object.entries(items).map(([id, e]) => [id, e.s ? { t: e.t, a: e.a } : { t: e.t, a: 0, gone: true }]));
    store.set('favlog', log);
    if (same(list, favs)) return;
    favs = list; store.set('favs', favs); render();
  }
  const enc = o => { let b = ''; for (const x of new TextEncoder().encode(JSON.stringify(o, null, 1))) b += String.fromCharCode(x); return btoa(b); };
  const dec = t => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(t.replace(/\s/g, '')), c => c.charCodeAt(0))));
  const call = (method, body) => fetch(URL_, { method, cache: 'no-store', signal: AbortSignal.timeout(15000), body: body && JSON.stringify(body), headers: { Authorization: 'Bearer ' + key, Accept: 'application/vnd.github+json' } });

  async function run() {
    if (!key) return show();
    if (busy) { again = true; return; }
    busy = true; clearTimeout(timer);
    try {
      for (let n = 0; ; n++) {
        const r = await call('GET'); let remote = {}, sha;
        if (r.status === 401 || r.status === 403) throw new Error('key');
        if (r.ok) { const f = await r.json(); sha = f.sha; remote = valid(dec(f.content).items); }
        else if (r.status !== 404) throw new Error('net');
        const all = merge(mine(), remote); apply(all);
        const canon = o => JSON.stringify(Object.entries(o).sort((a, b) => a[0] < b[0] ? -1 : 1).map(([id, e]) => [id, e.t, e.s]));
        if (sha && canon(all) === canon(remote)) break;
        const w = await call('PUT', { message: 'Избранное', content: enc({ version: 1, items: all }), sha });
        if (w.ok) break;
        if (w.status === 409 || w.status === 422) { if (n < 4) continue; throw new Error('net'); }   // the other device wrote first
        throw new Error([401, 403, 404].includes(w.status) ? 'key' : 'net');
      }
      state = T('Синхронизировано в ') + new Date().toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' });
    } catch (e) { state = e.message === 'key' ? T('Ключ не подходит или закончился. Создайте новый.') : T('Нет связи с GitHub. Избранное сохранено здесь, повторю позже.'); }
    busy = false; show();
    if (again) { again = false; return run(); }
  }
  const soon = () => { if (key) { clearTimeout(timer); timer = setTimeout(run, 1500); } };

  function show() {
    $('syncoff').hidden = !!key; $('syncon').hidden = !key; $('syncstate').textContent = state; if (!key) $('qr').replaceChildren();
    $('synctitle').textContent = key ? T('Общее избранное: включено') : T('Одно избранное на телефоне и компьютере');
  }
  function connect(k) { key = k; store.set('synckey', key); state = T('Подключаюсь…'); show(); return run(); }
  $('syncform').onsubmit = e => {
    e.preventDefault(); const k = $('synckey').value.trim();
    if (!/^(github_pat_|ghp_)\w{20,}$/.test(k)) { $('syncerr').textContent = T('Это не похоже на ключ: он начинается с github_pat_.'); return; }
    $('syncerr').textContent = ''; $('synckey').value = ''; connect(k);
  };
  $('syncnow').onclick = () => { state = T('Обновляю…'); show(); run(); };
  $('syncstop').onclick = () => { key = ''; store.set('synckey', ''); state = ''; show(); };
  $('syncphone').onclick = () => {
    if ($('qr').firstChild) return $('qr').replaceChildren();
    const q = qrcode(0, 'M'); q.addData(SITE + '#sync=' + key); q.make();
    const n = q.getModuleCount(), NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
    let d = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`;
    svg.setAttribute('viewBox', `0 0 ${n + 8} ${n + 8}`); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', T('QR-код для телефона')); svg.setAttribute('shape-rendering', 'crispEdges'); p.setAttribute('d', d); svg.append(p);
    const t = document.createElement('p'); t.textContent = T('Наведите камеру телефона и откройте ссылку. В коде ваш ключ: не показывайте его другим.');
    $('qr').replaceChildren(svg, t);
  };
  function begin() {
    const m = location.hash.match(/^#sync=((?:github_pat_|ghp_)\w{20,})$/);
    if (m) { history.replaceState(null, '', location.pathname + location.search); document.querySelector('[data-tab=fav]').click(); $('syncbox').open = true; connect(m[1]); }
    else { show(); run(); }
    document.addEventListener('visibilitychange', () => { if (!document.hidden) run(); });
    setInterval(() => { if (!document.hidden && key) run(); }, 60000);
  }
  begin();
  return { record, soon };
})();
