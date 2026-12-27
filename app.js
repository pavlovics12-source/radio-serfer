'use strict';
const $ = id => document.getElementById(id);
const audio = $('audio');
const PAGE = 60;
const HLS_LIB = 'https://cdn.jsdelivr.net/npm/hls.js@1.7.4/dist/hls.light.min.js';
const GENRES = [['', T('Все жанры')], ['retro', T('Ретро')], ['pop', T('Поп')], ['rock', T('Рок')], ['jazz', T('Джаз')], ['classical', T('Классика')], ['electronic', T('Электроника')], ['ambient', T('Эмбиент')], ['lounge', T('Лаундж')], ['news', T('Новости')], ['talk', T('Разговорное')], ['80s', T('80-е')], ['90s', T('90-е')], ['hiphop', T('Хип-хоп')], ['soul', T('Соул')], ['blues', T('Блюз')], ['metal', T('Метал')], ['folk', T('Фолк')], ['reggae', T('Регги')], ['chanson', T('Шансон')]];
// Shown at once on a phone; the rest open with a button.
const TOP_GENRES = ['', 'retro', 'news', 'pop', 'rock', 'jazz', 'classical', 'electronic', '80s'];
const LANGS = [['', T('Все языки')], ['russian', T('Русский')], ['english', T('Английский')], ['german', T('Немецкий')], ['french', T('Французский')], ['spanish', T('Испанский')], ['italian', T('Итальянский')], ['portuguese', T('Португальский')], ['ukrainian', T('Украинский')], ['polish', T('Польский')], ['latvian', T('Латышский')], ['lithuanian', T('Литовский')], ['estonian', T('Эстонский')], ['hebrew', T('Иврит')], ['turkish', T('Турецкий')], ['japanese', T('Японский')]];
// 'EU' stands for all of Europe including Russia; it leads the country list, then the priority countries.
const EUROPE = 'LV RU DE GB IT CH AT AL AD BY BE BA BG HR CY CZ DK EE FO FI FR GI GR GG HU IS IE IM JE XK LI LT LU MT MD MC ME NL MK NO PL PT RO SM RS SK SI ES SE TR UA VA'.split(' ');
const QUICK = [['EU', T('Вся Европа')], ['', T('Весь мир')], ['LV', T('Латвия')], ['RU', T('Россия')], ['DE', T('Германия')], ['GB', T('Великобритания')], ['IT', T('Италия')], ['CH', T('Швейцария')], ['AT', T('Австрия')]];

// The number lives in one place: data-version in index.html.
const VERSION = +document.documentElement.dataset.version;
// The activity log and the voice test are for finding faults: they show only on a page opened with ?log.
if (new URLSearchParams(location.search).has('log')) document.documentElement.dataset.log = '';
$('ver').textContent = T('версия ') + VERSION;

/* ---------- phones set to "desktop site" ---------- */
// That browser setting ignores the page's phone layout and shrinks a 980 px page onto the screen.
// Enlarge the page back and switch the phone styles on by hand.
const phoneRules = [...document.styleSheets].flatMap(sh => { try { return [...sh.cssRules]; } catch { return []; } })
  .filter(q => q.media && /max-width/.test(q.media.mediaText)).map(q => ({ q, text: q.media.mediaText, max: parseInt(q.media.mediaText.match(/max-width:\s*(\d+)/)[1]) }));
function fitPhone() {
  const vv = window.visualViewport, real = Math.min(screen.width, vv ? vv.width * vv.scale : Infinity), layout = document.documentElement.clientWidth;
  if (vv && vv.scale > 1.01) return;            // pinched in by hand
  const z = matchMedia('(pointer: coarse)').matches && real >= 280 && layout / real > 1.3 ? layout / real : 1;
  document.body.style.zoom = z === 1 ? '' : z;
  document.documentElement.style.setProperty('--z', z);
  for (const { q, text, max } of phoneRules) q.media.mediaText = z === 1 ? text : real <= max ? 'all' : 'not all';
}
fitPhone(); addEventListener('resize', fitPhone);

/* ---------- storage ---------- */
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('radio.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('radio.' + k, JSON.stringify(v)); } catch {} }
};
let favs = store.get('favs', []), hist = store.get('hist', []);
function saveFavs(next) { const before = favs; favs = next; store.set('favs', favs); sync.record(before, favs); sync.soon(); }
const isFav = s => favs.some(f => f.id === s.id);
// Favourites carry their group names in `g`; a station may be in several groups, and a group exists while it has stations.
const NOGROUP = '\u0000';
let group = store.get('group', '');
const groupsOf = s => Array.isArray(s.g) ? s.g : [];
const groupNames = () => [...new Set(favs.flatMap(groupsOf))].sort((a, b) => a.localeCompare(b, LOCALE));
const favView = () => !group ? favs : favs.filter(s => group === NOGROUP ? !groupsOf(s).length : groupsOf(s).includes(group));

/* ---------- station catalogue (Radio Browser) ---------- */
// A page served over https may not play plain http streams, so ask only for playable ones.
const secure = location.protocol === 'https:';
let servers = ['https://de1.api.radio-browser.info', 'https://fi1.api.radio-browser.info', 'https://all.api.radio-browser.info'];

