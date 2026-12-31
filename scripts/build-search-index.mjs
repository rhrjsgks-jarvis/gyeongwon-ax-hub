// 허브 통합검색 인덱스 생성기
// 실행: node scripts/build-search-index.mjs  (npm run build:index / npm test 전 자동 실행)
//
// 각 모듈의 실제 데이터는 public/*.html 안의 인라인 <script>에 박혀 있어 허브(React)가
// 직접 읽을 수 없다. 그래서 여기서 정적으로 추출해 public/search-index.json으로 떨궈두고,
// /search 페이지가 그 JSON만 읽어 통합검색을 수행한다.
//
// 주의: 모듈 데이터를 수정하면 이 스크립트를 다시 돌려야 인덱스가 최신화된다.
// scripts/test-search.mjs가 "커밋된 인덱스 == 지금 생성한 인덱스"를 검사해 누락을 막는다.

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
// 색인과 질의는 **같은 정규화**를 거쳐야 한다 — 한쪽만 쉼표를 지우면
// "1,853"으로 색인되고 "1853"으로 찾아 영영 안 걸린다. 그래서 규칙을 한 파일에 둔다.
// (그래서 이 스크립트는 --experimental-strip-types 로 돈다 — package.json 참고)
import { normalize } from '../lib/searchTerms.ts';
import { HIDDEN } from '../lib/hidden.ts';   // 잠시 감춘 도구는 색인·자동완성에서 뺀다

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pub = (f) => path.join(__dirname, '..', 'public', f);
const read = (f) => fs.readFileSync(pub(f), 'utf8');

const entries = [];
// 통합 상세의 품목 자료. 화면용 원문에서 색인과 동시에 갱신한다.
const guide = { install: {}, care: {}, warranty: {}, fill: {} };
/*
 * **화면에 보이는 제목은 반드시 검색어에 들어간다.**
 *
 * 각 절이 kw 를 손으로 짓다 보니 AS 묶음 107건만 제목이 빠져 있었다 — 화면에는
 * `김치냉장고 보증기간` 이라고 적혀 있는데 kw 에는 `보증` 만 있어 **그 제목 그대로 쳐도
 * 0건**이었다(`로열블루`도 같은 이유로 0건). 화면에 적힌 말로 못 찾는 것은 검색이 아니다.
 *
 * 절마다 고치면 다음 모듈에서 또 빠지므로 **여기 한 곳에서** 붙인다.
 * `test-search.mjs` 가 전 항목에 대해 이 불변식을 검사한다.
 */
const add = (e) => entries.push({ ...e, kw: `${e.kw} ${e.title}` });

/*
 * ── 1. 제품 상세검색: **제품만** ──
 * **분류(카테고리)·제목은 넣지 않는다**(2026-08-11 사용자 요청: *"제품상세검색 항목은
 * 제품관련만 검색되도록 해주세요. 다른 제목이나 분류가 검색되면 안 됩니다. 말 그대로
 * 가전제품(CE+MX+B2B)만 검색입니다"*).
 *
 * 예전에는 카테고리 줄(`t:'category'`)도 함께 넣어, "냉장고"를 치면 제품 108종 사이에
 * **"냉장고"라는 분류 줄**이 끼어 있었다. 분류로 찾는 일은 설치환경·타사비교 묶음이 하고,
 * 이 묶음은 **제품 그 자체**만 담는다. `/finder` 화면은 원래부터 제품 카드만 렌더한다.
 */
{
  const html = read('finder-app.html');
  const grab = (re) => {
    const m = html.match(re);
    return m ? JSON.parse(m[1]) : [];
  };
  const products = [
    ...grab(/let PRODUCTS = (\[[\s\S]*?\]);/),
    ...grab(/const HARMAN_PRODUCTS = (\[[\s\S]*?\]);/),
  ];
  for (const p of products) {
    add({
      t: 'product', m: 'finder', title: p.model,
      sub: `${p.cat}${p.group ? ' · ' + p.group : ''}`,
      kw: [p.model, p.cat, p.group, ...(p.on || []), ...(p.fx || []).flat(), ...(p.usp || [])].filter(Boolean).join(' '),
      href: `/finder?q=${encodeURIComponent(p.model)}`,
      // 통합검색에서 카탈로그를 열지 않고 바로 상세 스펙을 펼쳐보기 위한 데이터
      spec: (p.fx || []).filter((f) => f[1]),
      on: p.on || [],
      off: p.off || [],
      note: p.note || '',
      usp: p.usp || [],
      catOk: !!p.cat_ok,
    });
  }

  /*
   * ── 삼성닷컴 수집분(finder-extra 의 add)도 담는다 (2026-08-30 사장님 지시) ────────
   * *"통합검색창이 모델파인더 상위호환기능입니다"* — 그런데 모델파인더가 찾는
   * 1,697종 중 인라인 574종만 색인에 있어 **1,123종이 통합검색에서 0건**이었다
   * (폴드8 SM-F976 이 그 예다). 상위호환이려면 모델파인더가 찾는 것은 다 찾아져야 한다.
   *
   * **경량으로 담는다** — fx 전문까지 넣으면 색인이 3MB 를 넘는다. 통합검색의 몫은
   * "빠른 진입점"까지고(제품명·모델코드·카테고리로 걸리면 된다) 세부 사양 검색은
   * 딥링크(/finder?q=모델)로 넘어간 모델파인더가 한다. 상세 펼침(spec)도 안 담는다 —
   * 그건 카탈로그 대조분만의 것이고, 이 항목들은 눌러서 모델파인더로 간다.
   *
   * **묶음(세트)은 뺀다** — 모델파인더가 빼는 것과 같은 규칙(finder-merge.js 한 벌).
   */
  {
    const extra = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'public', 'finder-extra.json'), 'utf8'));
    const mergeSrc = fs.readFileSync(path.join(__dirname, '..', 'public', 'finder-merge.js'), 'utf8');
    const w = {};
    new Function('window', mergeSrc)(w);
    const isPkg = (w.AX_FILL && w.AX_FILL.isPackage) || (() => false);
    for (const p of products) {
      const rows = extra.fill?.[p.model] || [];
      const selected = w.AX_FILL.pickRows(p, rows);
      if (selected.length) guide.fill[p.model] = selected.map(row => rows.indexOf(row));
    }
    const have = new Set(products.map((x) => x.model));
    let n = 0;
    for (const p2 of (extra.add || [])) {
      if (!p2.model || have.has(p2.model) || isPkg(p2)) continue;
      add({
        t: 'product', m: 'finder', title: p2.model,
        sub: (p2.cat || '') + (p2.group ? ' · ' + p2.group : '') + ' · 삼성닷컴 수집분',
        kw: [p2.model, p2.cat, p2.rawcat, p2.group, p2.dimtxt].filter(Boolean).join(' '),
        href: '/finder?q=' + encodeURIComponent(p2.model),
      });
      n++;
    }
    console.log('  삼성닷컴 수집분 ' + n + '종을 경량으로 담음 (통합검색 = 모델파인더 상위호환)');
  }
}

