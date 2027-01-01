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
const data=JSON.parse(fs.readFileSync(new URL('../public/subplan-20270101-active.json',import.meta.url),'utf8'))
assert.deepEqual(check.problems(data),[],'커밋된 요금표에 문제')
assert.deepEqual(check.counts(data),{models:686,rows:5975,options:21172,cut:2700})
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