async function api(path, params = {}) {
  const qs = new URLSearchParams(params).toString();
  let err;
  for (const base of [...servers]) {
    try {
      const r = await fetch(`${base}/json/${path}${qs ? '?' + qs : ''}`, { signal: AbortSignal.timeout(9000) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const data = await r.json();
      servers = [base, ...servers.filter(s => s !== base)];
      return data;
    } catch (e) { err = e; }
  }
  throw err;
}
let regions; try { regions = new Intl.DisplayNames([LANG], { type: 'region' }); } catch {}
const countryName = c => { try { return (c && regions?.of(c)) || c || ''; } catch { return c; } };
const isWeb = u => /^https?:\/\//i.test(u || '');
const clean = s => ({
  id: s.stationuuid, name: (s.name || '').trim() || T('Без названия'), url: s.url_resolved || s.url, hls: !!s.hls,
  cc: s.countrycode || '', tags: (s.tags || '').split(',').map(t => t.trim()).filter(Boolean).slice(0, 3).join(', '),
  codec: s.codec === 'UNKNOWN' ? '' : s.codec || '', bitrate: s.bitrate || 0,
  ...(Number.isFinite(s.geo_lat) && Number.isFinite(s.geo_long) ? { at: [s.geo_long, s.geo_lat] } : {})
});
const describe = s => [countryName(s.cc), s.tags, s.codec && (s.codec + (s.bitrate ? ' ' + s.bitrate + T(' кбит/с') : ''))].filter(Boolean).join(' · ');

const about = s => [flag(s.cc), describe(s)];
const option = (t, v) => { const o = new Option(t, v); o.prepend(flag(v)); return o; };

/* ---------- lists ---------- */
let tab = 'all', genre = '', all = [], offset = 0, loading = 0;
let mapList = [];
const listOf = t => t === 'map' ? mapList : t === 'fav' ? favView() : t === 'hist' ? hist : all;
const queue = () => listOf(tab);

function filterParams() {
  const p = { hidebroken: true, order: $('order').value, reverse: $('order').value !== 'random' };
  if (secure) p.is_https = true;
  if ($('q').value.trim()) p.name = $('q').value.trim();
  if ($('country').value && $('country').value !== 'EU') p.countrycode = $('country').value;
  if ($('lang').value) p.language = $('lang').value;
  if (genre) p.tag = genre;
  return p;
}
async function load(more = false) {
  if (!more && tab === 'map') globe.refresh();
  const my = ++loading;
  if (!more) { offset = 0; $('list').setAttribute('aria-busy', 'true'); }
  $('more').disabled = true;
  const p = filterParams(), europe = $('country').value === 'EU';
  // The catalogue filters by one country only, so Europe is picked out of larger worldwide pages.
  const size = europe ? 400 : PAGE; p.limit = size;
  if ($('lang').value) p.language = $('lang').value;
  if (genre) p.tag = genre;
  try {
    let raw = [], last = 0, at = offset;
    for (let i = 0; i < (europe ? 5 : 1); i++) {
      const part = await api('stations/search', { ...p, offset: at });
      if (my !== loading) return;
      at += size; last = part.length;
      raw = raw.concat(europe ? part.filter(s => EUROPE.includes(s.countrycode)) : part);
      if (last < size || raw.length >= PAGE) break;
    }
    const seen = new Set(more ? all.map(s => s.url) : []);
    const fresh = raw.map(clean).filter(s => isWeb(s.url) && !seen.has(s.url) && seen.add(s.url));
    all = more ? all.concat(fresh) : fresh;
    offset = at;
    $('more').dataset.has = last === size ? '1' : '';
    failed = false;
  } catch {
    if (my !== loading) return;
    failed = true;
    if (!more) { all = []; $('more').dataset.has = ''; }
    say(T('Каталог не отвечает'));
  }
  $('more').disabled = false;
  $('list').removeAttribute('aria-busy');
  if (tab === 'all') render();
  if (!current && !failed) say(all.length ? T('Готово к прослушиванию') : T('Ничего не найдено'));
}
let failed = false;

const heart = '<svg viewBox="0 0 24 24"><path d="M12 20.5 4.2 12.8a5 5 0 0 1 7.1-7.1l.7.7.7-.7a5 5 0 0 1 7.1 7.1z"/></svg>';
function render() {
  if (tab === 'fav') drawGroups();
  const q = queue();
  $('list').replaceChildren(...q.map((s, i) => {
    const li = document.createElement('li'); li.dataset.id = s.id;
    const b = document.createElement('button'); b.className = 'st';
    const n = document.createElement('b'); n.textContent = s.name;
    const d = document.createElement('small'); d.append(...about(s));
    b.append(n, d); b.onclick = () => { stopSurf(); tune(queue()[i], 0); };
    const h = document.createElement('button'); h.className = 'h'; h.innerHTML = heart;
    h.setAttribute('aria-label', T('Избранное: ') + s.name); h.setAttribute('aria-pressed', isFav(s));
    h.onclick = () => toggleFav(s);
    if (tab === 'fav') {
      d.replaceChildren(flag(s.cc), [groupsOf(s).join(', '), describe(s)].filter(Boolean).join(' · '));
      const g = document.createElement('button'); g.className = 'g'; g.textContent = T('Группы');
      g.setAttribute('aria-label', T('Группы станции ') + s.name); g.onclick = () => editGroups(s.id);
      li.classList.add('grouped'); li.append(b, g, h);
    } else li.append(b, h);
    return li;
  }));
  $('dial').replaceChildren(...q.map((s, i) => {
    const b = document.createElement('button'); b.tabIndex = -1;
    const t = document.createElement('span'); t.textContent = s.name; b.append(t);
    b.onclick = () => { if (!dragged) { stopSurf(); tune(queue()[i], 0); } };
    return b;
  }));
  $('more').hidden = tab !== 'all' || !$('more').dataset.has;
  const e = $('empty'); e.hidden = q.length > 0;
  e.textContent = tab === 'fav' ? T('Здесь появятся станции, которые вы отметите сердечком.') : tab === 'hist' ? T('Здесь появятся станции, которые вы слушали.') : tab === 'map' ? T('Нажмите на точку, чтобы услышать станции этого места, или на страну, чтобы увидеть её список.') : failed ? T('Не удалось получить список станций. Проверьте интернет и обновите страницу.') : T('По этим условиям станций нет. Уберите один из фильтров.');
  $('favn').textContent = favs.length || '';
  mark(false);
}
function mark(smooth = true) {
  const i = current ? queue().findIndex(s => s.id === current.id) : -1;
  document.querySelectorAll('#list li').forEach((li, k) => li.classList.toggle('on', k === i));
  [...$('dial').children].forEach((b, k) => b.classList.toggle('on', k === i));
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const x = Math.max(i, 0) * 132;
  if (Math.abs($('dial').scrollLeft - x) > 2) { userDial = false; $('dial').scrollTo({ left: x, behavior: smooth && !calm ? 'smooth' : 'instant' }); }
  $('fav').setAttribute('aria-pressed', !!current && isFav(current));
}
function toggleFav(s) {
  if (!s) return;
  saveFavs(isFav(s) ? favs.filter(f => f.id !== s.id) : [s, ...favs]);
  if (tab === 'fav') return render();
  $('favn').textContent = favs.length || '';
  document.querySelectorAll('#list li').forEach(li => { if (li.dataset.id === s.id) li.lastChild.setAttribute('aria-pressed', isFav(s)); });
  $('fav').setAttribute('aria-pressed', !!current && isFav(current));
}

function drawGroups() {
  const names = groupNames();
  if (group && !favView().length) { group = ''; store.set('group', ''); }
  const chips = names.length ? [['', T('Все')], ...names.map(n => [n, n]), ...(favs.some(s => !groupsOf(s).length) ? [[NOGROUP, T('Без группы')]] : [])] : [];
  $('groups').replaceChildren(...chips.map(([v, t]) => {
    const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-pressed', v === group);
    const n = !v ? favs.length : favs.filter(s => v === NOGROUP ? !groupsOf(s).length : groupsOf(s).includes(v)).length;
    b.textContent = `${t} ${n}`;
    b.onclick = () => { group = v; store.set('group', v); render(); $('groups').querySelector('[aria-pressed=true]')?.focus(); };
    return b;
  }));
  $('rename').hidden = !group || group === NOGROUP;
  if ($('rename').hidden || $('newname').dataset.for !== group) { $('rename').open = false; $('newname').value = group === NOGROUP ? '' : group; $('newname').dataset.for = group; }
}
let editing = null;
function editGroups(id) {
  editing = id; const s = favs.find(f => f.id === id); if (!s) return;
  $('gtitle').textContent = s.name;
  const suggest = (s.tags || '').split(', ').filter(Boolean).map(t => t[0].toUpperCase() + t.slice(1));
  const names = [...new Set([...groupNames(), ...suggest.filter(t => !groupNames().some(n => n.toLowerCase() === t.toLowerCase()))])];
  $('gchecks').replaceChildren(...names.map(n => {
    const l = document.createElement('label'), c = document.createElement('input'); c.type = 'checkbox'; c.value = n; c.checked = groupsOf(s).includes(n);
    l.append(c, n); return l;
  }));
  $('gnew').value = '';
  if (!$('gdialog').open) $('gdialog').showModal();
}
function saveGroups(change) { saveFavs(favs.map(change)); render(); }
$('gform').onsubmit = () => {
  const g = [...$('gchecks').querySelectorAll(':checked')].map(c => c.value), extra = $('gnew').value.trim();
  if (extra && !g.includes(extra)) g.push(extra);
  saveGroups(s => s.id === editing ? { ...s, g } : s);
};
$('gcancel').onclick = () => $('gdialog').close();
$('renameform').onsubmit = e => {
  e.preventDefault(); const to = $('newname').value.trim(), from = group; if (!to) return;
  group = to; store.set('group', to);
  saveGroups(s => ({ ...s, g: [...new Set(groupsOf(s).map(n => n === from ? to : n))] }));
};
$('ungroup').onclick = () => { const from = group; group = ''; store.set('group', ''); saveGroups(s => ({ ...s, g: groupsOf(s).filter(n => n !== from) })); };

/* ---------- player ---------- */
let current = null, wanted = false, heard = false, dir = 0, fails = 0, retries = 0, token = 0, hls = null, watchdog = 0;
const say = t => { $('status').textContent = t; };

// Stand-in for a station that has no sound to pause (it never started, or dropped the line during a pause): a silent clip
// keeps the media controls alive, and the 'pause' command below then works as a toggle.
const HOLD = 3 * 60 * 60000;
const clip = (sec, wave) => {
  const rate = 8000, n = rate * sec, v = new DataView(new ArrayBuffer(44 + n * 2));
  const w = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  if (wave) for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, wave(i / rate), true);
  return URL.createObjectURL(new Blob([v.buffer], { type: 'audio/wav' }));
};
const silence = clip(10);
let holding = false, holdTimer = 0, cutOff = false;
const detach = () => { clearTimeout(watchdog); clearTimeout(holdTimer); holding = false; plain = false; audio.loop = false; if (hls) { hls.destroy(); hls = null; } };
// The station itself is paused, as YouTube does. Confirmed with ACCENTUM Plus on Windows: they resume both by a tap and
// when put back on. Swapping in the silent clip here breaks the second one.
let plain = false;
function hold() {
  if (heard && audio.getAttribute('src') && !audio.error) {
    clearTimeout(watchdog); hls?.stopLoad(); plain = true; audio.pause(); return;
  }
  detach(); holding = true; audio.loop = true; audio.src = silence;
  const rest = () => { if (holding) audio.pause(); };
  audio.play().then(() => { if (holding) { clearTimeout(holdTimer); holdTimer = setTimeout(rest, HOLD); } }).catch(() => {});
}
function release() { detach(); audio.pause(); audio.removeAttribute('src'); audio.load(); }
function hlsLib() {
  return window.Hls ? Promise.resolve() : new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = HLS_LIB; s.onload = ok; s.onerror = no; document.head.append(s);
  });
}
// step: 0 = picked by hand, 1 / -1 = surfing in that direction (dead stations are skipped)
function tune(s, step = 0) {
  if (!s) return;
  if (!step) source = queue;
  if (source !== headphoneList) origin = [...source()];
  dir = step; if (!step) fails = 0;
  switched = true; tunedAt = Date.now(); hushVoice(); clearTimeout(surfTimer);   // the next station gets its own full time on air
  if (secure && !/^https:/i.test(s.url) && step) { fails++; if (fails < source().length) { current = s; return hop(step, source); } }
  retries = 0; current = s;
  $('name').textContent = s.name; $('meta').replaceChildren(...about(s));
  document.title = s.name + T(' – Радиосёрфер');
  store.set('last', s);
  mark(); session(); start();
  $('where').hidden = !s.at && !s.cc; globe.go();
}
// While a station connects, the page has no sound of its own, and Chrome takes it off the system's media controls: Windows
// then has nothing to hand the headphones' command to, or hands it to another tab. YouTube has no such gap. So on a computer
// a silent clip plays from the old sound to the new one.
const bridge = new Audio(); bridge.loop = true;
let crossing = false;
const canBridge = () => { if (ANDROID || !canLower || navigator.maxTouchPoints > 0 && !/Windows/.test(navigator.userAgent)) return false; if (!bridge.src) bridge.src = silence; return true; };
async function start() {
  const my = ++token, s = current;
  wanted = true; heard = false; cutOff = false; icon(); say(T('Настраиваюсь…')); songs.stop(); showSong('');
  if (tv.on) {                                  // the TV plays, this device is silent
    crossing = false; release(); bridge.pause();
    watchdog = setTimeout(() => my === token && fail(), 20000); return tv.play(s, my);
  }
  if (canBridge() && audio.getAttribute('src')) {
    clearTimeout(watchdog); crossing = true; audio.pause();
    await Promise.race([bridge.play().catch(() => {}), new Promise(ok => setTimeout(ok, 400))]);
    if (my !== token) return;
  }
  crossing = false; detach();
  watchdog = setTimeout(() => my === token && fail(), 12000);
  try {
    const isHls = s.hls || /\.m3u8(\?|$)/i.test(s.url);
    if (isHls && !audio.canPlayType('application/vnd.apple.mpegurl')) {
      await hlsLib(); if (my !== token) return;
      if (!Hls.isSupported()) throw new Error('hls');
      hls = new Hls(); hls.on(Hls.Events.ERROR, (_, d) => { if (d.fatal && my === token) fail(); });
      hls.loadSource(s.url); hls.attachMedia(audio);
    } else audio.src = s.url;
    await audio.play();
  } catch (e) {
    if (my !== token || e.name === 'AbortError') return;
    if (e.name === 'NotAllowedError') { note(T('браузер не дал включить звук')); stop(true); say(T('Нажмите «Слушать»')); } else fail();
  }
}
function fail() {
  token++; if (!wanted) return;
  detach();
  if (surfing && surfList().length > 1) {       // surfing never waits for a silent or dropped station: on to the next one
    if (++fails < Math.min(surfList().length, 40)) { say(T('Станция молчит, ищу дальше…')); return hop(1, surfList); }
  } else if (heard || retries) {                       // a station that was playing dropped out: reconnect
    if (retries++ < 3) { say(T('Связь прервалась, подключаюсь снова…')); const my = token; setTimeout(() => my === token && wanted && start(), 1500 * retries); return; }
  } else if (dir && ++fails < 8 && source().length > 1) { say(T('Станция молчит, ищу дальше…')); return hop(dir, source); }
  stopSurf(); stop(); say(secure && !/^https:/i.test(current.url) ? T('Эта станция играет только в файле для компьютера') : T('Станция не отвечает'));
}
function stop(full = false) { songs.stop(); wanted = false; cutOff = false; crossing = false; token++; if (tv.on) { clearTimeout(watchdog); tv.stop(); } else full ? release() : hold(); bridge.pause(); icon(); if (current) say(T('Пауза')); }
const resume = () => { if (wanted) return; if (!current) return toggle(); dir = 0; retries = 0; start(); };
const pause = () => { if (wanted) { hush(); stopSurf(); stop(); } };
function toggle() {
  if (wanted) pause();
  else if (current) resume();
  else tune(queue()[0], 1);
}
// Headphone buttons can walk the favourites whatever list is on screen.
let source = queue;
// By default they walk the list the station was opened from.
let origin = [];
const headphoneList = () => $('buds').value === 'fav' && favs.length ? (favView().length ? favView() : favs) : origin.length ? origin : queue();
function hop(step, from = queue) {
  source = from; const q = from(); if (!q.length) return;
  const i = current ? q.findIndex(s => s.id === current.id) : -1;
  tune(q[i < 0 ? 0 : (i + step + q.length) % q.length], step);
  if ((from === queue && tab === 'all' || from === surfList && surfTab === 'all') && i > q.length - 6 && $('more').dataset.has && !$('more').disabled) load(true);
}
function icon() {
  $('playicon').setAttribute('d', wanted ? 'M6 6h12v12H6z' : 'M7 4v16l13-8z');
  $('play').setAttribute('aria-label', wanted ? T('Остановить') : T('Слушать'));
  if ('mediaSession' in navigator) navigator.mediaSession.playbackState = wanted ? 'playing' : 'paused';
}
audio.addEventListener('playing', () => {
  if (cutOff && !wanted) { const again = surfCut; surfCut = false; resume(); if (again) surfOn(); return; }   // the phone gave the sound back after a call
  if (!wanted || holding || crossing || tv.on) return;
  onAir();
});
const onAirText = () => tv.on ? T('На телевизоре: ') + tv.name : surfing ? T('Сёрфинг: в эфире') : T('В эфире');
function onAir() {
  bridge.pause(); clearTimeout(watchdog); const first = !heard; heard = true; fails = 0; retries = 0;
  say(onAirText());
  if (!first) return;
  songs.watch(current, showSong);
  api('url/' + current.id).catch(() => {});     // counts the listen for the community ranking
  hist = [current, ...hist.filter(h => h.id !== current.id)].slice(0, 50); store.set('hist', hist);
  if (surfing) armSurf();
  // Going on after a pause or a dropped line is not a switch, and the alarm does not talk.
  const fresh = switched; switched = false; if (surfing || fresh && !rang && $('tell').value === '2') announce(current);
}
audio.addEventListener('waiting', () => {
  if (!wanted || !heard) return;
  say(T('Буферизация…')); clearTimeout(watchdog);
  const my = token; watchdog = setTimeout(() => my === token && fail(), 15000);
});
audio.addEventListener('error', () => {
  if (crossing) return;
  // The station closed the connection during a pause; the clip keeps the media controls alive.
  if (plain && !wanted) { heard = false; note(T('станция закрыла связь на паузе')); return hold(); }
  if (wanted && audio.getAttribute('src') && !hls) fail(); });
