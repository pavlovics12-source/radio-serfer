// What is playing now. Only some stations tell a web page:
//  - Zeno.FM, laut.fm and Triton (streamtheworld.com) have an open address for it;
//  - others put the title into the sound itself (ICY), and a page may read it if the server allows (CORS);
//  - for the rest there is our own small relay on Cloudflare (relay/worker.js).
// The title is read over a connection of its own that is dropped as soon as the title is found; the player is not touched.
const songs = (() => {
  const RELAY = 'https://green-poetry-2189.pavlovics12.workers.dev/';
  const VISIBLE = 30000, HIDDEN = 60000, LIMIT = 160000;   // LIMIT: bytes read in search of a title
  const refused = new Set();                               // servers that do not let the page in, until it is reloaded
  let run = 0, timer = 0, stopper = null, events = null;

  const plain = s => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  // Empty, numeric ("3258 - 3258") and advertising titles, addresses and the station's own name are not songs.
  function tidy(raw, station) {
    const box = document.createElement('textarea'); box.innerHTML = raw || '';
    const t = box.value.replace(/\s+/g, ' ').replace(/^[\s\-–|]+|[\s\-–|]+$/g, '');
    if (/^[{<\[]"?\w+"?[:=]|\d+\s?kb(it|ps)?$/i.test(t) || /\p{L}_\d{3,}/u.test(t) || !/\p{L}{2}/u.test(t) || t.length > 200 || /^(https?:|www\.)|^(unknown|untitled|no title|advert\w*|werbung|реклама|spot)\b/i.test(t)) return '';
    const a = plain(t), b = plain(station);
    return b.length > 2 && (b.includes(a) || a.startsWith(b) || a.includes(b) && (a.length < b.length + 12 || !/\s[-–—]\s/.test(t))) ? '' : t;
  }
  function decode(bytes, cc) {
    try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch {}
    return new TextDecoder(/^(RU|UA|BY|BG|RS|MK|KZ|MD)$/.test(cc) ? 'windows-1251' : 'windows-1252').decode(bytes);
  }
  // Title blocks look like StreamTitle='Artist - Song'; and are the only text in the stream.
  async function icy(s, signal) {
    const r = await fetch(s.url, { headers: { 'Icy-MetaData': '1' }, cache: 'no-store', signal });
    if (!r.ok || !r.body) return '';
    const reader = r.body.getReader(); let text = '', got = 0;
    while (got < LIMIT) {
      const { done, value } = await reader.read(); if (done) break;
      got += value.length; for (let i = 0; i < value.length; i += 8192) text += String.fromCharCode(...value.subarray(i, i + 8192));
      for (const m of text.matchAll(/StreamTitle='([\s\S]*?)';/g)) {
        const t = tidy(decode(Uint8Array.from(m[1], c => c.charCodeAt(0)), s.cc), s.name); if (t) return t;
      }
    }
    return '';
  }
  async function laut(name, s, signal) {
    const j = await (await fetch(`https://api.laut.fm/station/${name}/current_song`, { signal })).json();
    return tidy([j.artist?.name, j.title].filter(Boolean).join(' - '), s.name);
  }
  async function triton(mount, s, signal) {
    const r = await fetch(`https://np.tritondigital.com/public/nowplaying?mountName=${mount}&numberToFetch=1&eventType=track`, { signal });
    const x = new DOMParser().parseFromString(await r.text(), 'text/xml'), get = n => x.querySelector(`property[name="${n}"]`)?.textContent.trim() || '';
    const ends = +get('cue_time_start') + (+get('cue_time_duration') || 300000);
    return ends + 120000 < Date.now() ? '' : tidy([get('track_artist_name'), get('cue_title')].filter(Boolean).join(' - '), s.name);
  }
  async function relay(s, signal) {
    const { titles = [] } = await (await fetch(RELAY + '?url=' + encodeURIComponent(s.url), { signal })).json();
    return titles.map(x => tidy(decode(Uint8Array.from(x, c => c.charCodeAt(0)), s.cc), s.name)).filter(Boolean).pop() || '';
  }
  function reader(s) {
    let u; try { u = new URL(s.url); } catch { return null; }
    const last = u.pathname.split('/').filter(Boolean).pop() || '';
    if (/(^|\.)laut\.fm$/.test(u.hostname)) { const n = u.hostname === 'stream.laut.fm' ? last.replace(/\.\w+$/, '') : u.hostname.split('.')[0]; return g => laut(encodeURIComponent(n), s, g); }
    if (/(^|\.)streamtheworld\.com$/.test(u.hostname)) { const n = last.replace(/\.\w+$/, '').replace(/_SC$/, ''); return n ? g => triton(encodeURIComponent(n), s, g) : null; }
    if (s.hls || /\.m3u8$/i.test(u.pathname)) return null;
    if (refused.has(u.host)) return RELAY ? g => relay(s, g) : null;
    return g => icy(s, g).catch(e => { if (e.name !== 'TypeError') throw e; refused.add(u.host); return RELAY ? relay(s, g) : ''; });
  }

  function stop() { run++; clearTimeout(timer); stopper?.abort(); events?.close(); stopper = events = null; }
  // found(title) is called on every change; '' means that nothing is known at the moment.
  function watch(s, found) {
    stop(); const my = run; let shown = '', misses = 0;
    const show = t => { if (my === run && t !== shown) found(shown = t); };
    const zeno = s.url.match(/^https?:\/\/(?:[\w-]+\.)?zeno\.fm\/(?:radio\/)?(\w{8,})/i);
    if (zeno) {
      events = new EventSource('https://api.zeno.fm/mounts/metadata/subscribe/' + zeno[1]);
      events.onmessage = e => { try { show(tidy(JSON.parse(e.data).streamTitle, s.name)); } catch {} };
      return;
    }
    const round = async () => {
      const read = reader(s); if (!read) return;
      const c = stopper = new AbortController(), limit = setTimeout(() => c.abort(), 15000); let t = '';
      try { t = await read(c.signal); } catch {}
      clearTimeout(limit); c.abort(); if (my !== run) return;
      if (t) { misses = 0; show(t); } else if (++misses === 2) show('');
      if (misses < 4) timer = setTimeout(round, document.hidden ? HIDDEN : VISIBLE);
    };
    timer = setTimeout(round, 1500);
  }
  return { watch, stop, tidy };
})();