/*
 * 미니앱 안의 객체 리터럴을 그대로 꺼내 쓴다.
 * JSON 이 아니라 홑따옴표·주석·후행 쉼표가 섞인 JS 리터럴이라 JSON.parse 로는 안 되고,
 * 정규식으로 필드를 하나씩 긁으면 원문이 조금만 바뀌어도 **조용히 빈 값이 된다**
 * (그러면 그 모듈이 통째로 검색에서 사라지는데 화면에는 아무 표시도 안 난다).
 * 우리 저장소의 우리 소스라 평가해서 읽는 편이 훨씬 안전하다 — 못 찾으면 던진다.
 */
function literal(html, re, label) {
  const m = html.match(re);
  if (!m) throw new Error(`${label} 를 찾지 못했습니다 — 원문 형식이 바뀌었는지 확인할 것`);
  return (0, eval)(`(${m[1]})`);
}
/* 중첩 객체·배열을 통째로 한 줄 키워드로 편다(값만 쓰고 키 이름은 버린다) */
function flatten(v, out = []) {
  if (v == null) return out;
  if (Array.isArray(v)) { for (const x of v) flatten(x, out); return out; }
  if (typeof v === 'object') { for (const k of Object.keys(v)) flatten(v[k], out); return out; }
  out.push(String(v));
  return out;
}

// ── 2. 설치환경 가이드: 카테고리 + 검색어 + **본문 전체** ──
// 예전에는 data-kw 만 담았는데, 그러면 "이격거리 50mm"·"천장고"·"전용 콘센트"처럼
// 상담에서 실제로 묻는 말이 하나도 안 걸렸다. 본문(공간·설비·체크리스트·주의)까지 넣는다.
//
// **검색어는 `CAT_KW` 에서 읽는다.** 카테고리 고르기를 심벌 타일로 바꾸면서(2026-08-12)
// 타일을 `INSTALL_DB` 에서 세워 그리게 됐고, 그때 옛 `data-kw` 속성이 HTML 에서 사라졌다.
// 정규식으로 속성을 긁던 코드가 **조용히 빈 값**이 되어 '키친핏'·'사이드바이사이드' 같은
// 검색어 21건이 색인에서 통째로 빠졌다(재생성 대조 검사가 잡아냈다).
// `literal()` 로 평가해 읽으므로 이제는 못 찾으면 조용히 넘어가지 않고 **던진다.**
{
  const html = read('install-app.html');
  const DBI = literal(html, /const INSTALL_DB = (\{[\s\S]*?\n\});/, 'install-app.html 의 INSTALL_DB');
  const KWI = literal(html, /const CAT_KW = (\{[\s\S]*?\n\});/, 'install-app.html 의 CAT_KW');
  for (const [cat, d] of Object.entries(DBI)) {
    guide.install[cat] = { space: d.space || [], checks: d.checklist || [] };
    add({ t: 'category', m: 'install', title: cat, sub: d.subtitle || '설치 공간·전기/급배수 요건',
      kw: [cat, KWI[cat] || '', '설치 설치환경 이격 치수',
        ...flatten([d.subtitle, d.types, d.space, d.utility, d.checklist, d.cautions])].join(' '),
      href: `/install?cat=${encodeURIComponent(cat)}` });
  }
}

// ── 3. 타사비교: 카테고리 + 삼성 비교 모델 + 셀링포인트 ──
// 카테고리 이름만 담아 뒀더니 "Micro RGB"·"무풍" 같은 셀링포인트로는 안 걸렸다.
{
  const html = read('compare-app.html');
  const DBC = literal(html, /\nconst DB = (\{[\s\S]*?\n\});/, 'compare-app.html 의 DB');
  for (const [cat, d] of Object.entries(DBC)) {
    const sams = d.samsung || [];
    /*
     * **타사 모델코드를 색인에 담지 않는다**(2026-08-30). CLAUDE.md 가 못 박은 규칙이다 —
     * *"LG 모델은 타사비교에만 넣고 모델파인더·통합검색 인덱스에는 절대 넣지 않는다"*.
     * 그런데 `flatten(d)` 가 카테고리 객체를 통째로 펼쳐 `competitors` 까지 담고 있었다.
     * 실측 — 타사 모델코드 **54종 전부**가 `search-index.json` 에 들어가 있었다
     * (`kw` 가 소문자라 대문자로 grep 하면 안 보인다. **소문자로 대조할 것**).
     *
     * **브랜드 이름은 남긴다** — 막는 것은 모델이지 브랜드가 아니고, 상담사가
     * *"하이센스 비교"* 로 찾는 것은 막을 이유가 없다.
     */
    const { competitors, ...rest } = d;
    add({ t: 'category', m: 'compare', title: cat, sub: '타사비교 · 스펙 비교표·응대 스크립트',
      kw: [cat, '비교 타사비교 경쟁사 lg', ...Object.keys(competitors || {}), ...flatten(rest)].join(' '),
      href: `/compare?cat=${encodeURIComponent(cat)}` });
    for (const s of sams) {
      add({ t: 'product', m: 'compare', title: s.name, sub: `${cat} · 타사비교 삼성 대표모델`,
        kw: [s.name, cat, '타사비교 비교 경쟁사', ...flatten([s.on, s.specs, s.grade])].join(' '),
        href: `/compare?cat=${encodeURIComponent(cat)}` });
    }
  }
}