audio.addEventListener('ended', () => { if (wanted) fail(); });
// A pause that did not come from us: a phone call, another player, headphones disconnected.
// Leave the element alone so the phone can hand the sound back; the play button starts the live stream afresh.
audio.addEventListener('pause', () => {
  if (!wanted || !heard || audio.ended || !audio.getAttribute('src')) return;
  // On phones the voice itself may pause the radio, also a moment after it has finished: go on after it.
  if (talking) { if (!cutByTalk) note(T('голос остановил радио')); cutByTalk = true; return; }
  if (Date.now() - talkedAt < 1500) { setTimeout(goOn, 300); return; }
  surfCut = surfing;
  stopSurf(); clearTimeout(watchdog); wanted = false; cutOff = true; icon(); say(T('Пауза')); note(T('браузер сам остановил звук'));
});

/* ---------- auto surfing ---------- */
let switched = false;                           // a station was just chosen and has not been named yet
let surfCut = false, tunedAt = 0;               // surfCut: a call or another sound broke the surfing off
let surfing = false, surfTimer = 0, surfTab = 'all', surfRoute = [];
// Surfing keeps to the list it was started from, so looking at the map or another tab does not end it.
// History is walked as it was at the start: every station heard moves to its top.
function surfList() {
  if (surfTab !== 'hist' && listOf(surfTab).length) surfRoute = [...listOf(surfTab)];
  return surfRoute;
}
function armSurf(extra = 0) { clearTimeout(surfTimer); surfTimer = setTimeout(() => surfing && hop(1, surfList), $('step').value * 1000 + extra); }

