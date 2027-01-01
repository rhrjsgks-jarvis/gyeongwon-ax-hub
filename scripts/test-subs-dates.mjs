// 날짜가 넘어가는 순간의 구독 자료 (지시서 v1077·v1078) — 한국 시각 자정·월말·연말·윤일에서
// 요금표·행사·이달 혜택·확인 기한이 같은 날에 같은 말을 하는가. 브라우저 없이 순수 함수로 본다.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import fs from 'node:fs'
import {kstToday} from '../lib/freshness.ts'
import {SUBS_POLICIES,policyState,policyById,missing} from '../lib/subsPolicy.ts'
import {MONTH_BENEFITS} from '../lib/monthBenefits.ts'
const spec=createRequire(import.meta.url)('../lib/subplan-spec.json')
// calcApps.ts 는 화면 모듈을 끌어와 여기서 못 불러온다 — 값만 읽는다
const SUBS_CHECKED_UNTIL=(fs.readFileSync(new URL('../lib/calcApps.ts',import.meta.url),'utf8').match(/export const SUBS_CHECKED_UNTIL = '(\d{4}-\d{2}-\d{2})'/)||[])[1]
const at=iso=>kstToday(new Date(iso))
// 1) 한국 시각 자정 — 기기 시간대와 무관하게 UTC 15:00 에 날짜가 바뀐다
assert.equal(at('2026-12-31T14:59:59Z'),'2026-12-31');assert.equal(at('2026-12-31T15:00:00Z'),'2027-01-01','연말')
assert.equal(at('2027-01-31T14:59:59.999Z'),'2027-01-31');assert.equal(at('2027-01-31T15:00:00Z'),'2027-02-01','월말')
assert.equal(at('2028-02-28T15:00:00Z'),'2028-02-29','윤일');assert.equal(at('2028-02-29T15:00:00Z'),'2028-03-01')
assert.equal(at('2027-02-28T15:00:00Z'),'2027-03-01','평년 2월')
// 2) 다음 자정까지 기다리는 시간(useToday 의 식) — 0 이 되거나 하루를 넘지 않는다
const wait=ms=>86400000-(ms+32400000)%86400000
for(const iso of ['2027-01-31T14:59:59.999Z','2027-01-31T15:00:00Z','2027-01-31T15:00:00.001Z','2028-02-29T03:00:00Z']){
  const ms=Date.parse(iso),w=wait(ms);assert(w>0&&w<=86400000,iso);assert.equal(kstToday(new Date(ms+w)),kstToday(new Date(ms+w+1)),'깨어난 직후 하루 안');assert.notEqual(kstToday(new Date(ms+w-1)),kstToday(new Date(ms+w)),iso+' 깨어나는 순간이 날짜가 바뀌는 순간')}
// 3) 요금표 창 — 끝난 다음 날 0시부터 쓰지 않는다
const inSpec=d=>d>=spec.validFrom&&d<=spec.validUntil
assert(inSpec(at('2027-01-31T14:59:59Z')));assert(!inSpec(at('2027-01-31T15:00:00Z')),'요금표는 적용 기간 다음 날 꺼진다');assert(!inSpec(at('2026-12-31T14:59:59Z')))
// 4) 화면마다 기한이 같다 — 홈 「이달 혜택」· 외부 계산기 확인 기한 · 요금표
assert.equal(MONTH_BENEFITS.validFrom,spec.validFrom);assert.equal(MONTH_BENEFITS.validUntil,spec.validUntil,'이달 혜택과 요금표의 끝이 다르다')
assert.equal(SUBS_CHECKED_UNTIL,spec.validUntil,'외부 계산기 확인 기한과 요금표의 끝이 다르다')
assert(MONTH_BENEFITS.rows.every(r=>r.checked>=MONTH_BENEFITS.validFrom&&r.checked<=MONTH_BENEFITS.validUntil&&r.source),'이달 혜택 줄의 대조일·출처')
assert(!/[0-9,]{4,}\s*원|[0-9]+\s*%/.test(JSON.stringify(MONTH_BENEFITS.rows)),'이달 혜택에 금액·비율을 싣지 않는다')
// 5) 행사는 저마다 끝난다 — 요금표가 꺼진 뒤에도 2/15 까지인 행사는 살아 있고, 그 반대는 없다
const day=at('2027-01-31T15:00:00Z')
assert.equal(policyState(policyById('festa-nmon'),day),'active');assert.equal(policyState(policyById('card-samsung'),day),'ended')
for(const p of SUBS_POLICIES){if(missing(p).length)continue;const span=p.contract||p.apply
  assert.equal(policyState(p,span[1]),'active',p.id+' 마지막 날');const next=kstToday(new Date(Date.parse(span[1]+'T15:00:00Z')));assert.equal(policyState(p,next),'ended',p.id+' 다음 날')
  assert.equal(policyState(p,kstToday(new Date(Date.parse(span[0]+'T00:00:00+09:00')-1))),'upcoming',p.id+' 시작 전날')}
// 6) 만료된 달의 숫자가 소스에 박혀 남지 않았는가 — 지난달(2026-12) 날짜·행사 문구
for(const f of ['../lib/monthBenefits.ts','../lib/subsPolicy.ts','../app/subs-calc/Catalog.tsx','../app/subs-calc/page.tsx','../components/MonthBenefits.tsx']){
  const t=fs.readFileSync(new URL(f,import.meta.url),'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm,'')
  assert(!/2026-12-(0[1-9]|[12]\d|3[01])'\s*[,\]]\s*$|validUntil:\s*'2026/m.test(t),f+' 에 지난달 기한')}
console.log('subs dates PASS')
