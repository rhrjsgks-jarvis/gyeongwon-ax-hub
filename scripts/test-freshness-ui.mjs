/*
 * 최신화 표시 · 이달 혜택 검사(2026-12-12 v317).
 * node --experimental-strip-types scripts/test-freshness-ui.mjs
 *   ① 세 상태 경계(주기 · 주기×2)와 날짜 모름
 *   ② 장부 경계가 check-freshness.mjs 의 overdue 와 같은지
 *   ③ 화면→장부 연결에 없는 key 가 없는지
 *   ④ 이달 혜택에 가격(원)이 들어가지 않았는지 · 원문 링크가 삼성닷컴인지 · 기한이 있는지
 */
import fs from 'node:fs'
import { stateOf, statusOf, summarize, countStates, ROUTE_KEYS, addDays, kstToday } from '../lib/freshness.ts'
import { MONTH_BENEFITS, SAMSUNG_HOME } from '../lib/monthBenefits.ts'
import { overdue } from './check-freshness.mjs'

const ledger = JSON.parse(fs.readFileSync(new URL('./fixtures/freshness.json', import.meta.url), 'utf8'))
let fail = 0
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fail++ }

console.log('① 상태 경계')
const it = { key: 't', name: '시험', everyDays: 30, checkedAt: '2026-12-01' }
ok(stateOf(it, '2026-12-31') === 'fresh', '30일째 = 최신')
ok(stateOf(it, '2027-01-01') === 'due', '31일째 = 점검 지남')
ok(stateOf(it, '2027-01-30') === 'due', '60일째 = 점검 지남')
ok(stateOf(it, '2027-01-31') === 'stale', '61일째 = 오래됨')
ok(stateOf({ ...it, checkedAt: null }, '2026-12-12') === 'stale', '날짜 모름 = 오래됨')
ok(statusOf(it, '2026-12-12').nextCheck === '2026-12-31', '다음 점검 = 기준일 + 주기')
ok(addDays('2026-12-11', 30) === '2027-01-10', '해 넘김 날짜 더하기')
ok(kstToday(new Date('2026-12-11T15:30:00Z')) === '2026-12-12', 'UTC 15:30 = 한국 다음 날')

console.log('② 장부 경계가 check-freshness 와 같은가')
for (const day of ['2026-12-12', '2027-01-15', '2027-03-01']) {
  const now = new Date(day + 'T12:00:00+09:00')
  const a = new Set(overdue(ledger.items, now).map((i) => i.key))
  const b = new Set(ledger.items.filter((i) => stateOf(i, day) !== 'fresh').map((i) => i.key))
  ok(a.size === b.size && [...a].every((k) => b.has(k)), `${day}: 점검 지남/오래됨 ${b.size}건 일치`)
}

console.log('③ 화면 → 장부 연결')
const keys = new Set(ledger.items.map((i) => i.key))
for (const [r, ks] of Object.entries(ROUTE_KEYS)) {
  ok(ks.every((k) => keys.has(k)), `${r}: ${ks.join(', ')}`)
  ok(fs.existsSync(new URL(`../app${r}/page.tsx`, import.meta.url)), `${r} 화면이 있다`)
}
const s = summarize(ledger.items, ROUTE_KEYS['/finder'], '2026-12-12')
ok(s && s.lead.key === 'lineup' && s.lead.state === 'due', '모델파인더 대표값 = 가장 나쁜 항목(라인업 · 점검 지남)')
const c = countStates(ledger.items, '2026-12-12')
console.log(`    2026-12-12 기준 최신 ${c.counts.fresh} · 점검 지남 ${c.counts.due} · 오래됨 ${c.counts.stale}`)
ok(c.counts.fresh + c.counts.due + c.counts.stale === ledger.items.length, '칩 합계 = 장부 항목 수')

console.log('④ 이달 혜택')
const text = JSON.stringify(MONTH_BENEFITS)
ok(!/\d[\d,]*\s*원/.test(text), '가격(○○원)이 없다 — 판매가는 싣지 않는다')
ok(/^\d{4}-\d{2}-\d{2}$/.test(MONTH_BENEFITS.validUntil), '표시 기한(validUntil)이 있다')
ok(MONTH_BENEFITS.rows.every((r) => !r.source || r.source.startsWith('https://www.samsung.com/sec/')), '원문 링크는 삼성닷컴만')
ok(SAMSUNG_HOME === 'https://www.samsung.com/sec/', '출고가 링크 = 삼성닷컴')
ok(MONTH_BENEFITS.rows.every((r) => fs.existsSync(new URL(`../app${r.href}/page.tsx`, import.meta.url))), '혜택 줄이 가리키는 화면이 있다')

console.log(fail ? `\n✗ ${fail}건 실패` : '\nALL PASS')
process.exit(fail ? 1 : 0)