// While surfing and, if chosen, after every switch by hand, the device's own voice says the station and its country over the lowered radio. Free, no service of ours involved.
const voice = window.speechSynthesis;
let talking = 0, talkTimer = 0, talkId = 0, cutByTalk = false;
const SCRIPTS = [[/\p{Script=Cyrillic}/u, 'ru'], [/\p{Script=Hebrew}/u, 'he'], [/\p{Script=Arabic}/u, 'ar'], [/\p{Script=Greek}/u, 'el'], [/[\p{Script=Hiragana}\p{Script=Katakana}]/u, 'ja'], [/\p{Script=Han}/u, 'zh'], [/\p{Script=Hangul}/u, 'ko']];
// "- # TOP 100 CHARTS --- DJ MIXES || ..." is read as "TOP 100 CHARTS DJ MIXES".
function spoken(name) {
  const words = s => s.replace(/https?:\S+/gi, ' ').replace(/[^\p{L}\p{N}\p{M}'’&.,+]+/gu, ' ').replace(/^[\s.,'+&]+|\s+$/g, '');
  const text = name.split('|').map(words).find(Boolean) || '';
  return text.length > 50 ? text.slice(0, 51).replace(/\s+\S*$/, '').slice(0, 50) : text;
}
// iPhones and iPads do not let a page change the volume, so there the radio falls silent while the voice speaks.
const canLower = (() => { const a = new Audio(); a.volume = .5; return a.volume === .5; })();
let talkedAt = 0;
// The radio goes on after the voice, whoever paused it meanwhile; if the browser will not continue the stream, it is opened again.
function goOn() {
  if (!wanted || !heard || talking || !audio.paused || !audio.getAttribute('src')) return;
  note(T('радио стояло после голоса, продолжаю'));
  const my = token; audio.play().catch(e => { if (my === token && wanted && e.name !== 'AbortError') start(); });
}
function lower() { if (canLower) audio.volume = $('vol').value / 400; else audio.muted = true; }
function hushVoice() {
  clearTimeout(talkTimer); if (!talking) return;
  talking = 0; talkId++; voice?.cancel(); teller.pause(); if (!rang) audio.volume = $('vol').value / 100;
  audio.muted = false;
  cutByTalk = false; talkedAt = Date.now(); goOn(); setTimeout(goOn, 1200);
}
// Browsers do not tell a voice's sex or quality, only its name. Natural female voices come first, then those kept on the device:
// a phone may list voices that are not installed.
const NATURAL = /natural|neural|enhanced|premium|улучш|высок/i;
const FEMALE = /female|женск|milena|милена|katya|катя|irina|ирина|svetlana|светлана|dariya|google русский|samantha|\bava\b|allison|susan|\bzoe\b|serena|\bkate\b|martha|karen|moira|tessa|zira|hazel|libby|sonia|jenny|aria|google us english/i;
const MALE = /\bmale|мужск|yuri|юрий|pavel|павел|dmitry|дмитрий|daniel|arthur|aaron|gordon|rishi|\bfred\b|\balex\b|david|\bmark\b|george|\bguy\b|ryan|\btom\b|oliver|\bevan\b|nathan/i;
const TOY = /albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|junior|ralph|kathy|eddy|flo\b|grandma|grandpa|reed|rocko|sandy|shelley/i;
const rate = v => NATURAL.test(v.name + v.voiceURI) * 8 + FEMALE.test(v.name) * 4 - MALE.test(v.name) * 6 - TOY.test(v.name) * 20 + v.localService * 2 + v.default * 1;
const voicesFor = l => voice.getVoices().filter(v => v.lang.toLowerCase().startsWith(l)).sort((a, b) => rate(b) - rate(a));
const voiceFor = l => { const all = voicesFor(l); return l === LANG && all.find(v => v.voiceURI === store.get('voice.' + LANG, '')) || all[0]; };
function listVoices() {
  const all = voicesFor(LANG), kept = store.get('voice.' + LANG, '');
  $('voicepick').hidden = all.length < 2;
  $('voicepick').replaceChildren(...all.map(v => new Option(v.name.replace(/^Microsoft | - .*$|Online /g, ''), v.voiceURI)));
  if (all.length) $('voicepick').value = all.some(v => v.voiceURI === kept) ? kept : all[0].voiceURI;
}
if (voice) { listVoices(); voice.addEventListener?.('voiceschanged', listVoices); }
$('voicepick').onchange = () => { store.set('voice.' + LANG, $('voicepick').value); $('telltest').click(); };
let phrases = [];                               // kept here, or Chrome may drop a phrase half-way
// Says [text, language] pairs. If nothing starts, tries once more with whatever voice the device has by default.
function talk(lines, report = () => {}, delay = 0, plainTry = false) {
  const busy = talking || voice.speaking || voice.pending; hushVoice(); if (busy) voice.cancel();
  const my = ++talkId; let started = false; talking = lines.length; lower();
  const failed = why => {
    if (my !== talkId) return;
    note(T('голос: ') + why); hushVoice(); if (!plainTry) talk(lines, report, 300, true); else report(false, why);
  };
  const done = () => { if (my === talkId && --talking <= 0) { talking = 1; hushVoice(); report(true); } };
  phrases = lines.map(([t, l]) => {
    const u = new SpeechSynthesisUtterance(t), v = !plainTry && voiceFor(l);
    if (!plainTry) u.lang = v ? v.lang.replace('_', '-') : { en: 'en-GB', ru: 'ru-RU' }[l] || l;
    if (v) u.voice = v;
    u.onstart = () => { if (my === talkId && !started) { started = true; clearTimeout(talkTimer); talkTimer = setTimeout(() => { hushVoice(); report(true); }, 12000); } };   // some browsers never report the end
    u.rate = .95;
    u.onend = () => { started = true; done(); };
    u.onerror = e => started ? done() : failed(e.error || 'error');
    return u;
  });
  const go = () => { if (my === talkId) { voice.resume(); phrases.forEach(u => voice.speak(u)); } };
  const wait = Math.max(delay, busy ? 150 : 0);
  if (wait) setTimeout(go, wait); else go();    // Chrome loses a phrase given right after cancel()
  const begun = () => {                         // some phones speak without reporting the start
    if (my !== talkId || started) return;
    if (!voice.speaking || voice.pending && !plainTry && Date.now() - asked < 5500 + wait) { if (voice.pending && Date.now() - asked < 5500 + wait) talkTimer = setTimeout(begun, 1000); else failed('no start'); return; }
    started = true; talkTimer = setTimeout(() => { hushVoice(); report(true); }, 9000);
  };
  const asked = Date.now(); talkTimer = setTimeout(begun, 3500 + wait);
}
// A locked iPhone does not speak, and silencing the radio there would let it put the whole page to sleep.
const tellOn = () => (voice || recorded()) && !(document.hidden && !canLower) && $('tell').value !== '0' && !(sleepAt && sleepAt - Date.now() < 30000);
// Chrome on Android never lets a page speak while the screen is off, but it does play sound files. So for that case the
// station and country names are recorded in advance (voice/, made by tools/voice-record.py) and played over the lowered radio.
// "Desktop site" mode hides the word Android, the platform name still tells a phone from a computer.
const ANDROID = /Android/i.test(navigator.userAgent) || /^Linux (arm|aarch)/i.test(navigator.platform) && navigator.maxTouchPoints > 0;
const teller = new Audio(); teller.preload = 'auto';
const recorded = () => ANDROID && secure && document.hidden;
async function clipsFor(s) {
  const name = spoken(s.name), l = SCRIPTS.find(([r]) => r.test(name))?.[1] || 'en', list = [];
  if (name) {
    const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(l + '|' + name.toLowerCase()));
    const k = [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('');
    list.push(`voice/${k.slice(0, 2)}/${k.slice(2, 12)}.mp3`);
  }
  if (/^[A-Z]{2}$/.test(s.cc)) list.push(`voice/c-${LANG}-${s.cc}.mp3`);
  return list;
}
// A name without a recording is skipped, the country is still said.
async function playClips(s, report, delay) {
  hushVoice(); const my = ++talkId, list = await clipsFor(s);
  await new Promise(ok => setTimeout(ok, delay));
  if (my !== talkId || !wanted || current !== s) return;
  talking = 1; lower();
  for (const src of list) {
    await new Promise(ok => {
      let last = setTimeout(ok, 7000);
      const end = why => { clearTimeout(last); if (why && my === talkId) note(T('голос: ') + why); ok(); };
      teller.onended = () => end(); teller.onerror = () => end(T('нет записи')); teller.onpause = () => { if (my !== talkId) end(); };
      teller.volume = 1; teller.src = src; teller.play().catch(e => { if (e.name !== 'AbortError' && e.name !== 'NotSupportedError') end(e.name); });
    });
    if (my !== talkId) return;
  }
  hushVoice(); report(true);
}
function linesFor(s) {
  const name = spoken(s.name), script = SCRIPTS.find(([r]) => r.test(name))?.[1] || 'en';
  // Without a voice for the name's alphabet only the country is said.
  return [[name, !voice.getVoices().length || voiceFor(script) ? script : script === 'en' ? LANG : ''], [countryName(s.cc), LANG]].filter(([t, l]) => t && l);
}
// A station that has just come on swallows the first word, so the voice waits a little; the time on air is counted from its end.
function announce(s, delay = 800) {
  if (!tellOn()) return;
  const after = () => { if (surfing && current === s) armSurf(); };
  if (surfing) armSurf(22000);
  if (recorded()) return playClips(s, after, delay);
  const lines = linesFor(s); if (lines.length) talk(lines, after, delay);
}
const tellNote = t => { $('tellnote').textContent = t || ''; $('tellnote').hidden = !t; };
$('tell').onchange = () => { store.set('tell2', $('tell').value); if ($('tell').value === '0') hushVoice(); };
$('telltest').onclick = () => {
  if (!voice) return tellNote(T('Этот браузер не умеет говорить. Откройте сайт в Chrome или Safari, не внутри другого приложения.'));
  const full = 'log' in document.documentElement.dataset; tellNote(full ? T('Проверяю голос…') : '');
  talk([[T('Голос работает'), LANG]], (ok, why) => tellNote(ok ? full && T('Браузер произнёс «Голос работает». Если вы не услышали, прибавьте громкость и выключите беззвучный режим.')
    : T('Голос не запустился ({0}, голосов: {1}). Проверьте, что в настройках устройства включён синтез речи и загружен голос.', why, voice.getVoices().length)));
};