// ── 4. AI구독 케어: 대상 제품 + 케어 내용 ──
{
  const html = read('care-app.html');
  const m = html.match(/const PRODUCTS = \[([\s\S]*?)\n\];/);
  const DATA = literal(html, /\nconst DATA = (\{[\s\S]*?\n\});/, 'care-app.html 의 DATA');
  /*
   * **모바일 구독은 DATA 에 없다** — 회차 구조가 없어 별도 객체(`MX_SUB`)로 둔다.
   * 그것까지 담지 않으면 화면에 크게 적힌 '잔존가 보장'·'Samsung Care+'·'민팃' 으로
   * 검색해도 0건이 된다. 화면에 적힌 말로 못 찾는 것은 검색이 아니다(AS 묶음에서 이미
   * 같은 실수를 했다). 방문케어 관련 말은 넣지 않는다 — 모바일에는 없는 개념이다.
   */
  const MX = literal(html, /\nconst MX_SUB = (\{[\s\S]*?\n\});/, 'care-app.html 의 MX_SUB');
  const mxKw = flatten(MX).join(' ') + ' 모바일 구독 갤럭시 구독클럽 자급제 스마트폰 구독';
  /*
   * **PC·태블릿은 또 다른 상품이라 자료도 따로다**(`AI2_SUB`, AI 구독클럽 올인원 2.0).
   * 안 담으면 화면에 크게 적힌 '올인원 2.0'·'구독케어'·'선납금'·'파손보상' 으로 검색해도
   * 0건이 된다 — 모바일에서 이미 같은 실수를 했다.
   */
  const AI2 = literal(html, /\nconst AI2_SUB = (\{[\s\S]*?\n\});/, 'care-app.html 의 AI2_SUB');
  const ai2Kw = flatten(AI2).join(' ') + ' pc 노트북 태블릿 구독 올인원 갤럭시북 갤럭시탭 구독케어 파손보상';
  /*
   * **2026-10-15 개편분(방문케어 프리미엄·라이트·셀프케어)은 DATA 가 아니라 `CARE_PLANS` 에 있다.**
   * 그걸 안 담아 「셀프케어」·「라이트」·「종합점검/케어」가 품목에 따라 안 찾혔다(2026-10-16 확인).
   * 유형 이름(PLAN_TYPE) · 케어 종류와 그 항목 · 주기 · 유의사항을 품목마다 붙인다.
   */
  const PLANS = JSON.parse(html.match(/\nconst CARE_PLANS = (\{.*?\});\n/)[1]);
  const PTYPE = literal(html, /\nconst PLAN_TYPE = (\{[\s\S]*?\n\});/, 'care-app.html 의 PLAN_TYPE');
  for (const [key, data] of Object.entries(PLANS)) {
    guide.care[key] = {
      title: data.title,
      kinds: Object.keys(data.kinds || {}),
      plans: [...new Set(Object.values(data.plans || {}).map(p => [PTYPE[p.type]?.nm, p.cycle && p.cycle + '개월'].filter(Boolean).join(' ')))],
    };
  }
  const planKw = (key) => {
    const p = PLANS[key];
    if (!p) return '';
    const plans = Object.values(p.plans || {});
    return [
      ...new Set(plans.map((q) => `${PTYPE[q.type]?.nm || ''} ${PTYPE[q.type]?.short || ''}`)),
      ...new Set(plans.map((q) => `${q.cycle}개월 주기 ${q.cycle}개월형`)),
      ...Object.entries(p.kinds || {}).map(([k, items]) => `${k} ${items.join(' ')}`),
      ...flatten(p.heads || []),
      ...flatten(p.notes || []),
    ].join(' ');
  };
  if (m) {
    const re = /\{key:"([^"]+)",\s*name:"([^"]+)",[^}]*?desc:"([^"]*)"[^}]*?st:"([^"]*)"/g;
    let x;
    while ((x = re.exec(m[1]))) {
      const isMx = x[4] === 'mx', isAi2 = x[4] === 'ai2';
      add({ t: 'care', m: 'care', title: x[2], sub: `AI구독 케어 · ${x[3]}`,
        kw: [x[2], x[3],
          isAi2 ? ai2Kw : isMx ? mxKw : '케어십 구독 care 방문케어 자가관리 무상수리',
          ...(isMx || isAi2 ? [] : flatten(DATA[x[1]])), planKw(x[1])].join(' '),
        href: `/care?cat=${encodeURIComponent(x[1])}` });
    }
  }
  /* 블루패스 — 앱 첫 화면이 곧 블루패스라 `/care` 로 보낸다. 타일·조건·스페셜 패스까지 */
  const BP = literal(html, /\nconst BLUEPASS = (\{[\s\S]*?\n\});/, 'care-app.html 의 BLUEPASS');
  add({ t: 'care', m: 'care', title: '블루패스', sub: 'AI구독 케어 · 적용 기간과 대상 확인',
    kw: ['블루패스 bluepass 구독 혜택 스페셜 패스', '삼성전자 세일 페스타 삼세페 구독료 할인 첫 정기결제 삼성카드 다품목 구독 할인 멤버십 포인트 추가 구독 할인 선납 할인', ...flatten(BP).filter(x=>!/[0-9]%|2026[.]12/.test(String(x)))].join(' '),
    href: '/care?mode=bluepass' });
}

