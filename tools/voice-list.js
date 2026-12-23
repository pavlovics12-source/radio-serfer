// Lists the names to record for voice/: node tools/voice-list.js stations.json > list.json
// stations.json: https://all.api.radio-browser.info/json/stations?hidebroken=true&is_https=true&limit=100000&order=clickcount&reverse=true
// The key and the cleaning of a name must match clipsFor() and spoken() in app.js.
const fs=require('fs');const src=fs.readFileSync(require('path').join(__dirname,'../app.js'),'utf8');
const SCR=eval(src.match(/const SCRIPTS = (\[.*\]);/)[1]);const spoken=eval('('+src.match(/function spoken\(name\) \{[\s\S]*?\n\}/)[0]+')');
const st=JSON.parse(fs.readFileSync(process.argv[2]));const m=new Map();const by={};
st.forEach((s,i)=>{const n=spoken((s.name||'').trim());if(!n)return;const l=SCR.find(([r])=>r.test(n))?.[1]||'en';by[l]=(by[l]||0)+1;const k=l+'|'+n.toLowerCase();if(!m.has(k))m.set(k,{t:n,l,i,cc:s.countrycode,c:s.clickcount})});
const a=[...m.values()];// what gets recorded: every Cyrillic name, Latin names people actually play, more generously for Europe
const EU=new Set('AL AD AT BY BE BA BG HR CY CZ DK EE FI FR DE GR HU IS IE IT XK LV LI LT LU MT MD MC ME NL MK NO PL PT RO RU SM RS SK SI ES SE CH UA GB VA'.split(' '));
const pick=a.filter(x=>x.l==='ru'||x.l==='en'&&(x.c>=(EU.has(x.cc)?4:6)));
const crypto=require('crypto');const key=(l,t)=>crypto.createHash('sha256').update(l+'|'+t.toLowerCase()).digest('hex').slice(0,12);
const out=pick.map(x=>({l:x.l,t:x.t,k:key(x.l,x.t)}));
const cc=[...new Set(st.map(s=>s.countrycode).filter(Boolean))];
for(const l of ['ru','en']){const r=new Intl.DisplayNames([l],{type:'region'});for(const c of cc)try{out.push({l,t:r.of(c),k:'c-'+l+'-'+c})}catch{}}
console.log(JSON.stringify(out));