function stopSurf() {
  clearTimeout(surfTimer); hushVoice(); if (!surfing) return;
  surfing = false; letSleep(); $('surf').setAttribute('aria-pressed', false); $('surf').textContent = T('Сёрфинг');
  if (wanted && heard) say(T('В эфире'));
}
function surfOn() {
  fails = 0; surfing = true; tunedAt = Date.now(); keepAwake(); $('surf').setAttribute('aria-pressed', true); $('surf').textContent = T('Остаться');
}
// Whatever holds a station up, surfing does not stay on it for good.
function guardSurf() {
  if (!surfing || surfList().length < 2 || Date.now() - tunedAt < $('step').value * 1000 + 45000) return;
  note(T('сёрфинг застрял, иду дальше')); hop(1, surfList);
}
setInterval(guardSurf, 5000);
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (!canLower) hushVoice(); } else { goOn(); guardSurf(); } });
$('surf').onclick = () => {
  if (surfing) return stopSurf();
  surfTab = queue().length ? tab : 'all'; surfRoute = [...listOf(surfTab)];
  if (!surfRoute.length) return;
  surfOn();
  if (wanted && heard) { say(T('Сёрфинг: в эфире')); armSurf(); announce(current, 0); }
  else { hop(1, surfList); if (tellOn()) talk([[T('Сёрфинг'), LANG]]); }   // iPhones allow the voice only once it has spoken on a tap
};
$('step').onchange = () => { store.set('step', $('step').value); if (surfing && heard) armSurf(); };