// ── 5. AS 관련 정보: 품목별 보증 · 물류센터 · 이전설치 협력사 ──
// 상담에서 "수원은 어느 센터죠"·"컴프레서 몇 년이죠"는 허브 검색창에도 그대로 들어온다.
{
  const html = read('as-app.html');
  /*
   * **`?q=` 는 AS 앱 안의 항목 제목이어야 한다** — 화면에 적히는 제목이 아니다.
   *
   * 108건이 전부 맨 `/as` 로 가던 것을 고친 것인데(2026-08-12), 앱이 그 값으로
   * 자기 목록에서 항목을 찾아 `go()` 를 부르므로 **제목이 한 글자라도 다르면
   * 조용히 검색 결과만 뜬다.** 그래서 화면 제목(`냉장고 보증기간`)이 아니라
   * 앱 제목(`냉장고`)을 넣는다. 어긋나면 `test-search.mjs` 가 잡는다.
   */
  const asLink = (title) => `/as?q=${encodeURIComponent(title)}`;
  const DBA = literal(html, /\nconst DB = (\{[\s\S]*?\});\n/, 'as-app.html 의 DB');
  const CEN = literal(html, /\nconst CENTERS = (\[[\s\S]*?\n\]);/, 'as-app.html 의 CENTERS');
  const OPS = literal(html, /\nconst OPS = (\{[\s\S]*?\n\});/, 'as-app.html 의 OPS');
  const VOCHQ = literal(html, /\nconst VOC_HQ = (\{[\s\S]*?\});/, 'as-app.html 의 VOC_HQ');
  const B2B = literal(html, /\nconst B2B = (\[[\s\S]*?\n\]);/, 'as-app.html 의 B2B');
  const IT = literal(html, /\nconst B2B_IT = (\[[\s\S]*?\n\]);/, 'as-app.html 의 B2B_IT');
  const SINK = literal(html, /\nconst SINK = (\[[\s\S]*?\n\]);/, 'as-app.html 의 SINK');
  const NAT = literal(html, /\nconst B2B_NATION = (\[[\s\S]*?\n\]);/, 'as-app.html 의 B2B_NATION');
  const MID = literal(html, /\nconst MID = (\[[\s\S]*?\n\]);/, 'as-app.html 의 MID');
  const ROYAL = literal(html, /\nconst ROYAL = (\{[\s\S]*?\});\n/, 'as-app.html 의 ROYAL');

  // 멤버십 등급 연장 — 화면에는 있는데 색인에 없어 '로열블루'가 0건이었다
  add({ t: 'category', m: 'as', title: `멤버십 ${ROYAL.grade}`, sub: ROYAL.benefit,
    kw: [...flatten(ROYAL), '멤버십 등급 연장 무상수리 로열'].join(' '), href: asLink(`멤버십 ${ROYAL.grade}`) });

  // 수리비 탭(2026-10-18) — 「출장비 얼마죠」로 찾아야 한다. 제목은 앱 searchDocs 의 제목과 같아야 딥링크가 착지한다
  add({ t: 'category', m: 'as', title: '출장비 · 수리비(기술료) · 부품비',
    sub: '삼성전자서비스 유상 수리 요금 — 평절기 기본 출장비 28,000원 · 성수기 33,000원',
    kw: '수리비 출장비 기술료 공임 공임비 부품비 부품값 부품가격 리퍼 리퍼부품 유상수리 무상수리 서비스요금 할증 야간 휴일 성수기 평절기 삼성전자서비스 요금 비용',
    href: asLink('출장비 · 수리비(기술료) · 부품비') });

  /* 휴대폰·태블릿 정품 부품가(2026-10-21) — 「폴드8 수리비」 로 찾아야 한다(사장님 지시).
     시리즈마다 한 줄. 누르면 AS 앱 수리비 탭의 부품가 검색이 그 시리즈로 열린다(`?pk=`).
     부품 이름 묶기(색상 떼기)는 앱의 partBase 와 같은 규칙이다. */
  const PK = JSON.parse(read('svc-parts.json'));
  const partBase = (n) => n.replace(/_[^_,]*$/, '').replace(/\s*\([^)]*\)\s*$/, '').trim() || n;
  const KIND_WORD = ['휴대폰 스마트폰 갤럭시', '휴대폰 스마트폰 폴더블 갤럭시 z', '태블릿 갤럭시탭 탭',
    'pc 컴퓨터 노트북 갤럭시북 갤럭시 북 북프로 키보드 터치패드 팬 fan 스피커 케이스', 'pc 컴퓨터 모니터 스탠드 받침대 목 하단'];
  const bySeries = new Map();
  /* 노트북 겸용 부품(「갤럭시 북3/북4 프로」)은 따로 한 줄을 세우지 않고 세대마다 넣는다 —
     2~4개짜리 줄이 열 개 넘게 늘어서면 「북4 수리비」 결과가 흩어진다. 앱의 pkGens 와 같은 규칙이다. */
  const pkGens = (r) => (r[0] === 3 && r[1].includes('/'))
    ? [...new Set((r[1].match(/북\d*/g) || []).map((t) => '갤럭시 ' + (t === '북' ? '북' : t) + ' 프로'))] : [r[1].trim()];
  for (const r of PK.rows) {
    for (const s of pkGens(r)) {
      const key = r[0] + '|' + s;
      if (!bySeries.has(key)) bySeries.set(key, { kind: r[0], series: s, rows: [] });
      bySeries.get(key).rows.push(r);
    }
  }
  for (const { kind, series, rows } of bySeries.values()) {
    const label = series === '기타 제품' ? `${['스마트폰', '폴더블', '태블릿'][kind]} 기타 모델` : kind === 3 ? `${series} 노트북` : series;
    const disp = rows.filter((r) => /디스플레이|DISPLAY|SCREEN|OCTA/i.test(r[4])).sort((a, b) => b[5] - a[5])[0];
    const won = (v) => v.toLocaleString() + '원';
    const parts = new Set(rows.map((r) => partBase(r[4])));
    add({ t: 'category', m: 'as', title: `${label} 수리비 · 부품 가격`,
      sub: (disp ? `${partBase(disp[4])} ${won(disp[5])}${disp[6] ? `(반납 시 ${won(disp[6])})` : ''} 등 ` : '')
        + `${parts.size}개 부품 · 정품 부품가(기술료 별도)`,
      kw: [series, series.replace(/^갤럭시\s*/, ''), series.replace(/\s+/g, ''), KIND_WORD[kind],
        '수리비 수리비용 부품 부품값 부품가격 액정 액정값 화면 디스플레이 배터리 후면커버 뒷판 자가수리 정품부품 삼성전자서비스',
        ...new Set(rows.map((r) => r[2])), ...parts, ...rows.map((r) => r[3])].join(' '),   // 부품번호(GH81-…)로도 — 자동완성 최상위 규칙
      // pkk = 구분 번호 — 「기타 제품」 처럼 같은 시리즈 이름이 여러 칸에 있어 이름만으로는 칸(휴대폰·태블릿·PC)을 못 고른다
      href: '/as?pk=' + encodeURIComponent(series) + '&pkk=' + kind });
  }

  /* 가전 소모품가(소모품샵 가전 7갈래, 2026-10-22) — 「에어컨 필터 가격」 「청소기 배터리 가격」 으로 찾아야 한다.
     갈래마다 한 줄. 누르면 AS 앱 수리비 탭 「가전 소모품가」 칸이 그 갈래로 열린다(`?fs=consum&ck=`). */
  const CSM = JSON.parse(read('svc-consum.json'));
  CSM.kinds.forEach((kind, ki) => {
    const rows = CSM.rows.filter((r) => r[0] === ki);
    const subs = [...new Set(rows.map((r) => r[1]).filter(Boolean))];
    const lo = Math.min(...rows.map((r) => r[4])), hi = Math.max(...rows.map((r) => r[4]));
    add({ t: 'category', m: 'as', title: `${kind} 소모품 가격`,
      sub: `${rows.length}개 · ${lo.toLocaleString()}~${hi.toLocaleString()}원 · 필터·리모컨 등 정품 소모품가`,
      kw: [kind, kind.replace(/·/g, ' '), ...subs, '소모품 소모품값 소모품가격 가격 부품값 정품 수리비 삼성전자서비스',
        ...new Set(rows.map((r) => r[2])), ...rows.map((r) => r[3])].join(' '),
      href: '/as?fs=consum&ck=' + ki });
  });
  {
    const rf = JSON.parse(fs.readFileSync(pub('install-cost.json'), 'utf8')).newInstall.categories.find((c) => c.key === 'rf');
    const cs = rf ? rf.sections.filter((x) => x.moved === 'as-contact') : [];
    if (cs.length !== 2) throw new Error('신규 설치 협력사 연락처 절(moved)이 둘이 아니다 — build:installcost 를 먼저 돌릴 것');
    add({ t: 'category', m: 'as', title: '신규 설치 협력사 연락처 (인덕션 설치사 · 후드장 리폼 · 인테리어핏)',
      sub: '새로 산 제품 설치 — 다설 · 중앙에너지 · 에스엘피 · 아이시티 · 후드장 리폼 · 인테리어핏',
      kw: ['신규설치 신규 설치 협력사 설치사 인덕션설치 후드장 리폼 인테리어핏 연락처 전화', ...cs.flatMap((x) => x.grid.flat())].join(' '),
      href: '/as?grp=g-new' });
  }
  add({ t: 'category', m: 'as', title: '교환 · 환불 기준 (소비자분쟁해결기준)',
    sub: '구입 10일 이내 교환·환급 · 1개월 이내 교환·무상수리 · 보증 경과 후 수리 불가 시 감가 + 10%',
    kw: '교환 환불 환급 반품 교환기준 환불기준 소비자분쟁해결기준 분쟁 감가상각 내용연수 수리불가 동일하자 리퍼폰 분실 부품없음 구입가',
    href: '/as?fs=conflict' });
  add({ t: 'category', m: 'as', title: '케어플러스 가전/TV 유료 서비스',
    sub: '전문 세척 · 필터 케어 · 이전 설치 — 가격은 1588-4190',
    kw: '케어플러스 삼성케어플러스 samsung care+ 전문세척 세척 분해세척 에어컨세척 세탁기세척 필터케어 이전설치 유료서비스 1588-4190',
    href: '/as?fs=careplus' });

  for (const [cat, d] of Object.entries(DBA)) {
    guide.warranty[cat] = { note: d.baseNote || '', core: d.core || [] };
    add({ t: 'category', m: 'as', title: `${cat} 보증기간`,
      sub: `무상보증 ${d.base}${d.hold ? ` · 부품보유 ${d.hold}년` : ''}`,
      kw: [cat, 'as 보증 무상보증 무상수리 부품보유 내용연수 핵심부품', ...flatten(d)].join(' '),
      href: asLink(cat) });
  }
  for (const c of CEN) {
    add({ t: 'contact', m: 'as', title: `${c.t} (물류센터)`, sub: `${c.n} · ${c.a}`,
      kw: [c.t, c.code, c.n, c.b, c.a, ...c.kw, ...flatten(OPS[c.code]),
        '물류센터 배송 설치 관할 tc 상황실 운영 voc'].join(' '), href: asLink(c.t) });
  }
  add({ t: 'contact', m: 'as', title: '물류 VOC 본사 창구', sub: `${VOCHQ.n} · 배송·설치 VOC 접수`,
    kw: [VOCHQ.n, ...flatten(VOCHQ.x), 'voc 물류 본사 접수 불만 배송 설치'].join(' '), href: asLink('물류 VOC 본사 창구') });
  for (const c of B2B) {
    add({ t: 'contact', m: 'as', title: `${c.p} · ${c.c} (빌트인 이전설치)`, sub: `${c.n} · ${c.a}`,
      kw: [c.p, c.c, c.code, c.n, ...flatten(c.x), c.a, '이전설치 빌트인 b2b 관할 협력사'].join(' '),
      href: asLink(`${c.p} · ${c.c}`) });
  }
  for (const c of IT) {
    add({ t: 'contact', m: 'as', title: `${c.p} · ${c.c} (IT 이전설치)`, sub: `${c.n} · ${c.a}`,
      kw: [c.p, c.c, c.code, c.n, c.d || '', c.a, '이전설치 it b2b 관할 협력사 노트북 모니터 프린터'].join(' '),
      href: asLink(`${c.p} · ${c.c}`) });
  }
  for (const s of SINK) {
    add({ t: 'contact', m: 'as', title: `${s.p} (싱크장 리폼)`, sub: `${s.n} · ${s.a}`,
      kw: [s.p, s.n, s.n2 || '', ...flatten(s.x), s.a, '싱크대 싱크장 리폼 식기세척기 식세기 빌트인 이전설치'].join(' '),
      href: asLink(s.p) });
  }
  for (const x of NAT) {
    add({ t: 'contact', m: 'as', title: `${x.t} 이전설치`, sub: `${x.p} · ${x.n} · ${x.d}`,
      kw: [x.p, x.t, x.n, x.d, ...flatten(x.x), '이전설치 전국 담당'].join(' '), href: asLink(`${x.t} 이전설치`) });
  }
  // 중앙에너지 설치 지사 — "우리 동네는 어디서 나오나"(접수는 본사콜 하나)
  for (const m of MID) {
    add({ t: 'contact', m: 'as', title: `${m.g} (중앙에너지)`, sub: `${m.tc} · ${m.a}`,
      kw: [m.g, m.tc, m.a, '중앙에너지 인덕션 정수기 후드 지사 설치 관할'].join(' '), href: asLink(`${m.g} (중앙에너지)`) });
  }
  /*
   * 삼성전자서비스 센터(AS센터 찾기) — 2026-10-23 통합검색 일원화로 들어왔다.
   * 예전에는 AS 앱 안 검색칸만 이 센터들을 찾았는데, 그 칸을 허브 안에서 감추면서
   * 통합검색이 맡지 않으면 센터를 찾을 길이 사라진다(최상위 규칙). `?svc=` 로 그 센터를 바로 연다.
   */
  const SVCJ = JSON.parse(read('svc-centers.json'));
  for (const x of SVCJ.items) {
    const name = String(x.full || '').replace(/^삼성전자\s+/, '');
    add({ t: 'center', m: 'as', title: name, sub: `${x.sd} ${x.sg} · ${x.ad}${x.home ? ' · 가전 접수' : ' · 모바일만'}`,
      kw: [x.nm, x.full, x.sd, x.sg, x.ad, x.tel || '', ...(x.it || []), 'as센터 서비스센터 수리 위치 주소 센터'].join(' '),
      href: `/as?svc=${encodeURIComponent(name)}` });
  }
}

