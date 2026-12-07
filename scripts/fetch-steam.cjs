// Collects Steam store search results (KRW) into dist/games.js
const fs = require('fs');
const path = require('path');
const TOTAL = Number(process.argv[2] || 5000);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const dec = s => s.replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&amp;/g,'&');
async function get(url, tries = 5) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0', 'Accept-Language': 'en-US' } });
      if (r.ok) return await r.text();
      console.error('HTTP', r.status, url);
    } catch (e) { console.error('ERR', e.message); }
    await sleep(3000 * (i + 1));
  }
  throw new Error('failed ' + url);
}
const MONTHS = {Jan:1,Feb:2,Mar:3,Apr:4,May:5,Jun:6,Jul:7,Aug:8,Sep:9,Oct:10,Nov:11,Dec:12};
async function fetchPopularity() {
  const url = 'https://api.steampowered.com/ISteamChartsService/GetMostPlayedGames/v1/';
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const { response } = await res.json();
    const ranks = response.ranks.slice().sort((a, b) => a.rank - b.rank).map(row => row.appid);
    if (!Number.isSafeInteger(response.rollup_date) || ranks.length !== 100 ||
        new Set(ranks).size !== ranks.length || !ranks.every(id => Number.isSafeInteger(id) && id > 0)) {
      throw new Error('unexpected Steam chart response');
    }
    return { date: response.rollup_date, ranks };
  } catch (error) {
    console.warn('Steam popularity:', error.message);
    return null;
  }
}
function parseDate(s) {
  s = s.trim();
  let m = s.match(/^(\d{1,2}) (\w{3}),? (\d{4})$/);
  if (m && MONTHS[m[2]]) return m[3] + '-' + String(MONTHS[m[2]]).padStart(2,'0') + '-' + m[1].padStart(2,'0');
  m = s.match(/^(\w{3}) (\d{1,2}),? (\d{4})$/);
  if (m && MONTHS[m[1]]) return m[3] + '-' + String(MONTHS[m[1]]).padStart(2,'0') + '-' + m[2].padStart(2,'0');
  m = s.match(/(\d{4})/);
  return m ? m[1] : '';
}
function parse(html) {
  const out = [];
  const rows = html.split('<a href="https://store.steampowered.com/').slice(1);
  for (const row of rows) {
    const appid = (row.match(/data-ds-appid="(\d+)"/) || [])[1];
    if (!appid || row.includes('data-ds-bundleid') || row.includes('data-ds-packageid')) continue;
    const name = dec((row.match(/<span class="title">([\s\S]*?)<\/span>/) || [])[1] || '').trim();
    const tags = JSON.parse((row.match(/data-ds-tagids="(\[[^\]]*\])"/) || [])[1] || '[]');
    // Steam content descriptors: 1 some nudity/sexual, 2 violence/gore, 3 adult-only sexual, 4 frequent nudity/sexual, 5 general mature
    const descs = JSON.parse((row.match(/data-ds-descids="(\[[^\]]*\])"/) || [])[1] || '[]');
    const img = (row.match(/<img src="([^"]+)"/) || [])[1] || '';
    const released = parseDate((row.match(/<div class="search_released[^"]*">([\s\S]*?)<\/div>/) || [])[1] || '');
    const tip = dec((row.match(/search_review_summary[^"]*" data-tooltip-html="([^"]*)"/) || [])[1] || '');
    const rm = tip.match(/(\d+)% of the ([\d,]+) user reviews/);
    const label = tip.split('<br>')[0] || '';
    const priceFinal = Number((row.match(/data-price-final="(\d+)"/) || [])[1] || 0) / 100;
    const discount = Number((row.match(/data-discount="(\d+)"/) || [])[1] || 0);
    const origTxt = (row.match(/<div class="discount_original_price">([^<]*)<\/div>/) || [])[1];
    const orig = origTxt ? Number(origTxt.replace(/[^\d]/g, '')) : priceFinal;
    const finalTxt = (row.match(/<div class="discount_final_price[^"]*">([^<]*)<\/div>/) || [])[1] || '';
    if (!finalTxt.trim()) continue; // not purchasable in the KR store
    const free = /free/i.test(finalTxt);
    const shownPrice = Number(finalTxt.replace(/[^\d]/g, '')) || priceFinal;
    const plat = ['win','mac','linux'].filter(p => row.includes('platform_img ' + p));
    out.push({ id: Number(appid), n: name, p: free ? 0 : shownPrice, o: origTxt ? orig : (free ? 0 : shownPrice), d: discount, f: free ? 1 : 0,
      r: rm ? Number(rm[1]) : null, c: rm ? Number(rm[2].replace(/,/g, '')) : 0, l: label,
      t: tags, ds: descs.length ? descs : undefined, rel: released, img: img.replace(/\?t=\d+$/, ''), pl: plat });
  }
  return out;
}
(async () => {
  const popularityRequest = fetchPopularity();
  const seen = new Map();
  for (let start = 0; start < TOTAL; start += 100) {
    const url = 'https://store.steampowered.com/search/results/?query=&start=' + start + '&count=100&category1=998&cc=kr&l=english&infinite=1&json=1';
    const j = JSON.parse(await get(url));
    const items = parse(j.results_html || '');
    for (const it of items) if (!seen.has(it.id)) seen.set(it.id, it);
    if (start % 1000 === 0) console.log('search', start, seen.size);
    if (!items.length) break;
    await sleep(1200);
  }
  const tagJson = JSON.parse(await get('https://store.steampowered.com/tagdata/populartags/koreana'));
  const used = new Set([...seen.values()].flatMap(g => g.t));
  const tagNames = {};
  for (const t of tagJson) if (used.has(t.tagid)) tagNames[t.tagid] = t.name;
  const data = { updated: new Date().toISOString(), tags: tagNames, games: [...seen.values()] };
  const out = process.env.DATA_JSON ? path.resolve(process.env.DATA_JSON) : null;
  const popularity = await popularityRequest;
  if (popularity) data.popularity = popularity;
  else if (out && fs.existsSync(out)) {
    const previous = JSON.parse(fs.readFileSync(out, 'utf8'));
    if (previous.popularity) data.popularity = previous.popularity;
  }
  await require('./enrich-steam.cjs').enrich(data);
  await require('./extras-steam.cjs').extras(data);
  if (data.games.length < 3000) {
    // Steam probably blocked or changed its markup; keep the last good data instead of publishing a broken file
    console.error('only', data.games.length, 'games collected, not writing output');
    process.exit(1);
  }
  if (out) {
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, JSON.stringify(data));
  } else {
    fs.writeFileSync(path.join(__dirname, '..', 'dist', 'games.js'), 'window.STEAM_DATA=' + JSON.stringify(data) + ';\n');
  }
  console.log('done', data.games.length, 'games', Object.keys(tagNames).length, 'tags');
})().catch(e => { console.error(e); process.exit(1); });