/* ---------- dial ---------- */
let userDial = false, dragged = false, drag = null, settle = 0;
const dial = $('dial');
for (const ev of ['touchstart', 'wheel']) dial.addEventListener(ev, () => { userDial = true; }, { passive: true });
dial.addEventListener('scroll', () => {
  clearTimeout(settle);
  settle = setTimeout(() => {
    if (!userDial || drag) return;
    userDial = false;
    const s = queue()[Math.round(dial.scrollLeft / 132)];
    if (s && s.id !== current?.id) { stopSurf(); fails = 0; source = queue; tune(s, 1); }
  }, 260);
});
dial.addEventListener('pointerdown', e => { dragged = false; if (e.pointerType === 'mouse' && e.button === 0) drag = { x: e.clientX, left: dial.scrollLeft }; });
addEventListener('pointermove', e => {
  if (!drag) return;
  const dx = e.clientX - drag.x;
  if (Math.abs(dx) > 5) { dragged = true; dial.classList.add('drag'); }
  if (dragged) dial.scrollLeft = drag.left - dx;
});
addEventListener('pointerup', () => {
  if (!drag) return; drag = null;
  if (!dragged) return;
  const i = Math.round(dial.scrollLeft / 132);
  userDial = true; dial.scrollTo({ left: i * 132, behavior: 'instant' }); dial.classList.remove('drag');
  dial.dispatchEvent(new Event('scroll')); setTimeout(() => { dragged = false; }, 0);
});

/* ---------- controls ---------- */
const step = d => { stopSurf(); fails = 0; hop(d); };
$('play').onclick = toggle; $('next').onclick = () => step(1); $('prev').onclick = () => step(-1); $('fav').onclick = () => toggleFav(current);
$('vol').oninput = () => { if (tv.on) tv.volume($('vol').value / 100); audio.volume = $('vol').value / 100; store.set('vol', $('vol').value); };
let sleepAt = 0;
$('sleep').onchange = () => { sleepAt = +$('sleep').value ? Date.now() + $('sleep').value * 60000 : 0; };
setInterval(() => {
  if (!sleepAt) return;
  const left = sleepAt - Date.now();
  if (left <= 0) { sleepAt = 0; $('sleep').value = '0'; stopSurf(); stop(true); audio.volume = $('vol').value / 100; say(T('Таймер сна: выключено')); }
  else if (left < 20000) audio.volume = $('vol').value / 100 * left / 20000;
}, 1000);
$('sleep').addEventListener('change', () => { audio.volume = $('vol').value / 100; });

