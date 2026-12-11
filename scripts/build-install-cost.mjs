/*
 * **설치비용 자료 만들기** — `npm run build:installcost`
 *
 * `scripts/fixtures/install-cost-source.json`(원문 격자) → `public/install-cost.json`(앱이 읽는 것).
 *
 * **왜 fixture 를 거치나** — 출처 둘 중 하나가 robots 로 막혀 있어(`delivery.selc.co.kr`)
 * 다시 받아올 수가 없다. 그래서 원문을 저장소에 굳혀 두고 여기서 파생시킨다.
 * `search-index`·`size-reps` 와 같은 구조라 `test-install-cost` 가 **"커밋된 것 == 지금
 * 재생성한 것"** 을 대조한다 — 자료를 고치고 이 빌드를 안 돌리면 검사가 먼저 깨진다.
 *
 * 여기서 더하는 것은 **검색어(kw)** 하나뿐이다. 상담사는 "사다리차" · "타공" · "앵글" 로
 * 찾지 품목부터 고르지 않는다. 표가 435행이라 눈으로 훑을 수 있는 양이 아니다.
 */
import fs from 'node:fs';

const SRC = 'scripts/fixtures/install-cost-source.json';
const OUT = 'public/install-cost.json';
const src = JSON.parse(fs.readFileSync(SRC, 'utf8'));

/* 검색은 소문자 + 쉼표 제거로 맞춘다 — `36,300` 을 `36300` 으로 쳐도 걸려야 한다
   (통합검색 normalize 와 같은 규칙이다) */
const norm = (s) => String(s).toLowerCase().replace(/,(?=\d)/g, '').replace(/\s+/g, ' ').trim();

/*
 * 검색용 평면 목록. **행마다 고유 키(`id`)를 함께 심는다** — 검색 결과를 누르면 그 표가
 * 아니라 **그 줄로** 데려가야 하기 때문이다. 글자로 찾으면 같은 금액(`100,000`)이 여러
 * 줄에 있을 때 엉뚱한 데로 간다. 키는 `탭:품목:절번호:행번호` 라 화면이 그대로 찾아 쓴다.
 */
/*
 * **현장에서 부르는 말을 검색어에만 더한다.** 원문은 「수작업 운반비」라 적는데 매장은
 * 「양중비」라 부른다(2026-10-15 사장님 표현). 화면 글자(t)는 원문 그대로 두고 k 에만 붙인다 —
 * 원문에 없는 말을 화면에 적으면 그 자리에서 출처를 잃는다.
 */
const ALIAS = [[/수작업 운반/, '양중비 양중 인력운반']];
const rows = [];
const add = (tab, cat, sec, text, id) => {
  let t = norm(text);
  const sc = norm(sec);
  /* 절 제목은 「수작업 운반」으로 **시작할 때만** 본다 — 케어플러스는 「특수장비 · 수작업
     운반비」 한 절에 사다리차·스카이가 함께 있어, 제목으로 걸면 사다리차 줄까지 양중비가 된다 */
  ALIAS.forEach(([re, w]) => {
    if (re.test(t) || new RegExp('^' + re.source).test(sc)) t += ' ' + w;
  });
  if (t.length > 1) rows.push({ tab, cat, sec, t: text, k: t, id });
};

/* 연락처 절은 AS 관련 정보 › 연락처 › 「신규 설치 협력사」 묶음이 보여준다(2026-10-22 중복 정리).
   자료는 여기(한 벌)에 두고 AS 앱이 install-cost.json 을 읽는다 — 이 앱 화면에는 그리로 가는 안내만 남긴다. */
const MOVED_TO_AS = /^\[어디로 접수하나\] (신규 설치 — 인덕션 설치사|리폼·기타 문의)/;
src.categories.forEach((c) => c.sections.forEach((x) => { if (MOVED_TO_AS.test(x.title)) x.moved = 'as-contact'; }));

/* ① 신규 설치 추가비 (삼성전자로지텍) */
const newInstall = src.categories.map((c) => {
  c.sections.forEach((s, si) => {
    s.grid.slice(s.headRows).forEach((r, ri) =>
      add('new', c.key, s.title, r.filter(Boolean).join(' · '), `new:${c.key}:${si}:${ri}`));
    /* 표 밖 각주도 찾혀야 한다 — 「엘리베이터」·「반품」은 각주에만 있다. 누르면 그 절의 첫 줄로 간다 */
    if (s.foot) add('new', c.key, s.title, s.foot, `new:${c.key}:${si}:0`);
  });
  /* 품목 공지(2026-12-11 — 2027.1.1 인상 예정)도 「인상」으로 찾혀야 한다. 누르면 그 품목 첫 절로 간다 */
  (c.notice || []).forEach((l) => add('new', c.key, c.sections[0].title, l, `new:${c.key}:0:0`));
  return c;
});

