import assert from 'node:assert/strict'
import {blank,calculate} from '../app/subs-calc/plan.ts'
const p={...blank(),months:'72',monthly:'50000',advance:'200000',first:'30000',special:true,from:'2',to:'8',rate:'25000'}
const r=calculate(p)
assert.equal(r.total,3605000)
assert.equal(r.rows[7].total,405000)
assert.equal(r.rows[8].due,50000)
assert.equal(calculate({...p,special:false}).total,3780000)
assert.equal(calculate({...p,rate:'0'}).total,3430000)
for(const patch of [{from:'1'},{from:'9'},{to:'73'},{monthly:'-1'},{first:'2.1'},{months:'0'},{months:'121'},{rate:''}])assert(calculate({...p,...patch}).error)
console.log('plan PASS')

/* ── 요금표 자료 검증 (지시서 v1063) — 빌드와 같은 조건 함수를 쓴다 ── */
import {createRequire} from 'node:module'
import fs from 'node:fs'
const require=createRequire(import.meta.url)
const check=require('./lib/subplan-validate.cjs')
const spec=require('../lib/subplan-spec.json')
const data=JSON.parse(fs.readFileSync(new URL('../public'+spec.file,import.meta.url),'utf8'))
assert.deepEqual(check.problems(data),[],'커밋된 요금표에 문제')
assert.deepEqual(check.counts(data),spec.counts,'명세의 건수와 요금표가 다르다')
// 명세 자체 — 날짜 모양·기간·파일이 실재
for(const k of ['asOf','validFrom','validUntil'])assert.match(spec[k],/^\d{4}-\d{2}-\d{2}$/,k)
assert(spec.validFrom<=spec.validUntil&&spec.asOf<=spec.validUntil&&spec.file===('/subplan-'+spec.asOf.replace(/-/g,'')+'-active.json'),'명세의 기간·파일명')
// 화면·빌드에 그달 고정값이 되살아나지 않았는가
for(const f of ['../app/subs-calc/Catalog.tsx','../app/subs-calc/page.tsx','./build-subplan.cjs']){const t=fs.readFileSync(new URL(f,import.meta.url),'utf8');assert(!/subplan-\d{8}|20\d\d-\d\d-\d\d|[^\d]686[^\d]/.test(t.replace(/\/\/.*$/gm,'')),f+' 에 고정 날짜·건수')}
// 판매 상태 — 문자열 '12' 이고 요금 행이 있을 때만
const raw={code:'X1',meta:{saleStatCd:'12'},rows:[{months:36}]}
assert(check.eligible(raw))
for(const bad of [{...raw,meta:{saleStatCd:12}},{...raw,meta:{saleStatCd:'13'}},{...raw,meta:{}},{...raw,meta:undefined},{...raw,rows:[]},{...raw,rows:undefined},{...raw,noSubscription:true},{...raw,code:''},null])
  assert(!check.eligible(bad),'통과하면 안 되는 원본: '+JSON.stringify(bad))
// 산출물 — 중복 코드·빈 행·어긋난 금액을 문다
const ok=['M1','이름','주방가전',[[36,'케어 · A',0,[[0,10000,0,0],[30,7000,108000,0]]]]]
assert.deepEqual(check.problems([ok]),[])
const bad=(patch,word)=>{const e=JSON.parse(JSON.stringify(ok));patch(e);const p=check.problems([e]);assert(p.some(x=>x.includes(word)),word+' 를 못 잡음: '+p)}
assert(check.problems([ok,ok]).some(x=>x.includes('모델 코드 중복')))
bad(e=>e[0]='','모델 코드 없음');bad(e=>e[3]=[],'요금 행 없음');bad(e=>e[3].push(e[3][0]),'행 중복')
bad(e=>e[3][0][0]=121,'기간 범위');bad(e=>e[3][0][3]=[],'선납 옵션 없음');bad(e=>e[3][0][3].push([30,1,1,0]),'선납률 중복')
bad(e=>e[3][0][3][0][1]=0,'월 납부액 0');bad(e=>e[3][0][3][0][1]=1.5,'정수가 아님');bad(e=>e[3][0][3][1][2]=0,'선납금이 어긋남')
bad(e=>e[3][0][3][0][2]=5,'선납금이 어긋남');bad(e=>e[3][0][3][0][3]=10001,'회차 감액')
console.log('subplan data PASS',check.counts(data))