/* ---------- alarm clock ---------- */
// A web page cannot wake a phone up, so it has to stay awake: while the alarm is set, a hum far below hearing plays in
// its own element, and its clock ticks drive the alarm even where the browser slows timers down.
const hum = clip(10, t => 24 * Math.sin(2 * Math.PI * 30 * t));
const beep = clip(2, t => t % .5 < .25 && t < 1.5 ? 12000 * Math.sin(2 * Math.PI * 880 * t) : 0);
const keeper = new Audio(); keeper.loop = true;
const LATE = 30 * 60000, RISE = 30000, QUIET = 25000;
let alarmAt = 0, rang = 0, lastSound = 0;       // rang: when it went off, 0 once answered
const hhmm = t => new Date(t).toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' });
function setAlarm(at) {
  alarmAt = at; store.set('alarmAt', at);
  $('alarmset').textContent = at ? T('Выключить') : T('Включить'); $('alarmset').setAttribute('aria-pressed', !!at);
  $('bell').hidden = $('alarmnote').hidden = !at;
  if (!at) return letSleep();
  const min = Math.round((at - Date.now()) / 60000);
  $('bell').textContent = '⏰ ' + hhmm(at);
  $('alarmnote').textContent = T('Зазвонит в {0}, через {1}. Не закрывайте Радиосёрфер и не выключайте звук на устройстве.', hhmm(at), min >= 60 ? T('{0} ч {1} мин', Math.floor(min / 60), min % 60) : T('{0} мин', min));
  keeper.src = hum; keepAwake();
}
// After a reload the browser allows sound only once the page has been touched.
// Surfing needs it too: between two stations there is no sound, and a phone with its screen off would put the page to sleep.
const keepAwake = () => { if ((alarmAt || surfing) && keeper.paused) { if (!keeper.src) keeper.src = hum; keeper.play().catch(() => {}); } };
const letSleep = () => { if (!alarmAt && !surfing && !rang) keeper.pause(); };
addEventListener('pointerup', keepAwake); document.addEventListener('visibilitychange', () => { if (!document.hidden) { keepAwake(); alarmTick(); } });
$('alarmset').onclick = () => {
  if (alarmAt) return setAlarm(0);
  if (!$('alarm').value) return $('alarm').focus();
  const [h, m] = $('alarm').value.split(':'), d = new Date(); d.setHours(h, m, 0, 0);
  if (d <= Date.now()) d.setDate(d.getDate() + 1);
  setAlarm(+d);
};
$('alarm').onchange = () => { store.set('alarm', $('alarm').value); if (alarmAt) { setAlarm(0); $('alarmset').click(); } };
function ring() {
  rang = lastSound = Date.now(); setAlarm(0);
  sleepAt = 0; $('sleep').value = '0';
  $('vol').value = Math.max($('vol').value, 60); store.set('vol', $('vol').value);   // it may have been turned down for the night
  $('ringtitle').textContent = T('Будильник, ') + hhmm(rang);
  $('ring').returnValue = ''; if (!$('ring').open) $('ring').showModal();
  if (!(wanted && heard)) { audio.volume = $('vol').value / 1000; stopSurf(); source = queue; fails = 0; tune(current || favs[0] || queue()[0], 1); }
}
function hush() { if (!rang) return; rang = 0; if (keeper.src === beep) { keeper.src = hum; if (surfing) keepAwake(); } letSleep(); audio.volume = $('vol').value / 100; if ($('ring').open) $('ring').close('go'); }
$('ring').addEventListener('close', () => {
  if (!rang) return;
  const answer = $('ring').returnValue; hush();
  if (answer === 'snooze' || answer === 'off') { stopSurf(); stop(); }
  if (answer === 'snooze') setAlarm(Date.now() + 10 * 60000);
});
function alarmTick() {
  const now = Date.now();
  if (alarmAt && now >= alarmAt) {
    if (now - alarmAt < LATE) ring(); else { const t = hhmm(alarmAt); setAlarm(0); say(T('Будильник на {0} пропущен: приложение спало', t)); }
  }
  if (!rang) return;
  audio.volume = $('vol').value / 100 * Math.min(1, .1 + (now - rang) / RISE);
  // No station on air: beep instead, for half an hour at most.
  const playing = wanted && heard;
  if (playing || cutOff) lastSound = now;
  const need = now - lastSound > QUIET && now - rang < LATE, on = keeper.src === beep && !keeper.paused;
  if (need && !on) { keeper.src = beep; keeper.play().catch(() => {}); } else if (!need && on) keeper.pause();
}
setInterval(alarmTick, 1000); keeper.addEventListener('timeupdate', () => { alarmTick(); guardSurf(); });

addEventListener('keydown', e => {
  if ($('ring').open) return;
  if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input,select,summary')) return;
  if (e.code === 'Space' && e.target.closest?.('button')) return;
  const f = { Space: toggle, ArrowRight: () => step(1), ArrowLeft: () => step(-1), KeyF: () => toggleFav(current), KeyS: () => $('surf').click() }[e.code];
  if (f) { e.preventDefault(); f(); }
});
// The song, where the station tells it (song.js). It stands in the page and in the system's player, station name below it.
let song = '';
function showSong(t) {
  if (t === song) return;
  song = t; $('song').textContent = t; $('song').hidden = !t; if (current) session();
}
function session() {
  if (!('mediaSession' in navigator)) return;
  navigator.mediaSession.metadata = new MediaMetadata({ title: song || current.name, artist: song ? current.name : describe(current), album: T('Радиосёрфер'), artwork: secure ? [{ src: 'icon-512.png', sizes: '512x512', type: 'image/png' }] : [] });
}
const budStep = d => { stopSurf(); fails = 0; hop(d, headphoneList); };
// Headphones guess by themselves whether a tap means play or pause, and can guess wrong.
// So a "pause" that arrives while the radio is already paused turns it back on.
const COMMANDS = {
  play: [T('включить'), resume], pause: [T('пауза'), () => wanted ? pause() : resume()], stop: [T('стоп'), pause],
  nexttrack: [T('следующая'), () => budStep(1)], previoustrack: [T('предыдущая'), () => budStep(-1)]
};
// ... unless it follows within 1.5 s: that is the same gesture reported twice, not a second tap.
const REPEAT = 1500;
let lastCommand = 0, pausedAt = 0, heardCommands = [];
const journal = store.get('journal', []);        // kept over a reload: the page may have been thrown out of memory
function note(what) {
  const d = new Date(), t = d.toLocaleTimeString(LOCALE) + '.' + String(d.getMilliseconds()).padStart(3, '0');
  journal.push(T('{0} {1} | радио: {2}', t, what, wanted ? T('играет') : T('пауза')));
  while (journal.length > 80) journal.shift();
  store.set('journal', journal); drawJournal();
}
function drawJournal() {
  $('log').value = T('Версия {0}', VERSION) + '\n' + navigator.userAgent + '\n' + (voice ? voicesFor(LANG).slice(0, 6).map(v => v.name).join(', ') + '\n' : '') + journal.join('\n');
}
$('journal').addEventListener('toggle', drawJournal);
$('copylog').onclick = async () => {
  try { await navigator.clipboard.writeText($('log').value); } catch { $('log').select(); document.execCommand('copy'); }
  $('copylog').textContent = T('Скопировано'); setTimeout(() => { $('copylog').textContent = T('Скопировать журнал'); }, 2000);
};
document.addEventListener('visibilitychange', () => note(document.hidden ? T('радио ушло на задний план') : T('радио снова на экране')));
navigator.mediaDevices?.addEventListener?.('devicechange', () => note(T('Windows: изменились звуковые устройства')));
if ('mediaSession' in navigator) for (const [a, [label, run]] of Object.entries(COMMANDS)) try {
  navigator.mediaSession.setActionHandler(a, () => {
    const now = Date.now(), twice = now - lastCommand < 350 || (a === 'pause' && !wanted && now - pausedAt < REPEAT); lastCommand = now;
    heardCommands = [label + (twice ? T(' (повтор)') : '') + ' ' + new Date().toLocaleTimeString(LOCALE), ...heardCommands].slice(0, 6);
    $('buddy').textContent = T('Команды с наушников: ') + heardCommands.join(' · ');
    note(T('наушники: ') + label + (twice ? T(' (повтор, пропущено)') : ''));
    if (!twice) { const was = wanted; run(); if (was && !wanted) pausedAt = now; note(T('  после команды')); }
  });
} catch {}