/*
 * ── 특수장비 · 수작업 운반비는 한 표다(2026-10-22 사장님 「중복 정리 모두 진행」) ──
 * '26.10월 개편으로 로지텍(신규 설치)과 케어플러스(이전설치) 원문이 **같은 단가**를 적는다. 두 벌로 두면
 * 언젠가 한쪽만 고쳐진다 — 케어플러스 쪽 값 줄은 신규 설치 표(sp)에서 옮겨 와 같은 표기로 맞춘다.
 * 원문(fixture)은 그대로 두고 **빌드가 두 원문의 숫자가 같은지 대조한다** — 다르면 멈춘다(어느 쪽이 바뀐 것이니
 * 사람이 보고 정해야 한다). 표기만 다른 곳: 4시간 초과 「실비」(로지텍) ↔ 「현장 협의」(케어플러스) · ~50kg 「무료」 ↔ 「-」.
 */
{
  const sp = src.categories.find((c) => c.key === 'sp');
  const cm = src.careplus.groups.find((g) => g.key === 'common');
  const si = cm ? cm.sections.findIndex((x) => /특수장비/.test(x.title)) : -1;
  if (!sp || si < 0) throw new Error('특수장비 표(신규 sp · 케어플러스 common)를 못 찾았다');
  const nums = (arr) => arr.map((v) => String(v).replace(/[^0-9]/g, '')).filter(Boolean);
  const spRows = sp.sections.flatMap((x) => x.grid.slice(x.headRows)
    .filter((r) => !/크레인|지게차|리프트/.test(r[0]))
    .map((r) => [x.title.replace(/\s*\(VAT 포함\)/, '').replace(/^스카이$/, '스카이차'), r[0], r[1]]));
  const cs = cm.sections[si];
  const valRows = cs.rows.filter((r) => r.label);
  const a = nums(spRows.map((r) => r[2])).join(','), b = nums(valRows.map((r) => r.values[0])).join(',');
  if (valRows.length !== spRows.length || a !== b) throw new Error(`특수장비 단가가 두 원문에서 다르다 — 로지텍 [${a}] · 케어플러스 [${b}]`);
  let k = 0;
  cs.rows = cs.rows.map((r) => (r.label ? { ...r, label: `${spRows[k][0]} · ${spRows[k][1]}`, values: [spRows[k++][2]] } : r));
  cs.foot = [cs.foot, '신규 설치(로지텍)와 이전설치(케어플러스)가 같은 단가 — 한 표로 맞췄다(빌드가 두 원문을 대조한다)'].filter(Boolean).join(' · ');
}

/* ② 이전설치 (삼성케어플러스) */
/*
 * **비고도 함께 색인한다 — 다만 이름을 밀어내지 않게.**
 * 예전에는 `r.note || 라벨+값` 이었는데, 그때는 비고가 **주석 전용 줄에만** 있었다.
 * 지금은 일반 행에도 붙으므로 그 조건이 뒤집혀 **이름 대신 비고만 색인됐다** —
 * `야간 할증료` 로 찾으면 0건이 되고 검색이 그 줄로 못 갔다.
 */
src.careplus.groups.forEach((g) =>
  g.sections.forEach((s, si) => s.rows.forEach((r, ri) =>
    add('care', g.key, s.title,
      r.label ? [r.label, ...(r.values || []), r.note].filter(Boolean).join(' · ') : r.note,
      `care:${g.key}:${si}:${ri}`))));
/* 이전설치 전체 공지(2026-12-11 원문: 2027.1.1 판매가 인상 예정) — 탭 하나가 아니라 전 품목에 걸린다 */
(src.careplus.notice || []).forEach((l) =>
  add('care', src.careplus.groups[0].key, src.careplus.title, l, `care:${src.careplus.groups[0].key}:0:0`));

/*
 * ③ 설치 전 준비 — 표가 아니라 카드라 카드 단위로 짚는다.
 * **그림 속 글자는 검색이 안 된다** — 그래서 옮겨 적은 문장을 반드시 색인에 넣는다.
 * "타공" · "베란다" · "아일랜드장" 으로 찾아야 하는데 그림만 있으면 0건이 된다.
 */
const item = (x) => (typeof x === 'string' ? x : x.t);
src.safety.lines.forEach((l, i) => add('prep', 'safety', src.safety.title, l, `prep:line:${i}`));
add('prep', 'safety', src.safety.title, `대상제품 ${src.safety.targets.join(' · ')}`, 'prep:targets');
add('prep', 'safety', src.safety.title,
  `${src.safety.ok.label} ${src.safety.ok.items.map(item).join(' · ')} ${src.safety.ok.spec}`, 'prep:ok');
add('prep', 'safety', src.safety.title,
  `${src.safety.no.label} ${src.safety.no.items.map(item).join(' · ')}`, 'prep:no');

(src.prepMore || []).forEach((c) => {
  add('prep', c.key, c.title, c.lead, `prep:${c.key}`);
  (c.items || []).forEach((x, i) =>
    add('prep', c.key, c.title, `${x.t} — ${x.d}`, `prep:${c.key}:${i}`));
});

const out = {
  _generated: '이 파일은 build-install-cost.mjs 가 만든다. 직접 고치지 말고 fixture 를 고칠 것.',
  collectedAt: src.collectedAt,
  newInstall: {
    title: '신규 설치 추가비',
    note: '삼성전자로지텍 「설치 전 통합안내」 기준입니다. 이전설치와 단가가 다른 항목이 있습니다.',
    source: src._source,
    categories: newInstall,
  },
  careplus: src.careplus,
  safety: src.safety,
  prepMore: src.prepMore,
  index: rows,
};

fs.writeFileSync(OUT, JSON.stringify(out));
const kb = (fs.statSync(OUT).size / 1024).toFixed(0);
const n1 = newInstall.reduce((n, c) => n + c.sections.reduce((m, s) => m + s.grid.length - s.headRows, 0), 0);
const n2 = src.careplus.groups.reduce((n, g) => n + g.sections.reduce((m, s) => m + s.rows.length, 0), 0);
console.log(`신규 설치 ${n1}행 · 이전설치 ${n2}행 · 검색 ${rows.length}줄 → ${OUT} (${kb}KB)`);
