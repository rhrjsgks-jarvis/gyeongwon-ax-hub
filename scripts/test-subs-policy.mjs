// 구독 행사 근거 원장 — 기준이 빠지면 자동 적용이 꺼지는가 (v1066)
import assert from 'node:assert/strict'
import {bundleGuide,bundleReview,SUBS_POLICIES,missing,policyState,policyUsable,policyById,cardCheck,cardChecks} from '../lib/subsPolicy.ts'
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
for(const id of ['card-lotte','package-point']){assert(missing(policyById(id)).length,id);assert.equal(policyState(policyById(id),'2027-01-10'),'unverified');assert(!policyUsable(id,'2027-01-10'))}
assert(!policyUsable('없는행사','2027-01-10'));assert(!policyUsable('festa-nmon',''));assert(!policyUsable('festa-nmon','2027-1-5'))
// 하나를 지우면 꺼진다
const base=policyById('card-samsung')
for(const k of ['contract','firstPay','payout'])assert.equal(policyState({...base,[k]:undefined},'2027-01-10'),'unverified',k)
assert.equal(policyState({...base,contract:['2027-01-31','2027-01-01']},'2027-01-10'),'unverified','뒤집힌 범위')
assert.equal(policyState({...base,checked:''},'2027-01-10'),'unverified','대조일 없음')
assert.equal(policyState({...base,payout:'  '},'2027-01-10'),'unverified')
// ── 카드사별 확인표 — 미입력(ask)과 부적격(no)을 섞지 않는다
const st=(id,i)=>cardCheck(policyById(id),{contract:'',firstPay:'',priorAutoPay:'',recentCancel:'',...i})
const full={contract:'2027-01-10',firstPay:'2027-02-10',priorAutoPay:'no',recentCancel:'no'}
assert.equal(st('card-samsung',full).state,'ok','1월 계약 · 2월 첫 결제 — 달이 달라도 해당')
assert.equal(st('card-samsung',{}).state,'ask');assert(st('card-samsung',{}).why.length>=3,'빠진 입력을 전부 알려 준다')
assert.equal(st('card-samsung',{...full,priorAutoPay:''}).state,'ask','이력 미확인은 부적격이 아니다')
assert.equal(st('card-samsung',{...full,priorAutoPay:'yes'}).state,'no')
assert.equal(st('card-samsung',{...full,firstPay:'2027-03-01'}).state,'no','첫 결제 이월');assert.equal(st('card-samsung',{...full,firstPay:'2027-02-28'}).state,'ok');assert.equal(st('card-samsung',{...full,firstPay:'2027-02-01'}).state,'ok')
assert.equal(st('card-samsung',{...full,firstPay:'2027-01-31'}).state,'no','1월 안의 첫 결제는 기준 밖')
assert.equal(st('card-samsung',{...full,contract:'2027-02-01'}).state,'no','계약일이 행사 밖')
assert(st('card-samsung',{...full,contract:'2027-01-20',firstPay:'2027-01-10'}).why.some(x=>x.includes('계약일보다 빠릅니다')),'계약일 이전 결제 차단')
assert.equal(st('card-samsung',{contract:'2027-03-01'}).state,'no','부적격 사유가 하나라도 있으면 미입력이 있어도 부적격')
assert.equal(st('card-bc',full).state,'ok')
assert.equal(st('card-woori',full).state,'ask','실적 조건은 카드사 확인으로 남는다');assert.equal(st('card-woori',{...full,recentCancel:'yes'}).state,'no')
assert.equal(st('card-kb',{...full,priorAutoPay:'yes'}).state,'no')
assert.equal(st('card-hana',{contract:'2027-01-05'}).state,'ok','신청일만으로 판정하는 행사');assert(st('card-hana',{}).why[0].includes('신청'))
assert.equal(st('card-lotte',full).state,'unverified','기준을 확인 못 한 카드는 입력과 무관하게 확인 중')
const all=cardChecks(full);assert.equal(all.length,SUBS_POLICIES.filter(p=>p.channel==='카드사').length);assert(all.every(v=>!/[0-9,]{4,}\s*원/.test(v.why.join(' '))),'확인표에 금액 없음')
console.log('subs policy PASS',SUBS_POLICIES.length,'건 · 확인 중',SUBS_POLICIES.filter(p=>missing(p).length).map(p=>p.id).join(','))

for (const same of ['','yes','no']){
  assert.match(bundleReview('existing','2',same),/함께 적용되지/)
  assert.match(bundleReview('new','1',same),/대상이 아닙니다/)
  assert.match(bundleReview('','2',same),/최초 구독인지/)
}
assert.match(bundleReview('new','2',''),/먼저 확인/)
assert.match(bundleReview('new','2','no'),/충족하지/)
assert.match(bundleReview('new','2','yes'),/대상 모델과 계약 기간/)
assert.match(bundleReview('new','','yes'),/제품 수/)
console.log('bundle review PASS')

const jan='2027-01-01'
for(const day of ['','2026-12-31','2027-02-01']){
  assert.deepEqual(bundleGuide(day,jan,'new','2','yes'),[])
  assert.deepEqual(bundleGuide(jan,day,'existing','2',''),[])
}
for(const same of ['','no'])assert.deepEqual(bundleGuide(jan,jan,'new','2',same),[])
assert.deepEqual(bundleGuide(jan,jan,'new','1','yes'),[])
const guide=bundleGuide(jan,'2027-01-31','new','2','yes')
assert.equal(guide.length,3)
assert.match(guide[0],/6년 7% .*5년 5%/)
assert.match(guide[1],/5년 7%/)
assert.match(guide[2],/4년 7%/)
assert.match(bundleGuide(jan,jan,'existing','1','')[0],/최대 3%/)