/* ---------- filters and tabs ---------- */
document.querySelectorAll('nav button').forEach(b => b.onclick = () => {
  tab = b.dataset.tab; store.set('tab', tab);
  document.querySelectorAll('nav button').forEach(x => x.setAttribute('aria-pressed', x === b));
  $('filters').hidden = tab !== 'all' && tab !== 'map'; $('map').hidden = tab !== 'map'; $('favtools').hidden = $('syncbox').hidden = tab !== 'fav'; render();
  if (tab === 'map') globe.open();
});
const saveFilters = () => store.set('filters', { country: $('country').value, lang: $('lang').value, order: $('order').value, genre });
const refilter = () => { saveFilters(); load(); };
let typing = 0;
$('q').oninput = () => { clearTimeout(typing); typing = setTimeout(load, 350); };
$('filters').onsubmit = e => { e.preventDefault(); clearTimeout(typing); load(); };
for (const id of ['lang', 'order']) $(id).onchange = refilter;
$('country').onchange = () => { drawQuick(); refilter(); };
function drawQuick() {
  $('quick').replaceChildren(...QUICK.map(([v, t]) => {
    const b = document.createElement('button'); b.type = 'button'; b.append(flag(v), t); b.setAttribute('aria-pressed', v === $('country').value);
    b.onclick = () => { if (![...$('country').options].some(o => o.value === v)) $('country').add(option(t, v)); $('country').value = v; drawQuick(); refilter(); $('quick').querySelector('[aria-pressed=true]').focus(); };
    return b;
  }));
}
function fillCountries(others = []) {
  const keep = $('country').value, group = (label, codes) => {
    const g = document.createElement('optgroup'); g.label = label;
    g.append(...codes.map(c => [c, countryName(c)]).sort((a, b) => a[1].localeCompare(b[1], LOCALE)).map(([v, t]) => option(t, v))); return g;
  };
  $('country').replaceChildren(option(T('Вся Европа'), 'EU'), new Option(T('Весь мир'), ''), group(T('Европа'), EUROPE), group(T('Другие страны'), others));
  $('country').value = keep;
}
$('more').onclick = () => load(true);
let allGenres = false;
function drawGenres() {
  const more = document.createElement('button'); more.type = 'button'; more.className = 'phone more'; more.textContent = allGenres ? T('Свернуть') : T('Ещё жанры');
  more.setAttribute('aria-expanded', allGenres); more.onclick = () => { allGenres = !allGenres; drawGenres(); $('genres').querySelector('.more').focus(); };
  $('genres').replaceChildren(...GENRES.map(([v, t]) => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.setAttribute('aria-pressed', v === genre);
    b.classList.toggle('extra', !allGenres && v !== genre && !TOP_GENRES.includes(v));
    b.onclick = () => { genre = v; drawGenres(); $('genres').querySelector('[aria-pressed=true]').focus({ preventScroll: true }); refilter(); };
    return b;
  }), more);
}
$('export').onclick = () => {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(favs, null, 1)], { type: 'application/json' }));
  a.download = 'radio-favorites.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};
$('import').onchange = async e => {
  try {
    const got = JSON.parse(await e.target.files[0].text()).filter(s => s && typeof s.id === 'string' && typeof s.name === 'string' && isWeb(s.url));
    saveFavs([...favs, ...got.filter(s => !isFav(s))]); render(); say(T('Избранное загружено'));
  } catch { say(T('Этот файл не подходит')); }
  e.target.value = '';
};
$('own').onsubmit = e => {
  e.preventDefault(); const url = $('ownurl').value.trim();
  if (!isWeb(url)) return say(T('Нужен адрес, который начинается с http'));
  if (secure && !/^https:/i.test(url)) return say(T('Нужен адрес https: браузер не пропустит http'));
  toggleFav({ id: 'own-' + Date.now(), name: $('ownname').value.trim(), url, hls: false, cc: '', tags: '', codec: '', bitrate: 0 }); e.target.reset();
};

$('expand').onclick = () => { const open = $('tuner').classList.toggle('open'); $('expand').setAttribute('aria-expanded', open); mark(false); };
$('where').onclick = () => { if ($('tuner').classList.contains('open')) $('expand').click(); document.querySelector('[data-tab=map]').click(); $('map').scrollIntoView({ block: 'center' }); };
addEventListener('resize', () => mark(false));

/* ---------- start ---------- */
{
  $('lang').replaceChildren(...LANGS.map(([v, t]) => new Option(t, v)));
  const f = store.get('filters', {});
  genre = f.genre || ''; $('lang').value = f.lang || ''; $('order').value = f.order || 'clickcount';
  const country = f.country ?? 'EU';
  fillCountries(country && country !== 'EU' && !EUROPE.includes(country) ? [country] : []); $('country').value = country; drawQuick();
  $('buds').value = store.get('swipe') === 'fav' ? 'fav' : 'from'; $('buds').onchange = () => store.set('swipe', $('buds').value);
  $('tell').value = store.get('tell2', store.get('tell', '1') === '0' ? '0' : '2'); $('step').value = store.get('step', '20'); $('vol').value = store.get('vol', 80); audio.volume = $('vol').value / 100;
  drawGenres();
  $('alarm').value = store.get('alarm', '07:30'); if (store.get('alarmAt', 0)) setAlarm(store.get('alarmAt', 0));
  const last = store.get('last', null);
  if (last) { current = last; $('name').textContent = last.name; $('meta').replaceChildren(...about(last)); $('where').hidden = !last.at && !last.cc; session(); say(T('Нажмите «Слушать», чтобы продолжить')); }
  if (favs.length && store.get('tab') === 'fav') document.querySelector('[data-tab=fav]').click(); else render();
  load();
  api('countrycodes').then(list => {
    fillCountries([...new Set(list.map(c => c.name))].filter(c => /^[A-Z]{2}$/.test(c) && !EUROPE.includes(c)));
  }).catch(() => {});
  // The site always carries the newest number, so a file on disk can tell that it is out of date.
  fetch('https://pavlovics12-source.github.io/radio-serfer/version.json', { cache: 'no-store' }).then(r => r.json()).then(({ version }) => {
    if (!(version > VERSION)) return;
    $('newer').hidden = false;
    $('newer').textContent = T('Вышла версия {0}. ', Number(version)) + (secure ? T('Обновите страницу.') : T('Скачайте в чате проекта файл radio-serfer-v{0}.html.', Number(version)));
  }).catch(() => {});
  if (secure && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}