// ── 6. 배치 시뮬레이터: 사이즈별 대표 규격 ──
// "냉장고 4도어가 몇 mm 죠"가 검색으로 바로 나와야 한다. 숨김 항목(`hidden`)은 넣지 않는다 —
// 목록·추천·대안이 같은 목록을 봐야 한다는 규칙과 같다(CLAUDE.md 공기청정기 벽걸이 건).
{
  const reps = JSON.parse(fs.readFileSync(pub('size-reps.json'), 'utf8'));
  /*
   * **방 이름으로도 찾을 수 있어야 한다** — 상담에서 나오는 말이 *"안방에 놓을 에어드레서"*
   * 이지 *"에어드레서 규격"* 이 아니다. 동의어표에 `안방 ↔ 침실1` 을 넣어 두고도 색인에
   * 두 표기가 **한 건도 없어** 그 질의가 통째로 0건이었다.
   *
   * 방↔가전 대응은 배치 시뮬레이터의 `ROOM_PLAN` 이 이미 들고 있다(가전 선택 시트의 방
   * 드롭다운 기본값이 이 표에서 나온다). **여기서 새로 짓지 않고 그 표를 읽는다** —
   * 따로 적으면 한쪽만 고쳤을 때 화면과 검색이 어긋난다.
   */
  const ROOM_PLAN = literal(read('place-app.html'), /\nconst ROOM_PLAN = (\{[\s\S]*?\n\});/,
    'place-app.html 의 ROOM_PLAN');
  // 도면 표기가 '침실1'인 곳이 절반이고 상담에서는 '안방'이라 부른다(CLAUDE.md 실측 120장)
  const ROOM_ALIAS = { 침실: ['침실', '안방', '침실1', '침실2', '침실3', '주침실'] };
  const roomsFor = (cat) => Object.entries(ROOM_PLAN)
    .filter(([, cats]) => cats.includes(cat))
    .flatMap(([use]) => ROOM_ALIAS[use] || [use]);

  for (const r of reps) {
    if (r.hidden) continue;
    const p = (r.parts || [])[0];
    add({ t: 'size', m: 'place', title: `${r.cat} ${r.size}`,
      sub: p ? `${p.raw} (${p.label})` : r.sizeLabel || '',
      kw: [r.cat, r.size, r.group, r.sizeLabel, r.note, '배치 시뮬레이터 치수 규격 사이즈 이격',
        ...roomsFor(r.cat),
        ...flatten(r.specs), ...flatten((r.parts || []).map((x) => [x.part, x.raw]))].join(' '),
      /*
       * **누르면 그 사이즈가 골라진 채로 열려야 한다.** 예전에는 70건이 전부 맨 `/place`
       * 라 앱 첫 화면만 열렸다(2026-08-12 사용자 지적). 카테고리와 사이즈를 `|` 로 잇는다 —
       * 카테고리만 넘기면 "건조기 폭 600mm"가 아니라 대표 사이즈가 잡힌다.
       */
      href: `/place?pick=${encodeURIComponent(`${r.cat}|${r.size}`)}` });
  }
}

