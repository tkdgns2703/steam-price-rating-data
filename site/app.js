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

    var questions = [
      ['액션', '세키로, 둠 이터널', '빠른 액션이나 전투가 끌려요?', '액션,슈팅,1인칭 슈팅,격투,핵 앤 슬래시'],
      ['전략', '문명 6, 엑스컴 2', '전략을 짜고 전술을 시험하는 게임이 좋아요?', '전략,실시간 전략,턴제 전략,턴제 전술,타워 디펜스'],
      ['공포', '바이오하자드 7, 파스모포비아', '공포 분위기가 있는 게임도 좋아요?', '공포,심리적 공포,생존 공포'],
      ['RPG', '엘든 링, 발더스 게이트 3', '캐릭터를 키우거나 장비를 맞추는 재미가 있으면 좋아요?', 'RPG,JRPG,CRPG,액션 RPG,전술 RPG,장비 기반'],
      ['모험', '노 맨즈 스카이, 서브노티카', '넓은 세계를 돌아다니며 탐험하고 싶어요?', '어드벤처,탐험,오픈 월드,오픈 월드 생존 제작'],
      ['시뮬레이션', '시티즈: 스카이라인, 플래닛 주', '농장이나 도시, 가게를 꾸리고 운영하고 싶어요?', '시뮬레이션,경영,생활 시뮬레이션,농장 시뮬레이션,도시 건설,가게 운영,자동화'],
      ['퍼즐', '포탈 2, 바바 이즈 유', '단서를 모으거나 퍼즐을 푸는 재미를 원해요?', '퍼즐,추리,퍼즐 플랫폼,방 탈출,숨은 그림 및 물체'],
      ['생존', '발헤임, 러스트', '자원을 모아 만들고 살아남는 게임이 끌려요?', '생존,크래프팅,오픈 월드 생존 제작,자원관리'],
      ['캐주얼', '스타듀 밸리, 언패킹', '가볍게 쉬어갈 수 있는 게임이 좋아요?', '캐주얼,휴식,힐링,농장 시뮬레이션,생활 시뮬레이션'],
      ['스토리', '', '이야기가 중심인 게임이 끌려요?', '풍부한 스토리,쌍방향 소설,비주얼 노벨,자신이 선택하는 모험'],
      ['플랫포머', '', '점프와 이동을 정교하게 조작하는 게임이 끌려요?', '2D 플랫폼,3D 플랫폼,정밀 플랫폼,플랫폼'],
      ['로그라이크', '', '매번 달라지는 판에 여러 번 도전하고 싶어요?', '로그라이크,로그라이트,액션 로그라이크,로그라이크 덱빌딩,로그라이크 덱 빌딩'],
      ['협동', '', '친구와 협동할 수 있으면 좋아요?', '협동,온라인 협동,로컬 협동,협동 캠페인'],
      ['스포츠', '', '축구처럼 직접 승부를 겨루는 스포츠 게임이 좋아요?', '스포츠,축구']
    ].map(function (question) {
      return {
        label: question[0], examples: question[1], text: question[2],
        tags: tagSet(question[3])
      };
    });
    var routes = [
      ['액션', '액션은 어떤 전투가 더 끌려요?',
        ['가까이 붙어서 싸우기', '칼싸움,핵 앤 슬래시,격투,비뎀업,소울라이크', '반격 타이밍을 익혀 어려운 전투를 깨는 재미도 좋아요?', '소울라이크,보스 러시,초고난도', '도전적인 전투'],
        ['총으로 조준해서 싸우기', '슈팅,1인칭 슈팅,3인칭 슈팅', '팀을 짜서 다른 플레이어와 총격전을 벌이는 것도 좋아요?', 'PvP,팀 기반,경쟁', '팀 대전']],
      ['전략', '전략 게임에서 어떻게 지휘하고 싶어요?',
        ['한 턴씩 생각하기', '턴제 전략,턴제 전술,턴제 전투,턴제', '도시나 문명을 키우면서 길게 판을 짜는 게임도 좋아요?', '4X,도시 건설,외교', '문명·도시 운영'],
        ['실시간으로 지휘하기', '실시간 전략,실시간 전술,액션 RTS,일시 정지 가능한 실시간', '전투 중에 기지를 짓고 병력까지 생산하고 싶어요?', '기지 건설,자원관리,건설', '기지·병력 생산']],
      ['공포', '어떤 종류의 공포가 더 끌려요?',
        ['쫓기면서 살아남기', '생존 공포,생존,좀비', '부족한 탄약이나 물자를 아끼면서 탈출하고 싶어요?', '자원관리,인벤토리 관리,좀비', '물자 관리'],
        ['분위기와 심리적 긴장', '심리적 공포,분위기 있는,초자연,러브크래프트', '직접 싸우기보다 단서를 모아 미스터리를 푸는 쪽이 좋아요?', '미스터리,추리,수사,퍼즐', '공포 미스터리']],
      ['RPG', 'RPG에서 어떤 재미를 더 기대해요?',
        ['직접 싸우고 장비 맞추기', '액션 RPG,장비 기반,파밍', '실시간 전투에서 회피나 반격을 연습하는 것도 좋아요?', '소울라이크,보스 러시,초고난도', '회피·반격'],
        ['동료와 이야기 쌓기', '파티 기반 RPG,풍부한 스토리,CRPG,JRPG', '내 선택에 따라 이야기나 결말이 달라지는 게 좋아요?', '선택의 중요성,복수 결말,자신이 선택하는 모험', '선택과 결말']],
      ['모험', '모험을 할 때 어떤 방식이 좋아요?',
        ['길을 정하지 않고 탐험하기', '오픈 월드,샌드박스,비선형', '탐험하면서 자원을 모아 장비나 거점을 만들고 싶어요?', '크래프팅,기지 건설,오픈 월드 생존 제작', '제작과 거점'],
        ['이야기를 따라가며 탐험하기', '풍부한 스토리,내러티브,선형', '곳곳을 조사해 숨은 단서를 발견하는 것도 좋아요?', '수사,미스터리,추리,포인트 앤드 클릭', '단서 조사']],
      ['시뮬레이션', '어떤 걸 운영해보고 싶어요?',
        ['도시나 시설 운영하기', '도시 건설,경영,경제,가게 운영', '생산 라인을 짜서 자원이 자동으로 돌아가게 하고 싶어요?', '자동화,자원관리,인벤토리 관리', '생산 자동화'],
        ['농장이나 일상 꾸미기', '농장 시뮬레이션,생활 시뮬레이션,농업', '정해진 목표 없이 천천히 꾸미는 쪽이 좋아요?', '릴랙싱,아늑함,장식', '느긋하게 꾸미기']],
      ['퍼즐', '어떤 퍼즐이 더 끌려요?',
        ['규칙을 찾고 조작하기', '논리,물리,퍼즐 플랫폼', '생각뿐 아니라 점프나 움직임 타이밍도 맞추고 싶어요?', '퍼즐 플랫폼,정밀 플랫폼,시간 조작', '조작 퍼즐'],
        ['단서를 모아 사건 풀기', '추리,수사,미스터리,방 탈출', '방이나 현장을 직접 뒤져서 단서를 찾고 싶어요?', '방 탈출,숨은 그림 및 물체,포인트 앤드 클릭', '현장 조사']],
      ['생존', '살아남는 과정에서 뭐가 더 중요해요?',
        ['채집하고 기지 만들기', '크래프팅,기지 건설,오픈 월드 생존 제작', '친구와 역할을 나눠 함께 거점을 키우고 싶어요?', '협동,온라인 협동', '협동 건설'],
        ['위험한 적과 버티기', '생존 공포,좀비,배틀 로얄,약탈 슈팅,PvP', '다른 플레이어와 자원이나 장비를 두고 경쟁하고 싶어요?', 'PvP,배틀 로얄,경쟁,익스트랙션 슈터', '생존 경쟁']],
      ['캐주얼', '쉬는 시간에 뭘 해보고 싶어요?',
        ['느긋하게 꾸미기', '릴랙싱,아늑함,장식,생활 시뮬레이션', '농장이나 동물을 돌보면서 천천히 진행하는 것도 좋아요?', '농장 시뮬레이션,농업,동물', '농장과 동물'],
        ['짧게 한 판씩 즐기기', '아케이드,미니게임,파티 게임,매치 3', '친구나 가족이 바로 합류해서 같이 할 수 있으면 좋아요?', '로컬 협동,로컬 멀티플레이어,파티 게임', '로컬 멀티플레이']],
      ['PC 온라인', 'PC 온라인에서 어떤 플레이를 하고 싶어요?',
        ['캐릭터 키우기', 'RPG,액션 RPG,MMORPG', '던전을 돌며 실시간으로 전투하는 쪽이 좋아요?', '액션 RPG', '던전 전투'],
        ['팀을 짜서 대전하기', '스포츠,PvP,경쟁', '축구 경기보다 총격전이 더 끌려요?', '1인칭 슈팅', '총격전']]
    ].map(function (entry) {
      var genre = questions.find(function (question) { return question.label === entry[0]; });
      var scope = genre
        ? function (game) { return !game.officialUrl && hasTag(game, genre); }
        : function (game) { return !!game.officialUrl; };
      return {
        genre: genre, text: entry[1], scope: scope,
        options: entry.slice(2).map(function (choice) {
          var option = { label: choice[0], tags: tagSet(choice[1]), scope: scope };
          option.followup = {
            text: choice[2], tags: tagSet(choice[3]), label: choice[4],
            scope: function (game) { return matchesRule(game, option); }
          };
          return option;
        })
      };
    });
    var pcGames = [
      ['던전앤파이터', '액션 RPG', '액션,액션 RPG,협동', 'https://df.nexon.com/'],
      ['메이플스토리', 'MMORPG', 'RPG,MMORPG,2D 플랫폼,협동', 'https://maplestory.nexon.com/Home/Main'],
      ['FC 온라인', '축구·스포츠', '스포츠,축구,경쟁', 'https://fconline.nexon.com/main/index'],
      ['서든어택', '1인칭 슈팅', '액션,1인칭 슈팅,경쟁,협동', 'https://sa.nexon.com/main/index.aspx']
    ].map(function (entry) {
      return {
        disp: entry[0], genre: entry[1], officialUrl: entry[3], pl: ['win'], ko: 1,
        t: Array.from(tagSet(entry[2]))
      };
    });
    var devices = PLATFORMS.concat([['deck', '스팀덱'], ['', '상관없어요']]);
    var priceBands = [
      { label: '무료', max: 0 },
      { label: '₩10,000 이하', max: 10000 },
      { label: '₩10,000 초과 ~ ₩30,000', max: 30000 },
      { label: '₩30,000 초과', max: Infinity }
    ];
    var maxQuestions = 6, batch = 4, maxPerBand = 12;
    var opener = $('openRecommend'), body = $('recommendBody'), quiz = $('recommendQuiz');
    var stepLabel = $('recommendStep'), progress = $('recommendProgress'), questionHeading = $('recommendQuestion');
    var genrePanel = $('recommendGenres'), genreList = $('recommendGenreList'), useGenres = $('recommendUseGenres');
    var devicePanel = $('recommendDevice'), korean = $('recommendKorean'), pcDeviceNote = $('recommendPcDeviceNote');
    var answers = $('recommendAnswers'), previous = $('recommendPrevious');
    var finish = $('recommendFinish'), results = $('recommendResults'), bands = $('recommendBands');
    var summary = $('recommendSummary'), empty = $('recommendEmpty'), pcResults = $('recommendPcResults');
    var history = [], step = 'genres', device = '', activeQuestion = null;
    genreList.innerHTML = questions.map(function (question, index) {
      if (!question.examples) return '';
      return '<label class="recommend-genre"><input type="checkbox" value="' + index + '"><span><strong>' +
        esc(question.label) + '</strong> <span>(' + esc(question.examples) + ')</span></span></label>';
    }).join('') + '<label class="recommend-genre recommend-genre-online"><input type="checkbox" id="recommendPcOnline">' +
      '<span><strong>PC 온라인</strong> <span>(던파, 메이플, FC 온라인, 서든어택)</span></span></label>';
    var pcOnline = $('recommendPcOnline');
    var genreChoices = Array.from(genreList.querySelectorAll('input[value]'));

    function tagSet(list) {
      var names = new Set(list.split(','));
      return new Set(Object.keys(TAGS).filter(function (id) { return names.has(TAGS[id]); }).map(Number));
    }

    function hasTag(game, question) {
      return game.t.some(function (tag) { return question.tags.has(tag); });
    }

    function matchesRule(game, rule) {
      return (!rule.scope || rule.scope(game)) && hasTag(game, rule);
    }

    function selectedGenres() {
      return genreChoices.filter(function (choice) { return choice.checked; }).map(function (choice) { return questions[Number(choice.value)]; });
    }

    function candidates() {
      var genres = selectedGenres();
      var rejected = [], liked = [];
      history.forEach(function (answer) {
        if (answer.value === 'no') rejected.push(answer.question);
        if (answer.value === 'yes') liked.push(answer.question);
        if (answer.question.options && answer.value !== 'skip') liked.push(answer.question.options[Number(answer.value)]);
      });
      var pool = [];
      var steamGames = genres.length || !pcOnline.checked ? games : [];
      var catalog = pcOnline.checked ? steamGames.concat(pcGames) : steamGames;
      catalog.forEach(function (game) {
        if (state.hideAdult && game.adult) return;
        if (device === 'deck' ? !optOk(game, 'deck', '2') : device && !optOk(game, 'plat', device)) return;
        if (korean.checked && !optOk(game, 'ko', '2')) return;
        if (rejected.some(function (question) { return matchesRule(game, question); })) return;
        var selectedMatches = genres.filter(function (genre) { return hasTag(game, genre); });
        if (!game.officialUrl && genres.length && !selectedMatches.length) return;
        var matches = liked.filter(function (question) { return matchesRule(game, question); });
        var fit = 0.65 * matches.length;
        var quality = 0.88 * (game.rs || 0) + 0.12 * (game.d || 0) / 100;
        pool.push({
          game: game, fit: fit, score: fit + quality,
          reasons: matches.concat(selectedMatches).map(function (question) { return question.label; })
        });
      });
      return pool;
    }

    function nextQuestion(pool) {
      var asked = new Set(history.map(function (answer) { return answer.question; }));
      var last = history[history.length - 1];
      if (last && last.question.options && last.value !== 'skip') {
        var followup = last.question.options[Number(last.value)].followup;
        var focused = pool.filter(function (item) { return followup.scope(item.game); });
        if (focused.some(function (item) { return hasTag(item.game, followup); }) &&
            focused.some(function (item) { return !hasTag(item.game, followup); })) return followup;
      }
      var genres = selectedGenres();
      if (genres.length || pcOnline.checked) {
        return routes.find(function (route) {
          if (asked.has(route) || (route.genre ? !genres.includes(route.genre) : !pcOnline.checked)) return false;
          var scoped = pool.filter(function (item) { return route.scope(item.game); });
          return route.options.every(function (option, index) {
            var alternative = route.options[1 - index];
            return scoped.some(function (item) { return hasTag(item.game, option) && !hasTag(item.game, alternative); });
          });
        });
      }
      var weights = pool.map(function (item) { return Math.exp(item.fit); });
      var total = weights.reduce(function (sum, weight) { return sum + weight; }, 0);
      var best, bestSplit = 0.05;
      // A near-even split of the weighted candidates makes either answer informative.
      questions.forEach(function (question) {
        if (asked.has(question)) return;
        var matching = pool.reduce(function (sum, item, i) {
          return sum + (hasTag(item.game, question) ? weights[i] : 0);
        }, 0);
        var share = matching / total;
        var split = share * (1 - share);
        if (split > bestSplit) { best = question; bestSplit = split; }
      });
      return best;
    }

    function updateGenreButton() {
      var count = genreChoices.filter(function (choice) { return choice.checked; }).length + Number(pcOnline.checked);
      useGenres.textContent = count ? '선택한 장르로 계속 (' + count + ')' : '장르 상관없어요';
    }

    function renderQuestion(focus) {
      var number = step === 'genres' ? 1 : step === 'device' ? 2 : history.length + 3;
      stepLabel.textContent = '질문 ' + number + ' / ' + (maxQuestions + 2);
      progress.value = number;
      quiz.hidden = false;
      results.hidden = true;
      genrePanel.hidden = step !== 'genres';
      devicePanel.hidden = step !== 'device';
      pcDeviceNote.hidden = !pcOnline.checked;
      previous.hidden = step === 'genres';
      finish.hidden = step !== 'question';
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
        questionHeading.textContent = activeQuestion.text;
        var options = activeQuestion.options
          ? activeQuestion.options.map(function (option, index) {
            return '<button type="button" class="chip" data-answer="' + index + '">' + esc(option.label) + '</button>';
          }).join('')
          : '<button type="button" class="chip recommend-primary" data-answer="yes">좋아요</button>' +
            '<button type="button" class="chip" data-answer="no">빼주세요</button>';
        answers.innerHTML = options +
          '<button type="button" class="chip" data-answer="skip">상관없어요</button>';
      }
      body.scrollTop = 0;
      if (focus) questionHeading.focus();
    }

    function recommendationItem(item) {
      var game = item.game;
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
        ' · 윈도우</span></div><span class="recommend-online-link">공식 홈페이지</span></a></li>';
    }

    function shortlist(items) {
      var picks = [], deferred = [], genres = new Map();
      for (var item of items.slice(0, maxPerBand * 2)) {
        var genre = item.game.genres[0];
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
      var online = pool.filter(function (item) { return item.game.officialUrl; });
      pcResults.hidden = !online.length;
      pcResults.querySelector('ul').innerHTML = online.map(onlineItem).join('');
      var groups = priceBands.map(function () { return []; });
      pool.forEach(function (item) {
        if (item.game.officialUrl) return;
        var index = priceBands.findIndex(function (band) { return item.game.p <= band.max; });
        if (index >= 0) groups[index].push(item);
      });
      groups.forEach(function (items, index) {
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
      var pool = candidates();
      activeQuestion = history.length < maxQuestions ? nextQuestion(pool) : null;
      if (!activeQuestion) showResults(pool);
      else { step = 'question'; renderQuestion(true); }
    }

    function goBack() {
      if (step === 'device') step = 'genres';
      else if (!history.length) step = 'device';
      else activeQuestion = history.pop().question;
      renderQuestion(true);
    }

    genreList.addEventListener('change', updateGenreButton);
    useGenres.addEventListener('click', function () {
      step = 'device';
      renderQuestion(true);
    });
    opener.addEventListener('click', function () { dialog.showModal(); });
    answers.addEventListener('click', function (event) {
      var button = event.target.closest('[data-answer]');
      if (!button) return;
      if (step === 'device') device = button.dataset.answer;
      else history.push({ question: activeQuestion, value: button.dataset.answer });
      advance();
    });
    previous.addEventListener('click', goBack);
    $('recommendBack').addEventListener('click', function () {
      if (step === 'question') goBack();
      else renderQuestion(true);
    });
    finish.addEventListener('click', function () { showResults(candidates()); });
    $('recommendRestart').addEventListener('click', function () {
      history = []; step = 'genres'; device = ''; activeQuestion = null;
      korean.checked = false;
      pcOnline.checked = false;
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
