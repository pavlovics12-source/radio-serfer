// Радиосёрфер: читает название песни из потока станции, когда сама станция не пускает к нему браузер.
// Отвечает только названием, звук не пересылает. Работает на бесплатном тарифе Cloudflare Workers.
const SITES = ['https://pavlovics12-source.github.io', 'null'];   // the site, and the file opened on a computer
const LIMIT = 400000, TIME = 10000;

export default {
  async fetch(request) {
    const origin = request.headers.get('Origin') || '';
    const answer = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: {
      'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': status === 200 ? 'max-age=15' : 'no-store',
      'Access-Control-Allow-Origin': SITES.includes(origin) ? origin : SITES[0], 'Vary': 'Origin' } });
    let url; try { url = new URL(new URL(request.url).searchParams.get('url')); } catch { return answer({ ok: true, note: 'radio-serfer relay' }); }
    if (request.method !== 'GET' || !SITES.includes(origin)) return answer({ error: 'not allowed' }, 403);
    if (!/^https?:$/.test(url.protocol) || !/\.[a-z]{2,}$|^\d+(\.\d+){3}$/i.test(url.hostname)) return answer({ error: 'bad address' }, 400);
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), TIME);
    try { return answer(await titles(url.href, stop.signal)); }
    catch { return answer({ titles: [] }); }
    finally { clearTimeout(timer); stop.abort(); }
  }
};

// The stream is <metaint> bytes of sound, one length byte, a text block of 16 x length bytes, and again.
// Text goes out byte for byte (one character per byte): the page works out the alphabet itself.
async function titles(url, signal) {
  const r = await fetch(url, { headers: { 'Icy-MetaData': '1', 'User-Agent': 'radio-serfer' }, signal });
  const every = +r.headers.get('icy-metaint'), found = [];
  if (!r.ok || !r.body || !every) { await r.body?.cancel(); return { titles: found }; }
  const reader = r.body.getReader();
  let sound = every, text = 0, block = '', got = 0, greeting = 0;
  try {
    while (got < LIMIT) {
      const { done, value } = await reader.read(); if (done) break;
      got += value.length;
      for (let i = 0; i < value.length;) {
        if (sound) { const n = Math.min(sound, value.length - i); sound -= n; i += n; continue; }
        if (!text) { text = value[i++] * 16; if (!text) sound = every; continue; }
        const n = Math.min(text, value.length - i); block += String.fromCharCode(...value.subarray(i, i + n)); text -= n; i += n;
        if (text) continue;
        const t = block.match(/StreamTitle='([\s\S]*?)';/)?.[1]?.trim(); block = ''; sound = every;
        if (t && !found.includes(t)) found.push(t);
        // Some servers greet every listener with the station's name first, so a second title is awaited for a moment.
        if (found.length > 1) return { titles: found };
        if (t) greeting = setTimeout(() => reader.cancel().catch(() => {}), 2500);
      }
    }
  } finally { clearTimeout(greeting); reader.cancel().catch(() => {}); }
  return { titles: found };
}