// ── 6-b. 설치비용 · 사전준비 ──
// 상담에서 나오는 말은 *"사다리차 얼마죠"* · *"타공비"* · *"멀티탭 뭐 써야 하죠"* 다.
// **행이 아니라 절 단위로** 담는다 — 435행을 다 넣으면 색인이 40KB 늘어나는데, 허브 검색이
// 할 일은 "어느 표에 있는지"까지이고 그 안에서 다시 찾는 것은 앱의 검색창이 한다.
// 그래서 `?q=` 로 검색어를 함께 넘겨 **앱이 열리자마자 같은 말로 걸러 준다.**
{
  const IC = JSON.parse(fs.readFileSync(pub('install-cost.json'), 'utf8'));
  const link = (tab, cat) => `/install-cost?tab=${tab}${cat ? `&cat=${encodeURIComponent(cat)}` : ''}`;
  /*
   * **앱 검색창이 쓰는 검색어(`index[].k`)를 그대로 가져온다.** 표 글자를 여기서 따로 엮으면
   * 앱 쪽에 더한 것 — 현장 말(「양중비」)·표 밖 각주·비고 — 이 허브에서만 빠진다.
   * 2026-10-16 실제로 앱에서는 「양중비」 8건이 찾히는데 통합검색은 0건이었다.
   */
  const secKw = (tab, cat, sec) =>
    IC.index.filter((r) => r.tab === tab && r.cat === cat && r.sec === sec).map((r) => r.k).join(' ');

  for (const c of IC.newInstall.categories) {
    for (const s of c.sections) {
      const body = s.grid.slice(s.headRows).map((r) => r.filter(Boolean).join(' ')).join(' ');
      add({ t: 'cost', m: 'installcost', title: `${c.name} ${s.title}`,
        sub: `신규 설치 추가비 · ${s.grid.length - s.headRows}행`,
        kw: [c.name, s.title, '설치비 추가설치비 신규설치 견적 단가 로지텍', body,
          secKw('new', c.key, s.title), ...(c.notice || [])].join(' '),
        href: link('new', c.key) });
    }
  }
  for (const g of IC.careplus.groups) {
    for (const s of g.sections) {
      const body = s.rows.map((r) => r.note || [r.label, ...r.values].join(' ')).join(' ');
      /* 케어플러스 금액은 AS 관련 정보 › 수리비 › 케어플러스 칸 한 곳에(2026-10-22) — 그리로 보낸다 */
      add({ t: 'cost', m: 'as', title: `${g.name} ${s.title}`,
        sub: `케어플러스 이전설치 · ${s.rows.length}행`,
        kw: [g.name, s.title, '이전설치 재설치 철거 케어플러스 할증 사다리차 이동거리 단가', body,
          secKw('care', g.key, s.title)].join(' '),
        href: '/as?fs=careplus&cpv=move&cpg=' + encodeURIComponent(g.key) });
    }
  }
  /* 2027.1.1 케어플러스 판매가 인상 예정(2026-12-11 원문 공지) — 「인상」·「내년 단가」로 찾혀야 한다 */
  if (IC.careplus.notice) {
    add({ t: 'cost', m: 'as', title: '케어플러스 이전설치 · 2027년 단가 인상 예정',
      sub: `2027년 1월 1일부터 판매가 인상 예정 · ${IC.careplus.collectedAt.replace(/-/g, '.')} 원문 확인`,
      kw: ['케어플러스 이전설치 재설치 철거 인상 단가인상 가격인상 판매가 2027 내년 예정 공지', ...IC.careplus.notice].join(' '),
      href: '/as?fs=careplus&cpv=move&cpg=' + encodeURIComponent(IC.careplus.groups[0].key) });
  }
  // 안전한 사용준비 — 화면에 있는 말로 못 찾으면 검색이 아니다(AS 앱에서 배운 것).
  // **설치환경 가이드 품목 안으로 옮겼다**(2026-10-23 사장님 승인) — 자료는 install-cost.json 그대로, 주소만 그쪽이다.
  add({ t: 'cost', m: 'install', title: IC.safety.title,
    sub: `설치 전 준비 · 대상 ${IC.safety.targets.join(' · ')}`,
    kw: ['멀티탭 콘센트 정격 16A 220V 4000W 과부하 누전 차단 화재 설치 전 준비 안전',
      IC.safety.targets.join(' '), IC.safety.ok.items.map((i) => i.t || i).join(' '),
      IC.safety.no.items.map((i) => i.t || i).join(' '), IC.safety.lines.join(' ')].join(' '),
    href: '/install?prep=safety' });
  for (const c of IC.prepMore || []) {
    add({ t: 'cost', m: 'install', title: c.title, sub: '설치 전 준비',
      kw: [c.title, '설치 전 준비 유의사항 설치 불가', c.lead, ...(c.items || []).map((x) => x.t + ' ' + x.d)].join(' '),
      href: '/install?prep=' + encodeURIComponent(c.key) });
  }
}

// ── 5. 허브 모듈·외부 링크 (수동 정의 — 소스가 app/page.tsx라 여기서 별도 관리) ──
// 쿠폰 프로그램 URL만은 app/page.tsx의 COUPON_LINKS에서 직접 읽는다.
// 여기에 URL을 복사해두면 한쪽만 바뀌었을 때 검색 결과가 죽은 링크를 가리키게 된다.
const readSrc = (p) => fs.readFileSync(path.join(__dirname, '..', ...p.split('/')), 'utf8').replace(/\r\n/g, '\n');
/* 링크 묶음(LinkListCard)의 주소를 소스에서 뽑는다. **여기에 복사해 두지 말 것** —
   한쪽만 바뀌면 검색 결과가 죽은 링크를 가리킨다. */
