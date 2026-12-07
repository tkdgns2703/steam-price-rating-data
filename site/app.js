(function () {
  'use strict';
  // Latest data is refreshed daily by GitHub Actions; the bundled games.js is only a fallback.
  var DATA_URL = 'https://raw.githubusercontent.com/tkdgns2703/steam-price-rating-data/main/data/games.json';
  var started = false;
  function boot(d) { if (started) return; started = true; start(d); }
  function fallback() {
    if (started) return;
    if (window.STEAM_DATA) return boot(window.STEAM_DATA);
    var s = document.createElement('script');
    s.src = 'games.js';
    s.onload = function () { boot(window.STEAM_DATA || { games: [], tags: {}, updated: null }); };
    s.onerror = function () { boot({ games: [], tags: {}, updated: null }); };
    document.head.appendChild(s);
  }
  var ctrl = window.AbortController ? new AbortController() : null;
  var timer = setTimeout(function () { if (ctrl) ctrl.abort(); fallback(); }, 10000);
  fetch(DATA_URL, { cache: 'no-cache', signal: ctrl ? ctrl.signal : undefined })
    .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(function (d) {
      clearTimeout(timer);
      if (!d || !d.games || d.games.length < 1000) throw new Error('bad data');
      boot(d);
    })
    .catch(function () { clearTimeout(timer); fallback(); });

  function start(DATA) {
  var TAGS = DATA.tags;
  var chart = DATA.popularity;
  var bundledChart = window.STEAM_POPULARITY;
  if (bundledChart && (!chart || bundledChart.date > chart.date)) chart = bundledChart;
  var popularityRanks = new Map((chart ? chart.ranks : []).map(function (id, index) { return [id, index + 1]; }));
  var PRIOR_PCT = 75, PRIOR_N = 200, PRICE_CAP = 100000, PAGE = 40;
  var UPDATED = DATA.updated ? new Date(DATA.updated) : new Date();
  var THIS_YEAR = UPDATED.getFullYear();
  var ADULT_TAGS = [9130, 12095];
  // Steam tags that describe a genre (descriptors like "싱글 플레이어" or "귀여운" are left out)
  var GENRE_NAMES = ('액션,어드벤처,RPG,전략,시뮬레이션,캐주얼,퍼즐,공포,슈팅,1인칭 슈팅,3인칭 슈팅,경영,샌드박스,오픈 월드,생존,로그라이크,로그라이트,' +
    '액션 로그라이크,로그라이크 덱빌딩,액션 RPG,JRPG,CRPG,파티 기반 RPG,전술 RPG,전략 RPG,MMORPG,MMO,액션 어드벤처,플랫폼,2D 플랫폼,3D 플랫폼,' +
    '퍼즐 플랫폼,정밀 플랫폼,메트로배니아,소울라이크,핵 앤 슬래시,비주얼 노벨,연애 시뮬레이션,생활 시뮬레이션,농장 시뮬레이션,자동차 시뮬레이션,' +
    '우주 시뮬레이션,걷기 시뮬레이션,몰입형 시뮬레이션,직업 시뮬레이션,의학 시뮬레이션,취미 시뮬레이션,정치 시뮬레이션,개척 시뮬레이션,도시 건설,' +
    '기지 건설,건설,자동화,타워 디펜스,턴제 전략,턴제 전술,턴제 전투,실시간 전략,실시간 전술,대전략,4X,전쟁 게임,카드 게임,카드 배틀,덱빌딩,' +
    '트레이딩 카드 게임,보드게임,격투,2D 격투,3D 격투,비뎀업,레이싱,전투 레이싱,스포츠,축구,골프,야구,복싱,리듬,탄막 지옥,슛뎀업,아케이드,핀볼,' +
    '인크리멘탈,아이들러,숨은 그림 및 물체,포인트 앤드 클릭,쌍방향 소설,자신이 선택하는 모험,탐험,잠입,생존 공포,심리적 공포,오토 배틀러,배틀 로얄,' +
    '익스트랙션 슈터,히어로 슈팅,아레나 슈팅,탑다운 슈팅,트윈 스틱 슈팅,약탈 슈팅,부머 슈팅,레일 슈팅,던전 크롤러,방 탈출,추리,미스터리 던전,' +
    '파티 게임,소셜 디덕션,MOBA,무쌍,스펙터클 파이터,캐릭터 액션 게임,액션 RTS,크래프팅,오픈 월드 생존 제작,가게 운영,요리,낚시,사냥,상식 퀴즈,' +
    '낱말 게임,타자,블록 낙하,매치 3,러너,생명체 수집,신 게임,자원관리').split(',');
  var GENRE_IDS = {};
  Object.keys(TAGS).forEach(function (id) { if (GENRE_NAMES.indexOf(TAGS[id]) !== -1) GENRE_IDS[id] = 1; });
  var PRICE_STEPS = [0, 1000, 2000, 3000, 5000, 7000, 10000, 15000, 20000, 25000, 30000, 40000, 50000, 60000, 70000, 80000, 100000, 150000, -1];
  var TIER = {
    'Overwhelmingly Positive': [9, '압도적으로 긍정적'], 'Very Positive': [8, '매우 긍정적'], 'Positive': [7, '긍정적'],
    'Mostly Positive': [6, '대체로 긍정적'], 'Mixed': [5, '복합적'], 'Mostly Negative': [4, '대체로 부정적'],
    'Negative': [3, '부정적'], 'Very Negative': [2, '매우 부정적'], 'Overwhelmingly Negative': [1, '압도적으로 부정적']
  };
  var KEYS = {
    value:    { label: '가성비 점수', def: 'desc', w: ['높은 순', '낮은 순'] },
    tier:     { label: '평가 등급', def: 'desc', w: ['높은 순', '낮은 순'] },
    adj:      { label: '보정 평가', def: 'desc', w: ['높은 순', '낮은 순'] },
    pct:      { label: '긍정 비율', def: 'desc', w: ['높은 순', '낮은 순'] },
    price:    { label: '가격', def: 'asc', w: ['비싼 순', '싼 순'] },
    discount: { label: '할인율', def: 'desc', w: ['큰 순', '작은 순'] },
    reviews:  { label: '리뷰 수', def: 'desc', w: ['많은 순', '적은 순'] },
    popularity: { label: '스팀 인기 순위', def: 'asc', w: ['하위부터', '상위부터'] },
    date:     { label: '출시일', def: 'desc', w: ['최신 순', '오래된 순'] },
    lowgap:   { label: '역대 최저가 근접', def: 'asc', w: ['먼 순', '가까운 순'] },
    name:     { label: '이름', def: 'asc', w: ['역순', '가나다 순'] }
  };
  var PLATFORMS = [['win', '윈도우'], ['mac', '맥'], ['linux', '리눅스']];
  var PLATFORM_ICONS = {
    win: '<g class="platform-windows"><rect x="2" y="2" width="9" height="9" rx="1"/><rect x="13" y="2" width="9" height="9" rx="1"/>' +
      '<rect x="2" y="13" width="9" height="9" rx="1"/><rect x="13" y="13" width="9" height="9" rx="1"/></g>',
    mac: '<path fill="currentColor" d="M17 1c.2 2.4-1.9 4.8-4.3 4.8C12.6 3.5 14.5 1.4 17 1zm3.5 8.2a4.6 4.6 0 0 0 1.3 8.1c-.9 2.2-2.6 5.2-4.7 5.2-1.3 0-1.9-.8-3.6-.8s-2.3.8-3.6.8c-2.3 0-4.7-4-5.3-6.9C3.5 11 5.6 7 9 7c1.6 0 2.6.9 3.8.9 1.2 0 2.2-1 4.1-1 1.4 0 2.7.7 3.6 2.3z"/>'
  };
  function platformIcon(key) {
    if (key === 'linux') return '<img class="platform-icon platform-tux" src="tux.svg" alt="" aria-hidden="true">';
    return '<svg class="platform-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + PLATFORM_ICONS[key] + '</svg>';
  }
  var GROUPS = [
    { key: 'plat', label: '플랫폼', multi: true, opts: PLATFORMS },
    { key: 'deck', label: '스팀덱', opts: [['', '전체'], ['3', '인증'], ['2', '플레이 가능 이상']] },
    { key: 'ko', label: '한국어', opts: [['', '전체'],
      ['1', '공식 한국어', '스팀 공식 언어 목록에 한국어가 있는 게임 + 큐레이터가 게임 안 공식 한국어를 확인한 게임'],
      ['2', '한국어로 플레이 가능', '공식 한국어 게임과 유저 한글 패치 게임을 합친 목록'],
      ['3', '유저 패치 (공식 없음)', '공식 한국어가 없고, 스팀 큐레이터 4곳이나 한패에 유저 한글 패치가 등록된 게임']] },
    { key: 'atl', label: '역대 최저가', opts: [['', '전체'], ['1', '지금 스팀 역대 최저가'], ['10', '스팀 최저가 +10% 이내'],
      ['else', '다른 공식 상점이 더 쌈', '에픽게임즈, EA 앱, 유비소프트, MS 스토어, 배틀넷 중 지금 스팀보다 싼 곳이 있는 게임']] },
    { key: 'ea', label: '출시 상태', opts: [['', '전체'], ['0', '정식 출시'], ['1', '앞서 해보기']] },
    { key: 'disc', label: '할인', opts: [['', '전체'], ['1', '할인 중'], ['50', '50%+'], ['75', '75%+'], ['90', '90%+']] },
    { key: 'reviews', label: '리뷰 수', opts: [['', '전체'], ['500', '500+'], ['2000', '2천+'], ['10000', '1만+'], ['50000', '5만+']] },
    { key: 'year', label: '출시', opts: [['', '전체'], ['this', THIS_YEAR + '년'], ['3y', '최근 3년'], ['2020', '2020년~'], ['2010s', '2010년대'], ['old', '2010년 전']] }
  ];
  var DEFAULTS = { s: 'value.desc,reviews.desc', weight: 60, q: '', tag: '', pmin: 0, pmax: -1, rating: 0, plat: '', deck: '', ko: '', atl: '', ea: '',
    disc: '', reviews: '500', year: '', hideFree: true, hideAdult: true, view: 'card', preset: 'value' };
  var PRESETS = [
    { id: 'value', label: '가성비 종합 점수', s: 'value.desc,reviews.desc' },
    { id: 'popular', label: '스팀 인기순', s: 'popularity.asc,reviews.desc' },
    { id: 'goodcheap', label: '평 좋은데 싼 순', s: 'tier.desc,price.asc,reviews.desc' },
    { id: 'sale', label: '많이 깎인 순', s: 'discount.desc,adj.desc' },
    { id: 'atl', label: '역대 최저가 근접', s: 'lowgap.asc,value.desc' },
    { id: 'best', label: '평가 최고', s: 'adj.desc,price.asc' },
    { id: 'new', label: '최신 출시 순', s: 'date.desc,adj.desc' }
  ];

  /* ---------- search index ---------- */
  var ROMAN = { ii: '2', iii: '3', iv: '4', v: '5', vi: '6', vii: '7', viii: '8', ix: '9', x: '10', xi: '11', xii: '12', xiii: '13' };
  // Korean names and nicknames Korean players type, mapped to the English store names
  var ALIAS = {
    '사이버펑크': 'cyberpunk', '사펑': 'cyberpunk', '엘든링': 'elden ring', '엘링': 'elden ring', '배그': 'pubg', '배틀그라운드': 'pubg',
    '레데리': 'red dead redemption', '레드데드': 'red dead redemption', '지티에이': 'grand theft auto', '그랜드테프트오토': 'grand theft auto',
    '발더스게이트': 'baldurs gate', '발게': 'baldurs gate', '위쳐': 'witcher', '스타듀밸리': 'stardew valley', '스듀': 'stardew valley',
    '테라리아': 'terraria', '몬헌': 'monster hunter', '몬스터헌터': 'monster hunter', '다크소울': 'dark souls', '닼소': 'dark souls',
    '세키로': 'sekiro', '할로우나이트': 'hollow knight', '할나': 'hollow knight', '하데스': 'hades', '데스스트랜딩': 'death stranding',
    '호라이즌': 'horizon', '갓오브워': 'god of war', '스파이더맨': 'spider man', '바이오하자드': 'resident evil', '레지던트이블': 'resident evil',
    '철권': 'tekken', '스트리트파이터': 'street fighter', '문명': 'civilization', '심즈': 'sims', '팰월드': 'palworld', '팔월드': 'palworld',
    '헬다이버즈': 'helldivers', '헬다': 'helldivers', '발헤임': 'valheim', '러스트': 'rust', '리썰컴퍼니': 'lethal company', '리썰': 'lethal company',
    '데바데': 'dead by daylight', '데드바이데이라이트': 'dead by daylight', '에이펙스': 'apex legends', '에펙': 'apex legends',
    '카스': 'counter strike', '카운터스트라이크': 'counter strike', '도타': 'dota', '폴아웃': 'fallout', '스카이림': 'skyrim', '엘더스크롤': 'elder scrolls',
    '배틀필드': 'battlefield', '배필': 'battlefield', '콜오브듀티': 'call of duty', '콜옵': 'call of duty', '포르자': 'forza', '니어': 'nier',
    '파판': 'final fantasy', '파이널판타지': 'final fantasy', '드퀘': 'dragon quest', '드래곤퀘스트': 'dragon quest', '페르소나': 'persona',
    '용과같이': 'like a dragon|yakuza', '데빌메이크라이': 'devil may cry', '데메크': 'devil may cry', '뱀서': 'vampire survivors',
    '뱀파이어서바이버': 'vampire survivors', '발라트로': 'balatro', '슬더스': 'slay the spire', '슬레이더스파이어': 'slay the spire',
    '돈스타브': 'dont starve', '컵헤드': 'cuphead', '셀레스트': 'celeste', '언더테일': 'undertale', '데드셀': 'dead cells', '아이작': 'isaac',
    '림월드': 'rimworld', '팩토리오': 'factorio', '새티스팩토리': 'satisfactory', '시티즈스카이라인': 'cities skylines', '유로트럭': 'euro truck',
    '서브노티카': 'subnautica', '노맨즈스카이': 'no mans sky', '스타필드': 'starfield', '어쌔신크리드': 'assassins creed', '어크': 'assassins creed',
    '파크라이': 'far cry', '레식': 'rainbow six', '레인보우식스': 'rainbow six', '고스트오브쓰시마': 'ghost of tsushima', '포탈': 'portal',
    '하프라이프': 'half life', '레포데': 'left 4 dead', '레프트포데드': 'left 4 dead', '워프레임': 'warframe', '로켓리그': 'rocket league',
    '오버쿡': 'overcooked', '잇테이크투': 'it takes two', '스플릿픽션': 'split fiction', '디아블로': 'diablo', '워해머': 'warhammer',
    '토탈워': 'total war', '크킹': 'crusader kings', '크루세이더킹즈': 'crusader kings', '유로파': 'europa universalis', '하츠오브아이언': 'hearts of iron',
    '호이': 'hearts of iron', '스텔라리스': 'stellaris', '좀보이드': 'project zomboid', '프로젝트좀보이드': 'project zomboid', '그린헬': 'green hell',
    '포레스트': 'the forest|sons of the forest', '아머드코어': 'armored core', '킹덤컴': 'kingdom come', '바이오쇼크': 'bioshock',
    '보더랜드': 'borderlands', '디비전': 'division', '둠': 'doom', '울트라킬': 'ultrakill', '드래곤볼': 'dragon ball', '나루토': 'naruto',
    '원피스': 'one piece', '궤적': 'trails', '아틀리에': 'atelier', '아트리에': 'atelier', '페이데이': 'payday', '데스티니': 'destiny',
    '워썬더': 'war thunder', '월탱': 'world of tanks', '스텔라블레이드': 'stellar blade', '마블': 'marvel', '로보캅': 'robocop',
    '피파': 'ea sports fc', '젤다': 'zelda', '메탈기어': 'metal gear', '사일런트힐': 'silent hill', '데드스페이스': 'dead space',
    '마인크래프트': 'minecraft', '팩맨': 'pac man', '소닉': 'sonic', '록맨': 'mega man', '메가맨': 'mega man', '옥토패스': 'octopath',
    '킹덤하츠': 'kingdom hearts', '니드포스피드': 'need for speed', '니포스': 'need for speed', '더크루': 'the crew', '포르자호라이즌': 'forza horizon'
  };
  var CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
  function toks(s) {
    return String(s || '').normalize('NFKC').toLowerCase()
      .replace(/['’\u0060]/g, '').replace(/[™®©]/g, '')
      .replace(/[^0-9a-z\u3131-\u318e\uac00-\ud7a3\u3040-\u30ff\u4e00-\u9fff]+/g, ' ')
      .trim().split(/\s+/).filter(Boolean).map(function (t) { return ROMAN[t] || t; });
  }
  function initials(t) { return t.map(function (w) { return /^\d+$/.test(w) ? w : w.charAt(0); }).join(''); }
  function choseong(s) {
    var out = '';
    for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i) - 0xac00; if (c >= 0 && c < 11172) out += CHO.charAt(Math.floor(c / 588)); }
    return out;
  }
  function buildIndex(g) {
    var fields = [g.n, g.kn].filter(Boolean).map(function (name) {
      var t = toks(name), t2 = t[0] === 'the' ? t.slice(1) : t;
      return { t: t, c: t.join(''), a: initials(t), a2: initials(t2) };
    });
    return { f: fields, cho: g.kn ? choseong(g.kn.replace(/\s+/g, '')) : '',
      tags: g.t.map(function (x) { return TAGS[x] ? toks(TAGS[x]).join('') : ''; }) };
  }
  function lev1(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return false;
    var prev = [], cur, i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      cur = [i]; var rowMin = i;
      for (j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1));
        if (cur[j] < rowMin) rowMin = cur[j];
      }
      if (rowMin > max) return false;
      prev = cur;
    }
    return prev[b.length] <= max;
  }
  // query variants: as typed, plus English names for known Korean nicknames ("위쳐3" -> "witcher 3")
  function queryVariants(q) {
    var t = toks(q), c = t.join(''), out = [{ t: t, c: c }];
    Object.keys(ALIAS).forEach(function (k) {
      if (c.indexOf(k) === 0) {
        var rest = c.slice(k.length);
        ALIAS[k].split('|').forEach(function (en) { var tt = toks(en + (rest ? ' ' + rest : '')); out.push({ t: tt, c: tt.join(''), alias: true }); });
      }
    });
    return out;
  }
  function matchScore(g, vs, qraw) {
    var ix = g.ix, best = 0;
    vs.forEach(function (v) {
      if (!v.c) return;
      ix.f.forEach(function (f) {
        var s = 0;
        if (f.c === v.c) s = 100;
        else if (f.c.indexOf(v.c) === 0) s = 90;
        else if (v.t.every(function (qt) { return f.t.some(function (nt) { return nt.indexOf(qt) === 0; }); })) s = 80;
        else if (v.c.length >= 2 && (f.a.indexOf(v.c) === 0 || f.a2.indexOf(v.c) === 0)) s = 75;
        else if (v.c.length >= 4 && f.t.some(function (nt) { return nt.indexOf(v.c) !== -1; })) s = 45;
        else if (v.t.every(function (qt) {
          if (qt.length < 4 || !/^[a-z]+$/.test(qt)) return f.t.some(function (nt) { return nt.indexOf(qt) === 0; });
          var max = qt.length >= 8 ? 2 : 1;
          return f.t.some(function (nt) { return lev1(qt, nt.slice(0, qt.length + 1), max) || lev1(qt, nt, max); });
        })) s = (f.t[0] && (lev1(v.t[0], f.t[0].slice(0, v.t[0].length + 1), 2) || lev1(v.t[0], f.t[0], 2))) ? 37 : 35;
        if (v.alias && s) s -= 2;
        if (s > best) best = s;
      });
      if (!best && v.c.length >= 2 && ix.tags.indexOf(v.c) !== -1) best = 20;
    });
    if (!best && /^[\u3131-\u314e]{2,}$/.test(qraw) && ix.cho.indexOf(qraw) !== -1) best = 60;
    return best;
  }

  var SHOP_KO = { 'Steam': '스팀', 'Epic Game Store': '에픽게임즈', 'EA Store': 'EA 앱', 'Ubisoft Store': '유비소프트', 'Microsoft Store': 'MS 스토어', 'Blizzard': '배틀넷' };
  var games = DATA.games.map(function (g) {
    // Older price snapshots may include stores outside the current comparison.
    if (g.la && !Object.prototype.hasOwnProperty.call(SHOP_KO, g.la.s)) g = Object.assign({}, g, { la: null });
    if (g.cur && !Object.prototype.hasOwnProperty.call(SHOP_KO, g.cur.s)) g = Object.assign({}, g, { cur: null });
    var adj = g.r == null ? null : (g.r * g.c + PRIOR_PCT * PRIOR_N) / (g.c + PRIOR_N);
    var t = TIER[g.l] || [0, ''];
    return Object.assign({}, g, {
      adj: adj,
      ps: g.f ? 1 : Math.max(0, 1 - Math.log10(g.p / 1000 + 1) / Math.log10(PRICE_CAP / 1000 + 1)),
      rs: adj == null ? null : Math.min(1, Math.max(0, (adj - 50) / 50)),
      tierN: g.r == null ? null : t[0], tierKo: t[1],
      // Steam content descriptors 3 (adult only sexual) / 4 (frequent nudity or sexual content); tags only as a fallback for older data
      // anonymous Steam search already drops adult-only titles, so: hentai tag, sexual content as the defining tag, or descriptors 3/4
      adult: g.t.indexOf(9130) !== -1 || g.t[0] === 12095 || !!(g.ds && (g.ds.indexOf(3) !== -1 || g.ds.indexOf(4) !== -1)),
      year: g.rel ? Number(g.rel.slice(0, 4)) : null,
      gap: g.lo && g.lo.p > 0 && !g.f ? g.p / g.lo.p : null,
      disp: g.kn || g.n,
      genres: g.t.filter(function (t) { return GENRE_IDS[t]; }).slice(0, 3),
      ix: buildIndex(g)
    });
  });

  var $ = function (id) { return document.getElementById(id); };
  var el = { presets: $('presets'), chain: $('chain'), weight: $('weight'), weightLabel: $('weightLabel'), groups: $('groups'),
    q: $('q'), tagSel: $('tagSel'), tagPop: $('tagPop'), tagQ: $('tagQ'), tagList: $('tagList'), hideFree: $('hideFree'), hideAdult: $('hideAdult'), results: $('results'), more: $('more'),
    count: $('count'), order: $('order'), empty: $('empty'), facts: $('facts'), searchHint: $('searchHint'),
    pminR: $('pminR'), pmaxR: $('pmaxR'), pmin: $('pmin'), pmax: $('pmax'), priceFill: $('priceFill'), priceLabel: $('priceLabel'),
    rating: $('rating'), ratingLabel: $('ratingLabel'), mobileTools: $('mobileTools'), mobileResults: $('mobileResults'), resultStatus: $('resultStatus') };
  var state = Object.assign({}, DEFAULTS);
  var filtered = [], shown = 0;
  var lastQ = null;
  var tagIndex = [], popularTags = [], tagActive = 0, tagHideTimer = null;
  function selTags() { return state.tag ? String(state.tag).split(',').filter(Boolean) : []; }
  var won = function (n) { return '₩' + Math.round(n).toLocaleString('ko-KR'); };
  var num = function (n) { return n.toLocaleString('ko-KR'); };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

  function sorts() {
    return state.s.split(',').map(function (x) { var p = x.split('.'); return { k: p[0], d: p[1] === 'asc' ? 'asc' : 'desc' }; })
      .filter(function (x) { return KEYS[x.k]; }).slice(0, 3);
  }
  function setSorts(list) { state.s = list.map(function (x) { return x.k + '.' + x.d; }).join(','); }

  /* ---------- setup ---------- */
  function setup() {
    var onSale = games.filter(function (g) { return g.d > 0; }).length;
    var ko = games.filter(function (g) { return g.ko; }).length;
    var up = games.filter(function (g) { return g.up; }).length;
    var atl = games.filter(function (g) { return g.gap != null && g.gap <= 1; }).length;
    el.facts.innerHTML = ['스팀 한국 스토어 ' + UPDATED.toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' }) + ' 기준',
      '인기 게임 ' + num(games.length) + '개', '할인 중 ' + num(onSale) + '개', '지금 스팀 역대 최저가 ' + num(atl) + '개', '공식 한국어 ' + num(ko) + '개', '유저 한글 패치 ' + num(up) + '개']
      .map(function (t) { return '<li>' + t + '</li>'; }).join('');
    el.presets.innerHTML = PRESETS.map(function (p) { return '<button type="button" class="chip" data-preset="' + p.id + '">' + p.label + '</button>'; }).join('');

    var opts = Object.keys(KEYS).map(function (k) { return '<option value="' + k + '">' + KEYS[k].label + '</option>'; }).join('');
    el.chain.innerHTML = [0, 1, 2].map(function (i) {
      return '<label for="sk' + i + '">' + (i + 1) + '차</label>' +
        '<select id="sk' + i + '" data-i="' + i + '">' + (i ? '<option value="">없음</option>' : '') + opts + '</select>' +
        '<button type="button" class="chip dir" id="sd' + i + '" data-i="' + i + '"></button>';
    }).join('');

    el.groups.innerHTML = GROUPS.map(function (g) {
      return '<div class="group"><span class="glabel">' + g.label + '</span><div class="chips" data-group="' + g.key + '">' +
        (g.multi ? '<button type="button" class="chip" data-v="">전체</button>' : '') +
        g.opts.map(function (o) {
          var platform = g.key === 'plat';
          var title = platform ? o[1] : o[2];
          var label = platform ? platformIcon(o[0]) + '<span class="platform-label">' + o[1] + '</span>' : o[1];
          return '<button type="button" class="chip" data-v="' + o[0] + '"' + (title ? ' title="' + title + '"' : '') + '>' + label + '<span class="n"></span></button>';
        }).join('') +
        '</div></div>';
    }).join('');

    el.pminR.max = el.pmaxR.max = PRICE_STEPS.length - 1;

    var freq = {};
    games.forEach(function (g) { g.t.forEach(function (t) { if (TAGS[t]) freq[t] = (freq[t] || 0) + 1; }); });
    tagIndex = Object.keys(freq).filter(function (t) { return freq[t] >= 3; }).map(function (t) {
      var tt = toks(TAGS[t]);
      return { id: t, name: TAGS[t], t: tt, c: tt.join(''), cho: choseong(TAGS[t].replace(/\s+/g, '')), n: freq[t] };
    }).sort(function (a, b) { return b.n - a.n; });
    // hand-picked quick picks: main genres plus how you play
    var POP = ['액션', 'RPG', '전략', '시뮬레이션', '어드벤처', '캐주얼', '퍼즐', '공포', '오픈 월드', '생존', '로그라이크', '협동', '멀티플레이어', '싱글 플레이어', '비주얼 노벨', '경영'];
    popularTags = POP.map(function (n) { var x = tagIndex.filter(function (y) { return y.name === n; })[0]; return x && x.id; }).filter(Boolean);

    readHash();
    bind();
    bindRecommendations();
    apply(false);
  }

  function bindMobileLayout(commitPendingPrice) {
    var dialog = $('mobileFilters');
    if (typeof dialog.showModal !== 'function') return;
    var narrow = window.matchMedia('(max-width: 767px)');
    var panel = $('filterPanel');
    var searchHome = $('desktopSearch');
    var searchBar = $('mobileSearch');
    var sheet = $('mobileFiltersBody');
    var opener = $('openFilters');

    function placeControls() {
      el.mobileTools.hidden = !narrow.matches;
      searchHome.hidden = narrow.matches;
      if (narrow.matches) {
        searchBar.append(el.q);
        sheet.append(panel);
      } else {
        if (dialog.open) dialog.close();
        searchHome.append(el.q);
        $('layout').prepend(panel);
      }
    }

    opener.addEventListener('click', function () {
      dialog.returnValue = '';
      dialog.showModal();
    });
    dialog.addEventListener('submit', commitPendingPrice);
    dialog.addEventListener('close', function () {
      if (!narrow.matches || dialog.returnValue !== 'results') return;
      el.resultStatus.focus({ preventScroll: true });
      el.resultStatus.scrollIntoView({ block: 'start' });
    });
    if (narrow.addEventListener) narrow.addEventListener('change', placeControls);
    else narrow.addListener(placeControls);
    placeControls();
  }

  function readHash() {
    var p = new URLSearchParams(location.hash.slice(1));
    Object.keys(DEFAULTS).forEach(function (k) {
      if (!p.has(k)) return;
      var v = p.get(k), d = DEFAULTS[k];
      state[k] = typeof d === 'boolean' ? v === '1' : typeof d === 'number' ? Number(v) || 0 : v;
    });
    if (p.has('pmax') && p.get('pmax') === '-1') state.pmax = -1;
    if (state.view !== 'list') state.view = 'card';
    if (!sorts().length) state.s = DEFAULTS.s;
  }
  function writeHash() {
    var p = new URLSearchParams();
    Object.keys(DEFAULTS).forEach(function (k) {
      if (state[k] === DEFAULTS[k]) return;
      p.set(k, typeof state[k] === 'boolean' ? (state[k] ? '1' : '0') : state[k]);
    });
    var s = p.toString();
    history.replaceState(null, '', s ? '#' + s : location.pathname + location.search);
  }

  /* ---------- filtering ---------- */
  function passes(g, skip) {
    if (state.q.trim() && !g._m) return false;
    if (state.tag && skip !== 'tag') {
      var tagNeed = selTags();
      for (var ti = 0; ti < tagNeed.length; ti++) if (g.t.indexOf(Number(tagNeed[ti])) === -1) return false;
    }
    if (state.hideAdult && g.adult) return false;
    if (state.hideFree && g.f && !state.q.trim()) return false; // a name search shows free games too
    if (g.p < state.pmin) return false;
    if (state.pmax >= 0 && g.p > state.pmax) return false;
    if (state.rating && (g.r == null || g.r < state.rating)) return false;
    if (skip !== 'plat' && state.plat) {
      var need = state.plat.split(',');
      for (var i = 0; i < need.length; i++) if (g.pl.indexOf(need[i]) === -1) return false;
    }
    if (skip !== 'deck' && state.deck && (g.dk || 0) < Number(state.deck)) return false;
    if (skip !== 'ko' && state.ko && !optOk(g, 'ko', state.ko)) return false;
    if (skip !== 'atl' && state.atl && !optOk(g, 'atl', state.atl)) return false;
    if (skip !== 'ea' && state.ea && !optOk(g, 'ea', state.ea)) return false;
    if (skip !== 'disc' && state.disc && (state.disc === '1' ? !g.d : g.d < Number(state.disc))) return false;
    if (skip !== 'reviews' && state.reviews && g.c < Number(state.reviews)) return false;
    if (skip !== 'year' && state.year && !yearOk(g.year, state.year)) return false;
    return true;
  }
  function yearOk(y, v) {
    if (!y) return false;
    if (v === 'this') return y === THIS_YEAR;
    if (v === '3y') return y >= THIS_YEAR - 2;
    if (v === '2020') return y >= 2020;
    if (v === '2010s') return y >= 2010 && y <= 2019;
    if (v === 'old') return y < 2010;
    return true;
  }
  function optOk(g, key, v) {
    switch (key) {
      case 'plat': return g.pl.indexOf(v) !== -1;
      case 'deck': return (g.dk || 0) >= Number(v);
      case 'ko': return v === '1' ? !!g.ko : v === '2' ? !!(g.ko || g.up) : !!g.up;
      case 'atl': return v === 'else' ? !!g.cur : g.gap != null && g.gap <= (v === '1' ? 1 : 1 + Number(v) / 100);
      case 'ea': return v === '1' ? !!g.ea : !g.ea;
      case 'disc': return v === '1' ? g.d > 0 : g.d >= Number(v);
      case 'reviews': return g.c >= Number(v);
      case 'year': return yearOk(g.year, v);
    }
    return true;
  }

  /* ---------- sorting ---------- */
  function score(g) {
    if (g.rs == null) return null;
    var w = state.weight / 100;
    return 100 * (w * g.rs + (1 - w) * g.ps);
  }
  function val(g, k) {
    switch (k) {
      case 'value': return g._score;
      case 'tier': return g.tierN;
      case 'adj': return g.adj;
      case 'pct': return g.r;
      case 'price': return g.p;
      case 'discount': return g.d;
      case 'reviews': return g.c;
      case 'popularity': return popularityRanks.get(g.id);
      case 'date': return g.rel || null;
      case 'lowgap': return g.gap;
      case 'name': return g.disp.toLowerCase();
    }
  }
  function cmp(a, b, k, d) {
    var x = val(a, k), y = val(b, k);
    if (x == null && y == null) return 0;
    if (x == null) return 1;
    if (y == null) return -1;
    var r = typeof x === 'string' ? x.localeCompare(y, 'ko') : x - y;
    return d === 'desc' ? -r : r;
  }

  /* ---------- apply ---------- */
  function apply(save) {
    var ss = sorts();
    var q = state.q.trim();
    if (q !== lastQ) {
      var vs = queryVariants(q), qraw = q.replace(/\s+/g, '');
      games.forEach(function (g) { g._m = q ? matchScore(g, vs, qraw) : 0; });
      lastQ = q;
    }
    filtered = games.filter(function (g) { return passes(g); });
    filtered.forEach(function (g) { g._score = score(g); });
    filtered.sort(function (a, b) {
      if (q) { var dm = (b._m || 0) - (a._m || 0); if (dm) return dm; }
      for (var i = 0; i < ss.length; i++) { var r = cmp(a, b, ss[i].k, ss[i].d); if (r) return r; }
      return b.c - a.c;
    });
    syncControls(ss);
    if (save !== false) writeHash();
    el.count.textContent = num(filtered.length) + '개';
    el.mobileResults.textContent = '결과 ' + num(filtered.length) + '개 보기';
    el.order.textContent = (q ? '검색 관련도 순, 같으면 ' : '') + ss.map(function (x) { return KEYS[x.k].label + ' ' + KEYS[x.k].w[x.d === 'desc' ? 0 : 1]; }).join(', 같으면 ');
    el.empty.hidden = filtered.length > 0;
    var allMatch = q ? games.filter(function (g) { return g._m > 0; }).length : 0;
    var hiddenN = allMatch - filtered.length;
    el.searchHint.hidden = !(q && hiddenN > 0);
    if (q && hiddenN > 0) {
      el.searchHint.innerHTML = '"' + esc(q) + '"와 맞는 게임 ' + num(allMatch) + '개 중 <b>' + num(hiddenN) + '개</b>가 필터에 가려져 있어요. ' +
        '<button type="button" class="chip" id="clearForSearch">필터 풀고 모두 보기</button>';
    }
    if (q && !allMatch) el.empty.textContent = '"' + q + '"와 맞는 게임을 찾지 못했어요. 영문 이름이나 다른 표현으로 검색해 보세요.';
    else el.empty.textContent = '조건에 맞는 게임이 없어요. 필터를 하나씩 풀어보세요.';
    el.results.innerHTML = state.view === 'card' ? '<div class="grid" id="rows"></div>' : '<ol class="list" id="rows"></ol>';
    shown = 0;
    renderMore();
  }

  /* ---------- tag picker ---------- */
  function renderTagUI() {
    var sel = selTags();
    el.tagSel.innerHTML = sel.map(function (id) {
      return '<button type="button" class="chip tagchip" aria-pressed="true" data-rm="' + id + '" title="' + esc(TAGS[id] || id) + ' 빼기">' + esc(TAGS[id] || id) + '<span class="x" aria-hidden="true">×</span></button>';
    }).join('');
    el.tagSel.hidden = !sel.length;
    el.tagPop.innerHTML = popularTags.filter(function (id) { return sel.indexOf(id) === -1; }).map(function (id) {
      return '<button type="button" class="chip" data-add="' + id + '">' + esc(TAGS[id]) + '</button>';
    }).join('');
    if (document.activeElement === el.tagQ) showTagList();
  }
  function hideTagList() { el.tagList.hidden = true; el.tagQ.setAttribute('aria-expanded', 'false'); }
  function showTagList() {
    var q = el.tagQ.value.trim();
    if (!q) { hideTagList(); return; }
    var sel = selTags(), qc = toks(q).join(''), qr = q.replace(/\s+/g, '');
    var isCho = /^[\u3131-\u314e]+$/.test(qr);
    var list = tagIndex.filter(function (x) {
      if (sel.indexOf(x.id) !== -1) return false;
      // match inside a single word (or the whole name from the start), never across a word boundary
      return isCho ? x.cho.indexOf(qr) !== -1 : (qc && (x.c.indexOf(qc) === 0 || x.t.some(function (w) { return w.indexOf(qc) !== -1; })));
    });
    var starts = function (x) { return isCho ? x.cho.indexOf(qr) === 0 : x.c.indexOf(qc) === 0; };
    list.sort(function (a, b) { var sa = starts(a), sb = starts(b); if (sa !== sb) return sa ? -1 : 1; return b.n - a.n; });
    list = list.slice(0, 8);
    var base = games.filter(function (g) { return passes(g, 'tag'); });
    var selN = sel.map(Number);
    list.forEach(function (x) {
      var id = Number(x.id);
      x.cnt = base.filter(function (g) { return g.t.indexOf(id) !== -1 && selN.every(function (s) { return g.t.indexOf(s) !== -1; }); }).length;
    });
    if (tagActive >= list.length) tagActive = 0;
    el.tagList.innerHTML = list.length ? list.map(function (x, i) {
      return '<li role="option" data-add="' + x.id + '" class="' + (i === tagActive ? 'active' : '') + (x.cnt ? '' : ' zero') + '" aria-selected="' + (i === tagActive) + '">' +
        '<span>' + esc(x.name) + '</span><span class="cnt">' + num(x.cnt) + '개</span></li>';
    }).join('') : '<li class="none">"' + esc(q) + '"와 맞는 태그가 없어요</li>';
    el.tagList.hidden = false;
    el.tagQ.setAttribute('aria-expanded', 'true');
  }

  function nearestStep(v, isMax) {
    if (isMax && v < 0) return PRICE_STEPS.length - 1;
    var best = 0;
    for (var i = 0; i < PRICE_STEPS.length - 1; i++) if (Math.abs(PRICE_STEPS[i] - v) < Math.abs(PRICE_STEPS[best] - v)) best = i;
    return best;
  }
  function syncControls(ss) {
    document.querySelectorAll('[data-preset]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.preset === state.preset)); });
    [0, 1, 2].forEach(function (i) {
      var s = ss[i], sel = $('sk' + i), btn = $('sd' + i);
      sel.value = s ? s.k : '';
      // keep the button in the grid so the 3-column layout never shifts
      btn.style.visibility = s ? '' : 'hidden';
      btn.tabIndex = s ? 0 : -1;
      if (s) btn.textContent = KEYS[s.k].w[s.d === 'desc' ? 0 : 1];
      if (i > 0) sel.disabled = !ss[i - 1];
    });
    el.weight.value = state.weight;
    el.weightLabel.textContent = '평가 ' + state.weight + ' : 가격 ' + (100 - state.weight);

    var a = nearestStep(state.pmin, false), b = nearestStep(state.pmax, true), last = PRICE_STEPS.length - 1;
    el.pminR.value = a; el.pmaxR.value = b;
    el.priceFill.style.left = (a / last * 100) + '%';
    el.priceFill.style.width = ((b - a) / last * 100) + '%';
    if (document.activeElement !== el.pmin) el.pmin.value = state.pmin ? state.pmin : '';
    if (document.activeElement !== el.pmax) el.pmax.value = state.pmax >= 0 ? state.pmax : '';
    el.priceLabel.textContent = (state.pmin ? won(state.pmin) : (state.hideFree ? '₩0' : '무료')) + ' ~ ' + (state.pmax >= 0 ? won(state.pmax) : '제한 없음');
    el.pminR.style.zIndex = a >= last - 1 ? 3 : 2;

    el.rating.value = state.rating;
    el.ratingLabel.textContent = state.rating ? state.rating + '% 이상' : '제한 없음';

    GROUPS.forEach(function (g) {
      var box = el.groups.querySelector('[data-group="' + g.key + '"]');
      var cur = state[g.key];
      var base = games.filter(function (x) { return passes(x, g.key); });
      box.querySelectorAll('button').forEach(function (btn) {
        var v = btn.dataset.v;
        var on = g.multi ? (v === '' ? !cur : cur.split(',').indexOf(v) !== -1) : cur === v;
        btn.setAttribute('aria-pressed', String(on));
        var n = btn.querySelector('.n');
        if (n) n.textContent = v === '' ? '' : num(base.filter(function (x) { return optOk(x, g.key, v); }).length);
      });
    });
    if (el.q.value !== state.q) el.q.value = state.q;
    renderTagUI();
    el.hideFree.checked = state.hideFree;
    el.hideAdult.checked = state.hideAdult;
    document.querySelectorAll('[data-view]').forEach(function (btn) { btn.setAttribute('aria-pressed', String(btn.dataset.view === state.view)); });
  }

  /* ---------- rendering ---------- */
  function tone(g) { return g.r == null ? 'none' : g.r >= 85 ? 'good' : g.r >= 70 ? 'ok' : g.r >= 40 ? 'mixed' : 'bad'; }
  function badges(g) {
    var b = [];
    if (g.ea) b.push('<span class="badge ea" title="스팀 앞서 해보기(얼리 액세스) 게임">앞서 해보기</span>');
    PLATFORMS.forEach(function (platform) {
      var key = platform[0], label = platform[1];
      if (g.pl.indexOf(key) !== -1) {
        b.push('<span class="badge platform" role="img" aria-label="' + label + '" title="' + label + '">' + platformIcon(key) + '</span>');
      }
    });
    if (g.dk === 3) b.push('<span class="badge hi">덱 인증</span>');
    else if (g.dk === 2) b.push('<span class="badge">덱 가능</span>');
    if (g.kh) b.push('<span class="badge hi" title="큐레이터 확인: 스팀 언어 목록에 없어도 게임 안에서 한국어를 고를 수 있어요">한국어</span>');
    else if (g.kv) b.push('<span class="badge hi" title="한국어 인터페이스, 자막, 음성 지원">한국어 음성</span>');
    else if (g.ko) b.push('<span class="badge hi">한국어</span>');
    if (g.up) b.push('<span class="badge up" title="' + esc(patchTitle(g)) + '">유저 한글' + (g.up.mt ? ' (기계 번역)' : '') + '</span>');
    return '<div class="badges">' + b.join('') + '</div>';
  }
  function patchTitle(g) {
    var u = g.up;
    return '유저 한글 패치' + (u.m ? ' · 제작 ' + u.m : '') + (u.v ? ' · 버전 ' + u.v : '') + ' · 확인 출처: ' + u.s.join(', ');
  }
  function patchLine(g) {
    if (!g.up) return '';
    var href = g.up.l || g.up.h;
    return '<span class="patch" title="' + esc(patchTitle(g)) + '">' +
      (href ? '<span class="plink" role="link" tabindex="0" data-href="' + esc(href) + '">패치 정보</span> · ' : '') +
      (g.up.m ? '제작 ' + esc(g.up.m) + ' · ' : '') + '출처 ' + g.up.s.length + '곳</span>';
  }
  function ym(d) { return d ? ' · ' + d.slice(0, 7).replace('-', '.') : ''; }
  function shop(s) { return SHOP_KO[s] || s; }
  // direct store product page when known, otherwise that store's own search/listing page
  function storeLink(g, s) {
    if (g.cur && g.cur.s === s && g.cur.du) return g.cur.du;
    var q = encodeURIComponent(g.n);
    switch (s) {
      case 'Epic Game Store': return 'https://store.epicgames.com/ko/browse?q=' + q + '&sortBy=relevancy&sortDir=DESC';
      case 'Microsoft Store': return 'https://apps.microsoft.com/search?query=' + q + '&hl=ko-KR&gl=KR';
      case 'Ubisoft Store': return 'https://store.ubisoft.com/kr/search?q=' + q;
      case 'EA Store': return 'https://www.ea.com/ko-kr/games';
      case 'Blizzard': return 'https://kr.shop.battle.net/ko-kr';
    }
    return '';
  }
  function linkAttr(href, s) { return href ? ' data-href="' + esc(href) + '" role="link" tabindex="0"' : ''; }
  function lowHtml(g) {
    if (g.f || (!g.lo && !g.la)) return '';
    var out = '';
    if (g.lo) {
      out += g.gap <= 1
        ? '<span class="atl on" title="지금 가격이 스팀 역대 최저가예요">스팀 역대 최저가</span>'
        : '<span class="atl" title="스팀 역대 최저가' + (g.lo.c ? ' (' + g.lo.c + '% 할인)' : '') + '">스팀 최저 ' + won(g.lo.p) + ym(g.lo.d) + '</span>';
    }
    if (g.la && g.la.s && g.la.s !== 'Steam' && (!g.lo || g.la.p < g.lo.p)) {
      out += '<span class="atl other"' + linkAttr(storeLink(g, g.la.s)) + ' title="공식 플랫폼 상점 기준 역대 최저가' + ym(g.la.d) + ' · 눌러서 ' + esc(shop(g.la.s)) + '에서 보기">공식 상점 최저 ' + won(g.la.p) + ' · ' + esc(shop(g.la.s)) + '</span>';
    }
    if (g.cur) out += '<span class="atl now"' + linkAttr(storeLink(g, g.cur.s)) + ' title="지금 스팀보다 싼 공식 플랫폼 상점 · 눌러서 ' + esc(shop(g.cur.s)) + '에서 보기">지금 ' + esc(shop(g.cur.s)) + ' ' + won(g.cur.p) + '</span>';
    return '<div class="lows">' + out + '</div>';
  }
  function priceHtml(g) {
    if (g.f) return '<div class="price"><b>무료</b></div>';
    return '<div class="price">' + (g.d ? '<s>' + won(g.o) + '</s>' : '') + '<b>' + won(g.p) + '</b></div>';
  }
  function rating(g) {
    var t = tone(g);
    if (g.r == null) return '<div class="rv"><span class="pill none">평가 없음</span></div>';
    return '<div class="rv"><span class="pill ' + t + '">' + g.r + '%</span><span class="tier">' + esc(g.tierKo || '') + '</span></div>' +
      '<div class="rbar ' + t + '"><i style="width:' + g.r + '%"></i></div>';
  }
  function img(g) { return '<img loading="lazy" alt="" src="' + esc(g.img) + '" onerror="this.style.visibility=\'hidden\'">'; }
  function genreHtml(g) {
    if (!g.genres.length) return '';
    return '<div class="genre">' + g.genres.map(function (t) {
      return '<span data-tag="' + t + '" role="link" tabindex="0" title="' + esc(TAGS[t]) + ' 장르만 보기">' + esc(TAGS[t]) + '</span>';
    }).join('<i>·</i>') + '</div>';
  }
  function scoreHtml(g) { return g._score == null ? '' : '<span class="score">가성비<b>' + g._score.toFixed(0) + '</b></span>'; }
  var url = function (g) { return 'https://store.steampowered.com/app/' + g.id + '/?l=koreana'; };
  var metaTxt = function (g) { return '리뷰 ' + num(g.c) + '개' + (g.rel ? ' · ' + g.rel.replace(/-/g, '.') + ' 출시' : ''); };

  /* ---------- game recommendations ---------- */
  function bindRecommendations() {
    var dialog = $('recommendDialog');
    if (typeof dialog.showModal !== 'function') return;

    var genres = [
      ['액션', '세키로, 던전앤파이터', '액션,슈팅,1인칭 슈팅,격투,핵 앤 슬래시'],
      ['슈팅·FPS', '둠 이터널, 서든어택', '슈팅,1인칭 슈팅,3인칭 슈팅,전술 슈팅,히어로 슈팅'],
      ['전략', '문명 6, 엑스컴 2', '전략,실시간 전략,턴제 전략,턴제 전술,타워 디펜스'],
      ['공포', '바이오하자드 7, 파스모포비아', '공포,심리적 공포,생존 공포'],
      ['RPG', '메이플스토리, 발더스 게이트 3', 'RPG,JRPG,CRPG,MMORPG,액션 RPG,전술 RPG,장비 기반'],
      ['모험', '노 맨즈 스카이, 서브노티카', '어드벤처,탐험,오픈 월드,오픈 월드 생존 제작'],
      ['시뮬레이션', '시티즈: 스카이라인, 플래닛 주', '시뮬레이션,경영,생활 시뮬레이션,농장 시뮬레이션,도시 건설,가게 운영,자동화'],
      ['퍼즐', '포탈 2, 바바 이즈 유', '퍼즐,추리,퍼즐 플랫폼,방 탈출,숨은 그림 및 물체'],
      ['생존', '발헤임, 러스트', '생존,크래프팅,오픈 월드 생존 제작,자원관리'],
      ['스포츠', 'FC 온라인, NBA 2K', '스포츠,축구,농구,야구,골프,테니스,미식축구,레슬링,복싱,레이싱'],
      ['캐주얼', '스타듀 밸리, 언패킹', '캐주얼,릴랙싱,아늑함,농장 시뮬레이션,생활 시뮬레이션']
    ].map(function (entry) { return { label: entry[0], examples: entry[1], tags: tagSet(entry[2]) }; });

    var questions = [
      ['전투 방식', '액션', '어떤 전투 방식이 끌려요?',
        ['가까이 붙어서 싸우기', '칼싸움,핵 앤 슬래시,격투,비뎀업,소울라이크'],
        ['총으로 조준해서 싸우기', '슈팅,1인칭 슈팅,3인칭 슈팅'],
        ['들키지 않고 잠입하기', '잠입,암살,첩보 활동']],
      ['근접 전투', ['액션', '칼싸움,핵 앤 슬래시,격투,비뎀업,소울라이크'], '근접 전투에서 무엇을 즐기고 싶어요?',
        ['강한 보스의 패턴 익히기', '소울라이크,보스 러시'],
        ['여러 적을 연속기로 쓸어내기', '핵 앤 슬래시,비뎀업,무쌍'],
        ['일대일로 기술 겨루기', '격투,2D 격투,3D 격투']],
      ['총격전 유형', ['액션|슈팅·FPS', '슈팅,1인칭 슈팅,3인칭 슈팅'], '어떤 총격전이 더 재밌을 것 같아요?',
        ['혼자 캠페인 진행하기', '싱글 플레이어,풍부한 스토리'],
        ['친구와 함께 적 상대하기', '온라인 협동,협동 캠페인,PvE'],
        ['팀을 짜서 다른 사람과 대전', 'PvP,팀 기반,경쟁']],
      ['잠입 방식', ['액션', '잠입,암살,첩보 활동'], '잠입할 때 어떤 방식이 좋아요?',
        ['숨은 길로 조용히 통과하기', '잠입,탐험,비선형'],
        ['목표를 추적하고 타이밍 잡기', '암살,사냥,저격수'],
        ['도구나 환경을 이용해 돌파하기', '몰입형 시뮬레이션,해킹,물리']],
      ['전투 방식', 'RPG', '어떻게 싸우는 RPG가 좋아요?',
        ['직접 조작하는 실시간 전투', '액션 RPG,소울라이크,핵 앤 슬래시'],
        ['한 수씩 생각하는 턴제 전투', '턴제,턴제 전술,턴제 전투,전술 RPG'],
        ['동료를 조합해 전투', '파티 기반 RPG,클래스 기반']],
      ['진행 방식', '전략', '전략 게임에서 어떻게 지휘하고 싶어요?',
        ['한 턴씩 계획하기', '턴제 전략,턴제 전술,턴제 전투'],
        ['실시간으로 지휘하기', '실시간 전략,실시간 전술,액션 RTS'],
        ['길목을 설계해서 방어하기', '타워 디펜스']],
      ['전략의 규모', '전략', '전략 게임에서 무엇을 움직이고 싶어요?',
        ['소규모 분대', '턴제 전술,실시간 전술,전술 RPG'],
        ['기지와 병력', '기지 건설,실시간 전략,자원관리'],
        ['국가와 문명', '4X,대전략,외교,정치 시뮬레이션']],
      ['턴제 전략 유형', ['전략', '턴제 전략,턴제 전술,턴제 전투'], '턴마다 어떤 결정을 하고 싶어요?',
        ['한 칸씩 움직여 전술 세우기', '턴제 전술,그리드 기반 움직임,육각형 그리드'],
        ['도시와 외교를 함께 관리하기', '4X,도시 건설,외교'],
        ['카드를 조합해 수를 읽기', '덱빌딩,카드 게임,카드 배틀']],
      ['실시간 지휘 유형', ['전략', '실시간 전략,실시간 전술,액션 RTS'], '실시간 지휘에서 뭘 해보고 싶어요?',
        ['기지를 짓고 병력 생산하기', '기지 건설,건설,자원관리'],
        ['주어진 병력으로 전술 짜기', '실시간 전술,군사,전쟁 게임'],
        ['멈춰서 작전을 정리하며 진행하기', '일시 정지 가능한 실시간']],
      ['분위기', '공포', '어떤 종류의 공포가 더 끌려요?',
        ['쫓기면서 살아남기', '생존 공포,생존,좀비'],
        ['심리적으로 조여 오는 분위기', '심리적 공포,분위기 있는,러브크래프트'],
        ['괴현상의 단서 모으기', '미스터리,수사,추리,초자연']],
      ['진행 방식', '공포', '공포 게임에서 무엇을 하고 싶어요?',
        ['물자를 모아 살아남기', '생존 공포,자원관리,인벤토리 관리'],
        ['조사하고 탈출하기', '수사,추리,방 탈출,퍼즐'],
        ['팀으로 괴현상에 맞서기', '협동,온라인 협동']],
      ['성장 방식', 'RPG', '캐릭터를 키울 때 뭐가 제일 재밌어요?',
        ['장비를 모아 강해지기', '장비 기반,파밍,약탈'],
        ['파티와 역할 조합하기', '파티 기반 RPG,클래스 기반,전술 RPG'],
        ['직접 캐릭터 꾸미기', '캐릭터 커스터마이즈,캐릭터 액션 게임']],
      ['탐험 방식', '모험', '새로운 세계를 어떻게 돌아보고 싶어요?',
        ['지도에서 길을 직접 고르기', '오픈 월드,비선형,샌드박스'],
        ['이야기를 따라 새로운 장소 가기', '풍부한 스토리,내러티브,선형'],
        ['작은 공간의 비밀을 캐기', '미스터리,수사,포인트 앤드 클릭']],
      ['운영 대상', '시뮬레이션', '어떤 걸 운영해보고 싶어요?',
        ['도시나 시설', '도시 건설,경영,경제,개척 시뮬레이션'],
        ['농장이나 가게', '농장 시뮬레이션,농업,가게 운영'],
        ['공장과 생산 라인', '자동화,자원관리,건설'],
        ['차량이나 탈것', '운전,자동차 시뮬레이션,우주 시뮬레이션,기차']],
      ['퍼즐 방식', '퍼즐', '어떤 식으로 퍼즐을 풀고 싶어요?',
        ['규칙을 찾고 머리 쓰기', '논리,추상적,낱말 게임'],
        ['점프나 타이밍 맞추기', '퍼즐 플랫폼,정밀 플랫폼,시간 조작,물리'],
        ['단서를 모아 사건 풀기', '추리,수사,미스터리,방 탈출']],
      ['생존 방식', '생존', '어떤 식으로 살아남고 싶어요?',
        ['모으고 만들어 거점 키우기', '크래프팅,기지 건설,오픈 월드 생존 제작'],
        ['괴물이나 환경에서 버티기', '생존 공포,좀비,포스트아포칼립스'],
        ['다른 플레이어와 경쟁하기', 'PvP,배틀 로얄,약탈 슈팅']],
      ['플레이 흐름', '캐주얼', '쉬는 시간에 뭘 하고 싶어요?',
        ['느긋하게 꾸미기', '릴랙싱,아늑함,장식,생활 시뮬레이션'],
        ['짧게 한 판 즐기기', '아케이드,미니게임,매치 3'],
        ['모아 놓고 조금씩 키우기', '생명체 수집,인크리멘탈,아이들러']],
      ['스포츠 종목', '스포츠', '어떤 종목을 해보고 싶어요?',
        ['축구 경기하기', '축구'],
        ['농구나 야구 경기하기', '농구,야구'],
        ['레이싱으로 경쟁하기', '레이싱,자동차 시뮬레이션'],
        ['골프나 테니스 즐기기', '골프,테니스']],
      ['함께 하는 방식', '', '누구와 어떻게 플레이할까요?',
        ['혼자 몰입하기', '싱글 플레이어'],
        ['친구와 온라인 협동', '온라인 협동,협동 캠페인'],
        ['한 화면에서 같이 하기', '로컬 협동,로컬 멀티플레이어,분할 화면'],
        ['다른 플레이어와 대전', 'PvP,경쟁,e스포츠']],
      ['난이도', '', '어느 정도 도전을 원해요?',
        ['편하게 쉬면서 하기', '릴랙싱,아늑함,캐주얼'],
        ['어려운 패턴을 익혀 돌파', '초고난도,소울라이크,보스 러시,퍼마 데스'],
        ['조작보다 생각으로 풀기', '논리,턴제 전술,추리']],
      ['플레이 흐름', '', '한 번 켜면 어떻게 플레이하고 싶어요?',
        ['짧게 한 판 즐기기', '아케이드,시간 공격,미니게임,단편'],
        ['매번 다른 판에 도전', '로그라이크,로그라이트,절차적 생성,리플레이 가치'],
        ['하나의 세계를 오래 키우기', '샌드박스,오픈 월드,장비 기반,크래프팅']],
      ['이야기', '', '이야기에서 어떤 재미를 원해요?',
        ['인물과 대화에 몰입하기', '풍부한 스토리,대화,감성적,비주얼 노벨'],
        ['내 선택으로 결말 바꾸기', '선택의 중요성,복수 결말,자신이 선택하는 모험'],
        ['숨은 사건과 비밀 알아내기', '미스터리,추리,수사']],
      ['세계관', '', '어떤 배경의 게임이 끌려요?',
        ['마법·판타지 세계', '판타지,마법,신화,다크 판타지'],
        ['미래·우주 세계', '공상과학,미래적,우주,사이버펑크'],
        ['현실·역사를 닮은 곳', '현대,역사,현실적,중세']],
      ['화면과 시점', '', '어떤 화면으로 플레이하고 싶어요?',
        ['캐릭터의 눈으로 보기', '1인칭,1인칭 슈팅'],
        ['뒤에서 캐릭터를 보며 조작', '3인칭,3인칭 슈팅'],
        ['위에서 전체를 보기', '탑다운,아이소메트릭'],
        ['옆으로 진행하는 2D', '2D 플랫폼,횡스크롤']],
      ['분위기', '', '게임의 분위기는 어떤 쪽이 좋아요?',
        ['따뜻하고 편안하게', '아늑함,릴랙싱,귀여운'],
        ['진지하고 긴장되게', '스릴러,어두운,심리적 공포'],
        ['가볍고 웃기게', '코미디,유머,패러디']],
      ['가격', '', '어떤 가격대를 먼저 보고 싶어요?',
        ['무료부터', function (game) { return game.p === 0; }],
        ['유료 1만 원 이하', function (game) { return game.p > 0 && game.p <= 10000; }],
        ['1만 원 초과~3만 원', function (game) { return game.p > 10000 && game.p <= 30000; }],
        ['3만 원 초과', function (game) { return game.p > 30000; }]],
      ['제외할 요소', '', '추천에서 어떤 요소를 빼고 싶어요?',
        ['공포·깜짝 연출 빼기', '공포,심리적 공포,깜놀'],
        ['다른 플레이어와 대전 빼기', 'PvP,경쟁,e스포츠'],
        ['높은 난이도 빼기', '초고난도,소울라이크,퍼마 데스']]
    ].map(function (entry) {
      var scope = Array.isArray(entry[1]) ? entry[1] : [entry[1]];
      var related = scope[0].split('|');
      return {
        topic: entry[0], text: entry[2], genres: genres.filter(function (item) { return related.includes(item.label); }),
        context: scope[1] ? { tags: tagSet(scope[1]) } : null,
        price: entry[0] === '가격', exclude: entry[0] === '제외할 요소',
        options: entry.slice(3).map(function (choice) {
          return typeof choice[1] === 'function'
            ? { label: choice[0], match: choice[1] }
            : { label: choice[0], tags: tagSet(choice[1]) };
        }),
        profiles: new WeakMap()
      };
    });
    var pcGames = [
      ['던전앤파이터', '액션 RPG', '액션,액션 RPG,비뎀업,파밍,온라인 협동', 'https://df.nexon.com/'],
      ['메이플스토리', 'MMORPG', 'RPG,MMORPG,2D 플랫폼,파밍,온라인 협동', 'https://maplestory.nexon.com/Home/Main'],
      ['FC 온라인', '축구', '스포츠,축구,PvP,경쟁', 'https://fconline.nexon.com/main/index'],
      ['서든어택', '1인칭 슈팅', '액션,슈팅,1인칭 슈팅,PvP,경쟁,팀 기반', 'https://sa.nexon.com/main/index.aspx']
    ].map(function (entry) {
      return {
        disp: entry[0], genre: entry[1], officialUrl: entry[3], pl: ['win'], ko: 1, p: 0,
        t: Array.from(tagSet(entry[2]))
      };
    });
    var recommendationGames = games.concat(pcGames);
    var devices = PLATFORMS.concat([['deck', '스팀덱'], ['', '상관없어요']]);
    var priceBands = [
      { label: '무료', max: 0 },
      { label: '₩10,000 이하', max: 10000 },
      { label: '₩10,000 초과 ~ ₩30,000', max: 30000 },
      { label: '₩30,000 초과', max: Infinity }
    ];
    var maxQuestions = 6, batch = 4, maxPerBand = 12;
    var opener = $('openRecommend'), body = $('recommendBody'), quiz = $('recommendQuiz');
    var stepLabel = $('recommendStep'), questionHeading = $('recommendQuestion');
    var genrePanel = $('recommendGenres'), genreList = $('recommendGenreList'), useGenres = $('recommendUseGenres');
    var devicePanel = $('recommendDevice'), korean = $('recommendKorean');
    var answers = $('recommendAnswers'), previous = $('recommendPrevious');
    var topics = $('recommendTopics'), topicList = $('recommendTopicList');
    var finish = $('recommendFinish'), results = $('recommendResults'), bands = $('recommendBands');
    var summary = $('recommendSummary'), empty = $('recommendEmpty');
    var history = [], step = 'genres', device = '', offers = [], activeQuestion = null;
    genreList.innerHTML = genres.map(function (question, index) {
      return '<label class="recommend-genre"><input type="checkbox" value="' + index + '"><span><strong>' +
        esc(question.label) + '</strong> <span>(' + esc(question.examples) + ')</span></span></label>';
    }).join('');
    var genreChoices = Array.from(genreList.querySelectorAll('input'));

    function tagSet(list) {
      var names = new Set(list.split(','));
      return new Set(Object.keys(TAGS).filter(function (id) { return names.has(TAGS[id]); }).map(Number));
    }

    function hasTag(game, question) {
      return game.t.some(function (tag) { return question.tags.has(tag); });
    }

    function selectedGenres() {
      return genreChoices.filter(function (choice) { return choice.checked; }).map(function (choice) { return genres[Number(choice.value)]; });
    }

    function profile(question, game) {
      var cached = question.profiles.get(game);
      if (cached !== undefined) return cached;
      var mask = -1;
      var inScope = !question.genres.length || question.genres.some(function (genre) { return hasTag(game, genre); });
      if (inScope && (!question.context || hasTag(game, question.context))) {
        mask = question.options.reduce(function (bits, option, index) {
          var match = option.match ? option.match(game) : hasTag(game, option);
          return match ? bits | (1 << index) : bits;
        }, 0);
      }
      question.profiles.set(game, mask);
      return mask;
    }

    function candidates(selection) {
      var pool = [];
      recommendationGames.forEach(function (game) {
        if (state.hideAdult && game.adult) return;
        if (device === 'deck' ? !optOk(game, 'deck', '2') : device && !optOk(game, 'plat', device)) return;
        if (korean.checked && !optOk(game, 'ko', '2')) return;
        var genreMatches = selection.filter(function (genre) { return hasTag(game, genre); });
        if (selection.length && !genreMatches.length) return;

        var fit = 0, reasons = [];
        for (var answer of history) {
          if (answer.choice === null) continue;
          var question = answer.offer.question;
          var traits = profile(question, game);
          if (traits < 0) continue;
          var selected = traits & (1 << answer.choice);
          if (question.exclude) {
            if (selected) return;
          } else if (!question.price) {
            if (selected) {
              fit += 0.8;
              reasons.push(question.options[answer.choice].label);
            } else if (traits & answer.offer.mask) {
              fit -= 0.25;
            }
          }
        }
        var quality = 0.88 * (game.rs || 0) + 0.12 * (game.d || 0) / 100;
        pool.push({
          game: game, fit: fit, score: fit + quality,
          reasons: reasons.concat(genreMatches.map(function (genre) { return genre.label; }))
        });
      });
      return pool;
    }

    function questionOffer(question, pool) {
      var patterns = Array(1 << question.options.length).fill(0), total = 0;
      pool.forEach(function (item) {
        var traits = profile(question, item.game);
        if (traits < 0) return;
        var weight = Math.exp(Math.min(3, item.fit));
        patterns[traits] += weight;
        total += weight;
      });
      if (!total) return null;

      var signatures = new Set(), score = 0;
      var choices = question.options.map(function (option, index) {
        var bit = 1 << index, weight = 0, signature = [];
        patterns.forEach(function (mass, pattern) {
          if (mass && (pattern & bit)) { weight += mass; signature.push(pattern); }
        });
        var share = weight / total, key = signature.join(',');
        if (share < 0.05 || signatures.has(key) || (question.exclude && share > 0.9)) return -1;
        signatures.add(key);
        if (question.exclude) score = Math.max(score, 3 * share * (1 - share));
        return index;
      }).filter(function (index) { return index >= 0; });
      if (choices.length < (question.exclude ? 1 : 2)) return null;

      if (!question.exclude) {
        // A game with several labels contributes a fraction of its weight to each matching option.
        var buckets = Array(choices.length).fill(0), covered = 0, clear = 0;
        patterns.forEach(function (weight, pattern) {
          if (!weight || !pattern) return;
          var matches = choices.filter(function (index) { return pattern & (1 << index); });
          if (!matches.length) return;
          covered += weight;
          clear += weight / matches.length;
          choices.forEach(function (index, bucket) {
            if (pattern & (1 << index)) buckets[bucket] += weight / matches.length;
          });
        });
        var entropy = buckets.reduce(function (sum, weight) {
          var share = weight / covered;
          return share ? sum - share * Math.log(share) : sum;
        }, 0) / Math.log(choices.length);
        score = entropy * Math.sqrt(covered / total) * (clear / covered);
      }
      if (score < 0.16) return null;
      return { question: question, choices: choices, mask: choices.reduce(function (bits, index) { return bits | (1 << index); }, 0), score: score };
    }

    function questionMenu(pool, selection) {
      var answered = new Set(history.map(function (answer) { return answer.offer.question.topic; }));
      var last = history.findLast(function (answer) {
        return answer.choice !== null && !answer.offer.question.price && !answer.offer.question.exclude;
      });
      var focus = last ? pool.filter(function (item) {
        var mask = profile(last.offer.question, item.game);
        return mask >= 0 && (mask & (1 << last.choice));
      }) : [];
      var ranked = questions.filter(function (question) {
        return !answered.has(question.topic) && (!question.genres.length ||
          question.genres.some(function (genre) { return selection.includes(genre); }));
      }).map(function (question) {
        var broad = questionOffer(question, pool);
        if (question.exclude || question.price) {
          if (broad) broad.score *= 0.2;
          return broad;
        }
        var specific = focus.length >= 2 ? questionOffer(question, focus) : null;
        var offer = specific || broad;
        if (!offer) return null;
        if (focus.length >= 2) {
          offer.score = specific ? 0.75 * specific.score + 0.25 * (broad ? broad.score : 0) : broad.score * 0.5;
        }
        if (question.context) {
          var coverage = focus.filter(function (item) { return profile(question, item.game) >= 0; }).length;
          offer.score *= focus.length ? 0.6 + 1.0 * coverage / focus.length : 0.6;
        }
        if (question.genres.length) offer.score *= history.length ? 1.15 : 1.8;
        return offer;
      }).filter(Boolean);
      ranked.sort(function (a, b) { return b.score - a.score; });
      var distinct = ranked.filter(function (offer) {
        var topic = offer.question.topic;
        if (answered.has(topic)) return false;
        answered.add(topic);
        return true;
      });
      var menu = distinct.slice(0, 6);
      var optional = distinct.filter(function (offer) { return offer.question.exclude || offer.question.price; });
      var missing = optional.filter(function (offer) { return !menu.includes(offer); });
      for (var offer of missing) {
        var replace = menu.findLastIndex(function (item) { return !optional.includes(item); });
        if (replace > 0) menu[replace] = offer;
      }
      return menu;
    }

    function updateGenreButton() {
      var count = genreChoices.filter(function (choice) { return choice.checked; }).length;
      useGenres.textContent = count ? '선택한 장르로 계속 (' + count + ')' : '장르 상관없어요';
    }

    function renderQuestion(focus) {
      stepLabel.textContent = step === 'genres' ? '장르 선택' : step === 'device' ? '플레이 환경' : '취향 질문 ' + (history.length + 1);
      quiz.hidden = false;
      results.hidden = true;
      genrePanel.hidden = step !== 'genres';
      devicePanel.hidden = step !== 'device';
      previous.hidden = step === 'genres';
      finish.hidden = step !== 'question';
      topics.hidden = step !== 'question' || offers.length < 2;
      topics.open = false;
      if (step === 'genres') {
        questionHeading.textContent = '어떤 장르를 해보고 싶어요?';
        answers.replaceChildren();
        updateGenreButton();
      } else if (step === 'device') {
        questionHeading.textContent = '어떤 기기에서 플레이할 거예요?';
        answers.innerHTML = devices.map(function (option) {
          return '<button type="button" class="chip" data-answer="' + option[0] + '" aria-pressed="' + (device === option[0]) + '">' + option[1] + '</button>';
        }).join('');
      } else {
        var question = activeQuestion.question;
        questionHeading.textContent = question.text;
        answers.innerHTML = activeQuestion.choices.map(function (index) {
          return '<button type="button" class="chip" data-answer="' + index + '">' + esc(question.options[index].label) + '</button>';
        }).join('') + '<button type="button" class="chip ghost" data-answer="skip">상관없어요</button>';
        topicList.innerHTML = offers.map(function (offer, index) {
          if (offer === activeQuestion) return '';
          return '<li><button type="button" data-topic="' + index + '"><strong>' + esc(offer.question.topic) + '</strong> ' +
            '<span>' + esc(offer.question.text) + '</span></button></li>';
        }).join('');
      }
      body.scrollTop = 0;
      if (focus) questionHeading.focus();
    }

    function recommendationItem(item) {
      var game = item.game;
      if (game.officialUrl) return onlineItem(item);
      var genres = game.genres.map(function (tag) { return TAGS[tag]; }).join(' · ');
      var review = game.r == null ? '평가 없음' : esc(game.r) + '% 긍정적 · 리뷰 ' + num(game.c) + '개';
      return '<li><a class="recommend-game" href="' + url(game) + '" target="_blank" rel="noopener">' +
        '<div class="art">' + img(game) + '</div><div class="recommend-game-info"><strong>' + esc(game.disp) + '</strong>' +
        '<span>' + esc(genres || '장르 정보 없음') + '</span><span>' + review + '</span>' +
        (item.reasons.length ? '<span class="recommend-match">취향과 겹치는 요소 · ' + esc(item.reasons.slice(0, 2).join(' · ')) + '</span>' : '') +
        '</div><div class="recommend-price">' + priceHtml(game) + (game.d ? '<span>-' + esc(game.d) + '%</span>' : '') + '</div></a></li>';
    }

    function onlineItem(item) {
      var game = item.game;
      return '<li><a class="recommend-game recommend-online" href="' + esc(game.officialUrl) + '" target="_blank" rel="noopener">' +
        '<div class="recommend-game-info"><strong>' + esc(game.disp) + '</strong><span>' + esc(game.genre) +
        ' · PC 온라인 · 윈도우</span>' +
        (item.reasons.length ? '<span class="recommend-match">취향과 겹치는 요소 · ' + esc(item.reasons.slice(0, 2).join(' · ')) + '</span>' : '') +
        '</div><div class="recommend-price"><div class="price"><b>기본 무료</b></div><span>공식 홈페이지</span></div></a></li>';
    }

    function shortlist(items) {
      var picks = [], deferred = [], genres = new Map();
      var first = items[0];
      // Include up to two equally relevant PC online games without comparing review scores across storefronts.
      var online = items.filter(function (item) { return item.game.officialUrl && item.fit >= first.fit; }).slice(0, 2);
      var prioritized = online.length ? [first].concat(online.filter(function (item) { return item !== first; }),
        items.slice(1).filter(function (item) { return !online.includes(item); })) : items;
      for (var item of prioritized.slice(0, maxPerBand * 2)) {
        var genre = item.game.officialUrl ? item.game.genre : item.game.genres[0];
        var count = genres.get(genre) || 0;
        if (count >= 2) { deferred.push(item); continue; }
        picks.push(item);
        genres.set(genre, count + 1);
        if (picks.length === maxPerBand) break;
      }
      return picks.concat(deferred).slice(0, maxPerBand);
    }

    function showResults(pool) {
      quiz.hidden = true;
      results.hidden = false;
      empty.hidden = pool.length > 0;
      bands.replaceChildren();
      pool.sort(function (a, b) {
        return b.score - a.score || (b.game.c || 0) - (a.game.c || 0) || (a.game.id || 0) - (b.game.id || 0);
      });
      var groups = priceBands.map(function () { return []; });
      pool.forEach(function (item) {
        var index = priceBands.findIndex(function (band) { return item.game.p <= band.max; });
        if (index >= 0) groups[index].push(item);
      });
      var order = priceBands.map(function (band, index) { return index; });
      var preferred = history.find(function (answer) { return answer.choice !== null && answer.offer.question.price; });
      if (preferred) order.unshift(order.splice(preferred.choice, 1)[0]);
      order.forEach(function (index) {
        var items = groups[index];
        if (!items.length) return;
        var picks = shortlist(items), displayed = 0;
        var section = document.createElement('section');
        section.className = 'recommend-band';
        section.innerHTML = '<h4>' + priceBands[index].label + '</h4><ul class="recommend-list"></ul>' +
          '<button type="button" class="chip">이 가격대 더 보기</button>';
        bands.append(section);
        var list = section.querySelector('ul'), more = section.querySelector('button');
        function showMore() {
          var next = picks.slice(displayed, displayed + batch);
          list.insertAdjacentHTML('beforeend', next.map(recommendationItem).join(''));
          displayed += next.length;
          more.hidden = displayed >= picks.length;
        }
        more.addEventListener('click', function () {
          var start = displayed;
          showMore();
          list.children[start].querySelector('a').focus();
        });
        showMore();
      });
      body.scrollTop = 0;
      summary.focus();
    }

    function advance() {
      var selection = selectedGenres(), pool = candidates(selection);
      offers = history.length < maxQuestions ? questionMenu(pool, selection) : [];
      activeQuestion = offers[0];
      if (!activeQuestion) showResults(pool);
      else { step = 'question'; renderQuestion(true); }
    }

    function goBack() {
      if (step === 'device') step = 'genres';
      else if (!history.length) step = 'device';
      else {
        activeQuestion = history.pop().offer;
        var selection = selectedGenres();
        offers = questionMenu(candidates(selection), selection);
        var original = offers.findIndex(function (offer) { return offer.question === activeQuestion.question; });
        if (original >= 0) offers[original] = activeQuestion;
        else offers.unshift(activeQuestion);
      }
      renderQuestion(true);
    }

    genreList.addEventListener('change', updateGenreButton);
    useGenres.addEventListener('click', function () {
      step = 'device';
      renderQuestion(true);
    });
    opener.addEventListener('click', function () { dialog.showModal(); });
    topicList.addEventListener('click', function (event) {
      var button = event.target.closest('[data-topic]');
      if (!button) return;
      activeQuestion = offers[Number(button.dataset.topic)];
      renderQuestion(true);
    });
    answers.addEventListener('click', function (event) {
      var button = event.target.closest('[data-answer]');
      if (!button) return;
      if (step === 'device') device = button.dataset.answer;
      else history.push({ offer: activeQuestion, choice: button.dataset.answer === 'skip' ? null : Number(button.dataset.answer) });
      advance();
    });
    previous.addEventListener('click', goBack);
    $('recommendBack').addEventListener('click', function () {
      if (step === 'question') goBack();
      else renderQuestion(true);
    });
    finish.addEventListener('click', function () { showResults(candidates(selectedGenres())); });
    $('recommendRestart').addEventListener('click', function () {
      history = []; step = 'genres'; device = ''; offers = []; activeQuestion = null;
      korean.checked = false;
      genreChoices.forEach(function (choice) { choice.checked = false; });
      renderQuestion(true);
    });
    renderQuestion(false);
    opener.disabled = false;
  }

  function row(g, i) {
    return '<li><a class="row" href="' + url(g) + '" target="_blank" rel="noopener">' +
      '<span class="rank">' + (i + 1) + '</span>' +
      '<div class="art">' + img(g) + '</div>' +
      '<div class="info"><span class="nm" title="' + esc(g.disp) + '">' + esc(g.disp) + '</span>' + (g.kn ? '<span class="en">' + esc(g.n) + '</span>' : '') + genreHtml(g) + badges(g) + patchLine(g) + '</div>' +
      '<div class="rating">' + rating(g) + '<span class="meta">' + metaTxt(g) + '</span></div>' +
      '<div class="pricecol">' + (g.d ? '<span class="dchip">-' + g.d + '%</span>' : '') + priceHtml(g) + lowHtml(g) + scoreHtml(g) + '</div>' +
      '</a></li>';
  }
  function card(g, i) {
    return '<a class="card" href="' + url(g) + '" target="_blank" rel="noopener">' +
      '<div class="art">' + img(g) + '<span class="rank">' + (i + 1) + '</span>' + (g.d ? '<span class="stick">-' + g.d + '%</span>' : '') + '</div>' +
      '<div class="cb"><div class="nm">' + esc(g.disp) + '</div>' + (g.kn ? '<div class="en">' + esc(g.n) + '</div>' : '') + genreHtml(g) +
      rating(g) + '<div class="meta">' + metaTxt(g) + '</div>' + badges(g) + patchLine(g) +
      '<div class="cfoot"><div>' + priceHtml(g) + '</div>' + scoreHtml(g) + '</div>' + lowHtml(g) + '</div></a>';
  }
  function renderMore() {
    var next = filtered.slice(shown, shown + PAGE);
    var fn = state.view === 'card' ? card : row;
    $('rows').insertAdjacentHTML('beforeend', next.map(function (g, j) { return fn(g, shown + j); }).join(''));
    shown += next.length;
    el.more.hidden = shown >= filtered.length;
    if (!el.more.hidden) el.more.textContent = '더 보기 (' + num(filtered.length - shown) + '개 남음)';
  }

  /* ---------- events ---------- */
  function change(fn) { fn(); state.preset = ''; apply(); }
  function bind() {
    el.presets.addEventListener('click', function (e) {
      var b = e.target.closest('[data-preset]'); if (!b) return;
      var p = PRESETS.filter(function (x) { return x.id === b.dataset.preset; })[0];
      state.s = p.s; state.preset = p.id;
      if (p.id === 'popular') state.hideFree = false;
      apply();
    });
    el.chain.addEventListener('change', function (e) {
      var i = Number(e.target.dataset.i), ss = sorts();
      change(function () {
        var k = e.target.value;
        if (!k) ss = ss.slice(0, i);
        else {
          ss = ss.filter(function (s, j) { return j === i || s.k !== k; });
          ss[Math.min(i, ss.length)] = { k: k, d: KEYS[k].def };
        }
        setSorts(ss);
      });
    });
    el.chain.addEventListener('click', function (e) {
      var b = e.target.closest('.dir'); if (!b) return;
      var i = Number(b.dataset.i), ss = sorts();
      change(function () { ss[i].d = ss[i].d === 'desc' ? 'asc' : 'desc'; setSorts(ss); });
    });
    el.weight.addEventListener('input', function () { change(function () { state.weight = Number(el.weight.value); }); });

    function fromSliders(which) {
      var a = Number(el.pminR.value), b = Number(el.pmaxR.value);
      if (a > b) { if (which === 'min') a = b; else b = a; }
      state.pmin = PRICE_STEPS[a];
      state.pmax = PRICE_STEPS[b];
    }
    el.pminR.addEventListener('input', function () { change(function () { fromSliders('min'); }); });
    el.pmaxR.addEventListener('input', function () { change(function () { fromSliders('max'); }); });
    function fromInputs() {
      var a = Math.max(0, Number(el.pmin.value) || 0);
      var b = el.pmax.value === '' ? -1 : Math.max(0, Number(el.pmax.value) || 0);
      if (b >= 0 && a > b) { var t = a; a = b; b = t; }
      state.pmin = a; state.pmax = b;
    }
    var pt;
    function commitPriceInputs() {
      clearTimeout(pt);
      pt = null;
      change(fromInputs);
      el.pmin.value = state.pmin || '';
      el.pmax.value = state.pmax >= 0 ? state.pmax : '';
    }
    [el.pmin, el.pmax].forEach(function (inp) {
      inp.addEventListener('input', function () {
        clearTimeout(pt);
        pt = setTimeout(function () { pt = null; change(fromInputs); }, 350);
      });
      inp.addEventListener('change', commitPriceInputs);
    });
    bindMobileLayout(function () { if (pt != null) commitPriceInputs(); });
    el.rating.addEventListener('input', function () { change(function () { state.rating = Number(el.rating.value); }); });

    el.groups.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-v]'); if (!b) return;
      var key = b.parentNode.dataset.group, v = b.dataset.v;
      var g = GROUPS.filter(function (x) { return x.key === key; })[0];
      change(function () {
        if (g.multi) {
          var cur = state[key] ? state[key].split(',') : [];
          if (!v) cur = [];
          else if (cur.indexOf(v) !== -1) cur = cur.filter(function (x) { return x !== v; });
          else cur.push(v);
          state[key] = cur.join(',');
        } else state[key] = (state[key] === v && v !== '') ? '' : v;
      });
    });
    var t;
    function searchGames() { change(function () { state.q = el.q.value; }); }
    el.q.addEventListener('input', function () {
      clearTimeout(t);
      t = setTimeout(function () {
        searchGames();
        if (!el.mobileTools.hidden && el.resultStatus.getBoundingClientRect().top < el.mobileTools.getBoundingClientRect().bottom) {
          el.resultStatus.scrollIntoView({ block: 'start' });
        }
      }, 150);
    });
    el.q.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' || e.isComposing || el.mobileTools.hidden) return;
      clearTimeout(t);
      searchGames();
      el.q.blur();
      el.resultStatus.scrollIntoView({ block: 'start' });
    });
    function addTag(id) {
      change(function () { var s = selTags(); if (s.indexOf(String(id)) === -1) s.push(String(id)); state.tag = s.join(','); });
      el.tagQ.value = ''; tagActive = 0; hideTagList();
    }
    function removeTag(id) { change(function () { state.tag = selTags().filter(function (x) { return x !== String(id); }).join(','); }); }
    el.tagQ.addEventListener('input', function () { tagActive = 0; showTagList(); });
    el.tagQ.addEventListener('focus', function () { clearTimeout(tagHideTimer); showTagList(); });
    el.tagQ.addEventListener('blur', function () { tagHideTimer = setTimeout(hideTagList, 150); });
    el.tagQ.addEventListener('keydown', function (e) {
      var items = el.tagList.querySelectorAll('[data-add]');
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (!items.length) return;
        tagActive = (tagActive + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
        showTagList();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (items[tagActive]) addTag(items[tagActive].dataset.add);
      } else if (e.key === 'Escape') {
        hideTagList();
      } else if (e.key === 'Backspace' && !el.tagQ.value && selTags().length) {
        removeTag(selTags().slice(-1)[0]);
      }
    });
    el.tagList.addEventListener('mousedown', function (e) { e.preventDefault(); });
    el.tagList.addEventListener('click', function (e) { var b = e.target.closest('[data-add]'); if (b) addTag(b.dataset.add); });
    el.tagPop.addEventListener('click', function (e) { var b = e.target.closest('[data-add]'); if (b) addTag(b.dataset.add); });
    el.tagSel.addEventListener('click', function (e) { var b = e.target.closest('[data-rm]'); if (b) removeTag(b.dataset.rm); });
    el.hideFree.addEventListener('change', function () { change(function () { state.hideFree = el.hideFree.checked; }); });
    el.hideAdult.addEventListener('change', function () { change(function () { state.hideAdult = el.hideAdult.checked; }); });
    $('reset').addEventListener('click', function () { state = Object.assign({}, DEFAULTS, { view: state.view }); apply(); });
    document.querySelectorAll('[data-view]').forEach(function (b) {
      b.addEventListener('click', function () { state.view = b.dataset.view; apply(); });
    });
    el.more.addEventListener('click', renderMore);
    el.searchHint.addEventListener('click', function (e) {
      if (!e.target.closest('#clearForSearch')) return;
      // keep the query, sort and view; drop every filter including the default review/free filters
      state = Object.assign({}, DEFAULTS, { q: state.q, s: state.s, view: state.view, weight: state.weight, reviews: '', hideFree: false, preset: '' });
      apply();
    });
    function openPatch(e) {
      var tg = e.target.closest('[data-tag]');
      if (tg) {
        e.preventDefault(); e.stopPropagation();
        state.tag = tg.dataset.tag; state.preset = '';
        apply();
        document.querySelector('.status').scrollIntoView({ behavior: 'smooth', block: 'start' });
        return true;
      }
      var p = e.target.closest('[data-href]'); if (!p) return false;
      e.preventDefault(); e.stopPropagation();
      window.open(p.dataset.href, '_blank', 'noopener');
      return true;
    }
    el.results.addEventListener('click', openPatch, true);
    el.results.addEventListener('keydown', function (e) { if (e.key === 'Enter') openPatch(e); }, true);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        if (entries[0].isIntersecting && !el.more.hidden) renderMore();
      }, { rootMargin: '600px 0px' }).observe(el.more);
    }
  }

  setup();
  }
})();