/* ── 금액 회귀 (지시서 v1065) — 화면(Catalog)이 만드는 계획을 전 옵션에 대해 독립 식으로 검산 ── */
let n=0,withCut=0
for(const [code,,,rows] of data)for(const [months,svc,cycle,opts] of rows)for(const [pct,monthly,advance,cut] of opts)for(const on of cut>0?[false,true]:[false]){
  const red=on?cut:0
  const plan={...blank(),label:code,months:String(months),monthly:String(monthly),advance:String(advance),special:!!red,from:'2',to:'8',rate:String(monthly-red)}
  const r=calculate(plan);assert(!r.error,code+' '+r.error)
  // 독립 기대값: 선납금은 한 번만, 2~8회(기간이 8 미만이면 끝까지)만 감액
  const cutN=red?Math.max(0,Math.min(8,months)-1):0
  const expect=advance+monthly*months-red*cutN
  assert.equal(r.total,expect,code+' '+months+' '+pct+'% 총액')
  assert.equal(r.rows.length,months);assert.equal(r.upfront,advance)
  assert.equal(r.rows[0].due,monthly,'첫 회');assert.equal(r.rows[0].total,advance+monthly,'첫 회 누계 — 선납금 한 번')
  if(months>=2)assert.equal(r.rows[1].due,monthly-red,'2회')
  if(months>=8)assert.equal(r.rows[7].due,monthly-red,'8회')
  if(months>=9){assert.equal(r.rows[8].due,monthly,'9회');assert.equal(r.rows[8].total,advance+monthly*9-red*7)}
  assert.equal(r.rows[months-1].due,months<=8&&months>=2?monthly-red:monthly,'마지막 회');assert.equal(r.rows[months-1].total,expect)
  assert.equal(r.rows.reduce((s,x)=>s+x.due,0)+advance,expect,'회차 합 + 선납금')
  n++;if(on)withCut++
}
assert.equal(n,spec.counts.options+spec.counts.cut);assert.equal(withCut,spec.counts.cut)
// 화면이 적는 총액 식(선납금 + 월×기간 − 감액×7)이 성립하려면 감액 행의 기간이 8회 이상이어야 한다
assert(data.every(e=>e[3].every(r=>r[0]>=8||r[3].every(o=>o[3]===0))),'8회 미만 기간에 회차 감액')
// 선납 비교 (지시서 v1084) — 모든 행에 선납 없음(0%)이 하나 있고, 선납을 넣으면 월 납부와 총액이 함께 줄어든다(회차 할인을 켠 경우에도)
let cmp=0
for(const [code,,,rows] of data)for(const [months,,,opts] of rows){
  const z=opts.filter(o=>o[0]===0);assert.equal(z.length,1,code+' 선납 없음 행');
  const rates=opts.map(o=>o[0]);assert.deepEqual(rates,[...rates].sort((a,b)=>a-b),code+' 선납률 순서')
  for(const o of opts){if(!o[0])continue;cmp++
    assert(o[1]<z[0][1],code+' 선납 '+o[0]+'% 월 납부가 줄지 않음')
    for(const on of [0,1]){const t=o[2]+o[1]*months-(on?o[3]:0)*7,t0=z[0][1]*months-(on?z[0][3]:0)*7;assert(t<t0,code+' '+months+' 선납 '+o[0]+'% 총액이 선납 없음보다 크거나 같음')}}}
assert.equal(cmp,spec.counts.options-spec.counts.rows)
console.log('amount regression PASS',{plans:n,withCut})
