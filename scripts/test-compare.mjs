// 타사비교(public/compare-app.html) 회귀 테스트
// 실행: node scripts/test-compare.mjs
//
// DB에 새 카테고리/브랜드/모델을 추가해도 이 스크립트는 DB 원문을 직접 파싱해서
// 카테고리·브랜드·모델 목록을 자동으로 얻으므로 별도 목록 갱신이 필요 없다.
// (DB, PRESETS는 `const`로 선언돼 있어 window에 노출되지 않으므로, HTML 원문에서
//  객체 리터럴 블록을 잘라내 안전하게 eval하는 방식으로 읽어온다.)

import { JSDOM } from 'jsdom';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { readApp } from './lib/read-app.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const htmlPath = path.join(__dirname, '..', 'public', 'compare-app.html');
const rawHtml = readApp('compare-app.html');

let ok = true;
function fail(msg) { console.log(`ERROR: ${msg}`); ok = false; }
function assertTrue(cond, msg) { if (!cond) fail(msg); }
function assertEq(actual, expected, msg) {
  if (actual !== expected) fail(`${msg} — expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

// ── const 객체 리터럴을 브레이스 매칭으로 잘라내 eval ──
function extractConst(html, name) {
  const marker = `const ${name} = {`;
  const startIdx = html.indexOf(marker);
  if (startIdx === -1) throw new Error(`${name} 선언을 찾지 못했습니다`);
  const braceOpen = startIdx + marker.length - 1;
  let depth = 0, i = braceOpen;
  for (; i < html.length; i++) {
    if (html[i] === '{') depth++;
    else if (html[i] === '}') { depth--; if (depth === 0) { i++; break; } }
  }
  const objSrc = html.slice(braceOpen, i);
  return new Function(`return (${objSrc});`)();
}

const DB = extractConst(rawHtml, 'DB');
const PRESETS = extractConst(rawHtml, 'PRESETS');

// ── 원본 HTML에서 외부 CDN 스크립트(html2canvas) 제거 — 테스트는 네트워크에 의존하지 않는다 ──
const testHtml = rawHtml.replace(
  /<script src="https:\/\/cdnjs\.cloudflare\.com[^"]*"><\/script>/,
  ''
);

const dom = new JSDOM(testHtml, { runScripts: 'dangerously', url: 'https://example.com/' });
const { window } = dom;
const doc = window.document;

window.alert = (msg) => { window.__lastAlert = msg; };
window.navigator.clipboard = { writeText: async (t) => { window.__lastClipboard = t; return Promise.resolve(); } };
window.Element.prototype.scrollIntoView = () => {};
window.HTMLAnchorElement.prototype.click = () => {};

function wait(ms) { return new Promise((r) => setTimeout(r, ms)); }
/* 고정 시간이 아니라 "준비됐는가"를 기다린다 — npm test 로 스위트를 연달아 돌리면
   부하 때문에 200ms 안에 인라인 스크립트가 못 끝난다(test-finder 가 실제로 그렇게 죽었다). */
async function ready(check, ms = 15000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    try { if (check()) return true; } catch { /* 아직 없다 */ }
    await wait(25);
  }
  return false;
}
function val(id) { return doc.getElementById(id); }
function firstCompInput() { return doc.querySelectorAll('#competitor-list input[type="url"]')[0]; }
function resetUrlTabInputs() {
  val('own-url').value = '';
  const list = doc.getElementById('competitor-list');
  while (list.children.length > 1) list.removeChild(list.lastChild);
  firstCompInput().value = '';
  doc.querySelectorAll('#focus-grid .focus-chip.checked').forEach((c) => c.classList.remove('checked'));
}

(async () => {
  /* **스크립트가 돌았는지**를 본다. DOM 요소는 정적 HTML 에 이미 있을 수 있어
     조건이 즉시 참이 되면 예전 고정 대기와 다를 바가 없다. */
  if (!await ready(() => typeof window.selectCat === 'function' && typeof window.renderHistory === 'function'))
    console.log('ERROR: 인라인 스크립트가 15초 안에 준비되지 않음 (selectCat/renderHistory)');

  // ══════════════════════════════════════════
  // 0. 초기 렌더 — 에러 없이 로드되는지
  // ══════════════════════════════════════════
  assertTrue(doc.getElementById('tab-db') !== null, '초기 렌더 실패: #tab-db 없음');
  assertEq(doc.querySelectorAll('.cat-btn').length, 15, '카테고리 버튼 개수가 15개가 아님');
  console.log('[0] 초기 렌더 OK');

  // 비교 실행 전 가드: copyResult/goQuiz가 예외 없이 안내만 하는지
  try {
    window.copyResult();
    window.goQuiz();
    console.log('[0] 비교 전 가드(copyResult/goQuiz) OK — 예외 없음');
  } catch (e) {
    fail(`비교 실행 전 copyResult/goQuiz 가드에서 예외 발생: ${e.message}`);
  }

  // ══════════════════════════════════════════
  // 1. escHtml — XSS 이스케이프 회귀 방지
  // ══════════════════════════════════════════
  const escCases = [
    ['<script>alert(1)</script>', '&lt;script&gt;alert(1)&lt;/script&gt;'],
    [`"'&<>`, '&quot;&#39;&amp;&lt;&gt;'],
    ['정상 텍스트', '정상 텍스트'],
    ['<img src=x onerror=alert(1)>', '&lt;img src=x onerror=alert(1)&gt;'],
  ];
  for (const [input, expected] of escCases) {
    const out = window.escHtml(input);
    assertEq(out, expected, `escHtml("${input}") 이스케이프 결과 불일치`);
  }
  console.log(`[1] escHtml ${escCases.length}건 이스케이프 검증 OK`);

  // ══════════════════════════════════════════
  // 2. 비교 이력(history) 저장형 XSS 회귀 테스트
  //    (53490c1 커밋에서 attribute injection + 미이스케이프 수정됨)
  // ══════════════════════════════════════════
  window.localStorage.clear();
  const xssOwn = 'https://www.samsung.com/sec/"><img src=x onerror=alert(1)>';
  const xssComp = '<script>window.__xssFired=true;</script>lge.co.kr';
  window.saveHistory(xssOwn, xssComp);
  window.renderHistory();
  const histList = val('history-list');
  const histHtml = histList.innerHTML;

  assertTrue(!/<img[^>]*onerror=/i.test(histHtml), 'XSS 회귀: history-list에 미이스케이프 <img onerror=...> 태그가 그대로 렌더됨');
  // renderHistory()는 x.comp 원문을 절대 DOM에 넣지 않고 cats 매핑의 고정 라벨만 사용하므로
  // "<script> 미검출" 자체는 항상 참이다(무의미). 대신 의미 있는 불변조건을 검증한다:
  // x.comp 원문이 (이스케이프 여부와 무관하게) 그대로 노출되지 않아야 한다 — 이걸 실패시키려면
  // renderHistory가 cb 라벨 대신 raw comp 값을 직접 삽입하도록 바뀌어야 한다.
  assertTrue(!histHtml.includes(xssComp), '경쟁사 필드 원문이 history-list에 그대로 노출됨 (cb 라벨 대신 raw 값을 렌더하도록 로직이 바뀌었을 가능성)');
  assertTrue(doc.querySelectorAll('#history-list script').length === 0, 'XSS 회귀: history-list 안에 실제 <script> DOM 요소가 생성됨');
  assertTrue(histHtml.includes('&lt;img'), 'history-list가 위험문자를 이스케이프하지 않음 (&lt;img 미검출)');

  // attribute injection 회귀 방지: onclick 인라인 속성이 아니라 data-hist-idx + addEventListener 패턴이어야 함
  const histRow = histList.querySelector('.history-row');
  assertTrue(histRow !== null, 'history-row가 렌더되지 않음');
  assertTrue(!histRow.hasAttribute('onclick'), 'XSS 회귀: history-row에 인라인 onclick 속성이 부활함 (attribute injection 취약점)');
  assertTrue(histRow.hasAttribute('data-hist-idx'), 'history-row에 data-hist-idx가 없음 — 클릭 핸들러 연결 방식 회귀 의심');

  // 기능은 정상 동작해야 함 (이스케이프가 기능을 깨뜨리지 않았는지)
  histRow.dispatchEvent(new window.Event('click', { bubbles: true }));
  assertEq(val('own-url').value, xssOwn, '이력 클릭 시 own-url이 올바르게 복원되지 않음');
  console.log('[2] history XSS 회귀 방지 + 클릭 기능 정상 OK');

  window.localStorage.clear();
  window.renderHistory();

  // ══════════════════════════════════════════
  // 3. DB 전 카테고리 × 전 브랜드 × 전 모델 조합 순회 렌더 검증
  // ══════════════════════════════════════════
  const CATS = Object.keys(DB);
  assertEq(CATS.length, 15, 'DB 카테고리 개수가 15개가 아님 (카테고리 추가/삭제 시 이 테스트도 함께 확인할 것)');

  // 카테고리 그리드 버튼과 DB 키가 1:1로 매칭되는지 (드리프트 방지)
  const gridCats = [...doc.querySelectorAll('.cat-btn')].map((b) => {
    const m = b.getAttribute('onclick').match(/selectCat\('([^']+)'\)/);
    return m ? m[1] : null;
  });
  for (const c of CATS) {
    assertTrue(gridCats.includes(c), `카테고리 그리드 버튼에 DB 카테고리 "${c}"가 없음`);
  }
  for (const c of gridCats) {
    assertTrue(DB[c] !== undefined, `카테고리 그리드 버튼 "${c}"가 DB에 없음 (죽은 참조)`);
  }

  let comboCount = 0;
  for (const cat of CATS) {
    const d = DB[cat];
    window.selectCat(cat);
    assertTrue(val('model-section').classList.contains('visible'), `[${cat}] model-section이 visible 상태가 아님`);
    assertEq(val('sel-samsung').querySelectorAll('option').length, d.samsung.length, `[${cat}] 삼성 모델 드롭다운 개수 불일치`);

    const brands = Object.keys(d.competitors);
    assertTrue(brands.length > 0, `[${cat}] 경쟁사 브랜드가 0개`);
    assertEq(doc.querySelectorAll('#brand-chips .brand-chip').length, brands.length, `[${cat}] 브랜드 칩 개수 불일치`);

    for (const brand of brands) {
      window.selectBrand(brand);
      const comps = d.competitors[brand];
      assertEq(val('sel-comp').querySelectorAll('option').length, comps.length, `[${cat}/${brand}] 경쟁사 모델 드롭다운 개수 불일치`);

      for (let si = 0; si < d.samsung.length; si++) {
        for (let ci = 0; ci < comps.length; ci++) {
          val('sel-samsung').value = String(si);
          val('sel-comp').value = String(ci);
          try {
            window.renderResult();
          } catch (e) {
            fail(`[${cat}/${brand} samsung#${si} vs comp#${ci}] renderResult() 예외: ${e.message}`);
            continue;
          }
          comboCount++;
          assertTrue(val('result-db').classList.contains('visible'), `[${cat}/${brand}] 결과 카드가 visible 상태가 아님`);
          const specRows = doc.querySelectorAll('#spec-table tr');
          assertTrue(specRows.length >= 2, `[${cat}/${brand}] 스펙 비교표에 데이터 행이 없음`);
          if ((d.sells || []).length) {
            assertTrue(val('sell-points').innerHTML.trim().length > 0, `[${cat}/${brand}] 셀링포인트가 비어있음`);
          }
          if ((d.scripts || []).length) {
            assertTrue(val('scripts').innerHTML.trim().length > 0, `[${cat}/${brand}] 응대 스크립트가 비어있음`);
          }
          assertTrue(val('res-title').textContent.includes(cat), `[${cat}/${brand}] 결과 제목에 카테고리명이 없음`);
        }
      }
    }
  }
  console.log(`[3] DB 전 카테고리 순회: ${CATS.length}개 카테고리, ${comboCount}개 삼성×경쟁사 조합 렌더 검증 OK`);

  // ── 데이터 최신화 회귀 방지 (TV 세대, 아이폰 배터리) ──
  const tv = DB['TV'];
  assertTrue(tv.samsung.some((m) => m.name.includes('R95H')), 'TV 회귀: 삼성 라인업에 Micro RGB R95H(2026 최상위 채번) 플래그십이 없음');
  assertTrue(tv.samsung.some((m) => m.name.includes('QNH80')), 'TV 회귀: 삼성 라인업에 QNH80(2026) 모델이 없음');
  assertTrue(tv.samsung.every((m) => /R95H|QNH80|QNH70/.test(m.name)), 'TV 회귀: 삼성 라인업이 Micro RGB/QNH70/80(2026) 계열이 아닌 구세대로 되돌아감');
  assertTrue(!tv.samsung.some((m) => /QN9\d\dD|QN85D|QN80D/.test(m.name)), 'TV 회귀: 2024년형 D접미사 구모델이 되살아남');
  assertTrue(tv.competitors['LG'].some((m) => m.name.includes('C6')), 'TV 회귀: LG OLED가 C6(2026)이 아닌 구세대로 되돌아감');
  assertTrue(!tv.competitors['LG'].some((m) => /C4|C3/.test(m.name)), 'TV 회귀: LG OLED 구세대(C4/C3) 모델이 되살아남');

  const phone = DB['스마트폰'];
  const iphoneProMax = phone.competitors['애플'].find((m) => m.name.includes('Pro Max'));
  const iphonePro = phone.competitors['애플'].find((m) => m.name.includes('Pro') && !m.name.includes('Max'));
  assertTrue(iphoneProMax && iphoneProMax.name.includes('iPhone 17'), '스마트폰 회귀: 애플 비교 대상이 iPhone 17 세대가 아님');
  assertTrue(!phone.competitors['애플'].some((m) => m.name.includes('iPhone 16')), '스마트폰 회귀: iPhone 16(구세대) 비교 데이터가 되살아남');
  assertTrue(iphonePro && iphonePro.specs.bat === 3998, '스마트폰 회귀: iPhone 17 Pro 배터리가 SIM 버전(3998mAh)이 아닌 eSIM 버전 등으로 되돌아감');
  console.log('[3-b] TV 세대 · 아이폰 배터리 데이터 최신화 회귀 방지 검증 OK');

  // ══════════════════════════════════════════
  // 4. detectCategory / detectBrand
  // ══════════════════════════════════════════
  const catCases = [
    ['https://www.samsung.com/sec/refrigerators/bespoke/', '냉장고'],
    ['워시콤보 washing-machine 최신형', '세탁기·콤보'],
    ['https://www.lge.co.kr/air-conditioners/whisen', '에어컨'],
    ['https://www.samsung.com/sec/tvs/qled-tv/', 'TV'],
    ['https://www.lge.co.kr/robot-vacuum/robo-king', '로봇청소기'],
    ['https://www.dyson.co.kr/vacuum-cleaners/v15', '청소기'],
    ['https://www.samsung.com/sec/smartphones/galaxy-s26-ultra/', '스마트폰'],
    ['LG 트롬 dryer 19kg', '건조기'],
    ['https://www.lge.co.kr/dishwasher', '식기세척기'],
    ['https://www.samsung.com/sec/laptop/galaxybook5-pro/', '노트북'],
    ['이것은 관련 없는 임의의 텍스트입니다', null],
  ];
  for (const [input, expected] of catCases) {
    const got = window.detectCategory(input);
    assertEq(got, expected, `detectCategory("${input}") 결과 불일치`);
  }
  console.log(`[4] detectCategory ${catCases.length}건 검증 OK`);

  const brandCases = [
    ['https://www.roborock.com/kr/s8', '로보락'],
    ['https://www.ecovacs.com/kr/deebot', '에코백스'],
    ['https://www.dreametechnologies.com/kr', '드리미'],
    ['https://www.dyson.co.kr/vacuum-cleaners', '다이슨'],
    ['https://www.hisense.co.kr/tv', '하이센스'],
    ['https://www.tcl.com/kr/tv', 'TCL'],
    ['https://www.apple.com/kr/iphone', '애플'],
    ['https://www.lge.co.kr/refrigerators', 'LG'],
    ['관련 없는 텍스트', null],
  ];
  for (const [input, expected] of brandCases) {
    const got = window.detectBrand(input);
    assertEq(got, expected, `detectBrand("${input}") 결과 불일치`);
  }
  console.log(`[4-b] detectBrand ${brandCases.length}건 검증 OK`);

  // ══════════════════════════════════════════
  // 5. PRESETS / loadPreset
  // ══════════════════════════════════════════
  const presetKeys = Object.keys(PRESETS);
  assertTrue(presetKeys.length > 0, 'PRESETS가 비어있음');
  for (const key of presetKeys) {
    resetUrlTabInputs();
    window.loadPreset(key);
    assertEq(val('own-url').value, PRESETS[key].own, `loadPreset('${key}') 자사 URL 불일치`);
    assertEq(firstCompInput().value, PRESETS[key].comp, `loadPreset('${key}') 경쟁사 URL 불일치`);
  }
  console.log(`[5] PRESETS ${presetKeys.length}건 loadPreset 검증 OK`);

  // 존재하지 않는 프리셋 키는 안전하게 무시되는지
  resetUrlTabInputs();
  try {
    window.loadPreset('존재하지않는키');
    assertEq(val('own-url').value, '', '알 수 없는 프리셋 키에도 own-url이 채워짐 (가드 누락)');
  } catch (e) {
    fail(`loadPreset('존재하지않는키')에서 예외 발생: ${e.message}`);
  }

  // ══════════════════════════════════════════
  // 6. tryInstantCompare — DB 보유 조합 → 즉시비교 / 미보유 조합 → 프롬프트 폴백
  // ══════════════════════════════════════════
  // 6-a. 입력값 없을 때 alert 가드
  resetUrlTabInputs();
  window.__lastAlert = null;
  window.tryInstantCompare();
  assertTrue(!!window.__lastAlert, 'tryInstantCompare(): 자사 URL 미입력 시 alert가 호출되지 않음');

  // 6-b. DB 보유 조합 (냉장고 × LG) → db 탭으로 즉시비교 연결
  resetUrlTabInputs();
  val('own-url').value = 'https://www.samsung.com/sec/refrigerators/bespoke-4door/';
  firstCompInput().value = 'https://www.lge.co.kr/refrigerators/dios';
  window.tryInstantCompare();
  assertEq(val('tab-db').style.display, 'block', 'tryInstantCompare(): DB 보유 조합인데 즉시비교 탭으로 전환되지 않음');
  assertTrue(val('result-db').classList.contains('visible'), 'tryInstantCompare(): DB 보유 조합인데 결과가 렌더되지 않음');

  // 6-c. DB 미보유 조합 (관련 없는 URL) → AI 프롬프트 생성으로 폴백
  window.switchTab('url'); // 결과 확인 후 다시 url 탭으로
  resetUrlTabInputs();
  val('own-url').value = 'https://www.samsung.com/sec/some-unknown-category/xyz/';
  firstCompInput().value = 'https://www.unknown-brand-example.com/product';
  window.tryInstantCompare();
  assertTrue(val('url-result-section').classList.contains('visible'), 'tryInstantCompare(): DB 미보유 조합인데 프롬프트 결과 섹션이 노출되지 않음');
  assertTrue(val('prompt-output').textContent.length > 0, 'tryInstantCompare(): DB 미보유 조합 폴백 시 프롬프트가 비어있음');
  console.log('[6] tryInstantCompare (DB 즉시비교 연결 + 미보유 조합 폴백) 검증 OK');

  // ══════════════════════════════════════════
  // 7. generatePrompt / copyPrompt
  // ══════════════════════════════════════════
  resetUrlTabInputs();
  val('own-url').value = 'https://www.samsung.com/sec/refrigerators/test-model/';
  firstCompInput().value = 'https://www.lge.co.kr/refrigerators/test-model';
  doc.querySelectorAll('#focus-grid .focus-chip')[0].click();
  window.generatePrompt();
  const promptText = val('prompt-output').textContent;
  assertTrue(val('url-result-section').classList.contains('visible'), 'generatePrompt(): 결과 섹션이 visible 상태가 아님');
  assertTrue(promptText.includes('https://www.samsung.com/sec/refrigerators/test-model/'), 'generatePrompt(): 프롬프트에 자사 URL이 누락됨');
  assertTrue(promptText.includes('https://www.lge.co.kr/refrigerators/test-model'), 'generatePrompt(): 프롬프트에 경쟁사 URL이 누락됨');
  assertTrue(promptText.includes('삼성전자'), 'generatePrompt(): 프롬프트에 기본 브랜드명이 누락됨');

  window.__lastClipboard = null;
  window.copyPrompt();
  await wait(10);
  assertEq(window.__lastClipboard, promptText, 'copyPrompt(): 클립보드에 복사된 텍스트가 프롬프트와 다름');
  assertTrue(val('copy-btn').classList.contains('copied'), 'copyPrompt(): 복사 버튼에 copied 클래스가 적용되지 않음');
  console.log('[7] generatePrompt / copyPrompt 검증 OK');

  // 자사 URL 미입력 시 alert 가드
  resetUrlTabInputs();
  window.__lastAlert = null;
  window.generatePrompt();
  assertTrue(!!window.__lastAlert, 'generatePrompt(): 자사 URL 미입력 시 alert가 호출되지 않음');

  // ══════════════════════════════════════════
  // 8. goQuiz / copyQuizPrompt (퀴즈 연동 프롬프트)
  // ══════════════════════════════════════════
  window.switchTab('db');
  window.selectCat('냉장고');
  window.selectBrand('LG');
  val('sel-samsung').value = '0';
  val('sel-comp').value = '0';
  window.renderResult();
  window.goQuiz();
  assertTrue(val('quiz-modal-overlay').classList.contains('visible'), 'goQuiz(): 모달이 visible 상태가 아님');
  const quizPrompt = val('quiz-prompt-output').textContent;
  assertTrue(quizPrompt.includes('냉장고'), 'goQuiz(): 퀴즈 프롬프트에 카테고리명이 누락됨');
  assertTrue(quizPrompt.includes(DB['냉장고'].samsung[0].name), 'goQuiz(): 퀴즈 프롬프트에 삼성 모델명이 누락됨');
  assertTrue(quizPrompt.includes(DB['냉장고'].competitors['LG'][0].name), 'goQuiz(): 퀴즈 프롬프트에 경쟁사 모델명이 누락됨');

  window.closeQuizModal();
  assertTrue(!val('quiz-modal-overlay').classList.contains('visible'), 'closeQuizModal(): 모달이 여전히 visible 상태');

  window.goQuiz();
  window.__lastClipboard = null;
  window.copyQuizPrompt();
  await wait(10);
  assertEq(window.__lastClipboard, quizPrompt, 'copyQuizPrompt(): 클립보드에 복사된 텍스트가 퀴즈 프롬프트와 다름');
  console.log('[8] goQuiz / copyQuizPrompt 검증 OK');

  // ══════════════════════════════════════════
  // 9. URL 즉시비교 — 카테고리 판정 + URL 모델코드 매칭 회귀
  // ══════════════════════════════════════════
  // 실제 사고: 삼성 로봇청소기(jetbot-…)와 LG 로봇청소기(n95tho) URL 어디에도 'robot'이
  // 없어서 무선청소기로 판정됐고, 모델코드를 읽지 않아 항상 각 카테고리 0번 모델만 비교됐다.
  {
    const SAMSUNG_ROBOT = 'https://www.samsung.com/sec/vacuum-cleaners/jetbot-vr90f01sag-d2c/VR90F01SAG/';
    const LG_ROBOT = 'https://www.lge.co.kr/product/vacuum-cleaners/n95tho?modelId=MD10730837&pdpType=PURCHASE';

    assertEq(window.detectCategory(SAMSUNG_ROBOT), '로봇청소기',
      'detectCategory(): 삼성 제트봇 URL이 로봇청소기로 판정되지 않음');
    assertEq(window.detectCategory('https://www.samsung.com/sec/vacuum-cleaners/bespoke-jet-ai-vs28d952hcb/'), '청소기',
      'detectCategory(): 무선청소기 URL이 로봇청소기로 잘못 승격됨');
    assertEq(window.detectBrand(LG_ROBOT), 'LG', 'detectBrand(): LG URL 판정 실패');

    resetUrlTabInputs();
    val('own-url').value = SAMSUNG_ROBOT;
    firstCompInput().value = LG_ROBOT;
    window.tryInstantCompare();
    await wait(10);

    assertEq(val('res-title').textContent, `${DB['로봇청소기'].emoji} 로봇청소기 비교 결과`,
      'tryInstantCompare(): 로봇청소기 결과로 연결되지 않음');

    const samIdx = +val('sel-samsung').value;
    const compIdx = +val('sel-comp').value;
    assertTrue(DB['로봇청소기'].samsung[samIdx].name.includes('VR90F01SAG'),
      `tryInstantCompare(): URL의 삼성 모델(VR90F01SAG)이 선택되지 않음 — 선택된 값: ${DB['로봇청소기'].samsung[samIdx].name}`);
    assertTrue(DB['로봇청소기'].competitors['LG'][compIdx].name.includes('N95THO'),
      `tryInstantCompare(): URL의 LG 모델(N95THO)이 선택되지 않음 — 선택된 값: ${DB['로봇청소기'].competitors['LG'][compIdx].name}`);
    console.log('[9] URL 즉시비교 카테고리·모델 매칭 OK');
  }

  // ══════════════════════════════════════════
  // 10. 비교항목 확충 — 가격 행 전 카테고리 + 데이터에만 있던 항목 노출
  // ══════════════════════════════════════════
  {
    /*
     * **가격 행은 없어야 한다** (2026-08-15 사용자 결정). 예전에는 전 카테고리에
     * 가격 행이 **있어야** 통과하는 검사였는데 규칙이 뒤집혔다.
     *
     * 이 앱이 하는 일은 근거를 꺼내 주는 것인데, 가격은 매장·프로모션·시점마다 달라
     * 우리가 확정할 수 없다. 실제로 코드 주석에 "실제 시세의 절반 수준으로 표기돼
     * 있었음" · "판매처별 편차 큼" 같은 기록이 남아 있다 — 관리가 안 되는 값이었다.
     * 무엇보다 가격으로 붙으면 성능 우위가 가격에 묻힌다.
     *
     * **데이터의 `price` 값은 지우지 않는다** — 되살릴 수 있어야 하고, 대응전략 문구가
     * 가격 이야기를 할 때 근거로 쓴다.
     */
    for (const cat of Object.keys(DB)) {
      assertTrue(!DB[cat].specItems.some((it) => it.key === 'price'),
        `specItems: "${cat}"에 가격 행이 남아 있다 — 타사비교는 성능만 견준다`);
      assertTrue(DB[cat].specItems.length >= 3,
        `specItems: "${cat}" 비교 항목이 ${DB[cat].specItems.length}개뿐 — 최소 3개`);
    }
    const has = (cat, key) => DB[cat].specItems.some((it) => it.key === key);
    assertTrue(has('TV', 'res') && has('TV', 'panel'), 'TV 해상도·패널 항목 누락');
    assertTrue(has('스마트폰', 'hz'), '스마트폰 주사율 항목 누락');
    assertTrue(has('식기세척기', 'dryType'), '식기세척기 건조 방식 항목 누락');
    assertTrue(has('인덕션', 'kw') && has('인덕션', 'cutout'), '인덕션 출력·타공 항목 누락');

    /* 2026-10-21 사장님 지시로 **데이터에서도 지웠다** — 가격은 정책 사항이라 앱에 싣지 않는다.
       (옛 결정 「데이터의 price 는 남긴다」를 뒤집었다.) 응대 문구에도 제품 가격이 없어야 한다. */
    for (const cat of Object.keys(DB)) {
      const all = [...DB[cat].samsung, ...Object.values(DB[cat].competitors || {}).flat()];
      const p = all.find((m) => m && m.price != null);
      assertTrue(!p, `"${cat}" 모델에 price 가 남아 있다 (${p && p.name})`);
      const words = JSON.stringify([DB[cat].counter || [], DB[cat].scripts || [], DB[cat].strategies || []]);
      assertTrue(!/[0-9][0-9,.]*s*만s*원/.test(words), `"${cat}" 응대 문구에 금액이 남아 있다`);
    }

    window.switchTab('db');
    window.selectCat('인덕션');
    window.selectBrand('LG');
    val('sel-samsung').value = '0';
    // sel-comp는 건드리지 않는다 — 등급 자동매칭이 고른 기본값을 그대로 검증한다.
    window.updateCompetitors();
    window.renderResult();
    const rowLabels = [...val('spec-table').querySelectorAll('.spec-label')].map((td) => td.textContent);
    assertTrue(!rowLabels.some((t) => t.includes('가격')), '비교표에 가격 행이 렌더된다 — 성능만 견준다');
    assertTrue(rowLabels.some((t) => t.includes('전체 출력')), '비교표에 전체 출력 행이 렌더되지 않음');
    console.log(`[10] 비교항목 확충 OK — 인덕션 ${rowLabels.length}행 렌더`);

    /* 「다른 값만 보기」(2026-10-22) — 같은 값 줄을 접고, 몇 줄 접었는지 밝히고, 다른 줄은 남겨야 한다 */
    {
      const t = val('spec-table'), b = val('spec-diff'), n = val('spec-diff-n');
      const same = t.querySelectorAll('tr[data-same]').length;
      const all = t.querySelectorAll('tr').length;
      const sameReal = [...t.querySelectorAll('tr[data-same]')].every((tr) => { const v = [...tr.querySelectorAll('.spec-val')].map((td) => td.textContent.replace(/[SABCDE]급/g, '').trim()); return v[0] === v[1]; });
      assertTrue(!!b && same > 0, '인덕션 비교에 같은 값 줄이 표시(data-same)되지 않는다');
      assertTrue(sameReal, '「같은 값」으로 표시된 줄의 두 값이 실제로 다르다');
      const wasOn = t.classList.contains('only-diff');
      if (wasOn) b.click();
      b.click();
      assertTrue(t.classList.contains('only-diff') && b.getAttribute('aria-pressed') === 'true', '「다른 값만 보기」를 눌러도 켜지지 않는다');
      assertTrue(n.textContent.includes(`${same}줄을 접었습니다`), `접은 줄 수를 밝히지 않는다(${n.textContent})`);
      assertTrue(all - same > 1, '다른 값 줄까지 접혔다');
      b.click();
      assertTrue(!t.classList.contains('only-diff'), '다시 눌러도 꺼지지 않는다');
      console.log(`[10-d] 다른 값만 보기 — 인덕션 ${all}줄 중 같은 값 ${same}줄 접기·풀기 OK`);
    }
  }

  // ══════════════════════════════════════════
  // 10-b. LG 베스트샵 카탈로그 반영 회귀
  //   - 에어드레서(스타일러) 비교항목이 3행에서 늘어났는지
  //   - 카탈로그에는 가격이 없어 price를 비운 모델이 "가격 문의"로 표기되는지
  //     (undefined만원으로 새는 것을 막는 가드)
  // ══════════════════════════════════════════
  {
    window.switchTab('db');
    window.selectCat('에어드레서');
    window.selectBrand('LG');
    val('sel-samsung').value = String(
      [...val('sel-samsung').querySelectorAll('option')].findIndex((o) => o.textContent.includes('DF80H24R1D')));
    val('sel-comp').value = String(
      [...val('sel-comp').querySelectorAll('option')].findIndex((o) => o.textContent.includes('SC5MBR80S')));
    window.renderResult();
    const dressLabels = [...val('spec-table').querySelectorAll('.spec-label')].map((td) => td.textContent);
    // DF80H24R1D는 카탈로그에 가격이 없어 가격 행이 빠지므로 5행(수납·하의·A/S·조작부·크기)이 정상
    assertTrue(dressLabels.length >= 5, `에어드레서 비교표가 ${dressLabels.length}행 — 카탈로그 반영 전(3행)으로 되돌아갔다`);
    ['하의 전용 관리', '조작부', '제품 크기'].forEach((t) => {
      assertTrue(dressLabels.some((l) => l.includes(t)), `에어드레서 비교표에 "${t}" 행이 없음`);
    });
    const dressVals = [...val('spec-table').querySelectorAll('.spec-val')].map((td) => td.textContent).join(' ');
    assertTrue(dressVals.includes('595 × 1,960 × 595'), '삼성 DF80H24R1D 치수(dp 카탈로그)가 렌더되지 않음');
    assertTrue(dressVals.includes('600 × 1,965 × 620'), 'LG SC5MBR80S 치수(LG 카탈로그)가 렌더되지 않음');

    assertTrue(![...val('sel-comp').querySelectorAll('option')].some((o) => o.textContent.includes('undefined')),
      '드롭다운에 undefined가 새어 나옴');

    /*
     * 가격 미확인 모델: 드롭다운은 "가격 문의", 비교표에는 가격 행이 아예 없어야 한다.
     * 예전에는 에어드레서 SC5GMR60S 로 봤는데 공식몰 가격을 채우면서 값이 생겼다.
     * 86MRGB96BKA 는 LG 공식몰에 아예 없는(오프라인 전용으로 보이는) 모델이라 가격을 못 채운다.
     */
    window.selectCat('TV');
    const optTexts = [...val('sel-comp').querySelectorAll('option')].map((o) => o.textContent);
    assertTrue(!optTexts.some((t) => /가격 문의|만원/.test(t)),
      '드롭다운에 가격 표기가 남아 있다');
    val('sel-comp').value = String(optTexts.findIndex((t) => t.includes('86MRGB96BKA')));
    window.renderResult();
    assertTrue(![...val('spec-table').querySelectorAll('.spec-label')].some((td) => td.textContent.includes('가격')),
      '가격이 없는 모델인데 가격 행이 렌더됨');
    window.selectCat('에어드레서');

    // 로봇청소기 진공도 / 무선청소기 최대 흡입력 행
    window.selectCat('로봇청소기');
    window.selectBrand('LG');
    val('sel-samsung').value = '0';
    val('sel-comp').value = String(
      [...val('sel-comp').querySelectorAll('option')].findIndex((o) => o.textContent.includes('B95AWBTH')));
    window.renderResult();
    const robotLabels = [...val('spec-table').querySelectorAll('.spec-label')].map((td) => td.textContent);
    assertTrue(robotLabels.some((t) => t.includes('진공도')), '로봇청소기 비교표에 진공도 행이 없음');

    window.selectCat('청소기');
    window.selectBrand('LG');
    val('sel-samsung').value = '0';
    val('sel-comp').value = '0';
    window.renderResult();
    const vacLabels = [...val('spec-table').querySelectorAll('.spec-label')].map((td) => td.textContent);
    assertTrue(vacLabels.some((t) => t.includes('최대 흡입력')), '무선청소기 비교표에 최대 흡입력 행이 없음');
    console.log('[10-b] LG 카탈로그 반영(에어드레서·로봇청소기·무선청소기) + 가격 문의 처리 OK');
  }

  // ══════════════════════════════════════════
  // 10-c. LG 카탈로그 2차 반영 회귀 (세탁기·건조기·식기세척기·에어컨·냉장고·TV·노트북·인덕션)
  //   핵심은 "현장에서 반박당하는 문구"가 되살아나지 않게 막는 것이다.
  // ══════════════════════════════════════════
  {
    // (1) 삼성 콤보의 "국내 일체형 최대용량" 문구는 삭제됐어야 한다 —
    //     2026년형 LG 워시콤보(FC2521 계열)가 건조 21kg으로 삼성 20kg보다 크다.
    // on(기능칩)뿐 아니라 sells·counters·scripts까지 전부 훑는다 —
    // 처음엔 on만 검사해 건조기 sells에 같은 문구가 그대로 남아 배포까지 나간 적이 있다.
    ['세탁기·콤보', '건조기'].forEach((cat) => {
      const d = DB[cat];
      const texts = [
        ...d.samsung.flatMap((m) => m.on),
        ...(d.sells || []),
        ...(d.counters || []).flatMap((c) => [c.issue, c.strategy]),
        ...(d.scripts || []).flatMap((c) => [c.trigger, c.text]),
      ];
      texts.forEach((t) => {
        // 대응전략의 "'국내 최대용량'이라는 표현은 쓰지 마세요"는 금지 지시문이라 통과시킨다
        if (/쓰지 마세요/.test(t)) return;
        assertTrue(!/최대용량/.test(t),
          `${cat}에 "최대용량" 문구가 남아 있음 — LG 21kg 대비 사실이 아니다: ${t.slice(0, 60)}`);
        // "LG는 15kg" 같은 단정도 금지 — 2026년형은 21kg이라 구세대만 15kg이다
        assertTrue(!/LG\(15kg\)|LG는 건조 용량이 15kg/.test(t),
          `${cat}에 "LG=15kg" 단정이 남아 있음 — 2026년형 LG는 21kg이다: ${t.slice(0, 60)}`);
      });
    });
    const lgCombo = DB['세탁기·콤보'].competitors['LG'].find((m) => m.name.includes('FC2521SX6C'));
    assertTrue(!!lgCombo, '세탁기·콤보에 LG 워시콤보 FC2521SX6C가 없음');
    assertEq(lgCombo.specs.dry, 21, 'LG FC2521SX6C 건조 용량이 카탈로그값(21kg)이 아님');

    // (2) TV — LG도 Micro RGB를 내므로 "삼성만의 기술" 류 문구가 있으면 안 된다
    const lgTv = DB['TV'].competitors['LG'];
    assertTrue(lgTv.some((m) => m.specs.panel === 'Micro RGB'),
      'TV 경쟁사에 LG Micro RGB가 없음 — 카탈로그 반영이 되돌아갔다');
    assertTrue(!DB['TV'].sells.some((t) => t.includes('삼성 독자 기술')),
      'TV 셀링포인트에 "삼성 독자 기술" 문구가 남아 있음 — LG도 Micro RGB를 낸다');

    // (3) 노트북 — 그램에도 OLED 트림이 있으므로 "그램 IPS" 단정 금지
    assertTrue(DB['노트북'].competitors['LG'].some((m) => m.name.includes('16Z90U-KU7HK')),
      '노트북에 LG 그램 OLED 트림(16Z90U-KU7HK)이 없음');

    // (4) 각 카테고리 비교표가 실제로 렌더되고 신규 행이 나오는지 (DOM)
    const cases = [
      ['세탁기·콤보', 'FC2521SX6C', ['건조 용량', '제품 크기'], '700 × 990 × 885'],
      ['식기세척기', 'DEE6BGE',     ['설치 타입', '제품 크기'], '598 × 815 × 567'],
      ['에어컨',     'FQ25GN9BE1',  ['냉방 면적', '실내기 크기'], '380 × 1,915 × 295'],
      // M876GGA431 은 단종되어 후속 M876GBB231 로 교체했다(같은 라인·871L·1등급, 치수 동일)
      ['냉장고',     'M876GBB231',  ['총 용량', '제품 크기'], '914 × 1,860 × 918'],
      ['TV',        '86MRGB96BKA', ['패널 방식', '제품 크기'], '1,925 × 1,105 × 46.1'],
      ['인덕션',     'BEF3ANHLE',   ['전체 출력', '상판 타공'], '580 × 520 × 59'],
    ];
    cases.forEach(([cat, code, labels, dim]) => {
      window.selectCat(cat);
      window.selectBrand('LG');
      const opts = [...val('sel-comp').querySelectorAll('option')].map((o) => o.textContent);
      const idx = opts.findIndex((t) => t.includes(code));
      assertTrue(idx >= 0, `${cat} 경쟁사 드롭다운에 ${code}가 없음`);
      val('sel-comp').value = String(idx);
      // 삼성 쪽도 해당 스펙을 가진 모델을 골라야 행이 렌더된다
      const sOpts = val('sel-samsung').querySelectorAll('option');
      let rendered = null;
      for (let i = 0; i < sOpts.length; i++) {
        val('sel-samsung').value = String(i);
        window.renderResult();
        const ls = [...val('spec-table').querySelectorAll('.spec-label')].map((td) => td.textContent);
        if (labels.every((l) => ls.some((t) => t.includes(l)))) { rendered = ls; break; }
      }
      assertTrue(!!rendered, `${cat}(${code}) 비교표에 ${labels.join('·')} 행이 어떤 조합에서도 렌더되지 않음`);
      const vals = [...val('spec-table').querySelectorAll('.spec-val')].map((td) => td.textContent).join(' ');
      assertTrue(vals.includes(dim), `${cat}(${code}) 카탈로그 치수 "${dim}"가 렌더되지 않음`);
    });
    console.log(`[10-c] LG 카탈로그 2차 반영 ${cases.length}개 카테고리 + 과장문구 가드 OK`);
  }

  // ══════════════════════════════════════════
  // 11. 즉시비교 직접등록 — 저장 → DB 병합 → 결과 렌더 → 삭제
  // ══════════════════════════════════════════
  // 주의: 위 `DB`는 HTML 원문을 파싱한 별도 사본이라 런타임 등록이 반영되지 않는다.
  // 등록 결과는 실제로 화면에 나타나는 DOM(드롭다운·브랜드칩·비교표)으로 검증한다.
  {
    window.localStorage.removeItem('gw_compare_custom_v1');
    window.rebuildCustom();
    window.switchTab('db');
    window.selectCat('로봇청소기');
    const baseSamsung = val('sel-samsung').querySelectorAll('option').length;
    const baseBrands = doc.querySelectorAll('#brand-chips .brand-chip').length;

    window.openRegisterModal();
    assertTrue(val('reg-modal-overlay').classList.contains('visible'), 'openRegisterModal(): 모달이 열리지 않음');

    val('reg-cat').value = '로봇청소기';
    window.renderRegSpecInputs();
    val('reg-brand').value = '나르왈';
    val('reg-sam-name').value = '테스트 삼성 로봇 (VR99TEST)';
    val('reg-sam-on').value = '자동급배수\n스팀살균';
    val('reg-comp-name').value = '나르왈 프리오 (TEST-N1)';
    val('reg-comp-on').value = '스팀살균';

    // 카테고리 기본 비교항목(배터리) 입력칸이 자동 생성되는지
    const batS = val('reg-spec-inputs').querySelector('input[data-spec="bat"][data-side="s"]');
    const batC = val('reg-spec-inputs').querySelector('input[data-spec="bat"][data-side="c"]');
    assertTrue(!!batS && !!batC, 'renderRegSpecInputs(): 카테고리 비교항목 입력칸이 만들어지지 않음');
    batS.value = '220'; batC.value = '180';

    // 커스텀 비교 항목 추가
    window.addRegCustomItem();
    const cx = val('reg-custom-inputs').querySelector('.reg-item');
    cx.querySelector('.cx-label').value = '물걸레 회전수';
    cx.querySelector('.cx-unit').value = 'rpm';
    cx.querySelector('.cx-s').value = '200';
    cx.querySelector('.cx-c').value = '180';

    window.submitRegister();
    await wait(10);

    assertTrue(!val('reg-modal-overlay').classList.contains('visible'), 'submitRegister(): 모달이 닫히지 않음');
    assertEq(JSON.parse(window.localStorage.getItem('gw_compare_custom_v1')).length, 1,
      'submitRegister(): localStorage에 등록이 저장되지 않음');

    const labels = [...val('spec-table').querySelectorAll('.spec-label')].map((td) => td.textContent);
    assertTrue(labels.some((t) => t.includes('물걸레 회전수')), '등록 직후 비교표에 커스텀 항목이 없음');
    assertTrue(labels.some((t) => t.includes('배터리')), '등록 직후 비교표에 카테고리 기본 항목이 없음');
    assertTrue(val('res-subtitle').innerHTML.includes('직접등록'), '등록 모델인데 직접등록 배지가 없음');

    // 드롭다운·브랜드칩에 반영됐는지 (카테고리를 다시 열어 확인)
    window.selectCat('로봇청소기');
    assertEq(val('sel-samsung').querySelectorAll('option').length, baseSamsung + 1,
      'submitRegister(): 삼성 모델 드롭다운에 등록 모델이 추가되지 않음');
    const brandNames = [...doc.querySelectorAll('#brand-chips .brand-chip')].map((c) => c.textContent);
    assertTrue(brandNames.includes('나르왈'), 'submitRegister(): 새 브랜드 칩이 만들어지지 않음');

    // 재적용해도 중복되지 않아야 한다 (등록·삭제를 반복해도 안전)
    window.rebuildCustom();
    window.selectCat('로봇청소기');
    assertEq(val('sel-samsung').querySelectorAll('option').length, baseSamsung + 1,
      'rebuildCustom(): 재적용 시 모델이 중복 추가됨');

    // 삭제하면 DB·화면에서 완전히 빠져야 한다
    window.confirm = () => true;
    const id = JSON.parse(window.localStorage.getItem('gw_compare_custom_v1'))[0].id;
    window.deleteCustom(id);
    window.selectCat('로봇청소기');
    assertEq(val('sel-samsung').querySelectorAll('option').length, baseSamsung,
      'deleteCustom(): 등록 모델이 드롭다운에서 제거되지 않음');
    assertEq(doc.querySelectorAll('#brand-chips .brand-chip').length, baseBrands,
      'deleteCustom(): 빈 브랜드 칩이 남아 있음');
    window.selectBrand('LG');
    val('sel-samsung').value = '0'; val('sel-comp').value = '0';
    window.renderResult();
    const afterLabels = [...val('spec-table').querySelectorAll('.spec-label')].map((td) => td.textContent);
    assertTrue(!afterLabels.some((t) => t.includes('물걸레 회전수')), 'deleteCustom(): 커스텀 비교 항목이 남아 있음');
    console.log('[11] 즉시비교 직접등록 등록·병합·삭제 OK');
  }

  // ══════════════════════════════════════════
  // [12] 부정형 값('없음')은 문자열 항목에만 — 2026-08-14 규약
  // ══════════════════════════════════════════
  /*
   * 원문이 "없음"이라고 명시한 것은 값으로 넣는다. 빈 칸으로 두면 **우리가 없는 항목**이
   * 화면에서 통째로 사라져(비교표는 양쪽에 값이 있어야 행을 그린다) 상담사가 자기 약점을
   * 못 본다 — 삼성 AX060CG500GBD 는 UV 가 없는데 그 행이 12개 조합 중 10개에서 빠졌다.
   *
   * 다만 **수치 비교 항목에 넣으면 비교가 통째로 무너진다.** 우열 판정은 양쪽이 숫자일
   * 때만 도는데, 한쪽이 문자열이 되면 그 항목은 영영 무승부가 된다. 그 경계를 지킨다.
   */
  {
    const NEG = /^(없음|미지원|미제공)$/;
    const bad = [];
    let seen = 0;
    for (const [cat, v] of Object.entries(DB)) {
      const all = [...(v.samsung || []), ...Object.values(v.competitors || {}).flat()];
      for (const mo of all) {
        for (const [k, val] of Object.entries(mo.specs || {})) {
          if (!NEG.test(String(val))) continue;
          seen++;
          /* 같은 항목에 숫자를 쓰는 모델이 하나라도 있으면 그건 수치 비교 항목이다 */
          if (all.some((x) => typeof (x.specs || {})[k] === 'number')) {
            bad.push(`[${cat}] ${k} — 수치 항목에 '${val}' (${String(mo.name).slice(0, 28)})`);
          }
        }
      }
    }
    if (bad.length) fail(`[12] 부정형 값 규약 위반 — 수치 비교가 무너진다: ${bad.join(' / ')}`);
    else console.log(`[12] 부정형 값 ${seen}건 — 전부 문자열 항목 OK`);
  }

  /*
   * [13] 값을 모르는 항목("미공개") — 단위도 배지도 붙지 않아야 한다
   *
   * [12] 가 막는 '없음'과 성격이 다르다. '없음'은 **제품에 그 기능이 없다**는 사실이고,
   * '미공개'는 **제조사가 값을 밝히지 않았다**는 뜻이다 — 애플은 아이폰 RAM 을 사양
   * 지면에 아예 적지 않는다(확인함). 그래서 수치 항목(RAM)에 들어가는데, 그대로 두면
   * 두 가지가 화면에서 거짓말을 한다:
   *   ① 단위가 무조건 붙어 **"미공개GB"**
   *   ② 우열 판정이 숫자에서만 도므로 배지가 **"🟡 동급"** — 12GB 와 동급이 아니다
   * `unitOf()` 와 `specUnknown()` 이 그 둘을 막는다. 이 검사는 **렌더된 표를 직접 읽어**
   * 확인한다 — 함수만 부르면 호출부가 그것을 안 쓰게 바뀌어도 통과한다.
   */
  {
    /*
     * 판정 목록은 **앱에서 읽어 온다.** 여기 따로 적으면 앱에 표기를 하나 더 넣었을 때
     * 검사가 그것을 안 보고 조용히 통과한다(실제로 '비대상'을 넣자마자 어긋났다).
     */
    const UNK = window.UNKNOWN_SPEC;
    /* `instanceof RegExp` 로 보면 안 된다 — jsdom 안에서 만든 정규식은 **다른 realm** 의
       객체라 Node 쪽 RegExp 의 인스턴스가 아니다(항상 거짓이 된다). 동작으로 확인한다. */
    if (typeof UNK?.test !== 'function') fail('[13] UNKNOWN_SPEC 을 앱에서 못 읽음 — 이름이 바뀌었는지 확인할 것');
    /* 미공개 값이 실제로 있는 (카테고리, 항목) 을 데이터에서 찾는다 */
    const targets = [];
    for (const [cat, v] of Object.entries(DB)) {
      if (!v.specItems) continue;
      const all = [...(v.samsung || []), ...Object.values(v.competitors || {}).flat()];
      for (const it of v.specItems) {
        if (all.some((m) => UNK.test(String((m.specs || {})[it.key])))) targets.push([cat, it]);
      }
    }
    if (!targets.length) {
      console.log("[13] '미공개' 값 없음 — 건너뜀");
    } else {
      const bad = [];
      let checked = 0;
      for (const [cat, it] of targets) {
        const v = DB[cat];
        for (const [brand, models] of Object.entries(v.competitors || {})) {
          window.selectCat(cat);
          window.selectBrand(brand);
          for (let si = 0; si < (v.samsung || []).length; si++) {
            for (let ci = 0; ci < models.length; ci++) {
              const sv = (v.samsung[si].specs || {})[it.key];
              const cv = (models[ci].specs || {})[it.key];
              if (sv === undefined || cv === undefined) continue;
              if (!UNK.test(String(sv)) && !UNK.test(String(cv))) continue;

              val('sel-samsung').value = String(si);
              val('sel-comp').value = String(ci);
              window.renderResult();
              checked++;

              const row = [...val('spec-table').querySelectorAll('tr')]
                .find((tr) => tr.querySelector('.spec-label')?.textContent.startsWith(it.label));
              if (!row) { bad.push(`[${cat}] ${it.label} 행이 안 그려짐`); continue; }
              const cells = [...row.querySelectorAll('.spec-val')].map((td) => td.textContent.trim());

              /* ① 값을 모른다고 적은 칸에 단위가 붙었나 — "미공개GB" */
              if (it.unit) {
                const glued = cells.find((t) => new RegExp(`(미공개|미상|확인 필요)\\s*${it.unit}`).test(t));
                if (glued) bad.push(`[${cat}] ${it.label} 단위가 붙음: "${glued}"`);
              }
              /* ② 우열·동급 배지가 붙었나 — 모르는 값에 "동급"은 거짓말이다 */
              const badged = cells.find((t) => /우위|열위|동급/.test(t));
              if (badged) bad.push(`[${cat}] ${it.label} 값을 모르는데 배지: "${badged}"`);
            }
          }
        }
      }
      if (bad.length) fail(`[13] 미공개 표기 위반: ${[...new Set(bad)].slice(0, 6).join(' / ')}`);
      else console.log(`[13] '미공개' 항목 ${targets.length}종 · 조합 ${checked}개 — 단위·배지 안 붙음 OK`);
    }
  }

  /*
   * [14] 셀링포인트에 적힌 수치와 비교표 값이 어긋나지 않아야 한다
   *
   * 같은 사실이 화면에 두 번 나온다 — 위쪽 비교표(`specs`)와 아래쪽 기능 목록(`on`).
   * 둘이 갈라지면 **한 화면 안에서 서로 다른 말을 한다.** 실제로 로봇청소기 3종이
   * `on` 에 "6,000Pa 흡입력"을 적어 놓고 `specs.pa` 는 비어 있었다 — 그래서 그 사실이
   * 기능 목록에는 보이는데 **비교 행은 통째로 사라졌다**(비교표는 양쪽에 값이 있어야
   * 그 행을 그린다). 상담사 입장에서는 "왜 이건 비교가 안 되지"가 된다.
   *
   * 지금은 Pa 만 본다. 다른 단위로 넓힐 때는 `on` 문구의 표기 흔들림(공백·쉼표·단위
   * 대소문자)을 먼저 살펴볼 것 — 오탐이 나면 이 검사가 방해물이 된다.
   */
  {
    const bad = [];
    let checked = 0;
    for (const [cat, c] of Object.entries(DB)) {
      if (!c.specItems?.some((i) => i.key === 'pa')) continue;
      for (const m of [...(c.samsung || []), ...Object.values(c.competitors || {}).flat()]) {
        for (const f of m.on || []) {
          const g = String(f).match(/([0-9][0-9,]{2,})\s*Pa\b/i);
          if (!g) continue;
          checked++;
          const said = Number(g[1].replace(/,/g, ''));
          const has = (m.specs || {}).pa;
          if (has === undefined) {
            bad.push(`[${cat}] ${m.name} — 기능 목록엔 ${said}Pa 인데 specs.pa 가 비어 비교 행이 안 그려진다`);
          } else if (has !== said) {
            bad.push(`[${cat}] ${m.name} — 기능 목록 ${said}Pa ≠ 비교표 ${has}Pa`);
          }
        }
      }
    }
    if (bad.length) fail(`[14] 화면 안에서 말이 갈린다: ${bad.join(' / ')}`);
    else console.log(`[14] 셀링포인트 Pa 표기 ${checked}건 — 비교표와 일치 OK`);
  }

  /*
   * [14-b] 셀링포인트의 **흡입력 W 가 그 품목에서 나올 수 있는 값**이어야 한다
   *
   * 로봇청소기 2종에 **"6,000W 흡입력"** 이 적혀 있었다(2026-08-15 발견). 로봇청소기가
   * 6kW 를 쓸 수는 없다 — 헤어드라이어 네 대다. 삼성 제품 지면은 같은 모델을
   * **최대 10W** 로 적고 시험 근거까지 밝힌다(KTL · KS B 7303:2025).
   * **우리 제품 설명이라 상담사가 그대로 읽으면 그 자리에서 반박당한다.**
   * Pa 를 W 로 잘못 옮겨 적으면 이렇게 되므로, 자릿수만 봐도 잡힌다.
   *
   * 상한은 **품목마다 실제 표기 범위**에서 잡는다. 스틱청소기는 진짜로 수백 W 다
   * (제품명 자체가 '비스포크 AI 제트 400W'). 에어컨 냉방능력 9,800W 도 정상이라
   * **'흡입력' 이 붙은 값만** 본다 — 아무 W 나 잡으면 이 검사가 방해물이 된다.
   */
  {
    const CAP = { '로봇청소기': 150, '청소기': 1000 };   // W — 이보다 크면 단위를 잘못 옮긴 것이다
    const bad = [];
    let checked = 0;
    for (const [cat, cap] of Object.entries(CAP)) {
      const c = DB[cat];
      if (!c) { bad.push(`[${cat}] 카테고리가 사라졌다 — 상한표를 함께 고칠 것`); continue; }
      for (const m of [...(c.samsung || []), ...Object.values(c.competitors || {}).flat()]) {
        for (const f of m.on || []) {
          const s = String(f);
          if (!/흡입력/.test(s)) continue;
          const g = s.match(/([0-9][0-9,]*)\s*W(?![a-zA-Z])/);
          if (!g) continue;
          checked++;
          const w = Number(g[1].replace(/,/g, ''));
          if (w > cap) bad.push(`[${cat}] ${m.name} — 흡입력 ${w.toLocaleString()}W (${cat} 상한 ${cap}W): "${s.slice(0, 40)}"`);
        }
      }
    }
    if (bad.length) fail(`[14-b] 흡입력 W 가 그 품목에서 나올 수 없는 값이다: ${bad.join(' / ')}`);
    else console.log(`[14-b] 셀링포인트 흡입력 W ${checked}건 — 품목별 상한 안 OK`);
  }

  /*
   * [15] 전기요금 환산 — **감춰져 있어야 한다** + 계산이 맞아야 한다
   *
   * 2026-08-15 사용자 결정으로 만들어만 두고 노출하지 않는다("전기요금은 매번 케이스가
   * 다를수있음"). 제품 상세검색의 AI 추천 버튼과 같은 방식이라, `hidden` 이 실수로
   * 떨어지면 여기서 실패한다. 동시에 **엔진은 계속 검사**해 코드가 썩지 않게 한다.
   *
   * 골든값은 한전 주택용 저압(2024-01-01 시행) 표에서 손으로 계산한 것이다:
   *   200kWh → 기본 910 + 200×120.0 = 24,910 + 연료비조정 200×5.0 = 1,000 → 25,910원
   *   350kWh → 910... 아니라 2구간이므로 기본 1,600
   *            + 200×120.0(24,000) + 150×214.6(32,190) + 350×5.0(1,750) = 59,540원
   */
  {
    const box = doc.getElementById('elecCost');
    if (!box) fail('[15] #elecCost 가 없다 — 전기요금 환산이 통째로 사라졌는지 확인할 것');
    else if (!box.hasAttribute('hidden')) {
      fail('[15] 전기요금 환산이 노출돼 있다 — 사용자 결정으로 감춰 두기로 한 기능이다');
    }

    const T = window.ELEC_TARIFF;
    if (!T) fail('[15] ELEC_TARIFF 를 앱에서 못 읽음');
    else {
      /* 출처·시행일이 지워지지 않았는지 — 근거 없는 요금표가 되면 안 된다 */
      if (!/kepco/i.test(String(T.source))) fail('[15] 요금표 출처 표기가 사라졌다');
      if (T.effective !== '2024-01-01') fail(`[15] 시행일이 바뀌었다(${T.effective}) — 요금표를 갱신했으면 골든값도 함께 고칠 것`);
      /*
       * 기후환경요금은 2026-08-16 에 채웠다 — RPS 7.7 + ETS 1.1 + 재정지원 0.2 = **9.0원/kWh**
       * (한전 사이버지점 원문. 웹검색 요약은 5.3 이라 했는데 원문과 달랐다).
       * 부가가치세 10%·전력산업기반기금 **2.7%** 도 함께 넣었다(한전 한글 전기요금표 원문 —
       * 흔히 3.7% 로 알려져 있어 그대로 넣을 뻔했다).
       * 값이 또 바뀌면 여기가 먼저 실패한다 — 출처 주석과 골든값을 함께 고칠 것.
       */
      if (T.climate !== 9.0) fail(`[15] 기후환경요금 단가가 ${T.climate} 다 — 확인한 값은 9.0(RPS 7.7+ETS 1.1+재정지원 0.2)`);
      if (T.fund !== 0.027) fail(`[15] 전력산업기반기금이 ${T.fund} 다 — 한전 원문은 2.7%(3.7% 가 아니다)`);

      /*
       * 골든값은 **손으로 검산한 값**이다(2026-08-16, 기타계절):
       *   200kWh → 기본 910 + 전력량 200×120.0 + (연료비 5.0+기후환경 9.0)×200
       *          = 27,710 → 부가세 2,771 + 기반기금 740 = 31,221
       *   350kWh → 1,600 + (200×120.0 + 150×214.6) + 14×350
       *          = 62,690 → 부가세 6,269 + 기반기금 1,690 = 70,649
       */
      const cases = [[200, 31221], [350, 70649]];
      for (const [kwh, want] of cases) {
        const got = window.elecBill(kwh, false);
        if (got !== want) fail(`[15] elecBill(${kwh}) = ${got} (기대 ${want})`);
      }
      /* 한계 단가 — 구간이 올라가면 반드시 비싸진다 */
      const m = [200, 350, 500].map((u) => window.elecMarginal(u, false));
      if (!(m[0] < m[1] && m[1] < m[2])) fail(`[15] 한계 단가가 구간을 따라 오르지 않는다: ${m.join(' / ')}`);
      /* 연간 차액 — 같은 kWh 차이가 구간에 따라 달라지는 것이 이 기능의 요지다 */
      const d200 = window.elecYearDiff(26.03, 43, 200, false);
      const d500 = window.elecYearDiff(26.03, 43, 500, false);
      if (!(d500 > d200 * 1.5)) fail(`[15] 누진 효과가 안 나타난다: 200kWh ${d200}원 vs 500kWh ${d500}원`);
      console.log(`[15] 전기요금 환산 — 감춰짐 OK · 요금 계산 OK (냉장고 17kWh 차이: 연 ${d200.toLocaleString('ko-KR')}~${d500.toLocaleString('ko-KR')}원)`);
    }
  }

  /*
   * [16] 냉장실 + 냉동실 = 총 용량
   *
   * 분리 용량은 두 출처(삼성 지원 페이지 · LG pdpsvc)에서 따로 왔다. 합계가 총용량과
   * 맞는지가 **모델을 잘못 짚지 않았다는 가장 싼 증거**다 — 다른 모델 값을 집어 오면
   * 거의 반드시 어긋난다(실제로 이 검산으로 대응을 확인하고 넣었다).
   *
   * 예외는 **칸이 셋 이상인 모델**뿐이다. `RF85DB90F1AP` 는 521 + 냉동 177 +
   * 맞춤보관실 176 = 874 다. 그런 모델은 기능 목록에 그 칸을 적어 두게 하고,
   * 적혀 있지 않으면 실패시킨다 — 냉동실 숫자만 보면 오해가 생기기 때문이다.
   */
  {
    const bad = [];
    let checked = 0;
    for (const [cat, c] of Object.entries(DB)) {
      if (!c.specItems?.some((i) => i.key === 'fridgeCap')) continue;
      for (const m of [...(c.samsung || []), ...Object.values(c.competitors || {}).flat()]) {
        const sp = m.specs || {};
        if (typeof sp.fridgeCap !== 'number' || typeof sp.freezeCap !== 'number' || typeof sp.cap !== 'number') continue;
        checked++;
        const rest = sp.cap - (sp.fridgeCap + sp.freezeCap);
        if (rest === 0) continue;
        /* 남는 용량이 있으면 그 칸이 기능 목록에 적혀 있어야 한다 */
        const told = (m.on || []).some((f) => new RegExp(`${rest}\\s*(ℓ|L|리터)`).test(String(f)));
        if (!told) {
          bad.push(`[${cat}] ${m.name} — ${sp.fridgeCap}+${sp.freezeCap}=${sp.fridgeCap + sp.freezeCap} 인데 총 ${sp.cap} `
            + `(${rest}ℓ 가 뜬다). 다른 모델 값을 집었거나, 별도 보관실이면 기능 목록에 적을 것`);
        }
      }
    }
    if (bad.length) fail(`[16] 용량 합계가 안 맞는다: ${bad.join(' / ')}`);
    else console.log(`[16] 냉장실+냉동실 = 총 용량 ${checked}종 검산 OK`);
  }

  /*
   * [17] S~E 등급 — 근거 없이 우열을 말하지 않는다
   *
   * 2026-08-15 사용자 지적: *"엑시노스2600이랑 A19 pro 칩셋이 동급이라고 표기되어있는데
   * 어떤근거로 동급이라는건지 알수가없습니다"*. 배지가 **숫자가 아니면 무조건 '동급'** 을
   * 찍고 있었다 — 재 보지도 않고 같다고 말한 셈이다.
   *
   * 지금 규칙(전부 여기서 검사한다):
   *   ⓐ 이름 항목(AP·패널 방식)에는 등급이 붙지 않는다 — 잴 수치가 없다
   *   ⓑ 등급은 **최고값 대비 비율**이다. 순위로 매기면 842점과 3,023점이 이웃 등급이
   *      되고 50MP 와 48MP 가 두 칸 벌어진다(둘 다 실제로 그랬다)
   *   ⓒ 크기·용량은 **같은 급일 때만** 등급이 붙는다 — 97인치 때문에 65인치가 E 가
   *      되면 안 된다
   *   ⓓ 옛 '우위/열위/동급' 배지는 남아 있으면 안 된다
   *   ⓔ 범례가 있어야 한다 — 기준을 모르면 "E급"이 근거 없는 말로 읽힌다
   */
  {
    const bad = [];
    window.selectCat('스마트폰'); window.selectBrand('애플');

    const render = (si, ci) => {
      val('sel-samsung').value = String(si);
      val('sel-comp').value = String(ci);
      window.renderResult();
      const out = {};
      for (const tr of val('spec-table').querySelectorAll('tr')) {
        const label = tr.querySelector('.spec-label')?.firstChild?.textContent.trim();
        if (!label) continue;
        out[label] = [...tr.querySelectorAll('.spec-val')].map((td) => ({
          text: td.textContent.trim(),
          grade: (td.querySelector('.badge-grade') || {}).textContent || null,
        }));
      }
      return out;
    };

    /* ⓐ AP(칩셋)은 이름이라 등급이 없어야 한다 */
    let r = render(1, 3);                    // S26+ vs iPhone 17 Pro
    const ap = r['AP(칩셋)'];
    if (!ap) bad.push('AP(칩셋) 행이 안 그려짐');
    else if (ap.some((c) => c.grade)) bad.push(`AP(칩셋)에 등급이 붙었다: ${ap.map((c) => c.grade).join('/')} — 칩 이름끼리는 잴 수치가 없다`);

    /* ⓑ 크기 차이가 등급에 반영되는가 — 842점과 3,023점이 같은 칸이면 안 된다 */
    r = render(4, 1);                        // A36 vs iPhone 17 (둘 다 Geekbench 있음)
    const gb = r['Geekbench 싱글'];
    if (!gb || !gb[0].grade || !gb[1].grade) bad.push('Geekbench 싱글에 등급이 없다');
    else {
      const gi = (g) => 'SABCDE'.indexOf(g[0]);
      const gap = Math.abs(gi(gb[0].grade) - gi(gb[1].grade));
      if (gap < 3) bad.push(`Geekbench 842점 vs 3,023점(3.6배)인데 등급이 ${gb[0].grade}/${gb[1].grade} 로 ${gap}칸뿐 — 순위가 아니라 비율로 매길 것`);
    }
    /*
     * 거의 같은 값은 **이웃 등급 안**이어야 한다 (50MP vs 48MP → S/A).
     * 카테고리 전체를 모집단으로 삼던 시절에는 표에 200MP 가 있다는 이유로 **둘 다 E**
     * 였다 — 화면에 없는 제품이 등급을 좌우했다. 지금은 견주는 둘 사이에서만 낸다.
     */
    const cam = r['카메라 화소'];
    if (cam && cam[0].grade && cam[1].grade) {
      const gi = (g) => 'SABCDE'.indexOf(g[0]);
      const d = Math.abs(gi(cam[0].grade) - gi(cam[1].grade));
      if (d > 1) bad.push(`카메라 50MP/48MP 가 ${cam[0].grade}/${cam[1].grade} — 거의 같은 값인데 ${d}칸 벌어졌다`);
      if (gi(cam[0].grade) > 1 || gi(cam[1].grade) > 1) {
        bad.push(`카메라 50MP/48MP 가 ${cam[0].grade}/${cam[1].grade} — 견주는 둘만 보면 둘 다 상위여야 한다(표의 200MP 가 끼어들면 안 된다)`);
      }
    }

    /* ⓒ 크기: 급이 다르면 등급이 없어야 한다 (TV 97인치 vs 65인치급) */
    window.selectCat('TV'); window.selectBrand('LG');
    const tv = render(0, 2);                 // 삼성 85인치 vs LG 올레드 97인치
    const sz = tv['화면 크기'];
    if (sz) {
      const nums = sz.map((c) => parseFloat(String(c.text).replace(/[^\d.]/g, '')));
      const close = Math.min(...nums) / Math.max(...nums) >= 0.90;
      if (!close && sz.some((c) => c.grade)) {
        bad.push(`화면 크기 ${nums.join(' vs ')} — 급이 다른데 등급이 붙었다(${sz.map((c) => c.grade).join('/')})`);
      }
    }

    /* ⓓ·ⓔ */
    if (doc.querySelectorAll('.badge-win,.badge-lose,.badge-tie').length) bad.push("옛 '우위/열위/동급' 배지가 남아 있다");
    if (!doc.querySelector('.grade-legend')) bad.push('등급 범례가 없다 — 기준을 밝히지 않으면 "E급"이 근거 없는 말이 된다');

    if (bad.length) fail(`[17] 등급 규칙 위반: ${bad.join(' / ')}`);
    else console.log('[17] S~E 등급 — 이름 무등급 · 비율 반영 · 크기 같은 급만 · 범례 OK');
  }

  /*
   * [18] 소음(dB) — **모델 계열 각주가 있는 것만** (2026-08-15)
   *
   * 한 모델에서 확인한 51.7dB 이 세탁기 9칸·건조기 4칸으로 번져 있었고 그중 6칸이 LG 였다.
   * **LG 사양표에는 소음 항목 자체가 없어**(라벨 전수 확인) 그 값은 출처가 존재할 수 없다.
   * 우열 판정은 양쪽이 숫자일 때만 도므로, 화면은 근거 없이 "소음 동급"이라고 말하고 있었다.
   * 게다가 원 출처로 적힌 WD25DB8995BZ 는 앞선 재검증에서 **실존이 확인되지 않은 코드**였다.
   *
   * 그래서 "누가 또 잠정 준용하는 것"을 여기서 막는다. 값을 되살리려면 **그 모델 계열의
   * 각주**를 찾아 여기 골든에 함께 등재할 것 — 옆 모델 값을 옮겨 적는 것은 이 검사가 막는다.
   * (로봇청소기 22,000Pa 를 옆 모델에 옮기지 않는 것과 같은 규칙이다.)
   */
  {
    /* 소음 값을 가져도 되는 모델 = 원문에 값과 시험 조건이 함께 적힌 것 */
    const NOISE_OK = {
      'WD90H25AHS': 51.7,   // WD**H25***  3.6kg 표준코스(세탁만)·강 탈수, KS C 9608:2013
      'WD90H25BHY': 51.7,   // 같은 계열
      'WF25CB8895BV': 51.7, // WF25CB*****  3.6kg 표준코스·탈수레벨 4, Intertek 검증
      /*
       * 로봇청소기 — 2026-08-16. 지원 페이지 원문이 4종 모두 같은 값을 준다:
       * "소음 = (물걸레+먼지흡입 마루) 저소음 63dB / (자동먼지비움) 87dB".
       * 예전에는 55 로 적어 LG 58 보다 조용하다고 등급까지 붙였다 — 우리 제품에
       * 유리한 방향으로 틀린 값이었다. 타사는 전부 출처가 없어 지웠다(LG 는 사양표에
       * 항목 자체가 없고, 로보락·에코백스·드리미는 지면에 dB 표기가 0건이다).
       */
      'VR90F01SAG': 63,
      'VR80F01ADH': 63,
      'VR80F01ADG': 63,
      'VR70F00SGG': 63,
    };
    const bad = [];
    let kept = 0;
    /*
     * **울타리에 식기세척기를 넣었다**(2026-08-30). 예전에는 셋만 지켜서
     * **식기세척기 소음 4칸(삼성 30 vs LG 44·46)이 울타리 밖**이었다 — 삼성 PDP 76행·
     * LG 사양 4종 어디에도 dB 가 없는데 검사는 ALL PASS 였다. 값이 우리에게 유리한
     * 방향으로 틀린 것까지 로봇청소기 55dB 사고와 판박이였다.
     *
     * **전 카테고리로 넓히지는 않았다.** 넓히면 냉장고·에어컨·김치냉장고 18칸이 함께
     * 걸리는데, 그것들은 **틀렸다고 확인된 것이 아니라 아직 대조하지 않은 것**이다
     * (냉장고·에어컨 소음은 제조사가 흔히 공개한다). 지우면 멀쩡한 값을 잃는다.
     * 대신 **아래에서 세어 보고**한다 — 그것이 다음 조사 목록이다.
     * 대조를 마치면 그 카테고리를 이 배열에 넣을 것.
     */
    for (const cat of ['세탁기·콤보', '건조기', '로봇청소기', '식기세척기']) {
      const c = DB[cat];
      if (!c) { bad.push(`${cat} 카테고리가 사라졌다`); continue; }
      const sam = (c.samsung || []).map((m) => ['삼성', m]);
      const comp = Object.values(c.competitors || {}).flat().map((m) => ['타사', m]);
      for (const [side, m] of [...sam, ...comp]) {
        const v = (m.specs || {}).noise;
        if (v === undefined || v === null || v === '') continue;
        /* 이름 끝에 모델코드가 붙어 있다 */
        const hit = Object.keys(NOISE_OK).find((code) => String(m.name).includes(code));
        if (!hit) {
          bad.push(`[${cat}] ${side} ${m.name} — 소음 ${v}dB 의 근거 각주가 등재돼 있지 않다`);
        } else if (NOISE_OK[hit] !== v) {
          bad.push(`[${cat}] ${m.name} — 소음 ${v}dB ≠ 각주값 ${NOISE_OK[hit]}dB`);
        } else kept++;
      }
    }
    if (bad.length) fail(`[18] 근거 없는 소음 값: ${bad.join(' / ')}`);
    else console.log(`[18] 소음 — 근거 각주가 있는 ${kept}칸만 남아 있음 OK (LG 는 사양표에 소음 항목이 없다)`);
    {
      /*
       * 아직 **원문 각주까지 확정하지 못한** 카테고리의 소음 칸 — 실패로 세지 않고 목록만 남긴다.
       *
       * 2026-08-30 재고: 냉장고 7 · 에어컨 9 · 김치냉장고 2칸. 삼성 지원 페이지와
       * **삼성닷컴 전수 수집분(1,896종)에 그 수치가 한 건도 없다** — 남은 출처는
       * dp 카탈로그뿐이다. 값을 지우지 않았다(틀렸다는 근거가 아니라 못 찾은 것이다).
       * 다음 카탈로그 대조 때 에어컨 5종부터 볼 것 — 삼성닷컴을 다시 두드리지 말 것.
       */
      const todo = [];
      for (const [cat, c] of Object.entries(DB)) {
        if (['세탁기·콤보', '건조기', '로봇청소기', '식기세척기'].includes(cat)) continue;
        const all = [...(c.samsung || []), ...Object.values(c.competitors || {}).flat()];
        for (const m of all) {
          const v = (m.specs || {}).noise;
          if (v !== undefined && v !== null && v !== '') todo.push(cat);
        }
      }
      if (todo.length) {
        const by = todo.reduce((o, k) => (o[k] = (o[k] || 0) + 1, o), {});
        console.log('NOTE: 소음 근거 미대조 ' + todo.length + '칸 — '
          + Object.entries(by).map(([k, n]) => k + ' ' + n).join(' · ')
          + ' (틀렸다는 뜻이 아니라 아직 원문과 대조하지 않았다는 뜻이다)');
      }
    }

    /*
     * [18-b] 로봇청소기 배터리 — **제조사가 공개한 최대 사용시간**만 싣는다.
     *
     * 소음과 같은 사고가 여기에도 있었다. 삼성 4종은 지원 페이지 표가 완전히 같은데
     * 220·180·180·150 으로 모델마다 다르게 적혀 있었고 **180 은 원문에 없는 수**였다.
     * LG 로보킹도 180 이었는데 실제는 중 모드 110 이다.
     * 로보락·에코백스·드리미는 한국 지면에 분/min 표기가 0건이라 지웠다.
     */
    const BAT_OK = {
      'VR90F01SAG': 220, 'VR80F01ADH': 220, 'VR80F01ADG': 220, 'VR70F00SGG': 220, // 먼지흡입 저소음
      'R585WKA1': 140,   // 약 모드
      'B95AWBTH': 110,   // 중 모드
      'N95TWU': 220, 'N95THO': 220, // 중 모드
    };
    const badBat = [];
    let keptBat = 0;
    {
      const c = DB['로봇청소기'];
      const all = [...(c.samsung || []).map((m) => ['삼성', m]),
        ...Object.values(c.competitors || {}).flat().map((m) => ['타사', m])];
      for (const [side, m] of all) {
        const v = (m.specs || {}).bat;
        if (v === undefined || v === null || v === '') continue;
        const hit = Object.keys(BAT_OK).find((code) => String(m.name).includes(code));
        if (!hit) badBat.push(`${side} ${m.name} — 배터리 ${v}분의 출처가 등재돼 있지 않다`);
        else if (BAT_OK[hit] !== v) badBat.push(`${m.name} — 배터리 ${v}분 ≠ 공개값 ${BAT_OK[hit]}분`);
        else keptBat++;
      }
    }
    if (badBat.length) fail(`[18-b] 근거 없는 배터리 값: ${badBat.join(' / ')}`);
    else console.log(`[18-b] 로봇청소기 배터리 — 공개 최대 사용시간 ${keptBat}칸만 남아 있음 OK`);
  }

  /*
   * ── [19] 타사 스펙 — 제조사 원문으로 되돌아가지 않게 (2026-08-30 전수 검증) ──
   *
   * **방향이 양쪽으로 틀려 있었다.** 우리에게 유리하게 틀린 것(에코백스 보증 2년 ·
   * 다이슨 필터 0.3µm)과 불리하게 틀린 것(TCL 주사율 120)이 섞여 있었다 —
   * 둘 다 현장에서 반박당한다. 타사 카탈로그를 보는 목적 자체가 이것이다.
   *
   * 각 항목에 **어느 문장이 근거인지**를 함께 적어 둔다. 다시 바꾸려면 그 문장을
   * 먼저 뒤집어야 한다.
   */
  {
    const G = [
      { model: '에코백스 디봇 T90 Pro Omni', key: 'as', want: 1,
        why: '공식 보증 약관 "within a period of 1 year from the date of purchase" (help.ecovacs.com/kr/support/warranty). 한국 전용 2년 조항이 없다' },
      { model: '에코백스 디봇 T30 PRO OMNI', key: 'as', want: 1, why: '위와 같음' },
      { model: 'TCL C855', key: 'hz', want: 144,
        why: '제조사 스펙표는 "Refresh Rate 144Hz VRR" 하나뿐이다. 120 은 마케팅 문구의 "120Hz MEMC"(프레임 보간)라 패널 주사율이 아니다' },
      { model: '다이슨 Gen5detect', key: 'dust', want: 0.1,
        why: '제품 페이지·오버뷰 양쪽 본문 "헤파 필터 시스템이 0.1마이크론만큼 작은 입자를 99.99% 포착". dust 는 작을수록 좋은 항목이라 0.3 은 경쟁사를 실제보다 나쁘게 적는 것이다' },
    ];
    const bad = [];
    for (const cat of Object.values(DB)) {
      const all = [...(cat.samsung || []), ...Object.values(cat.competitors || {}).flat()];
      for (const g of G) {
        const m = all.find((x) => String(x.name).includes(g.model));
        if (!m) continue;
        const v = (m.specs || {})[g.key];
        if (v !== g.want) bad.push(`${m.name} ${g.key}=${v} (기대 ${g.want} — ${g.why})`);
      }
    }
    /* 근거 없는 값은 비워 둔다 — 비교표는 양쪽에 값이 있어야 행을 그리므로 그 행이
       사라지지만, 근거 없는 숫자를 화면에 두는 것보다 낫다 */
    for (const cat of Object.values(DB)) {
      const all = [...(cat.samsung || []), ...Object.values(cat.competitors || {}).flat()];
      const hs = all.find((x) => String(x.name).includes('하이센스 U8'));
      if (hs && (hs.specs || {}).brightness !== undefined) {
        bad.push(`${hs.name} brightness=${hs.specs.brightness} — 제조사 스펙표에 밝기 행 자체가 없다. `
          + '유일한 수치인 "Up to 5000 nits" 는 65인치 지면에도 똑같이 실려 사이즈별 값이 아니다 — 비워 둘 것');
      }
      const tcl = all.find((x) => String(x.name).includes('TCL C855'));
      if (tcl && (tcl.on || []).some((o) => /(^|[^d])120Hz/.test(o))) {
        bad.push(`${tcl.name} 셀링포인트에 120Hz 가 남았다 — 보간(MEMC) 값이다`);
      }
      if (hs && (hs.on || []).some((o) => /Google TV/i.test(o))) {
        bad.push(`${hs.name} 셀링포인트에 Google TV 가 남았다 — 호주 스펙표는 VIDAA U9 이고 Google TV 는 미국 U8QG 것이다`);
      }
    }
    if (bad.length) fail('[19] 타사 스펙이 제조사 원문과 다르다: ' + bad.join(' / '));
    else console.log('[19] 타사 스펙 — 제조사 원문 대조 OK (에코백스 보증 1년 · TCL 144Hz · 다이슨 0.1µm · 하이센스 밝기 비움)');
  }

  // ══════════════════════════════════════════
  // [20] 제조사 공식 셀링포인트 (2026-09-04)
  //
  // 삼성닷컴 목록 API 의 `uspDescList` 를 별도 절로 보여준다. **기능 비교(`on`)에는
  // 넣지 않는다** — 탑재 기능과 공식 광고 문구의 출처를 구별한다.
  // 삼성 쪽만 부으면 **점수가 근거 없이 올라가고 현장에서 반박당한다**("국내 일체형
  // 최대용량" 사고와 같은 종류다). 되돌리면 조용히 점수가 부풀려진다.
  // ══════════════════════════════════════════
  {
    const bad = [];
    const uspPath = new URL('../public/compare-usp.json', import.meta.url);
    if (!fs.existsSync(uspPath)) {
      bad.push('public/compare-usp.json 이 없다 — `node scripts/build-compare-usp.mjs` 로 만든다');
    } else {
      const doc = JSON.parse(fs.readFileSync(uspPath, 'utf8'));
      const models = doc.models || {};
      const names = Object.keys(models);
      if (names.length < 20) bad.push('공식 셀링포인트가 ' + names.length + '종뿐이다 — 수집이 반쪽인지 확인할 것');

      /* ① **`on` 에 새어 들어가지 않았는가** — 이 절의 핵심이다.
            USP 문장이 기능 칩에 섞이면 그 개수만큼 삼성 점수가 오른다. */
      const samAll = [];
      Object.values(DB).forEach((v) => (v.samsung || []).forEach((m) => samAll.push(m)));
      /* **한 줄 겹치는 것은 우연이다** — 우리가 독립적으로 쓴 명사구가 공식 문구와
         같을 수 있다(실측: `Micro RGB AI 엔진 Pro` 1종 1줄). 부어 넣었다면 세 줄이
         통째로 들어가므로 **2줄 이상**을 신호로 본다. 한 줄로 잡으면 멀쩡한 항목을
         물어 검사가 헛돈다(이 저장소가 앵커·부분일치로 되풀이해 데인 종류다). */
      for (const m of samAll) {
        const rec = models[m.name];
        if (!rec) continue;
        const leaked = (rec.usp || []).filter((u) => (m.on || []).includes(u));
        if (leaked.length >= 2) {
          bad.push(m.name + ' 의 기능 목록에 공식 USP 가 ' + leaked.length + '줄 섞였다 — 종합 스코어가 부풀려진다: '
            + leaked[0].slice(0, 30));
        }
      }

      /* ② **없는 모델을 지어내지 않았는가** — 담긴 이름은 전부 DB 에 실재해야 한다 */
      const samNames = new Set(samAll.map((m) => m.name));
      const ghost = names.filter((n) => !samNames.has(n));
      if (ghost.length) bad.push('DB 에 없는 모델이 담겼다: ' + ghost.slice(0, 2).join(' · '));

      /* ③ 담긴 것은 전부 문구를 갖는다 — 빈 껍데기면 화면이 빈 절을 그린다 */
      const empty = names.filter((n) => !(models[n].usp || []).length);
      if (empty.length) bad.push('문구가 빈 항목 ' + empty.length + '종');

      /* ④ 화면이 **출처를 밝히는가.** 우리가 쓴 셀링포인트와 갈라 보이지 않으면
            상담사가 어느 것을 고객에게 그대로 읽어도 되는지 알 수 없다. */
      /* **화면에 실제로 그리는 문자열로 좁힌다** — 맨 문구로 찾으면 위 설명 주석이 먼저
         걸려, 렌더 코드에서 빼도 통과한다(실제로 그렇게 헛돌았다). 이모지는 주석에 없다. */
      if (!rawHtml.includes('📣 제조사 공식 셀링포인트')) bad.push('화면이 공식 문구임을 안 밝힌다');
      if (!rawHtml.includes('그대로 읽으셔도 됩니다')) bad.push('화면이 「그대로 읽어도 된다」를 안 적는다');
      /* ⑤ 평점은 **경쟁사 값이 없다는 것**을 함께 적어야 한다 — 안 적으면 「우리가 이겼다」로 읽힌다 */
      if (!rawHtml.includes('비교가 아니라 참고')) bad.push('평점이 비교가 아님을 안 밝힌다');
      /* ⑥ 자료를 실제로 그리는가 — 파일만 있고 화면이 안 읽으면 아무 일도 안 난다 */
      if (!rawHtml.includes('renderOfficialUsp')) bad.push('화면이 공식 셀링포인트를 그리지 않는다');
      if (!rawHtml.includes('compare-usp.json')) bad.push('화면이 자료를 받지 않는다');

      /* ⑦ **반박된 주장은 공식 문구여도 안 싣는다** (2026-10-16). 콤보 공식 USP 의
            「세탁 25kg, 건조 20kg 국내 최대 용량」은 LG 워시콤보 FC2521*X6C(세탁 25 / 건조 21kg)가
            반박한다 — [10-c] 가 `on` 에서 지운 그 주장이다. build-usp.mjs 의 REFUTED 가 빼며,
            두 출력(타사비교 · 제품 상세검색) 모두에 남았으면 실패다. 좁게 본다 — 두 조건이 함께일 때만. */
      const refutedLine = (l) => /국내\s*최대/.test(l) && /건조\s*20\s*kg/i.test(l);
      const leakCmp = Object.entries(models).filter(([, r]) => (r.usp || []).some(refutedLine)).map(([n]) => n);
      if (leakCmp.length) bad.push('반박된 「건조 20kg 국내 최대」 문구가 타사비교에 남았다: ' + leakCmp[0]);
      const litePath = new URL('../public/sec-usp.json', import.meta.url);
      if (fs.existsSync(litePath)) {
        const lite = JSON.parse(fs.readFileSync(litePath, 'utf8')).m || {};
        const leakLite = Object.keys(lite).filter((k) => (lite[k].u || []).some(refutedLine));
        if (leakLite.length) bad.push('반박된 「건조 20kg 국내 최대」 문구가 sec-usp.json 에 남았다: ' + leakLite[0]);
      }
      /* 그 가드가 콤보의 **다른** 공식 문구까지 지우지 않았는가 — 넓게 지우면 절이 통째로 빈다 */
      const combo = Object.entries(models).find(([n]) => /WD90H25AHS/.test(n));
      if (combo && !(combo[1].usp || []).some((l) => /ONE 솔루션/.test(l)))
        bad.push('콤보 공식 문구가 통째로 지워졌다 — REFUTED 가 너무 넓다');
    }
    if (bad.length) fail('[20] 공식 셀링포인트: ' + bad.join(' / '));
    else console.log('[20] 공식 셀링포인트 — `on` 에 안 섞임 · 출처 밝힘 · 평점은 참고임을 적음 OK');
  }

  // ══════════════════════════════════════════
  // 결과
  // ══════════════════════════════════════════
  // 21. Compare candidates by fit first, not by who wins.
  for (const [cat,d] of Object.entries(DB)) {
    for (const sam of d.samsung) {
      const {list}=window.rankedModels(cat,sam,'','spec');
      assertTrue(list.length>0 && list.every(r=>!r.incompatible && Number.isFinite(r.distance)), '잘못된 추천 '+sam.name);
      assertTrue(list.every((r,i)=>!i||list[i-1].distance<=r.distance), '추천 순서 오류 '+sam.name);
    }
  }
  window.selectCat('세탁기·콤보');
  val('sel-samsung').value='2'; window.updateCompetitors(true);
  assertEq(DB['세탁기·콤보'].competitors.LG[+val('sel-comp').value].specs.dry,0,'세탁 전용에 콤보 추천');
  window.selectCat('냉장고');
  val('quotes').value='RM90H91B1W\t1000000\nM876GBB231\t2,000,000\nH876GBB031\t1010000';
  window.importQuotes();
  assertEq(val('sel-comp').value,'1','가장 가까운 출고가');
  assertTrue(!val('instant-guide').textContent.includes('1010000'),'금액 노출');
  val('quotes').value='RM90H91B1W\t1000000\nRM90H91B1W\t2000000\nH876GBB031\t1010000';
  window.importQuotes();
  assertTrue(val('quote-preview').textContent.includes('금액 충돌'),'가격 충돌 원본 행 표시');
  assertEq(window.modelAmount(window.eval('DB.냉장고.samsung[0].name'),'msrp'),1000000,'충돌 시 기존 견적 보존');
  val('quotes').value='';
  window.importQuotes();
  window.selectCat('스마트폰');
  window.setMatchMode('msrp');
  assertTrue(val('price-proof').textContent.includes('1,797,400원') && val('price-proof').textContent.includes('1,790,000원'),'국내 출시 가격 자동 비교');
  assertEq(val('price-proof').querySelectorAll('a').length,2,'양사 가격 출처');
  assertTrue(val('price-proof').textContent.includes('삼성이 7,400원 높음'),'가격 차이 방향과 원 단위 금액');
  assertTrue(!val('instant-guide').textContent.includes('7,400원'),'가격 차이는 상담사용 영역에만 표시');
  val('quotes').value='Galaxy S26 Ultra (256GB)\t1300000';
  window.importQuotes();
  assertEq(window.modelAmount('iPhone 17 (256GB)','msrp'),1290000,'수정 후 다른 모델 기본가 유지');
  assertTrue(val('price-proof').textContent.includes('직접 입력가와 출고가')&&!val('price-proof').querySelector('strong'),'한쪽 입력 차액 금지');
  assertTrue(!val('match-hint').textContent.includes('%')&&!val('instant-guide').querySelector('.budget-note'),'한쪽 입력 가격순 및 비용 안내 제외');
  window.chooseMatch('애플',1);
  assertTrue(val('price-proof').textContent.includes('1,290,000원')&&!val('price-proof').querySelector('strong'),'원래 가격 표시와 혼합 차액 차단');
  val('quotes').value='Galaxy S26 Ultra (256GB)\t1300000\niPhone 17 (256GB)\t1270000';
  window.importQuotes();
  assertTrue(val('price-proof').textContent.includes('삼성이 30,000원 높음')&&val('price-proof').textContent.includes('직접 입력가 기준'),'동일 기준 견적 차액');
  assertTrue(val('match-hint').textContent.includes('직접 입력가 차이')&&!val('match-hint').textContent.includes('출고가 차이'),'직접 입력가 구분');
  const gapTab=()=>[...val('choice-guide').querySelectorAll('button')].find(b=>b.textContent==='가격 차이').click();
  gapTab();
  const period=val('choice-guide').querySelector('select');
  period.value='5';period.onchange();
  assertTrue(val('choice-guide').textContent.includes('월평균 차액 약 500원'),'직접 입력가 차액 3만원의 5년 환산');
  console.log('[36] 직접 입력가와 기본 출고가 혼합 비교 방지');
  window.importQuotes();
  window.setMatchMode('msrp');
  assertTrue(val('price-proof').textContent.includes('1,797,400원'),'기본 출고가 복원');
  window.selectCat('냉장고');
  window.setMatchMode('reference');
  assertTrue(val('price-proof').textContent.includes('5,840,000원'),'제조사 참고가');
  window.setMatchMode('msrp');
  assertTrue(!val('price-proof').textContent.includes('5,840,000원'),'참고가와 출고가 분리');
  window.selectCat('로봇청소기');
  window.setMatchMode('msrp');
  window.chooseMatch('드리미',0);
  assertTrue(val('price-proof').textContent.includes('1,590,000원') && !val('price-proof').textContent.includes('1,290,000원'),'X60 Ultra 출시 정상가');
  window.chooseMatch('드리미',1);
  assertTrue(val('price-proof').textContent.includes('1,690,000원'),'X60 Master 출시 정상가');
  window.selectCat('TV');
  val('sel-samsung').value='1';
  window.updateCompetitors(true);
  assertTrue(val('price-proof').textContent.includes('KQ85QNH80AFXKR'),'TV 세부 모델 출처');
  let pairs=0, guarded=0;
  for(const [cat,d] of Object.entries(DB)){
    window.selectCat(cat);
    window.setMatchMode('msrp');
    for(const [j,sam] of d.samsung.entries()){
      val('sel-samsung').value=String(j);
      const rank=window.rankedModels(cat,sam,'','msrp');
      if(rank.priced)assertTrue(rank.list.every((r,i)=>!r.incompatible && !r.differentSize && r.common.length && r.gap!==null && (!i||rank.list[i-1].gap<=r.gap)), '가격순 규격과 정렬 '+sam.name);
      for(const [brand,models] of Object.entries(d.competitors))for(const [i,comp] of models.entries()){
        window.chooseMatch(brand,i);
        pairs++;
        const fit=window.matchDistance(cat,sam,comp);
        const guide=val('instant-guide');
        const speech=guide.querySelector('.speech').textContent;
        assertTrue(speech.trim().length>0 && !/NaN|undefined|null|Infinity/.test(guide.textContent),'상담 문구 오류 '+sam.name+' '+comp.name);
        if(fit.incompatible||fit.packageMismatch||fit.differentSize||!fit.common.length||window.needsModelCheck(sam)){
          assertTrue(val('score-wrap').textContent.includes('판정 보류'),'유보 조합 종합 점수 노출 '+sam.name);
          guarded++;
          assertTrue(!guide.querySelector('.guide-label,.budget-note') && !val('price-proof').querySelector('strong'),'다른 규격에 우위 표시 '+sam.name);
        }
      }
    }
  }
  window.selectCat('정수기');
  val('consult-key').value='voice';
  val('consult-key').dispatchEvent(new window.Event('change'));
  assertTrue(val('instant-guide').querySelector('.speech').textContent.includes('Bixby'),'관심사에 따른 기능 비교');
  console.log('[22] 전체 '+pairs+'개 조합, 비교 유보 '+guarded+'개 확인');
  let rivals=0;
  for(const [cat,d] of Object.entries(DB)){
    window.selectCat(cat);
    val('from-rival').click();
    for(const [brand,models] of Object.entries(d.competitors)){
      window.selectBrand(brand);
      for(const [i,m] of models.entries()){
        rivals++;
        val('sel-comp').value=String(i);
        val('sel-comp').dispatchEvent(new window.Event('change'));
        for(const mode of ['spec','msrp','reference']){
          window.setMatchMode(mode);
          const {list,priced}=window.rankSamsung(cat,m,mode);
          assertTrue(list.every((r,n)=>!r.incompatible&&!r.differentSize&&r.common.length&&(!n||(priced?list[n-1].gap<=r.gap:list[n-1].distance<=r.distance))),'삼성 후보 규격 또는 순서 '+m.name);
          if(list.length){
            assertEq(val('sel-samsung').value,String(list[0].i),'타사 기준 추천 '+m.name);
            assertTrue(!!val('instant-guide').querySelector('.reply-panel'),'질문별 안내 '+m.name);
          }else assertTrue(!val('matches').children.length,'규격 불일치 추천 '+m.name);
          val('matches').children[1]?.click();
          assertEq(val('sel-comp').selectedOptions[0].textContent,m.name,'선택한 경쟁 모델 유지');
        }
      }
    }
    val('from-sam').click();
    assertEq(val('from-sam').getAttribute('aria-pressed'),'true','삼성 기준 복귀');
  }
  console.log('[23] 타사 기준 '+rivals+'개 모델, 3개 정렬 방식 검증');
  window.selectCat('냉장고');
  window.setMatchMode('msrp');
  window.chooseMatch('LG',1);
  const fixedPair=[val('sel-samsung').value,val('sel-comp').value].join('/');
  val('pair-prices').click();
  assertEq([val('sel-samsung').value,val('sel-comp').value].join('/'),fixedPair,'기준 전환 시 선택 유지');
  assertTrue(val('price-proof').textContent.includes('5,840,000원'),'선택 유지 참고가 비교');
  window.selectCat('노트북');
  window.setMatchMode('msrp');
  for(const [index,amount] of [[0,'5,830,000원'],[3,'4,040,000원']]){
    val('sel-samsung').value=String(index);
    window.updateCompetitors(true);
    assertTrue(val('price-proof').textContent.includes(amount)&&val('price-proof').textContent.includes('32GB / 1TB'),'노트북 구성 포함 가격');
  }
  for(const [index,code,mode,amount] of [[2,'NT960QHA-KC71G','msrp','2,576,000원'],[5,'NT750XHD-KC51S','reference','1,850,000원']]){
    val('sel-samsung').value=String(index);
    window.setMatchMode(mode);
    assertTrue(val('sel-samsung').selectedOptions[0].textContent.includes(code)&&val('price-proof').textContent.includes(amount),'북5 국내 구성 오류 '+code);
  }
  for(const m of DB['노트북'].competitors.LG){
    assertTrue(window.rankSamsung('노트북',m,'spec').list.every(r=>!window.needsModelCheck(r.m)),'모델 코드 충돌 역추천 제외');
  }
  window.selectCat('에어컨');
  window.setMatchMode('reference');
  window.chooseMatch('LG',2);
  assertTrue(val('price-proof').textContent.includes('4,000,000원')&&!val('price-proof').querySelector('strong'),'세트·단품 금액 차이 차단');
  assertTrue(val('score-wrap').textContent.includes('판정 보류')&&!val('instant-guide').querySelector('.budget-note'),'세트·단품 우위 유보');
  window.selectCat('정수기');
  val('sel-samsung').value='1';
  window.setMatchMode('reference');
  assertTrue(val('price-proof').textContent.includes('1,190,000원'),'정수기 BF8M 가격');
  console.log('[24] 출처별 가격 전환 및 모델 코드 충돌 확인');
  const quickSearch=q=>{
    val('match-query').value=q;
    val('match-query').dispatchEvent(new window.Event('input'));
  };
  for(const code of ['NP960XGK','NP750XGK']){
    quickSearch(code);
    assertTrue(!val('quick-options').children.length&&val('quick-options').textContent.includes('북4'),'북4 코드 북5 연결 금지');
  }
  quickSearch('로보락 s9');
  assertEq(val('quick-options').children.length,1,'브랜드와 모델명 검색');
  val('quick-options').firstElementChild.click();
  assertTrue(val('sel-comp').selectedOptions[0].textContent.includes('S9')&&val('from-rival').getAttribute('aria-pressed')==='true','타사 모델 바로 선택');
  quickSearch('rm90-h91b1w');
  val('quick-options').firstElementChild.click();
  assertTrue(val('sel-samsung').selectedOptions[0].textContent.includes('RM90H91B1W')&&val('from-sam').getAttribute('aria-pressed')==='true','삼성 모델 바로 선택');
  quickSearch('아이폰 17 프로');
  assertTrue(val('quick-options').children.length>=2,'한글 별칭 검색');
  quickSearch('찾을수없는제품000');
  assertTrue(!val('quick-options').children.length,'미등록 모델 자동 선택 금지');
  console.log('[25] 모델명 바로 비교 검사 완료');
  quickSearch('DW90F79F1UAP');
  val('quick-options').firstElementChild.click();
  window.setMatchMode('reference');
  assertTrue(val('price-proof').textContent.includes('1,890,000원')&&val('price-proof').textContent.includes('사업자용')&&!val('price-proof').querySelector('strong'),'사업자 기준가 차액 제외');
  assertTrue(!val('instant-guide').querySelector('.budget-note'),'사업자 가격으로 추가 비용 설명 금지');
  window.selectCat('스마트폰');
  window.setMatchMode('spec');
  const initialPair=val('sel-samsung').value+'/'+val('sel-comp').value;
  val('keep-pair').click();
  assertEq(val('sel-samsung').value+'/'+val('sel-comp').value,initialPair,'현재 조합 유지');
  assertTrue(val('audit-body').querySelectorAll('tbody tr').length>0&&val('audit-body').textContent.includes('가격 차이'),'추천 근거 표시');
  assertTrue(val('score-wrap').textContent.includes('강점 항목 수'),'수치상 강점 개수 표시');
  console.log('[26] 가격 출처·추천 근거·강점 집계 검사 완료');
  window.selectCat('스마트폰');
  val('goals').children[2].click();
  const rivalBefore=val('sel-comp').value;
  function applyBudget(amount){
    val('limit-input').value=String(amount);
    val('limit-form').requestSubmit();
  }
  applyBudget(160);
  assertTrue(val('matches').childElementCount>0,'예산 이내 후보');
  const firstPrice=Number(val('matches').firstElementChild.textContent.match(/출고가 ([0-9,]+)원/)[1].replaceAll(',',''));
  assertTrue(firstPrice<=1600000,'예산 상한 준수');
  applyBudget(firstPrice/10000);
  assertTrue(val('decision').textContent.includes('예산과 일치'),'상한 금액 포함');
  applyBudget(1);
  assertEq(val('matches').childElementCount,0,'초과 모델 추천 금지');
  assertTrue(val('match-hint').textContent.includes('예산 내 추천 없음'),'예산 초과 안내');
  assertEq(val('sel-comp').value,rivalBefore,'경쟁 제품 유지');
  val('limit-clear').click();
  assertTrue(val('matches').childElementCount>0,'예산 해제');
  console.log('[27] 예산 상한과 초과, 해제 및 경쟁 제품 유지 확인');
  window.selectCat('청소기');
  window.chooseMatch('다이슨',0);
  val('profile').value='gift';
  val('profile').onchange();
  assertTrue(val('goals').querySelector('[aria-pressed=true]').textContent.includes('손목'),'선물 추천');
  val('long-talk').click();
  assertTrue(val('script-body').textContent.includes('추가 비용 판단'),'상세 상담');
  window.setMatchMode('reference',true);
  assertTrue(!val('price-proof').querySelector('strong')&&val('price-proof').textContent.includes('품절'),'과거 가격 비교 제외');
  val('short-talk').click();
  assertTrue(!val('script-body').textContent.includes('추가 비용 판단'),'핵심 상담');
  window.selectCat('냉장고');
  assertEq(val('profile').value,'','품목 전환 시 상담 상황 초기화');
  console.log('[28] 상황별 추천과 상담 전환, 품절 가격 격리 확인');
  quickSearch('85U8Q');
  assertEq(val('quick-options').childElementCount,1,'원본 모델 검색 결과 분리');
  assertEq(val('quick-picks').childElementCount,3,'삼성 후보 세 개');
  val('quick-picks').firstElementChild.click();
  assertEq(val('quick-picks').childElementCount,0,'선택 후 검색 후보 초기화');
  for(const key of ['price','power','plus']){
    const tab=window.document.querySelector('[data-priority="'+key+'"]');
    tab.click();
    assertEq(tab.getAttribute('aria-pressed'),'true','추천 우선순위 '+key);
    assertTrue(val('matches').childElementCount<=3,'최대 세 후보');
  }
  console.log('[29] 검색 후보 분리와 추천 우선순위 확인');
  window.selectCat('TV');
  window.chooseMatch('LG',0);
  window.setReverse(true,false);
  window.setMatchMode('spec',true);
  val('sel-samsung').value='2';
  window.renderResult(true);
  assertTrue(!!val('value-card').querySelector('button'),'주사율 보완 대안');
  const originalTv=val('sel-samsung').value;
  val('value-card').querySelector('button').click();
  assertTrue(val('sel-samsung').value!==originalTv,'삼성 모델 교체');
  assertEq(val('sel-comp').value,'0','대안 선택 후 경쟁 모델 유지');
  applyBudget(1);
  assertTrue(!val('value-card').querySelector('button'),'예산 초과 대안 제외');
  val('limit-clear').click();
  const testValue=window.eval('valueBasis');
  assertTrue(testValue({name:'미등록 A'},{name:'미등록 B'}).valid===false,'미확인 금액으로 비교 금지');
  console.log('[30] 가격 근거 및 삼성 대안 선택과 예산 제한 확인');
  const changes=window.eval('alternativeChanges');
  const sample=changes('청소기',{specs:{weight:2,bat:40,watt:300}},{specs:{weight:2.5,bat:30,watt:400}},'watt');
  assertTrue(sample.some(x=>x.k==='weight'&&x.lower),'교체 시 무게 증가 경고');
  assertTrue(sample.some(x=>x.k==='bat'&&x.lower),'교체 시 사용 시간 감소 경고');
  assertTrue(!sample.some(x=>x.k==='watt'),'보완한 항목 중복 제외');
  assertTrue(changes('청소기',{specs:{bat:40}},{specs:{}},'watt').some(x=>x.missing),'대안의 누락 수치 표시');
  console.log('[31] 대안 교체 시 사양 감소와 자료 누락 검증');
  window.selectCat('TV');
  window.chooseMatch('LG',0);
  window.setReverse(true,false);
  window.setMatchMode('spec',true);
  val('goals').children[1].click();
  applyBudget(449);
  const selectOriginal=()=>{
    val('sel-samsung').value='2';
    window.renderResult(true);
    val('consult-key').value='hz';
    val('consult-key').onchange();
    val('value-card').querySelector('button').click();
  };
  selectOriginal();
  assertTrue(!val('previous-pair').hidden,'이전 삼성 모델 복귀 표시');
  val('restore-samsung').click();
  assertEq(val('sel-samsung').value,'2','삼성 원본 복원');
  assertEq(val('sel-comp').value,'0','경쟁 모델 유지');
  assertEq(val('consult-key').value,'hz','관심사 유지');
  assertEq(val('limit-input').value,'449','예산 유지');
  assertEq(val('goals').children[1].getAttribute('aria-pressed'),'true','구매 목적 유지');
  assertTrue(val('previous-pair').hidden,'복귀 후 버튼 숨김');
  selectOriginal();
  applyBudget(100);
  assertTrue(val('previous-pair').hidden,'예산 변경 시 복귀 해제');
  val('limit-clear').click();
  selectOriginal();
  window.setMatchMode('reference',true);
  assertTrue(val('previous-pair').hidden,'가격 기준 변경 시 복귀 해제');
  console.log('[32] 대안 비교 복귀와 조건 변경 검증');
  window.selectCat('냉장고');
  window.setMatchMode('spec');
  window.chooseMatch('LG',2);
  window.setReverse(true);
  window.document.querySelector('[data-priority="power"]').click();
  assertEq(val('matches').childElementCount,3,'상위 세 개 유지');
  assertTrue(!val('extra-candidates').hidden,'추가 후보 표시');
  val('more-samsung').open=true;
  val('more-samsung').querySelector('button').click();
  assertTrue(!val('outside-top').hidden&&val('outside-top').textContent.includes('4번째'),'추가 선택 위치 표시');
  assertTrue(val('more-samsung').open,'추가 후보 선택 후 펼침 유지');
  assertEq(val('sel-comp').value,'2','경쟁 제품 유지');
  val('matches').firstElementChild.click();
  assertTrue(val('outside-top').hidden,'상위 후보 복귀');
  window.document.querySelector('[data-priority="price"]').click();
  assertTrue(!val('more-samsung').open,'정렬 변경 시 추가 목록 초기화');
  applyBudget(1);
  assertTrue(val('extra-candidates').hidden&&!val('more-samsung').querySelector('button'),'예산 변경 후 이전 후보 제거');
  console.log('[33] 추가 후보 선택과 예산 변경 검증');
  window.selectCat('TV');
  window.chooseMatch('LG',0);
  window.setMatchMode('spec',true);
  val('goals').children[2].click();
  val('sel-samsung').value='2';
  window.renderResult(true);
  val('consult-key').value='hz';
  val('consult-key').onchange();
  assertEq(val('sel-samsung').value,'2','고객 관심사 변경 시 현재 모델 유지');
  assertTrue(val('decision').textContent.includes('주사율'),'고객 관심사로 견적 안내');
  assertTrue(val('interest-note').textContent.includes('효율 등급'),'기존 구매 목적 구분');
  val('long-talk').click();
  assertTrue(val('script-body').textContent.includes('‘주사율’'),'상세 상담의 우선 질문');
  assertTrue(val('value-card').textContent.includes('관심사 대안'),'관심사별 대안 표시');
  val('value-card').querySelector('button').click();
  val('restore-samsung').click();
  assertEq(val('consult-key').value,'hz','모델 복귀 후 상담 관심사 유지');
  assertTrue(!window.findAlternative('TV',{specs:{size:55}},{specs:{size:65}},{k:'size',rank:0},null),'크기만으로 우위 판정 금지');
  console.log('[34] 고객 관심사와 구매 목적 분리 및 대안 검증');
  window.selectCat('스마트폰');
  window.setMatchMode('spec');
  window.chooseMatch('애플',1);
  val('sel-samsung').value='0';
  window.renderResult(true);
  val('consult-key').value='hz';
  val('consult-key').onchange();
  val('long-talk').click();
  assertTrue(val('script-body').textContent.includes('120Hz'),'동일한 관심 항목 수치도 상세 멘트에 포함');
  const sheet=val('pair-sheet');
  sheet.showModal=()=>{};
  val('show-pair').click();
  assertTrue(val('pair-content').querySelector('table').rows[2].classList.contains('pair-interest'),'관심사 첫 행 표시');
  assertEq(val('pair-content').querySelectorAll('.pair-interest').length,1,'강조 행 중복 방지');
  console.log('[35] 관심 항목의 상세 멘트 및 고객용 비교표 검증');
  val('quotes').value='RM90H91B1W\t2000000';
  window.importQuotes();
  window.chooseMatch('애플',1);
  val('sel-samsung').value='0';
  window.renderResult(true);
  const quotePair=()=>val('sel-samsung').value+'/'+val('sel-comp').value;
  const beforeQuote=quotePair();
  val('quote-ours').value='1,300,000원';
  val('quote-rival').value='12,00';
  val('pair-quote').requestSubmit();
  assertTrue(val('pair-quote-status').textContent.includes('정수'),'잘못된 견적 입력 보류');
  val('quote-rival').value='1270000';
  val('pair-quote').requestSubmit();
  assertEq(quotePair(),beforeQuote,'견적 적용 후 조합 유지');
  assertTrue(val('pair-quote-status').textContent.includes('30,000원'),'두 모델 견적 차액');
  val('quotes').value='알 수 없는 품번\t1234';
  window.importQuotes(false);
  assertEq(window.modelAmount('iPhone 17 (256GB)','msrp'),1270000,'잘못된 일괄 입력으로 견적 삭제 방지');
  val('clear-pair-quote').click();
  assertEq(window.modelAmount('iPhone 17 (256GB)','msrp'),1290000,'두 모델만 기본값 복원');
  assertEq(window.modelAmount(window.eval('DB.냉장고.samsung[0].name'),'msrp'),2000000,'다른 품목의 견적 유지');
  console.log('[37] 두 모델 견적 적용, 검증, 부분 삭제 확인');
  val('quotes').value='모델명\t출고가(원)\nRM90H91B1W\t1200000\nRM90H91B1W\t1450000\niPhone 17 (256GB)\t1140000\n잘못된 모델\t300000';
  val('quotes').dispatchEvent(new window.Event('input'));
  assertTrue(val('quote-preview').textContent.includes('2, 3행')&&val('quote-preview').textContent.includes('5행'),'오류 원본 행 표시');
  val('replace-quotes').click();
  assertEq(window.modelAmount('iPhone 17 (256GB)','msrp'),1290000,'오류가 있는 전체 교체 취소');
  val('merge-quotes').click();
  assertEq(window.modelAmount('iPhone 17 (256GB)','msrp'),1140000,'정상 행 반영');
  assertEq(window.modelAmount(window.eval('DB.냉장고.samsung[0].name'),'msrp'),2000000,'충돌 견적 보호');
  assertTrue(val('quotes').value.includes('잘못된 모델'),'수정할 원문 유지');
  val('quotes').value='iPhone 17 (256GB)\t1140000';
  val('quotes').dispatchEvent(new window.Event('input'));
  assertTrue(val('quote-preview').textContent.includes('1개 삭제'),'전체 교체 영향 표시');
  val('replace-quotes').click();
  assertTrue(!window.eval('manualQuotes.has(DB.냉장고.samsung[0].name)'),'명시적인 전체 교체');
  console.log('[38] 일괄 입력 미리보기, 정상 행 병합 및 전체 교체 검증');
  window.selectCat('스마트폰');
  window.chooseMatch('애플',1);
  const editQuote=(id,raw)=>{
    val(id).value=raw;
    val(id).dispatchEvent(new window.Event('input',{bubbles:true}));
  };
  editQuote('quote-ours','1,45');
  editQuote('quote-rival','');
  window.chooseMatch('애플',0);
  assertEq(val('quote-ours').value,'','다른 조합에 임시값 노출 금지');
  window.chooseMatch('애플',1);
  assertEq(val('quote-ours').value,'1,45','입력 중인 금액 그대로 복원');
  assertEq(val('quote-rival').value,'','비운 임시값 복원');
  assertEq(window.modelAmount('iPhone 17 (256GB)','msrp'),1140000,'미적용 금액은 비교에 미반영');
  val('quotes').value='RM90H91B1W\t2200000';
  window.importQuotes(false,true);
  assertEq(val('quote-ours').value,'1,45','다른 품목 병합 후 보존');
  val('quotes').value='iPhone 17 (256GB)\t1100000';
  window.importQuotes(false,true);
  assertEq(val('quote-rival').value,'1,100,000','병합한 모델만 갱신');
  assertEq(val('quote-ours').value,'1,45','상대 금액만 갱신');
  val('discard-pair-draft').click();
  assertEq(val('quote-ours').value,'','임시값 취소');
  assertEq(val('quote-rival').value,'1,100,000','취소 후 적용값 유지');
  editQuote('quote-ours','900000');
  window.importQuotes();
  assertEq(window.eval('pendingPairs.size'),0,'초기화 시 임시 입력 삭제');
  console.log('[39] 모델 조합별 임시 견적 및 병합 충돌 검증');
  window.selectCat('TV');
  val('profile').value='gift';
  val('profile').onchange();
  applyBudget(449);
  editQuote('quotes','RM90H91B1W\t2000000');
  editQuote('quote-ours','1250000');
  assertTrue(val('quote-preview').textContent.includes('임시 입력 1쌍'),'입력 중 임시 견적 수 업데이트');
  val('discard-pair-draft').click();
  assertTrue(!val('quote-preview').textContent.includes('임시 입력'),'취소 시 미리보기 갱신');
  editQuote('quote-ours','1250000');
  val('new-customer').click();
  val('cancel-session').click();
  assertEq(val('quote-ours').value,'1250000','상담 계속 시 임시 견적 유지');
  assertEq(val('limit-input').value,'449','상담 계속 시 예산 유지');
  val('quotes').value='';
  window.importQuotes();
  assertEq(val('profile').value,'gift','견적만 초기화할 때 고객 상황 보존');
  assertEq(val('limit-input').value,'449','견적만 초기화할 때 예산 보존');
  editQuote('quotes','RM90H91B1W\t2000000');
  window.importQuotes(false,true);
  editQuote('quote-ours','1250000');
  editQuote('quotes','RM90H91B1W\t2400000');
  val('long-talk').click();
  val('new-customer').click();
  val('confirm-session').click();
  assertEq(window.eval('manualQuotes.size+pendingPairs.size'),0,'이전 상담 견적 제거');
  assertEq(val('quotes').value+val('profile').value+val('limit-input').value+val('quote-ours').value,'','이전 고객 입력 제거');
  assertEq(val('short-talk').getAttribute('aria-pressed'),'true','상담 길이 초기화');
  assertTrue(!val('decision').textContent.includes('부모님'),'이전 상담 멘트 제거');
  assertEq(window.eval('currentCat'),'TV','품목 유지');
  console.log('[40] 견적 초기화 및 새 고객 전환 범위 검증');
  window.selectCat('TV');
  window.chooseMatch('LG',0);
  val('goals').children[1].click();
  val('limit-source').value='manual';
  applyBudget(449);
  assertTrue(!val('budget-quote').hidden&&val('limit-status').textContent.includes('입력가 미확인'),'미입력과 예산 초과 구분');
  val('quotes').value='KQ85QNH80\t4400000';
  val('replace-quotes').click();
  assertEq(val('limit-source').value,'manual','전체 교체 후 예산 기준 유지');
  assertEq(val('limit-input').value,'449','전체 교체 후 예산 유지');
  assertEq(val('goals').children[1].getAttribute('aria-pressed'),'true','전체 교체 후 구매 목적 유지');
  assertEq(val('sel-comp').value,'0','경쟁 제품 유지');
  assertEq(val('matches').childElementCount,1,'입력가 기준 적합 후보');
  val('quotes').value='KQ85QNH80\t4500000';
  val('replace-quotes').click();
  assertTrue(val('match-hint').textContent.includes('초과')&&val('match-hint').textContent.includes('판단 보류'),'확인된 초과와 미확인 동시 구분');
  window.importQuotes();
  assertTrue(val('decision').textContent.includes('견적부터')&&!val('match-hint').textContent.includes('초과'),'가격 공백 시 견적 확인 유도');
  val('budget-quote').click();
  assertTrue(val('quote-panel').open,'예산에서 견적 입력으로 이동');
  console.log('[41] 입력가 미확인과 예산 초과 구분 및 전체 교체 검증');
  val('limit-source').value='msrp';
  applyBudget(449);
  const beforeEdit=val('matches').textContent;
  editQuote('limit-input','250');
  editQuote('limit-source','manual');
  assertTrue(!val('limit-pending').hidden&&!val('limit-talk-note').hidden,'미적용 예산 경고');
  assertTrue(val('limit-talk-note').textContent.includes('4,490,000원'),'상담 기준 안내');
  assertEq(val('matches').textContent,beforeEdit,'편집만으로 후보 변경 금지');
  val('limit-revert').click();
  assertEq(val('limit-input').value,'449','예산 복원');
  assertEq(val('limit-source').value,'msrp','가격 기준 복원');
  assertTrue(val('limit-pending').hidden&&val('limit-talk-note').hidden,'변경 취소 후 안내 해제');
  editQuote('limit-input','');
  assertTrue(!val('limit-pending').hidden,'금액을 비워도 해제와 구분');
  val('limit-clear').click();
  assertTrue(val('limit-pending').hidden&&window.eval('limit===null'),'예산 해제');
  editQuote('limit-input','0.0001');
  val('limit-form').requestSubmit();
  assertTrue(val('limit-talk-note').hidden&&window.eval('limit.amount===1'),'1원 단위 적용');
  console.log('[42] 예산 편집 중 기존 추천 유지와 취소, 해제 검증');
  for(const cat of ['세탁기·콤보','에어컨']){
    window.selectCat(cat);
    window.setMatchMode('spec');
    const outputs=[val('scripts').textContent,val('sell-points').textContent,val('counter-wrap').textContent,
      window.eval('lastResultText'),window.eval('JSON.stringify(lastComparison.d.scripts)')];
    assertTrue(outputs.every(t=>!/실제 가격 차이가 크지|가격 차이가 있지만|세균 발생 차단|세균 번식을 막아|냉방병·두통/.test(t)),cat+' 품목 고정 주장 제외');
  }
  window.selectCat('스마트폰');
  window.setMatchMode('msrp');
  window.chooseMatch('애플',1);
  val('consult-key').value='hz';
  val('consult-key').onchange();
  assertTrue(val('scripts').textContent.includes('주사율 비교')&&window.eval('lastResultText').includes('주사율 비교'),'관심사 변경 시 복사문 동기화');
  val('quotes').value='Galaxy S26 Ultra (256GB)\t1300000';
  window.importQuotes();
  window.chooseMatch('애플',1);
  assertTrue(val('scripts').textContent.includes('가격 차이를 판단하기 어렵습니다'),'혼합 가격 상세 비교 보류');
  assertTrue(window.eval('lastResultText').includes('가격 차이를 판단하기 어렵습니다'),'혼합 가격 복사 보류');
  console.log('[43] 상세 카드와 복사문, 퀴즈의 모델별 비교 근거 확인');
  window.selectCat('공기청정기');
  window.setMatchMode('spec');
  window.goQuiz();
  const pmOutputs=[val('quiz-prompt-output').textContent,window.eval('lastResultText'),val('result-db').textContent];
  assertTrue(pmOutputs.every(t=>/PM\d/.test(t)&&!/\dPM\b/.test(t)),'PM 단위 위치 통일');
  window.closeQuizModal();
  const samples={specItems:[{key:'dry',label:'건조',unit:'kg'},{key:'ram',label:'메모리',unit:'GB'},{key:'price',label:'가격',unit:'원'},{key:'misc',label:'미확인 항목'}]};
  const left={price:12345678,specs:{dry:0,ram:12,misc:null}},right={price:23456789,specs:{dry:20,ram:'미공개',misc:1}};
  const guideLines=window.comparisonSpecLines(samples,left,right,'타사');
  const quizLines=window.comparisonSpecLines(samples,left,right,'타사',true);
  assertTrue(guideLines.includes('건조 기능 없음')&&guideLines.includes('미공개')&&!guideLines.includes('미공개GB'),'기능 부재와 미공개 구별');
  assertTrue(!/null|12345678|23456789/.test(guideLines+quizLines)&&!quizLines.includes('메모리')&&!quizLines.includes('미확인 항목'),'퀴즈 미확인 항목 및 금액 제외');
  console.log('[44] 비교표와 복사문 및 퀴즈의 단위와 미확인 값 검증');
  for(const cat of ['냉장고','에어컨','김치냉장고']){
    window.selectCat(cat);
    const models=window.eval('DB[currentCat].samsung');
    for(const [idx,m] of models.entries()){
      val('sel-samsung').value=String(idx);
      window.renderResult(true);
      window.goQuiz();
      for(const output of [val('spec-table').textContent,window.eval('lastResultText'),val('quiz-prompt-output').textContent]){
        assertTrue(!/\d\s*dB(?![a-z0-9])/i.test(output),'소음 근거 미대조 수치 비교 제외 '+m.name);
      }
      window.closeQuizModal();
      if(/AR60F(07D12|09D11|11D11)WT$/.test(m.name)){
        const link=val('noise-check').querySelector('a');
        assertTrue(link&&link.href.includes(m.name.split(' ').pop()),'무풍모드 출처 모델 일치');
      }
    }
  }
  window.selectCat('스마트폰');
  assertTrue(val('noise-check').hidden&&!val('noise-check').textContent,'품목 변경 후 소음 출처 제거');
  console.log('[45] 소음 수치 비교 보류 및 모델별 출처 확인');
  for(const [category,brand,si,ci] of [['스마트폰','애플',4,1],['TV','LG',0,2],['냉장고','LG',0,2]]){
    window.selectCat(category);
    window.chooseMatch(brand,ci);
    val('sel-samsung').value=String(si);
    window.renderResult(true);
    const table=val('spec-table');
    const cmp=window.eval('lastComparison');
    assertEq(table.querySelectorAll('.spec-row-win').length,cmp.scoreS,'삼성 강조와 강점 집계 일치');
    assertEq(table.querySelectorAll('.spec-row-lose').length,cmp.scoreC,'타사 강조와 강점 집계 일치');
    if(window.eval('deferComparison(lastComparison.sam,matchDistance(currentCat,lastComparison.sam,lastComparison.comp))')){
      assertEq(table.querySelectorAll('.badge-grade').length,0,'판정 보류 시 등급 제외');
    }
  }
  console.log('[46] 상세 비교표 강조와 강점 집계 일치 검증');
  {
    window.selectCat('스마트폰');
    window.chooseMatch('애플',1);
    val('sel-samsung').value='4';
    window.renderResult(true);
    const fields=val('net-grid').querySelectorAll('input');
    const set=(el,x)=>{el.value=x;el.dispatchEvent(new window.Event('input',{bubbles:true}))};
    set(fields[0],'3,000,000');
    val('brief-open').click();
    assertTrue(val('pair-content').textContent.includes('견적 확인 중'),'불완전한 견적에서 기본가로 대체 금지');
    set(fields[1],'2500000');
    set(fields[4],'600000');
    set(val('net-budget'),'2500000');
    const result=val('net-budget-result');
    assertTrue(result.textContent.includes('500,000원 초과')&&result.textContent.includes('100,000원 여유'),'결제 시점과 조건부 부담액 구분');
    val('brief-open').click();
    assertTrue(!val('pair-content').textContent.includes('100,000원 여유'),'고객 요약에서 예산 제외');
    set(fields[2],'3100000');
    assertEq(result.textContent,'','잘못된 할인액 입력 시 이전 계산 삭제');
    val('net-clear').click();
    assertEq(val('net-budget').value,'','계산 초기화 시 예산 삭제');
    console.log('[47] 예산 비교 및 고객용 견적 보호');
  }
  {
    window.selectCat('스마트폰');
    window.chooseMatch('애플',1);
    val('sel-samsung').value='4';
    window.renderResult(true);
    val('guided-start').click();
    const stage=window.document.querySelector('.guided-step');
    assertTrue(!!stage,'상담 시작 시 단계 표시');
    val('role-input').value='지연 로딩 중 연습 답변';
    const previous=window.__USPO;
    const name=window.eval('selectedSam().name');
    window.__USPO={ [name]: {usp:['지연 도착 테스트 문구']} };
    window.refreshProductIntro();
    assertTrue(val('sales-path').textContent.includes('지연 도착 테스트 문구'),'뒤늦게 받은 공식 설명 표시');
    assertTrue(stage===window.document.querySelector('.guided-step'),'제품 소개 갱신 시 상담 단계 유지');
    assertEq(val('role-input').value,'지연 로딩 중 연습 답변','연습 답변 보존');
    window.__USPO=previous;
    window.refreshProductIntro();
    assertTrue(!val('sales-path').textContent.includes('지연 도착 테스트 문구'),'이전 설명 삭제');
    assertTrue(window.eval('Object.keys(DB).every(cat=>!!purchaseChecks[cat])'),'전 품목 구매 확인표');
    assertTrue(window.eval('Object.entries(DB).every(([cat,d])=>Object.values(d.competitors).flat().every(m=>preciseModels(cat,m,null).every(r=>!r.incompatible&&!r.packageMismatch&&!r.differentSize&&r.common.length>=2)))'),'정밀 추천 후보 규격 및 공통 항목');
    console.log('[48] 상담 상태 보존, 구매 확인표 및 정밀 추천 검증');
  }
  {
    const result=window.eval(`Object.entries(DB).flatMap(([cat,data])=>
      [...data.samsung,...Object.values(data.competitors).flat()].filter(m=>!m.custom).map(m=>({
        name:m.name, cat, audit:inspectRecord(cat,m), record:manufacturerRecords[m.name]
      })))`);
    assertEq(new Set(result.map(r=>r.cat+'|'+r.name)).size,result.length,'품목별 동일 모델 중복 방지');
    assertTrue(result.filter(r=>r.record).every(r=>r.record[0].startsWith('https://')&&r.name.includes(r.record[1])),'제조사 모델 일치와 출처');
    assertTrue(window.eval("!Object.keys(referencePrices).some(name=>name.endsWith(' WD524VC'))"),'WD524VCT 금액 혼입 방지');
    assertTrue(window.eval("previousPhones.every(m=>!DB['스마트폰'].competitors['애플'].some(x=>x.name===m.name))"),'교체 전용 제품을 현행 가격 목록에서 분리');
    assertTrue(window.eval("DB['스마트폰'].competitors['애플'].filter(m=>m.specs.storage===512).length>=2"),'512GB 현행 비교');
    assertTrue(window.eval("Object.keys(reviewedListings).every(name=>!launchPrices[name]||launchPrices[name][1].indexOf('galleria.co.kr')<0)"),'판매처 표기를 출고가로 자동 사용 금지');
    console.log('[49] 제품별 자료 출처와 가격 분리 검증');
  }
  {
    const form=window.document.getElementById('fit-form');
    const out=window.document.getElementById('fit-result');
    const set=(name,value)=>{
      form.elements.namedItem(name).value=value;
      form.dispatchEvent(new window.Event('input'));
    };
    const run=()=>form.dispatchEvent(new window.Event('submit',{cancelable:true}));
    set('limit','1');
    run();
    assertEq(out.querySelectorAll('table').length,0,'예산 미달 후보 제외');
    set('limit','');
    set('space','1');
    run();
    assertEq(out.querySelectorAll('table').length,0,'공간 부족 후보 제외');
    set('space','');
    set('bundle','입주');
    set('total','1');
    set('reply','타사 선호');
    for(const kind of ['냉장고','세탁기·콤보','식기세척기']){
      set('kind',kind);
      assertEq(out.textContent,'','조건 변경 후 이전 요약 제거');
      run();
      const choices=out.querySelectorAll('table button');
      assertTrue(choices.length>0&&choices.length<=3,kind+' 참고가 후보 수');
      if(!choices.length)continue;
      const selected=choices[choices.length-1];
      selected.click();
      const summary=out.querySelector('textarea').value;
      assertTrue(summary.includes(selected.textContent)&&!/예산|[0-9,]+원/.test(summary),kind+' 선택 제품과 금액 분리');
      assertTrue(!summary.includes('타사 선호')&&!summary.includes('출고가'),kind+' 상담 메모 및 가격 기준 분리');
    }
    form.reset();
    assertEq(out.textContent,'','새 상담 초기화');
    const kinds=Array.from(form.elements.namedItem('kind').options,o=>o.value);
    assertEq(kinds.length,12,'상담 품목');
    for(const kind of kinds){
      set('kind',kind);
      run();
      const choices=out.querySelectorAll('table button');
      assertTrue(choices.length>0&&choices.length<=3,kind+' 가격 근거 포함 추천');
      for(const choice of choices){
        choice.click();
        assertTrue(!/undefined|NaN|Infinity/.test(out.textContent+out.querySelector('textarea').value),kind+' 누락 수치 표시 방지');
      }
    }
    set('kind','냉장고');
    set('rival','M876GBB231');
    run();
    assertTrue(out.textContent.includes('M876GBB231')&&!!out.querySelector('textarea'),'경쟁 모델 고정');
    set('rival','없는모델1234567');
    run();
    assertEq(out.querySelectorAll('table').length,0,'잘못된 모델로 추천하지 않음');
    form.reset();
    assertTrue(window.eval("DB['스마트폰'].samsung.some(m=>m.name==='Galaxy S26 (256GB)'&&m.specs.bat===4300&&m.specs.size===6.3)"),'S26 기본형 공식 사양');
    console.log('[50] 고객 맞춤 추천 및 요약 검증');
    const rule=(id,v)=>{
      const field=window.document.getElementById(id);
      field.value=v; field.dispatchEvent(new window.Event('change',{bubbles:true}));
    };
    const models=()=>Array.from(out.querySelectorAll('table button'),b=>b.textContent);
    set('limit','300');set('minimum','900');set('space','950');set('roomHeight','1900');set('roomDepth','950');
    set('routine','extra');
    rule('fit-must','푸드쇼케이스 홈바');
    run();
    assertTrue(models().length===1&&models()[0].includes('RM70F90M1GD'),'예산, 설치 규격, 사양과 기능 동시 적용');
    assertTrue(out.querySelector('.fit-why').textContent.includes('냉동실 용량')&&out.textContent.includes('38mm'),'추천 사유와 설치 폭 여유');
    set('roomHeight','1830');run();
    assertEq(models().length,0,'공간과 본체 높이 동일 시 제외');
    set('roomHeight','1900');rule('fit-avoid','푸드쇼케이스 홈바');run();
    assertTrue(!models().length&&out.textContent.includes('제외 푸드쇼케이스'),'제외 기능과 탈락 단계');
    form.reset();set('routine','save');run();
    assertTrue(out.textContent.includes('상위 모델 제안을 보류')&&models().length>1,'절약형 상담 과잉 제안 방지');
    form.reset();set('rival','M876GBB231');run();
    assertTrue(out.textContent.includes('경쟁사 구매 가치 비교')&&out.textContent.includes('공통 사양'),'경쟁 제품 근거 확인');
    form.reset();
    for(const k of kinds){
      const field=form.elements.namedItem('kind');
      field.value=k;field.dispatchEvent(new window.Event('change',{bubbles:true}));
      for(const opt of form.elements.namedItem('routine').options){
        set('routine',opt.value);run();
        assertTrue(!!out.querySelector('.fit-why')&&!/NaN|undefined|Infinity/.test(out.textContent),k+' 사용 방식 '+opt.textContent);
      }
    }
    form.reset();
    form.elements.namedItem('kind').dispatchEvent(new window.Event('change',{bubbles:true}));
    console.log('[57] 생활 패턴, 기능, 예산, 공간, 추천 근거와 경쟁사 비교');

    const ask=window.document.getElementById('fit-ask');
    const apply=()=>window.document.getElementById('fit-apply').click();
    ask.value='4인 가족 냉장고 300만원 이하 폭 95cm';
    apply();
    assertEq(form.elements.namedItem('space').value,'950','설치 폭 cm 환산');
    assertEq(form.elements.namedItem('limit').value,'300','단품 예산');
    assertEq(form.elements.namedItem('family').value,'3인 이상','가구 구성');
    run();
    assertTrue(out.textContent.includes('공식 대조')&&out.textContent.includes('사진 비교 제안서'),'대조 정보와 사진 제안서');
    out.querySelector('.fit-brief button').click();
    assertTrue(!out.querySelector('table')&&!!out.querySelector('.fit-brief p'),'30초 상담 전환');
    assertTrue(!out.textContent.includes('\\n')&&out.textContent.includes('\n'),'상담 문장 줄바꿈');
    out.querySelector('.fit-brief button').click();
    assertTrue(!!out.querySelector('table')&&out.querySelectorAll('.fit-coach').length===5,'상담 전체 보기');
    ask.value='이사 김치냉장고 5,000,000원';
    apply();
    assertEq(form.elements.namedItem('kind').value,'김치냉장고','중첩 품목 구분');
    assertEq(form.elements.namedItem('total').value,'500','묶음 예산 환산');
    ask.value='로봇청소기 70만원부터 100만원';
    apply();
    assertTrue(!out.textContent&&window.document.getElementById('fit-parsed').textContent.includes('상한'),'가격 범위 임의 적용 방지');
    form.reset();
    console.log('[51] 상담 조건 해석과 30초 모드 및 비교 제안서 검증');
    const byId=id=>window.document.getElementById(id);
    byId('desk-presets').querySelector('button').click();
    assertEq(form.elements.namedItem('bundle').value,'신혼','시작 유형');
    run();
    assertTrue(out.textContent.includes('가전 패키지 견적서')&&out.textContent.includes('종 제안서'),'제안서 종류');
    form.reset();
    const rival=form.elements.namedItem('rival');
    rival.value='M876GBB232';
    rival.dispatchEvent(new window.Event('input',{bubbles:true}));
    assertTrue(byId('desk-options').textContent.includes('M876GBB231'),'타사 오타 후보');
    assertEq(rival.value,'M876GBB232','사용자 선택 전 입력 보존');
    byId('desk-options').querySelector('button').click();
    run();
    assertTrue(out.textContent.includes('M876GBB231'),'선택한 경쟁사 모델 유지');
    byId('practice-actions').querySelector('button').click();
    assertTrue(byId('desk-practice').textContent.includes('다시 생각해 보기'),'연습 피드백');
    form.reset();
    console.log('[52] 상담 시작 유형, 오타 후보 및 상담 연습 검증');
  }
  {
    const win = new JSDOM(testHtml, { runScripts: 'dangerously', url: 'https://example.com/?checkout=1',
      beforeParse(w) { w.scrollTo = () => {}; w.confirm = () => true; w.Element.prototype.scrollIntoView = () => {}; }
    }).window;
    const root = win.document.getElementById('deal');
    const set = (name, value, index = 0) => {
      const f = root.querySelectorAll('[data-deal="' + name + '"]')[index];
      f.value = value;
      f.dispatchEvent(new win.Event(f.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
    };
    const quote = () => root.querySelector('#deal-export .calc755')?.textContent || '';
    assertTrue(!root.hidden, '실구매가 전용 화면');
    set('sale', '2,000,000'); set('discount', 100000); set('used', 50000);
    set('fee', 30000); set('card', 80000); set('earned', 40000);
    assertTrue(quote().includes('예상 결제액 1,880,000원') && quote().includes('부담액 1,800,000원') && quote().includes('40,000P'), '결제액과 카드, 적립 분리');
    for (const bad of ['-1', '1,23', '3000000']) {
      set('discount', bad);
      assertEq(quote(), '', '잘못된 할인 견적 방지');
    }
    set('discount', 100000);
    root.querySelector('#deal-add').click();
    assertEq(quote(), '', '추가 제품 가격 누락');
    set('sale', 1000000, 1); set('bundle', 100000);
    assertTrue(quote().includes('예상 결제액 2,780,000원') && quote().includes('부담액 2,700,000원'), '패키지 할인 한 번 적용');
    set('rival', root.querySelector('[data-deal="rival"]').options[1].value);
    assertTrue(!!quote(), '경쟁사 가격 보류');
    set('other-sale', 3000000);
    assertTrue(root.textContent.includes('220,000원') && !quote().includes('경쟁사'), '경쟁사 차액은 상담에만 표시');
    set('trade', 200000); set('trade-state', 'included');
    assertTrue(quote().includes('2,700,000원') && !quote().includes('2,500,000원'), '할인에 포함된 보상 중복 방지');
    set('trade-state', 'later');
    assertTrue(quote().includes('2,780,000원') && quote().includes('2,500,000원'), '별도 보상은 결제 후 반영');
    set('trade', 210000);
    assertEq(root.querySelector('[data-deal="trade-state"]').value, '', '보상액 수정 시 재확인');
    set('trade', '');
    set('rival-mode', 'lines'); set('rival-item-0', 1900000);
    assertTrue(!root.querySelector('.compare585'), '부분 견적 비교 방지');
    set('rival-item-1', 1100000);
    assertTrue(!!root.querySelector('.compare585') && root.querySelector('[data-deal="other-sale"]').readOnly, '제품별 합계 자동 계산');
    set('rival-mode', ''); set('other-sale', 3000000);
    set('budget', 50000000);
    assertTrue(root.textContent.includes('예산 맞춤 삼성 패키지') && root.textContent.includes('추천 구성으로 새 견적'), '예산 내 묶음 대안');
    set('budget', 1);
    assertTrue(root.textContent.includes('최저 조합 기준') && !root.textContent.includes('추천 구성으로 새 견적'), '예산 초과 보호');
    set('budget', '');
    set('other-used', 50000); set('other-check', 'yes');
    assertTrue(root.textContent.includes('반납 조건이 바뀌면'), '실제 견적 차액 설명');
    set('other-sale', 2000000); set('other-check', 'yes');
    assertTrue(root.textContent.includes('실제 할부금은 아닙니다'), '장기 비용 예시 구분');
    set('other-used', ''); set('other-sale', 3000000); set('other-check', '');
    set('plan-monthly', 250000); set('plan-months', 12);
    assertTrue(quote().includes('3,000,000원'), '할부 총액');
    const coach = root.querySelector('#deal-coach');
    const message = () => coach.querySelector('textarea')?.value || '';
    set('budget', 2600000);
    assertTrue(coach.textContent.includes('180,000원') && message().includes('대체 모델'), '예산 초과 응대');
    set('budget', 5000000);
    set('priority', 'spec'); set('occasion', '혼수'); set('concern', 'family');
    assertTrue(coach.textContent.includes('성능 중심') && coach.textContent.includes('혼수 패키지 후보'), '고객 성향과 패키지');
    assertTrue(message().includes('가족과') && !message().includes('경쟁사') && !message().includes('5,000,000'), '내부 정보 제외');
    set('concern', 'web'); set('web-sale', 2800000); set('web-used', 50000);
    set('web-check', 'yes');
    assertTrue(coach.textContent.includes('유리한 쪽이 달라집니다'), '카드 적용 전후 역전');
    set('web-sale', 3000000);
    assertTrue(coach.textContent.includes('단순 입력액'), '변경 시 비교 확인 초기화');
    set('web-sale', '-1');
    assertTrue(coach.textContent.includes('온라인 비교 보류') && !!quote(), '온라인 오류와 삼성 견적 분리');
    set('other-used', 50000); set('other-check', 'yes');
    assertTrue(coach.textContent.includes('250,000원 낮습니다'), '경쟁사 실부담액 차이');
    win.HTMLDialogElement.prototype.showModal = function(){ this.open = true; };
    root.querySelector('#deal-export button').click();
    const offer = win.document.querySelector('#showcase');
    assertEq(offer.querySelectorAll('.show-model').length,2,'패키지 구성 표시');
    assertTrue(!/[0-9,]+원/.test(offer.textContent) && offer.textContent.includes('설치'), '고객용 금액 제외와 설치 안내 구분');
    assertTrue(!/경쟁사|온라인 비교|5,000,000|반론|프리미엄 경험|상담 전략/.test(offer.textContent), '내부 정보 제외');
    offer.remove();
    set('card', 99999999);
    assertEq(message(), '', '무효 견적 전달 방지');
    root.querySelector('#deal-reset').click();
    assertTrue(!message() && !coach.querySelector('[data-deal="web-sale"]').value && !coach.querySelector('[data-deal="occasion"]').value, '새 상담 초기화');
    console.log('[54] 성향별 상담, 견적 비교, 패키지, 고객 전달문 검증');
    assertTrue(root.querySelector('#deal-dock button:last-child').disabled, '새 견적에서 견적서 이동 잠금');
    set('sale', 1500000);
    assertTrue(!root.querySelector('#deal-dock button:last-child').disabled, '유효 금액 입력 후 견적 이동');
    const action605 = label => [...root.querySelectorAll('button')].find(b=>b.textContent===label).click();
    const analyze605 = text => {
      root.querySelector('[aria-label="견적 내용 직접 입력"]').value=text;
      action605('입력 내용 분석');
    };
    analyze605('S834MEE111\n판매가 2,400,000\n설치비 30,000\n즉시할인 80,000\n최종 합계 2,350,000');
    assertTrue(root.textContent.includes('이 모델과 비교'), '등록 경쟁사 코드 추천');
    for(const [value,target] of [[2400000,'0'],[30000,'3'],[80000,'1'],[2350000,'']]){
      set('scan-value',value);
      assertEq(root.querySelector('[data-deal="scan-target"]').value,target,'금액 후보 분류 '+value);
    }
    assertTrue(quote().includes('1,500,000원'),'견적 분석만으로 금액 변경 금지');
    analyze605('S834MEE111X\n판매가 2000000\n설치비 2000000');
    assertTrue(!root.textContent.includes('이 모델과 비교'),'유사 코드 자동 연결 방지');
    assertEq(root.querySelector('[data-deal="scan-target"]').value,'','같은 금액 중복 분류 방지');
    for(const key of ['small','family','pet','cook']){
      set('environment',key);
      assertTrue(root.textContent.includes('이 조합으로 새 견적'),'생활환경 '+key);
    }
    action605('임시 저장');set('draft-slot','2');set('sale',1300000);action605('임시 저장');
    set('draft-slot','1');action605('견적 불러오기');
    assertTrue(quote().includes('1,500,000원'),'저장 위치별 복원');
    action605('임시 견적 삭제');set('draft-slot','2');action605('견적 불러오기');
    assertTrue(quote().includes('1,300,000원'),'다른 저장 위치 유지');
    analyze605('S834MEE111 2,200,000\nT873MEE111 즉시할인 100,000');
    const scan615 = n => root.querySelector('[data-deal="price-'+n+'"]');
    assertEq(scan615(0).value,'2,200,000','품목 순서와 금액 유지');
    assertEq(scan615(1).value,'','할인액 자동 반영 차단');
    action605('확인한 품목을 패키지로 비교');
    assertTrue(quote().includes('1,300,000원'),'부분 견적 교체 차단');
    scan615(1).value='1800000';action605('확인한 품목을 패키지로 비교');
    assertEq(root.querySelector('[data-deal="other-sale"]').value,'4,000,000','여러 품목 일괄 합산');
    assertTrue(!quote().includes('S834MEE111'),'경쟁사 제품 고객용 문구 제외');
    action605('입주 상담');
    assertTrue(root.textContent.includes('승강기 사용'),'입주 필수 확인');
    set('sale', 9000000);set('sale', 9000000,1);set('budget',15000000);
    action605('예산 대안 적용');
    assertTrue(quote().includes('9,000,000원') && !quote().includes('18,000,000원'),'유지 품목 실판매가 보존');
    analyze605('모델명 | 수량 | 판매가 | 할인액 | 결제액\nS834MEE111 | 1 | 2,100,000 | 30,000 | 2,070,000\nT873MEE111 | 2 | 1,900,000 | 0 | 3,800,000');
    assertEq(scan615(0).value,'2,100,000','판매가 열 식별');
    assertEq(scan615(1).value,'','복수 수량 자동 반영 방지');
    analyze605('S834MEE111\n판매가 2,200,000\nT873MEE111\n판매가 1,800,000');
    assertEq(scan615(1).value,'1,800,000','다음 줄 판매가');
    action605('확인한 품목을 패키지로 비교');
    assertTrue(coach.textContent.includes('패키지 품목별 강점과 주의점'),'다품목 사양 안내');
    set('channel','sms');
    assertTrue(message().includes('제품 안내')&&!/[0-9,]+원/.test(message())&&!message().includes('S834MEE111'),'문자 참고가 표시와 내부 문구 제외');
    set('channel','chat');
    assertTrue(message().includes('안녕하세요')&&!message().includes('경쟁사'),'카카오톡 초안');
    set('budget',20000000);
    const amounts625=Array.from(root.querySelectorAll('.cards620 strong'),el=>Number(el.textContent.replace(/\D/g,'')));
    assertTrue(amounts625.length>=2&&amounts625.every((n,i)=>!i||n>amounts625[i-1]),'다른 가격대의 구성만 제안');
    set('budget',1);
    assertTrue(root.querySelector('.cards620').textContent.includes('초과'),'예산 초과 명시');
    const own635=root.querySelector('[aria-label="삼성 인식 원문"]'),rival635=root.querySelector('[aria-label="경쟁사 인식 원문"]');
    own635.value='RM90H91B1W\n\n판매가 3000,000\n즉시할인 100,000\n카드할인 200,000\n최종결제액 2,900,000';
    rival635.value='S834MEE111 2,800,000\n설치비 30,000';
    action605('사진 견적 분석');
    const dual=root.querySelector('#photo-compare635');
    rival635.value=rival635.value.replace('S834MEE111','S834MEE11I');
    action605('사진 견적 분석');
    assertTrue(dual.textContent.includes('인식 오류 가능성'),'OCR 코드 오인식 보류');
    action605('S834MEE111로 수정');
    const originalOwn=own635.value;
    own635.value+='\nXYZ123456 1000000';action605('사진 견적 분석');
    assertTrue(dual.textContent.includes('미확인 코드')&&!dual.querySelector('.sheet644'),'미등록 모델 합산 금지');
    own635.value=originalOwn+'\n--- 다음 쪽 ---\nRM90H91B1W 3000000';action605('사진 견적 분석');
    assertTrue(dual.textContent.includes('같은 코드')&&!dual.querySelector('.sheet644'),'중복 페이지 합산 금지');
    own635.value='삼성스토어\nRM90H91B1W\n제품 판매가 3000000\n즉시할인 100000\n카드할인 200000\n월실적 300000\n캐시백 50000\n사은품가액 5000\n보상판매 10000';
    action605('사진 견적 분석');
    action605('3안 다시 계산');
    assertTrue(dual.querySelector('.grid661').textContent.includes('가성비형')&&dual.textContent.includes('묶음 가격 분석'),'경쟁 견적 패키지');
    set('cap661',7000000);action605('3안 다시 계산');
    assertEq(dual.querySelectorAll('.grid661 article').length,3,'서로 다른 세 가지 제안');
    assertEq(dual.querySelectorAll('.invite669 input').length,4,'공개 후보 선택');
    assertTrue(root.textContent.includes('현재 견적으로 함께 보기'),'매장 상담 진입');
    set('swap661-0-0','1');
    assertTrue(dual.querySelector('.grid661').textContent.includes('교체 전'),'교체 내역 표시');
    set('cap661',100);action605('3안 다시 계산');
    assertTrue(dual.querySelector('.grid661').textContent.includes('초과'),'예산 부족 경고');
    assertTrue(!!dual.querySelector('.track682'),'비교 사양 비율 표시');
    const sheet=dual.querySelector('.sheet644').textContent;
    const target655=()=>dual.querySelector('.target650').textContent;
    assertTrue(target655().includes('추가 조정 필요액70,000원'),'오늘 결제 목표');
    set('margin650',30000);
    assertTrue(target655().includes('추가 조정 필요액100,000원'),'목표 차액 조정');
    set('basis650','net');
    assertTrue(target655().includes('여유액100,000원'),'카드 기준 목표 달성');
    set('margin650',3000000);
    assertTrue(target655().includes('초과합니다'),'음수 목표 차단');
    set('limit649',100);action605('예산 구성 계산');
    assertTrue(dual.textContent.includes('유사 규격 최저 합계'),'한도 초과 설명');
    assertTrue(!sheet.includes('반론')&&!sheet.includes('목표 상한')&&dual.querySelector('.chart647').textContent.includes('동등'),'고객용 분리와 시각 비교');
    assertTrue(sheet.includes('제품 비교표')&&!/[0-9,]+원/.test(sheet)&&!sheet.includes('삼성스토어'),'비교표 조건 분리와 원문 제외');
    assertTrue(dual.textContent.includes('규격 우선')&&dual.textContent.includes('유리한 쪽이 바뀝니다'),'구성 추천 및 역전 설명');
    own635.value+='\n카드할인 200000';action605('사진 견적 분석');
    assertTrue(dual.textContent.includes('중복 항목')&&!dual.querySelector('.sheet644'),'중복 할인 보류');
    own635.value=originalOwn;action605('사진 견적 분석');
    assertTrue(dual.textContent.includes('70,000원 높음')&&dual.textContent.includes('130,000원 낮음'),'양사 결제액과 카드 할인 역전');
    set('dual-expected-true',2500000);
    assertTrue(dual.textContent.includes('원본 결제액과')&&!dual.textContent.includes('상담 이어가기'),'원본 불일치 보류');
    set('dual-expected-true',2900000);action605('양사 견적으로 상담 이어가기');
    assertTrue(quote().includes('2,700,000원')&&!own635.value&&!rival635.value,'양사 견적 이관과 원문 삭제');
    action605('예시로 체험');
    const story=root.querySelector('[aria-label="고객 구매 요청"]'),panel=story.parentElement;
    assertTrue(panel.textContent.includes('12,000,000원')&&panel.textContent.includes('추천을 견적에 반영'),'가족 예산과 추천');
    action605('추천을 견적에 반영');
    assertEq(root.querySelectorAll('[data-deal="model"]').length,3,'일체형 중복 방지');
    story.value='신혼 입주 고양이와 아이 계획 예산 1,200만 원 LG';action605('구매 조건 분석');
    assertTrue(['혼수 · 입주','자녀 계획','LG에서 받은','12,000,000원','선택 품목으로 다시 분석'].every(t=>panel.textContent.includes(t)),'복합 목적 상담');
    story.value='세탁기 냉장고 1만원 반려견 없음';action605('구매 조건 분석');
    assertTrue(panel.textContent.includes('구매를 미루면')&&!panel.textContent.includes('털이 주로'),'분할 구매 및 부정문');
    story.value='냉장고 900리터 이상 100만원';action605('구매 조건 분석');
    assertTrue(!panel.textContent.includes('추천을 견적에 반영'),'예산 충돌 이관 금지');
    root.querySelector('#deal-reset').click();




    const name = Array.from(root.querySelector('[data-deal="model"]').options).find(o => o.value.includes('RM70F90M1GD')).value;
    win.close();
    for (const mode of ['checkout=1','desk=1&standalone=1&visit=입주','mode=db']) {
      const tab = new JSDOM(testHtml, { runScripts: 'dangerously',
        url: 'https://example.com/?' + mode + '&' + new URLSearchParams({ category: '냉장고', item: name }),
        beforeParse(w) { w.scrollTo = () => {}; w.Element.prototype.scrollIntoView = () => {}; }
      }).window;
      const find = selector => tab.document.querySelector(selector);
      if (mode.startsWith('checkout')) assertEq(find('[data-deal="model"]').value, name, '견적 모델 전달');
      else if (mode.startsWith('desk')) {
        assertEq(find('#fit-form [name=bundle]').value, '입주', '입주 목적 유지');
        assertTrue(find('#fit-form').textContent.includes(name), '상담 모델 전달');
        assertTrue(tab.sessionStorage.getItem('axhub.resume.').includes(name), '상담 모델 복귀');
        tab.HTMLDialogElement.prototype.showModal = function(){ this.open = true; };
        find('#fit-form [name=bundle]').value='단품';
        find('#fit-form').dispatchEvent(new tab.Event('submit',{cancelable:true}));
        Array.from(tab.document.querySelectorAll('.fit-brief button')).find(b=>b.textContent==='고객용 제품 보기').click();
        const proposal = find('#showcase .proposal');
        const cards = proposal.querySelectorAll('.show-model');
        assertTrue(cards.length>=2 && cards.length<=3 && Array.from(cards).every(c=>c.querySelectorAll('li').length<=3),'추천 후보와 특장점 상한');
        const picks=proposal.querySelectorAll('.show-choice button');
        picks[1].click();
        assertEq(picks[1].getAttribute('aria-pressed'),'true','비교 기준 변경');
        assertTrue(!/반론|예산|경쟁사/.test(proposal.textContent),'고객용 추천에서 내부 상담 내용 제외');
        console.log('[56] 고객용 추천 비교와 패키지 제안서');
      } else assertTrue(find('#sel-samsung option:checked').textContent.includes('RM70F90M1GD'), '비교 모델 전달');
      tab.close();
    }
    console.log('[55] 상담·비교·견적 모델 연결과 빠른 이동');
    console.log('[53] 실구매가, 패키지, 비교 및 견적 검증');
  }
  {
    const rows=window.eval('catalogRows()');
    const model=code=>rows.find(r=>r.name.includes(code));
    assertTrue(rows.some(r=>r.brand==='삼성')&&rows.some(r=>r.brand==='LG')&&!rows.some(r=>r.m.custom),'기본 모델만 점검');
    assertEq(model('H876GBB031').m.specs.power,43.7,'LG 월간 소비전력');
    assertEq(model('DW80F73Y1UEWS').m.specs.size,'595 × 815 × 572','삼성 식기세척기 크기');
    for(const code of ['AI958WB','AI927BA','A730WC'])assertEq(model(code).m.specs.bat,30,code+' 표준모드');
    for(const code of ['VS90F40CSG','VS28D950AIW','DF18CG3100TR','AF90H17D38EN','KMR85RH95AFXKR','DW90F79P1U01S','NT960QHA-KC71G']){
      assertTrue(window.eval('exactPhoto')(model(code).m).endsWith(code+'.png'),code+' 정확한 사진');
    }
    const snapshot=window.eval('catalogSnapshot')(rows);
    const before=JSON.parse(JSON.stringify(snapshot));
    before[0].사양={};
    before.pop();
    const diff=window.eval('catalogChanges')(before,snapshot);
    assertTrue(diff.get(snapshot[0].id).includes('사양')&&diff.get(snapshot.at(-1).id)==='신규 등록','사양 및 추가 감지');
    assertEq(window.eval('catalogChanges')(snapshot,before).get(snapshot.at(-1).id),'현재 목록에서 제외','삭제 감지');
    const panel=val('catalog-health');
    panel.open=true;window.eval('renderHealth()');
    assertEq(val('health-list').children.length,rows.length,'전체 점검 목록');
    window.localStorage.removeItem('axhub.catalog.reports.v1');
    window.eval('markIssue')(rows[0],'가격',false);
    val('health-filter').value='issue';window.eval('renderHealth()');
    assertEq(val('health-list').children.length,1,'제보 필터');
    window.eval('markIssue')(rows[0],'가격',true);
    assertTrue(!val('health-list').querySelector('details'),'검토 완료');
    console.log('[58] 제품 자료 점검, 공식 사양 및 제보 처리 검증');
  }
  {
    const rows=window.eval('catalogRows()');
    const row=code=>rows.find(x=>x.name.includes(code));
    assertEq(row('Galaxy A36').m.specs.ram,6,'A36 국내 메모리');
    assertTrue(row('86QNED86BKA').check.excluded.some(x=>x.includes('비대상')),'LG QNED 공식 효율 비대상');
    assertTrue(row('AF90H19D27SRS').tags.includes('origin'),'판매처 링크 제조사 승격 금지');
    assertTrue(!row('86MRGB96BKA').m.specs.eGrade&&row('86MRGB96BKA').check.excluded.some(x=>x.includes('비대상')),'TV 등급 비대상');
    assertTrue(window.eval("Object.values(verifiedModels).every(rec=>!rec[0].includes('/support/model/')||rec[0].includes('/'+rec[1]+'/'))"),'사진 모델 코드 연결');
    assertTrue(row('VR80F01ADG').rec[2].join().includes('150분'),'물걸레 병행 시간');
    assertTrue(rows.every(x=>x.tags.includes('trust'+x.trust.rank)&&(x.rec||!x.trust.rank)),'자료 신뢰도 분류');
    assertTrue(rows.filter(x=>x.name.startsWith('iPhone 17 (')).every(x=>!x.tags.includes('photo')),'동일 모델 용량별 사진');
    console.log('[59] 국내 사양, 시험 조건, 자료 등급과 사진 검증');
  }
  {
    const rows=window.eval('catalogRows()');
    assertEq(rows.find(x=>x.name.includes('퀀텀6')).m.specs.ram,8,'퀀텀6 국내 메모리');
    assertEq(rows.find(x=>x.name.includes('A9 에어')).m.specs.bat,40,'대표 구성 표준 모드');
    assertTrue(window.eval("referencePrices['iPhone 17 (512GB)'][0]===1750000&&launchPrices['iPhone 17 (512GB)'][0]===1590000&&launchPrices['iPhone 17 (512GB)'][1]!==referencePrices['iPhone 17 (512GB)'][1]"),'판매가 별도 관리');
    assertTrue(window.eval("referencePrices['iPhone Air (512GB)'][0]===2090000&&launchPrices['iPhone Air (512GB)'][0]===1890000"),'Air 판매가와 출시가 분리');
    const model835=code=>rows.find(x=>x.name.includes(code)).m;
    assertEq(model835('SQ10GJ1WAS').specs.eGrade,4,'LG 에어컨 에너지 등급');
    assertEq(model835('OLED77C6SNA').specs.hz,120,'TV 기본 주사율과 VRR 최대 구분');
    assertEq(model835('AP70F03102RVD').specs.area,33.1,'청정 면적 소수점');
    const fridge835=model835('RS84DB5002CW');
    assertTrue(window.checkedKeys835(fridge835).includes('cap')&&!window.checkedKeys835({...fridge835,specs:{...fridge835.specs,cap:1}}).includes('cap'),'사양 변경 시 대조 표시 자동 해제');
    assertTrue(window.productStatus(model835('75QNED85').name).includes('스탠드형 단종'),'대표 구성 단종 표시');
    /* v1062 — LG 공식몰 2027-01-01 전수 대조 : 정확히 일치한 코드만 상태를 적고, 단종 표시만 후보에서 뺀다 */
    const st1062=window.eval('checked1062'),dis1062=window.eval('discontinuedModels');
    assertTrue(Object.keys(st1062).length>=50&&Object.keys(st1062).every(n=>rows.some(x=>x.name===n)),'LG 상태표의 모델명이 전부 비교표에 실재');
    assertTrue(window.productStatus(model835('16Z90U-KU7HK').name).includes('LG 공식몰 2027.01.01 단종 표시')&&dis1062.has(model835('16Z90U-KU7HK').name),'단종 표시 모델은 단종 확인으로 등록');
    assertTrue(window.productStatus(model835('FQ22GN9BE1').name).includes('판매 중지 표시')&&!dis1062.has(model835('FQ22GN9BE1').name),'판매 중지는 단종으로 단정하지 않는다');
    assertTrue(!st1062[model835('75QNED85').name]&&!st1062[model835('WD524VC').name],'접두로만 잡힌 코드는 상태를 적지 않는다');
    assertTrue([...dis1062.keys()].every(n=>st1062[n]==='단종 표시'),'단종 확인은 출처가 있는 모델뿐');
    const host=val('choice-guide'),draw=window.eval('choiceGuide');
    const fact={rank:-1,k:'cap',say:'용량 비교',label:'용량'};
    draw({facts:[fact],benefit:{},question:'질문'});
    host.querySelectorAll('button')[1].click();
    assertTrue(host.textContent.includes(fact.say),'타사 우위 존중');
    host.querySelector('.choices').lastElementChild.click();
    const boxes=host.querySelectorAll('input');
    assertEq(boxes.length,3,'결정 전 확인');
    boxes.forEach(x=>x.click());
    assertTrue(host.textContent.includes('확인한 조건으로'),'결정 전 확인 완료');
    draw({blocked:true,warning:'비교 보류'});
    assertTrue(!host.querySelector('button')&&host.textContent.includes('비교 보류'),'비교 보류 시 이전 가이드 제거');
    console.log('[60] 조건별 선택 가이드와 자료 검증');
  }
  {
    const el=id=>window.document.getElementById('fit-'+id);
    const run=q=>{el('ask').value=q;el('now').click()};
    el('form').reset();
    el('example').click();el('now').click();
    assertEq(el('form').elements.limit.value,'250','예문 상한');
    assertTrue(el('result').textContent.includes('18L 작음')&&el('result').textContent.includes('51.5'),'희망 용량 차이와 소비전력');
    run('H876GBB031 350만원');
    assertEq(el('form').elements.limit.value,'350','모델명 뒤 숫자 분리');
    assertTrue(el('form').elements.rival.value.includes('H876GBB031'),'모델 코드로 품목 추론');
    run('냉장고 870L 이상 250만원');
    assertTrue(!el('result').querySelector('table')&&el('result').textContent.includes('초과'),'필수 용량 및 상한 동시 보호');
    run('아이폰 17 프로 256GB 온라인 가격 200만원');
    assertTrue(el('result').textContent.includes('배송·설치비')&&el('result').querySelectorAll('.fit-options>button').length<=3,'온라인 가격 대응 및 후보 제한');
    el('form').reset();
    console.log('[61] 한 줄 상담 검증');
  }
  {
    const el=id=>window.document.getElementById('fit-'+id);
    const run=q=>{el('ask').value=q;el('now').click()};
    el('form').reset();
    run('네 식구 냉장고 최소 850리터 최대 900리터 폭 1미터 350만 원');
    assertEq(el('form').elements.space.value,'1000','미터 단위 설치 폭');
    assertEq(el('result').querySelectorAll('.pick575').length,2,'양쪽 용량 경계와 예산 적용');
    assertTrue(el('result').querySelectorAll('.reasons575 li').length<=3,'선택 근거 최대 세 가지');
    run('H876GBB031 350만원');
    assertTrue(el('result').querySelector('.visual575').textContent.includes('H876GBB031'),'시각화의 비교 모델 고정');
    run('냉장고 월 15만원');
    assertTrue(!el('result').textContent&&el('parsed').textContent.includes('총예산'),'월 납부액을 총액에서 분리');
    run('냉장고 900L 이상 850L 이하');
    assertTrue(!el('result').textContent,'모순되는 용량 범위 차단');
    el('form').reset();
    console.log('[62] 복합 조건과 시각적 비교 검증');
  }
  console.log('[21] 전체 추천 순서 · 제품 유형 · 출고가 처리 검사 완료');
  console.log(ok ? 'ALL PASS' : 'SOME FAILED');
  process.exit(ok ? 0 : 1);
})();
