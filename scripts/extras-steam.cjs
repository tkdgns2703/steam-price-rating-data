// Adds user Korean patch info (Steam curators + hanpe.net) and historical low prices (Augmented Steam / ITAD) to dist/games.js
const fs = require('fs');
const path = require('path');
const FILE = path.join(__dirname, '..', 'dist', 'games.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const dec = s => s.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&nbsp;/g,' ').replace(/&amp;/g,'&');
async function get(url, opts = {}, tries = 8) {
  for (let i = 0; i < tries; i++) {
    let wait = 4000 * (i + 1);
    try {
      const r = await fetch(url, Object.assign({ headers: { 'User-Agent': 'Mozilla/5.0 (steam-price-rating site builder)' } }, opts));
      if (r.ok) return await r.text();
      if (r.status === 404) return null; // past the end of a list
      if (r.status === 429) {
        // rate limited: honour Retry-After, otherwise back off hard
        const ra = Number(r.headers.get('retry-after'));
        wait = Math.max(ra ? ra * 1000 : 0, 20000 * (i + 1));
      }
      if (i === 0 || r.status !== 429) console.error('HTTP', r.status, url.slice(0, 70), 'retrying');
    } catch (e) { console.error('ERR', e.message); }
    await sleep(wait);
  }
  throw new Error('failed ' + url);
}

const CURATORS = [
  { id: 39058803, name: '한글 지원 게임' },
  { id: 42788178, name: '퀘이사플레이' },
  { id: 27885596, name: '한글로게임' },
  { id: 35329577, name: '한글 패치 있는게임들' }
];

async function curators(found) {
  for (const c of CURATORS) {
    let total = Infinity;
    for (let start = 0; start < total; start += 50) {
      const url = 'https://store.steampowered.com/curator/' + c.id + '/ajaxgetfilteredrecommendations/?query=&start=' + start + '&count=50&tagids=&sort=recent&app_types=&curations=&reset=false';
      const j = JSON.parse(await get(url));
      total = j.total_count || 0;
      const chunks = (j.results_html || '').split('class="recommendation"').slice(1);
      for (const ch of chunks) {
        const id = Number((ch.match(/data-ds-appid="(\d+)"/) || [])[1]);
        if (!id) continue;
        const desc = dec((ch.match(/recommendation_desc">([\s\S]*?)<\/div>/) || [])[1] || '').trim();
        let link = (ch.match(/recommendation_readmore"><a href="([^"]+)"/) || [])[1] || '';
        const lf = link.match(/[?&]u=([^&]+)/); if (lf) link = decodeURIComponent(lf[1]);
        if (!link) link = (desc.match(/https?:\/\/\S+/) || [])[0] || '';
        if (/^공식 한글/.test(desc) || /공식\s*한(글|국어)\s*지원/.test(desc) && !/패치/.test(desc)) {
          (found.hidden[id] = found.hidden[id] || []).push(c.name);
          continue;
        }
        if (!/(한글|한국어)\s*패치/.test(desc)) continue;
        let maker = ((desc.match(/제작\s*[:：]\s*([^\n↓*]+)/) || desc.match(/패치\s*-\s*(.+?)(?:\s+https?:\/\/|\n|$)/) || [])[1] || '').trim();
        if (/^https?:/.test(maker)) maker = '';
        const ver = ((desc.match(/버전\s*[:：]\s*([^\n제]+)/) || [])[1] || '').trim();
        const mt = /기계\s*번역|AI\s*번역/.test(desc);
        const e = found.user[id] = found.user[id] || { s: [], m: '', l: '', v: '', mt: false };
        if (e.s.indexOf(c.name) === -1) e.s.push(c.name);
        if (!e.m && maker) e.m = maker.slice(0, 40);
        if (!e.l && link && !/store\.steampowered\.com/.test(link)) e.l = link;
        if (!e.v && ver) e.v = ver.slice(0, 30);
        if (mt) e.mt = true;
      }
      if (start % 500 === 0) console.log('curator', c.name, start + '/' + total);
      await sleep(1200);
    }
  }
}

async function hanpe(found) {
  const seen = new Set();
  for (let page = 1; page < 400; page++) {
    // HX-Request returns only this page's 20 items instead of the cumulative list
    const html = await get('https://hanpe.net/apps?hangul=user&release=released&page=' + page, { headers: { 'User-Agent': 'Mozilla/5.0 (steam-price-rating site builder)', 'HX-Request': 'true' } });
    if (html == null) break;
    const items = html.split('data-preview-url=').slice(1);
    let fresh = 0;
    const re = /href="(\/app\/[^"]+)"[\s\S]*?steam\/apps\/(\d+)\//g;
    let m;
    while ((m = re.exec(html))) {
      const id = Number(m[2]);
      if (seen.has(id)) continue;
      seen.add(id); fresh++;
      const e = found.user[id] = found.user[id] || { s: [], m: '', l: '', v: '', mt: false };
      if (e.s.indexOf('한패') === -1) e.s.push('한패');
      e.h = 'https://hanpe.net' + m[1];
    }
    if (page % 20 === 0) console.log('hanpe page', page, seen.size);
    if (!fresh) break;
    await sleep(1500);
  }
}

// Official platform stores included in comparisons, by IsThereAnyDeal shop ID.
const OFFICIAL_STORES = new Map([
  [61, 'Steam'],
  [16, 'Epic Game Store'],
  [52, 'EA Store'],
  [62, 'Ubisoft Store'],
  [48, 'Microsoft Store'],
  [4, 'Blizzard'],
]);
const OFFICIAL_SHOPS = Array.from(OFFICIAL_STORES.keys());
const OFFICIAL_NAMES = new Set(OFFICIAL_STORES.values());
// Steam-only history low (lo), official-store history low (la) and the cheapest current official offer (cur)
async function lows(games) {
  if (process.env.ITAD_API_KEY) {
    try {
      const o = await itadLows(games, process.env.ITAD_API_KEY);
      if (Object.keys(o).length > games.length * 0.5) return o;
      console.log('itad: too few results (' + Object.keys(o).length + '), falling back');
    } catch (e) { console.log('itad official API failed, falling back:', e.message); }
  }
  const CACHE = path.join(__dirname, '.cache-lows.json');
  const sig = OFFICIAL_SHOPS.join(',');
  let out = {};
  if (fs.existsSync(CACHE) && Date.now() - fs.statSync(CACHE).mtimeMs < 12 * 3600e3) {
    const c = JSON.parse(fs.readFileSync(CACHE, 'utf8'));
    if (c.sig === sig) { out = c.out; console.log('resuming lows from cache', Object.keys(out).length); }
  }
  const prev = {};
  for (const g of games) if (g.lo || g.la || g.cur) prev[g.id] = { lo: g.lo, la: g.la, cur: g.cur };
  const ids = games.map(g => g.id);
  const ask = async (apps, shops) => {
    const body = JSON.stringify(Object.assign({ country: 'KR', apps, subs: [], bundles: [], voucher: false }, shops ? { shops } : {}));
    return JSON.parse(await get('https://api.augmentedsteam.com/prices/v2', { method: 'POST', body, headers: { 'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0' } })).prices || {};
  };
  const pick = (x, withShop) => {
    if (!x || !x.price || x.price.currency !== 'KRW') return null;
    const s = x.shop && x.shop.name;
    if (withShop && !OFFICIAL_NAMES.has(s)) return null;
    const price = { p: x.price.amount, c: x.cut, d: (x.timestamp || '').slice(0, 10) };
    return withShop ? Object.assign(price, { s }) : price;
  };
  let failed = 0;
  for (let i = 0; i < ids.length; i += 100) {
    const batch = ids.slice(i, i + 100);
    if (batch.every(id => id in out)) continue;
    let steam, all;
    try {
      steam = await ask(batch, [61]);
      await sleep(1500);
      all = await ask(batch, OFFICIAL_SHOPS);
    } catch (e) {
      // keep the previous values for this batch rather than aborting the whole refresh
      failed++;
      for (const id of batch) if (prev[id]) out[id] = prev[id];
      console.error('lows batch failed, kept previous values', i);
      continue;
    }
    for (const id of batch) {
      const k = 'app/' + id, s = steam[k] || {}, a = all[k] || {};
      const lo = pick(s.lowest, false);
      if (lo) lo.h = (s.urls || a.urls || {}).history || '';
      const la = pick(a.lowest, true);
      const cur = pick(a.current, true);
      out[id] = (lo || la || cur) ? { lo, la, cur: cur ? { p: cur.p, s: cur.s, u: a.current.url || '' } : null } : null;
    }
    fs.writeFileSync(CACHE, JSON.stringify({ sig, out }));
    if (i % 1000 === 0) console.log('lows', i + '/' + ids.length);
    await sleep(1500);
  }
  if (failed) console.log('lows: batches kept from previous data', failed);
  for (const k in out) if (!out[k]) delete out[k];
  return out;
}

// Official store data per game: Early Access status and Korean support (elanguage 4)
// IsThereAnyDeal official API (key sent as a header, never in the URL so it cannot leak into logs)
async function itadLows(games, key) {
  const base = 'https://api.isthereanydeal.com';
  const headers = { 'Content-Type': 'application/json', 'ITAD-API-Key': key, 'User-Agent': 'Mozilla/5.0 (steam-price-rating site builder)' };
  const post = async (route, body) => {
    const txt = await get(base + route, { method: 'POST', body: JSON.stringify(body), headers });
    if (txt == null) throw new Error('404 ' + route.split('?')[0]);
    return JSON.parse(txt);
  };
  const officialKrw = x => x && x.price && x.price.currency === 'KRW' && x.shop && OFFICIAL_STORES.has(x.shop.id);
  const amt = x => x.price.amount != null ? x.price.amount : x.price.amountInt;
  const idOf = {};
  const ids = games.map(g => g.id);
  for (let i = 0; i < ids.length; i += 200) {
    const res = await post('/lookup/id/shop/61/v1', ids.slice(i, i + 200).map(id => 'app/' + id));
    for (const k in res) if (res[k]) idOf[res[k]] = Number(k.split('/')[1]);
    await sleep(500);
  }
  const gids = Object.keys(idOf);
  const out = {};
  const shops = OFFICIAL_SHOPS.join(',');
  for (let i = 0; i < gids.length; i += 200) {
    const batch = gids.slice(i, i + 200);
    // storelow returns one historical low per shop (historylow ignores the shops filter)
    const storeLows = await post('/games/storelow/v2?country=KR&shops=' + shops, batch); await sleep(500);
    const prices = await post('/games/prices/v3?country=KR&shops=' + shops, batch); await sleep(500);
    const put = (gid, k, v) => { const id = idOf[gid]; if (!id) return; (out[id] = out[id] || { lo: null, la: null, cur: null })[k] = v; };
    for (const r of storeLows || []) {
      const lows = (r.lows || []).filter(officialKrw);
      const steam = lows.find(x => x.shop.id === 61);
      const best = lows.slice().sort((a, b) => amt(a) - amt(b))[0];
      if (steam) put(r.id, 'lo', { p: amt(steam), c: steam.cut, d: (steam.timestamp || '').slice(0, 10) });
      if (best) put(r.id, 'la', { p: amt(best), c: best.cut, d: (best.timestamp || '').slice(0, 10), s: OFFICIAL_STORES.get(best.shop.id) });
    }
    for (const r of prices || []) {
      const best = (r.deals || []).filter(officialKrw).sort((a, b) => amt(a) - amt(b))[0];
      if (best) put(r.id, 'cur', { p: amt(best), s: OFFICIAL_STORES.get(best.shop.id), u: best.url || '' });
    }
    if (i % 1000 === 0) console.log('itad', i + '/' + gids.length);
  }
  console.log('itad official API: mapped', gids.length, 'games');
  return out;
}
async function storeItems(games) {
  const out = {};
  const ids = games.map(g => g.id);
  for (let i = 0; i < ids.length; i += 100) {
    const input = { ids: ids.slice(i, i + 100).map(appid => ({ appid })), context: { language: 'english', country_code: 'KR' },
      data_request: { include_release: true, include_supported_languages: true } };
    const j = JSON.parse(await get('https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json=' + encodeURIComponent(JSON.stringify(input))));
    for (const it of ((j.response || {}).store_items || [])) {
      const ko = (it.supported_languages || []).find(l => l.elanguage === 4 && l.supported);
      out[it.appid] = { ea: !!(it.release && it.release.is_early_access), ko: ko ? { sub: !!ko.subtitles, voice: !!ko.full_audio } : null };
    }
    if (i % 1000 === 0) console.log('store items', i + '/' + ids.length);
    await sleep(700);
  }
  return out;
}

async function extras(data) {
  const CACHE = path.join(__dirname, '.cache-patches.json');
  let found = null;
  if (process.env.RECURATE && fs.existsSync(CACHE)) {
    // keep cached hanpe results, re-read the curators
    const old = JSON.parse(fs.readFileSync(CACHE, 'utf8'));
    found = { user: {}, hidden: {} };
    await curators(found);
    for (const id in old.user) if (old.user[id].h) {
      const e = found.user[id] = found.user[id] || { s: [], m: '', l: '', v: '', mt: false };
      if (e.s.indexOf('한패') === -1) e.s.push('한패');
      e.h = old.user[id].h;
    }
    fs.writeFileSync(CACHE, JSON.stringify(found));
  } else if (!process.env.FORCE && fs.existsSync(CACHE) && Date.now() - fs.statSync(CACHE).mtimeMs < Number(process.env.PATCH_CACHE_HOURS || 12) * 3600e3) {
    found = JSON.parse(fs.readFileSync(CACHE, 'utf8'));
    console.log('using cached patch data');
  } else {
    found = { user: {}, hidden: {} };
    await curators(found);
    await hanpe(found);
    fs.writeFileSync(CACHE, JSON.stringify(found));
  }
  let lo;
  if (process.env.KEEP_LOWS) { lo = {}; for (const g of data.games) if (g.lo || g.la || g.cur) lo[g.id] = { lo: g.lo, la: g.la, cur: g.cur }; console.log('keeping existing lows'); }
  else lo = await lows(data.games);
  const items = await storeItems(data.games);
  let up = 0, hid = 0, nlo = 0;
  for (const g of data.games) {
    if (g.kh) g.ko = 0; // undo a previous run's "official but unlisted" marking before re-deciding
    delete g.up; delete g.kh; delete g.lo; delete g.la; delete g.cur; delete g.ea; delete g.kv;
    const it = items[g.id];
    if (it) {
      g.ko = it.ko ? 1 : 0;              // Steam's own language list is the source of truth for official Korean
      if (it.ko && it.ko.voice) g.kv = 1;
      if (it.ea) g.ea = 1;
    }
    if (found.hidden[g.id] && !g.ko) { g.ko = 1; g.kh = 1; hid++; }
    const u = found.user[g.id];
    if (u && u.m) u.m = u.m.replace(/[\s,·]+$/, '').replace(/\s*님$/, '').replace(/[\s,·]+$/, '');
    if (u && !g.ko) { g.up = u; up++; }
    const l = lo[g.id];
    if (l) {
      if (l.lo) { g.lo = l.lo; nlo++; }
      if (l.la && OFFICIAL_NAMES.has(l.la.s)) g.la = l.la;
      if (l.cur && OFFICIAL_NAMES.has(l.cur.s) && l.cur.s !== 'Steam' && !g.f && l.cur.p < g.p) g.cur = l.cur;
    }
  }
  await resolveLinks(data.games);
  data.patchSources = CURATORS.map(c => ({ name: c.name, url: 'https://store.steampowered.com/curator/' + c.id + '/' })).concat([{ name: '한패', url: 'https://hanpe.net/' }]);
  const g2 = data.games;
  console.log('extras: user patch', up, '| hidden official', hid, '| steam lows', nlo, '| all-store lows', g2.filter(g => g.la).length,
    '| other store lower low', g2.filter(g => g.la && g.lo && g.la.p < g.lo.p).length, '| cheaper elsewhere now', g2.filter(g => g.cur).length,
    '| early access', g2.filter(g => g.ea).length, '| official korean', g2.filter(g => g.ko).length, '| korean voice', g2.filter(g => g.kv).length);
  return data;
}
// Turn IsThereAnyDeal redirect links into direct store product URLs (no affiliate wrappers), cached by link id
function cleanStoreUrl(raw) {
  let u;
  try { u = new URL(raw); } catch (e) { return ''; }
  const inner = u.searchParams.get('url') || u.searchParams.get('u');
  if (inner && /^https?:/.test(inner)) { try { u = new URL(inner); } catch (e) { return ''; } }
  const host = u.hostname, p = u.pathname;
  let m;
  if (/epicgames\.com$/.test(host) && (m = p.match(/\/p\/([^/?#]+)/))) return 'https://store.epicgames.com/ko/p/' + m[1];
  if (host === 'apps.microsoft.com' && (m = p.match(/\/detail\/([^/?#]+)/))) return 'https://apps.microsoft.com/detail/' + m[1] + '?hl=ko-KR&gl=KR';
  if (/battle\.net$/.test(host) && (m = p.match(/\/product\/([^/?#]+)/))) return 'https://kr.shop.battle.net/ko-kr/product/' + m[1];
  if (host === 'store.ubisoft.com' && p.length > 4) return 'https://store.ubisoft.com' + p;
  if (/(^|\.)ea\.com$/.test(host) && p.replace(/\/+$/, '').split('/').length > 3) return 'https://www.ea.com' + p;
  return '';
}
async function resolveLinks(games) {
  const CACHE = path.join(__dirname, '.cache-links.json');
  const cache = fs.existsSync(CACHE) ? JSON.parse(fs.readFileSync(CACHE, 'utf8')) : {};
  const hop = async url => {
    for (let i = 0; i < 4; i++) {
      try {
        const r = await fetch(url, { redirect: 'manual', headers: { 'User-Agent': 'Mozilla/5.0 (steam-price-rating site builder)' } });
        if (r.status >= 300 && r.status < 400) return r.headers.get('location') || '';
        if (r.status === 429) { await sleep(15000 * (i + 1)); continue; }
        return '';
      } catch (e) { await sleep(3000); }
    }
    return '';
  };
  let n = 0, fresh = 0;
  for (const g of games) {
    if (!g.cur || !g.cur.u) continue;
    const id = (g.cur.u.match(/itad\.link\/([^/?]+)/) || [])[1];
    if (!id) continue;
    if (!(id in cache)) {
      let loc = await hop('https://itad.link/' + id + '/');
      if (/isthereanydeal\.com\/link\//.test(loc)) loc = await hop(loc);
      cache[id] = cleanStoreUrl(loc);
      fresh++;
      if (fresh % 25 === 0) { fs.writeFileSync(CACHE, JSON.stringify(cache)); console.log('links resolved', fresh); }
      await sleep(250);
    }
    if (cache[id]) { g.cur.du = cache[id]; n++; }
    delete g.cur.u;
  }
  fs.writeFileSync(CACHE, JSON.stringify(cache));
  console.log('direct store links', n, '(newly resolved', fresh + ')');
}
module.exports = { extras, resolveLinks };
if (require.main === module) {
  (async () => {
    global.window = {};
    require(FILE);
    const data = window.STEAM_DATA;
    if (process.env.ONLY_LINKS) {
      // keep only official-store current offers, then resolve their direct store links
      for (const g of data.games) {
        if (g.cur && (!OFFICIAL_NAMES.has(g.cur.s) || g.cur.s === 'Steam')) delete g.cur;
        if (g.la && !OFFICIAL_NAMES.has(g.la.s)) delete g.la;
      }
      await resolveLinks(data.games);
    } else {
      await extras(data);
    }
    fs.writeFileSync(FILE, 'window.STEAM_DATA=' + JSON.stringify(data) + ';\n');
  })().catch(e => { console.error(e); process.exit(1); });
}
