// Радиосёрфер: читает название песни из потока станции, когда сама станция не пускает к нему браузер.
// Отвечает только названием, звук не пересылает. Работает на бесплатном тарифе Cloudflare Workers.
import { connect } from 'cloudflare:sockets';

const SITES = ['https://pavlovics12-source.github.io', 'null'];   // the site, and the file opened on a computer
const LIMIT = 400000, TIME = 10000;

export default {
  async fetch(request) {
    const origin = request.headers.get('Origin') || '';
    const answer = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: {
      'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': status === 200 ? 'max-age=15' : 'no-store',
      'Access-Control-Allow-Origin': SITES.includes(origin) ? origin : SITES[0], 'Vary': 'Origin' } });
    let url; try { url = new URL(new URL(request.url).searchParams.get('url')); } catch { return answer({ ok: true, note: 'radio-serfer relay', version: 2 }); }
    if (request.method !== 'GET' || !SITES.includes(origin)) return answer({ error: 'not allowed' }, 403);
    if (!/^https?:$/.test(url.protocol) || !/\.[a-z]{2,}$|^\d+(\.\d+){3}$/i.test(url.hostname)) return answer({ error: 'bad address' }, 400);
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), TIME);
    try { return answer(await titles(url.href, stop.signal)); }
    finally { clearTimeout(timer); stop.abort(); }
  }
};

// The stream is <metaint> bytes of sound, one length byte, a text block of 16 x length bytes, and again.
// Text goes out byte for byte (one character per byte): the page works out the alphabet itself.
async function titles(url, signal) {
  const found = [], info = { titles: found };
  let source;
  for (const open of [byFetch, bySocket]) {
    try { source = await open(url, signal); info.why = source.every ? undefined : 'no metadata ' + source.status; }
    catch (e) { source = null; info.why = String(e?.message || e).slice(0, 100); }
    if (source?.every) break;
    source?.close(); source = null;
    if (signal.aborted) break;
  }
  if (!source) return info;
  let sound = source.every, text = 0, block = '', got = 0, until = Infinity;
  try {
    while (got < LIMIT) {
      // Whatever ends the reading (time is up, the station hangs up), the titles found so far are kept.
      const { done, value } = await Promise.race([source.read(), pause(until - Date.now()), aborted(signal)]); if (done) break;
      got += value.length;
      for (let i = 0; i < value.length;) {
        if (sound) { const n = Math.min(sound, value.length - i); sound -= n; i += n; continue; }
        if (!text) { text = value[i++] * 16; if (!text) sound = source.every; continue; }
        const n = Math.min(text, value.length - i); block += latin(value.subarray(i, i + n)); text -= n; i += n;
        if (text) continue;
        const t = block.match(/StreamTitle='([\s\S]*?)';/)?.[1]?.trim(); block = ''; sound = source.every;
        if (t && !found.includes(t)) found.push(t);
        // Some servers greet every listener with the station's name first, so a second title is awaited for a moment.
        if (found.length > 1) return info;
        if (t && until === Infinity) until = Date.now() + 2500;
      }
    }
  } catch (e) { info.why = String(e?.message || e).slice(0, 100); }
  finally { source.close(); }
  return info;
}
const latin = bytes => String.fromCharCode(...bytes);
const pause = ms => ms === Infinity ? new Promise(() => {}) : new Promise(ok => setTimeout(() => ok({ done: true }), Math.max(0, ms)));
const aborted = signal => new Promise(ok => signal.aborted ? ok({ done: true }) : signal.addEventListener('abort', () => ok({ done: true }), { once: true }));

async function byFetch(url, signal) {
  const r = await fetch(url, { headers: { 'Icy-MetaData': '1', 'User-Agent': 'radio-serfer' }, signal });
  const reader = r.body?.getReader();
  return { status: r.status, every: r.ok && reader ? +r.headers.get('icy-metaint') : 0, read: () => reader.read(), close: () => { reader?.cancel().catch(() => {}); } };
}
// fetch() does not go to bare IP addresses and does not understand old Shoutcast servers, which answer "ICY 200 OK".
async function bySocket(url, signal, hops = 3) {
  const u = new URL(url), tls = u.protocol === 'https:';
  if (!/^https?:$/.test(u.protocol)) throw new Error('bad redirect');
  const socket = connect({ hostname: u.hostname, port: +u.port || (tls ? 443 : 80) }, { secureTransport: tls ? 'on' : 'off' });
  socket.closed.catch(() => {});
  const close = () => { socket.close().catch(() => {}); };
  try {
    const writer = socket.writable.getWriter();
    await writer.write(new TextEncoder().encode(`GET ${u.pathname}${u.search} HTTP/1.0\r\nHost: ${u.host}\r\nUser-Agent: radio-serfer\r\nIcy-MetaData: 1\r\nAccept: */*\r\n\r\n`));
    writer.releaseLock();
    const reader = socket.readable.getReader(); let head = '';
    while (!head.includes('\r\n\r\n')) {
      const { done, value } = await Promise.race([reader.read(), pause(5000), aborted(signal)]);
      if (done || head.length > 20000) throw new Error('no answer');
      for (let i = 0; i < value.length; i += 8192) head += latin(value.subarray(i, i + 8192));
    }
    const end = head.indexOf('\r\n\r\n'), lines = head.slice(0, end).split('\r\n'), get = n => lines.find(l => l.toLowerCase().startsWith(n + ':'))?.slice(n.length + 1).trim();
    const status = +lines[0].split(' ')[1], to = get('location');
    if (status >= 300 && status < 400 && to && hops) { close(); return bySocket(new URL(to, url).href, signal, hops - 1); }
    let rest = Uint8Array.from(head.slice(end + 4), c => c.charCodeAt(0));
    return { status, every: status === 200 ? +get('icy-metaint') || 0 : 0, close,
      read: () => { if (!rest) return reader.read(); const value = rest; rest = null; return Promise.resolve({ done: false, value }); } };
  } catch (e) { close(); throw e; }
}
