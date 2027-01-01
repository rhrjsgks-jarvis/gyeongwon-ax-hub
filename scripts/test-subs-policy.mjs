// 구독 행사 근거 원장 — 기준이 빠지면 자동 적용이 꺼지는가 (v1066)
import assert from 'node:assert/strict'
import {SUBS_POLICIES,missing,policyState,policyUsable,policyById} from '../lib/subsPolicy.ts'
const ids=SUBS_POLICIES.map(p=>p.id);assert.equal(new Set(ids).size,ids.length,'id 중복')
for(const p of SUBS_POLICIES){assert(p.source.startsWith('https://www.samsung.com/sec/'),p.id+' 출처');assert(p.need.length,p.id+' 필요한 기준 없음')
  assert(!/[0-9,]+\s*원/.test(JSON.stringify(p)),p.id+' 원장에 금액을 싣지 않는다')}
// 확인된 행사
assert.deepEqual(missing(policyById('festa-nmon')),[])
assert.equal(policyState(policyById('festa-nmon'),'2027-01-01'),'active')
assert.equal(policyState(policyById('festa-nmon'),'2027-02-15'),'active')
assert.equal(policyState(policyById('festa-nmon'),'2027-02-16'),'ended')
assert.equal(policyState(policyById('festa-nmon'),'2026-12-31'),'upcoming')
assert.equal(policyState(policyById('card-samsung'),'2027-01-31'),'active')
assert.equal(policyState(policyById('card-samsung'),'2027-02-01'),'ended','월말 종료 행사와 2/15 종료 행사는 따로 끝난다')
assert.equal(policyState(policyById('card-hana'),'2027-01-15'),'active','신청일 기준 행사')
// 기준이 빠진 행사 — 날짜와 무관하게 쓰지 않는다
for(const id of ['card-lotte','multi-item','package-point']){assert(missing(policyById(id)).length,id);assert.equal(policyState(policyById(id),'2027-01-10'),'unverified');assert(!policyUsable(id,'2027-01-10'))}
assert(!policyUsable('없는행사','2027-01-10'));assert(!policyUsable('festa-nmon',''));assert(!policyUsable('festa-nmon','2027-1-5'))
// 하나를 지우면 꺼진다
const base=policyById('card-samsung')
for(const k of ['contract','firstPay','payout'])assert.equal(policyState({...base,[k]:undefined},'2027-01-10'),'unverified',k)
assert.equal(policyState({...base,contract:['2027-01-31','2027-01-01']},'2027-01-10'),'unverified','뒤집힌 범위')
assert.equal(policyState({...base,checked:''},'2027-01-10'),'unverified','대조일 없음')
assert.equal(policyState({...base,payout:'  '},'2027-01-10'),'unverified')
console.log('subs policy PASS',SUBS_POLICIES.length,'건 · 확인 중',SUBS_POLICIES.filter(p=>missing(p).length).map(p=>p.id).join(','))
