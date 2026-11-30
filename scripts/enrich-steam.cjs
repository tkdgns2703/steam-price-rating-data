// Adds Korean support, Korean titles and Steam Deck compatibility to dist/games.js
const fs = require('fs');
const path = require('path');
const FILE = path.join(__dirname, '..', 'dist', 'games.js');
const LIMIT = Number(process.env.ENRICH_LIMIT || 5000);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const dec = s => s.replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&amp;/g,'&');
async function get(url, tries = 6) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
      if (r.ok) return await r.text();
      console.error('HTTP', r.status);
    } catch (e) { console.error('ERR', e.message); }
    await sleep(4000 * (i + 1));
  }
  throw new Error('failed ' + url);
}
async function pass(extra, onRow, wanted) {
  let found = 0;
  for (let start = 0; start < LIMIT; start += 100) {
    const url = 'https://store.steampowered.com/search/results/?query=&start=' + start + '&count=100&category1=998&cc=kr&infinite=1&json=1' + extra;
    const j = JSON.parse(await get(url));
    const rows = (j.results_html || '').split('<a href="https://store.steampowered.com/').slice(1);
    for (const row of rows) {
      const id = Number((row.match(/data-ds-appid="(\d+)"/) || [])[1]);
      if (id && wanted.has(id)) { onRow(id, row); found++; }
    }
    if (start % 1000 === 0) console.log('enrich', extra.split('&').pop(), start, found);
    if (!rows.length) break;
    await sleep(1100);
  }
}
async function enrich(data) {
  const byId = new Map(data.games.map(g => [g.id, g]));
  const ids = new Set(byId.keys());
  for (const g of data.games) { g.ko = 0; g.dk = 0; delete g.kn; }
  await pass('&l=koreana&supportedlang=koreana', (id, row) => {
    const g = byId.get(id); g.ko = 1;
    const kn = dec((row.match(/<span class="title">([\s\S]*?)<\/span>/) || [])[1] || '').trim();
    if (kn && kn !== g.n) g.kn = kn;
  }, ids);
  await pass('&l=english&deck_compatibility=3', id => { byId.get(id).dk = 3; }, ids);
  await pass('&l=english&deck_compatibility=2', id => { const g = byId.get(id); if (!g.dk) g.dk = 2; }, ids);
  return data;
}
module.exports = { enrich };
if (require.main === module) {
  (async () => {
    global.window = {};
    require(FILE);
    const data = await enrich(window.STEAM_DATA);
    fs.writeFileSync(FILE, 'window.STEAM_DATA=' + JSON.stringify(data) + ';\n');
    const g = data.games;
    console.log('done ko', g.filter(x => x.ko).length, 'kn', g.filter(x => x.kn).length, 'deck3', g.filter(x => x.dk === 3).length, 'deck2', g.filter(x => x.dk === 2).length);
  })().catch(e => { console.error(e); process.exit(1); });
}