function linkHref(constName) {
  const src = readSrc('app/page.tsx');
  const block = src.match(new RegExp('const ' + constName + ' = \\[([\\s\\S]*?)\\n\\]'));
  const m = block && block[1].match(/href:\s*'([^']+)'/);
  if (!m) throw new Error(`app/page.tsx의 ${constName}에서 URL을 찾지 못했습니다`);
  return m[1];
}
const couponHref = () => linkHref('COUPON_LINKS');

// 허브 모듈은 손으로 적지 않고 app/page.tsx의 MODULE_GROUPS에서 그대로 뽑는다.
// 손으로 적으면 화면에 보이는 워딩(섹션명·카드 설명)이 인덱스에 빠져 검색이 안 된다
// — 실제로 "교육"을 검색해도 📚 교육 섹션의 레벨업테스트·URL 퀴즈가 안 나왔다.
function hubModulesFromSource() {
  const src = readSrc('app/page.tsx');
  const block = src.match(/const MODULE_GROUPS[^=]*=\s*\[([\s\S]*?)\n\]\n/);
  if (!block) throw new Error('app/page.tsx에서 MODULE_GROUPS를 찾지 못했습니다');
  const body = block[1];
  const groups = [...body.matchAll(/title: '([^']+)',\s*\n\s*modules: \[/g)]
    .map((m) => ({ at: m.index, title: m[1] }));
  const mods = [...body.matchAll(
    /* title 과 desc 사이에 다른 줄(sub, 주석)이 와도 잡히게 — 붙어 있는 것을 전제하면
       줄 하나만 끼어도 그 카드가 조용히 색인에서 사라진다(2026-08-21 실제로 그랬다) */
    /href: '([^']+)',\s*\n\s*icon: '([^']*)',[\s\S]{0,300}?title: '([^']+)',[\s\S]{0,300}?desc: '([^']+)'/g)];
  if (!groups.length || !mods.length) throw new Error('MODULE_GROUPS 파싱 실패 — 형식이 바뀌었는지 확인할 것');
  const out = mods.map((m) => {
    const group = [...groups].reverse().find((g) => g.at < m.index);
    /* 옛 이름(sub)이 있으면 검색어에 넣는다 — '제품 상세검색' 으로 찾던 사람이 그대로 찾아야 한다 */
    const seg = body.slice(m.index, m.index + 400);
    const sub = (seg.match(/sub: '([^']+)'/) || [])[1] || '';
    return { href: m[1], title: m[3], sub, desc: m[4], group: group ? group.title : '' };
  });
  // AX 현황 대시보드는 그룹에 속하지 않고 허브 최하단 별도 섹션에 있어 위 블록에 없다
  const admin = src.match(
    /const ADMIN_MODULE[^=]*=\s*\{\s*\n\s*href: '([^']+)',\s*\n\s*icon: '[^']*',\s*\n\s*title: '([^']+)',\s*\n\s*desc: '([^']+)'/);
  if (!admin) throw new Error('app/page.tsx에서 ADMIN_MODULE을 찾지 못했습니다');
  out.push({ href: admin[1], title: admin[2], desc: admin[3], group: '📊 AX 현황' });
  return out;
}

/*
 * 개발중인 서비스도 화면에 보이므로 색인에 넣는다(2026-08-30).
 * 목록은 `lib/devModules.ts` **한 곳**에만 있다 — 여기서도 손으로 적으면 어긋난다.
 * 새로 만든 도구가 통합검색에서 안 나오면 상담사는 그것이 없는 줄 안다.
 */
function devModulesFromSource() {
  const all = readSrc('lib/devModules.ts');
  /* **DEV_MODULES 블록만** 읽는다 — 그 뒤에 다른 목록(한때 닫아 둔 것을 담던
     CLOSED_DEV_MODULES 가 있었다)이 생기면 화면에 없는 도구가 검색에 뜬다. */
  const start = all.indexOf('export const DEV_MODULES');
  const end = all.indexOf('\n]\n', start);
  if (start < 0 || end < 0) throw new Error('lib/devModules.ts 에서 DEV_MODULES 블록을 찾지 못함');
  const src = all.slice(start, end);
  const mods = [...src.matchAll(
    /href: '([^']+)',[\s\S]{0,300}?title: '([^']+)',[\s\S]{0,600}?desc: '([^']+)'/g)];
  if (!mods.length) throw new Error('lib/devModules.ts 파싱 실패 — 형식이 바뀌었는지 확인할 것');
  return mods.map((m) => {
    /* 옛 이름(sub)이 있으면 함께 줍는다 — 이름을 바꿔도 예전 말로 찾던 사람이 그대로
       찾아야 한다(허브 모듈의 sub 와 같은 장치. 통신향 · 자급제 비교계산기 ← 통신향 상담기). */
    const seg = src.slice(m.index, m.index + 900);
    const sub = (seg.match(/sub: '([^']+)'/) || [])[1] || '';
    return { href: m[1], title: m[2], desc: m[3], sub };
  });
}

// 사이드바/하단 내비 라벨과 그 그룹명도 검색어가 되어야 한다
function navLabelsFromSource() {
  const src = readSrc('components/Navigation.tsx');
  const out = new Map(); // href → 라벨·그룹명 모음
  const push = (href, ...words) => out.set(href, [...(out.get(href) || []), ...words]);
  for (const m of src.matchAll(/\{ href: '([^']+)',\s*label: '([^']+)'/g)) push(m[1], m[2]);
  const groups = [...src.matchAll(/title: '([^']+)',\s*\n\s*items: \[([\s\S]*?)\n\s*\],/g)];
  for (const g of groups) {
    for (const i of g[2].matchAll(/href: '([^']+)'/g)) push(i[1], g[1]);
  }
  if (!out.size) throw new Error('components/Navigation.tsx에서 내비 라벨을 찾지 못했습니다');
  return out;
}

const navWords = navLabelsFromSource();
const MODULES = [
  ...hubModulesFromSource().map((m) => ({
    title: m.title, sub: m.desc, href: m.href, ext: /^https?:/.test(m.href),
    // 카드 설명·섹션명·사이드바 라벨을 모두 키워드에 넣어 화면에 보이는 워딩이면 검색되게 한다
    /*
     * 옛 이름(m.sub)도 넣는다 — 이름을 바꿔도 예전 말로 찾던 사람이 그대로 찾아야 한다.
     * **공백을 지운 형태도 함께** 넣는다: 판정이 부분일치라 `제품상세검색` 처럼 붙여 쳐도
     * 걸린다(안 넣으면 0건이었다).
     */
    kw: [m.desc, m.sub, m.sub && m.sub.replace(/\s+/g, ''), m.title.replace(/\s+/g, ''), m.group, ...(navWords.get(m.href) || []), m.href.replace(/^\//, '')].join(' '),
  })),
  /* 개발중인 서비스 — 부제에 그 사실을 적는다. 상담사가 고객 앞에서 열기 전에 알아야 한다 */
  ...devModulesFromSource().map((m) => ({
    title: m.title, sub: '개발중 · ' + m.desc, href: m.href,
    kw: [m.desc, m.sub, m.sub && m.sub.replace(/\s+/g, ''), m.title.replace(/\s+/g, ''), '개발중 개발 중 준비중 베타 dev', ...(navWords.get(m.href) || []), m.href.replace(/^\//, '')].filter(Boolean).join(' '),
  })),
  // 컨시어지는 링크가 3개인 데다 지점 선택을 먼저 해야 해서 허브 카드로 보낸다.
  // 쿠폰은 링크가 하나뿐이라 다른 모듈처럼 검색 결과에서 바로 프로그램이 열리게 한다.
  // (패키지 플래너는 2026-08-03 운영 종료 — 라우트·정적앱·인덱스 항목 모두 제거했다.)
  { title: '젠틀몬스터 인텔리전트 아이웨어', sub: '제품 사양 · 모델별 가격 · 구매처와 삼성 체험 매장', kw: '젠틀 몬스터 AI 안경 스마트안경 스마트글래스 스마트글라스 gentle monster gentlemonster intelligent eyewear glasses 제미나이 안경 GGS001 GGS002 GGS003 GGS004 GGS005 GGS006 체험 매장 구매처 판매점 호환', href: '/eyewear' },
  { title: '컨시어지 프로그램', sub: '매장 대기접수·전광판 (지점 선택 필요)', kw: '컨시어지 대기 접수 전광판 concierge 🏬 매장운영 도구', href: '/#concierge' },
  // 접수 포스터는 컨시어지 카드 안의 링크라 허브 카드·사이드바 어디에도 없다 — 여기서만 색인된다.
  { title: '컨시어지 접수 포스터', sub: '매장 접수 QR 포스터 — 인쇄용', kw: '포스터 접수 qr 인쇄 컨시어지 poster 매장운영 도구', href: '/poster' },
  ...(HIDDEN.coupon ? [] : [{ title: '쿠폰 배포 프로그램', sub: '매장 쿠폰 재고·발급현황', kw: '쿠폰 시크릿쿠폰 coupon 발급 🏬 매장운영 도구', href: couponHref(), ext: true }]),
];
for (const mod of MODULES) {
  add({ t: 'module', m: 'hub', title: mod.title, sub: mod.sub, kw: `${mod.title} ${mod.kw}`, href: mod.href, ext: !!mod.ext });
}

// 키워드는 소문자로 정규화해 검색 시 비교 비용을 줄인다.
// 같은 토큰이 여러 번 반복되는 경우가 많아(제품 하나에 "지원"이 20번씩) 중복을 없앤다 —
// 검색은 질의를 공백으로 쪼갠 뒤 kw.includes(토큰)로 판정하므로 토큰이 한 번씩만 남아도
// 결과가 동일하고, 인덱스는 90KB 가까이 줄어든다.
for (const e of entries) {
  e.kw = [...new Set(normalize(e.kw).split(/\s+/).filter(Boolean))].join(' ');
}

// ── 인덱스를 "검색용 경량본"과 "상세 스펙"으로 분리해 내보낸다 ──
// /search는 첫 진입에 경량본만 받고, 사용자가 결과를 펼칠 때 상세를 한 번 더 받는다.
// 매장에서 폰으로 쓰는 도구라 첫 로딩에 상세 스펙(160KB 이상)까지 받을 이유가 없다.
// 두 파일의 배열 인덱스가 같은 항목을 가리키므로(i 필드) 순서를 바꾸지 말 것.
const DETAIL_KEYS = ['spec', 'on', 'off', 'note', 'usp'];
const light = [];
const detail = [];
entries.forEach((e, i) => {
  const d = {};
  for (const k of DETAIL_KEYS) {
    const v = e[k];
    if (v === undefined || v === null) continue;
    if (Array.isArray(v) && v.length === 0) continue;
    d[k] = v;
  }
  const hasDetail = Object.keys(d).length > 0;
  const l = { i, t: e.t, m: e.m, title: e.title, sub: e.sub, kw: e.kw, href: e.href };
  if (e.ext) l.ext = 1;
  if (e.catOk) l.catOk = 1;
  if (hasDetail) { l.d = 1; detail.push({ i, ...d }); }
  light.push(l);
});

fs.writeFileSync(path.join(__dirname, '..', 'lib', 'productGuides.json'), JSON.stringify(guide));
const out = { generatedFrom: 'scripts/build-search-index.mjs', count: entries.length, entries: light };
fs.writeFileSync(pub('search-index.json'), JSON.stringify(out));
fs.writeFileSync(pub('search-detail.json'), JSON.stringify({ count: detail.length, entries: detail }));
/* 검색창 자동완성(2026-10-21 사장님 요청) — 제목·모듈·주소만 담은 작은 목록.
   허브 검색창이 자동완성 하나 하려고 1MB 넘는 색인을 받으면 안 된다. 같은 제목은 한 번만. */
{
  /* ★ 최상위 규칙(2026-10-22): 모든 정보는 자동완성으로 찾을 수 있어야 한다 — 넷째 칸에 대표 낱말
     (kw 에서 제목에 없는 낱말)을 담아 품명·모델·부품번호로도 걸리게 한다. 같은 제목이면 낱말을 합친다. */
  const at = new Map();
  const sug = [];
  for (const e of light) {
    if (!e.title) continue;
    const tl = e.title.toLowerCase();
    const extra = String(e.kw || '').split(' ').filter((t) => t.length >= 2 && !tl.includes(t));
    if (at.has(e.title)) { const row = at.get(e.title); row[3] = [...new Set([...row[3].split(' ').filter(Boolean), ...extra])].join(' '); continue; }
    const row = [e.title, e.m, e.href, [...new Set(extra)].join(' ')];
    at.set(e.title, row);
    sug.push(row);
  }
  fs.writeFileSync(pub('search-suggest.json'), JSON.stringify({ count: sug.length, s: sug }));
}
const kb = (f) => Math.round(fs.statSync(pub(f)).size / 1024);
console.log(`  자동완성 ${kb('search-suggest.json')}KB · 경량 인덱스 ${kb('search-index.json')}KB / 상세 ${kb('search-detail.json')}KB (${detail.length}건, 펼칠 때 지연 로드)`);

const byModule = {};
for (const e of entries) byModule[e.m] = (byModule[e.m] || 0) + 1;
console.log(`search-index.json 생성: ${entries.length}건`, JSON.stringify(byModule));
