import assert from 'node:assert/strict'
import fs from 'node:fs'
import {productFor} from '../lib/productData.ts'
import {guideFor,checkSpace,sizes} from '../lib/customerGuide.ts'
import {modelHints} from '../lib/modelHints.ts'
import {statusOf,kstToday} from '../lib/freshness.ts'
const read=f=>JSON.parse(fs.readFileSync(f,'utf8'))
const rows=read('public/search-index.json').entries.filter(e=>e.m==='finder')
let dims=0,checks=0,features=0
const missing=[],unknown=new Set()
for(const row of rows){
 const p=productFor(row.title)
 assert.equal(p.e.title,row.title)
 const item=guideFor(p)
 assert.doesNotMatch(JSON.stringify(item),/\d\s*(만|천|억)?\s*원|가입비|할인|혜택|원\/|포인트|상담사|결제|캐시백|판매가|가격|₩/)
 if(item.variants.length)dims++
 if(item.checks.length)checks++
 if(item.facts.length||item.features.length)features++
 if(!item.features.length&&!item.facts.length&&!item.dimensions.length)missing.push(item.model)
 for(const v of item.variants)assert(v.dims.length===3&&v.dims.every(n=>n>0&&n<=9999))
 for(const target of [p.ownHref,p.rivalHref,...p.install.map(i=>i.href),...p.care.map(i=>i.href)]){
  if(target&&!fs.existsSync('app'+target.split(/[?#]/)[0]+'/page.tsx'))unknown.add(target.split(/[?#]/)[0])
 }
}
assert.equal(unknown.size,0,JSON.stringify(Array.from(unknown)))
assert.equal(checkSpace('',912),'미측정')
assert.equal(checkSpace('911',912),'1 mm 부족')
assert.equal(checkSpace('912',912),'여유 없음')
assert.equal(checkSpace('913',912),'1 mm 차이')
assert.equal(checkSpace('-3',912),'입력 확인')
assert.deepEqual(sizes('W×H×D','900×1800×600'),[])
assert.deepEqual(sizes('W×D×H(mm)','900×600×1800'),[])
assert.deepEqual(sizes('W×H×D(mm)','900×1,800×600')[0].dims,[900,1800,600])
assert.deepEqual(modelHints(rows,'RM80F91L1A'),[])
assert(modelHints(rows,'RM80F91L1Z').includes('RM80F91L1A'))
assert.deepEqual(modelHints(rows,'RM80'),[])
const ledger=read('scripts/fixtures/freshness.json').items
assert.equal(ledger.length,new Set(ledger.map(i=>i.key)).size)
const late=ledger.map(i=>statusOf(i,kstToday())).filter(i=>i.state!=='fresh').map(({key,where,checkedAt,state})=>({key,where,checkedAt,state}))
console.log(JSON.stringify({models:rows.length,dims,checks,features,missing:missing.length,late:late.length}))
if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify({at:kstToday(),missing,late},null,2))

assert.deepEqual(sizes('H×W×D(mm)','1800×900×600')[0].dims,[900,1800,600])
assert.equal(sizes('크기 W×H×D(mm) 스탠드 제외','900×600×100')[0].label,'스탠드 제외')
assert.equal(sizes('실외기 크기(㎜) W×H×D','900×600×300')[0].label,'실외기')
assert.deepEqual(sizes('W×H×D(mm)','90×180×60cm'),[])

const listings=read('lib/secListings.json').models
const known=new Set(rows.map(r=>r.title.toUpperCase()))
assert.deepEqual(read('lib/secExtra.json'),Object.keys(listings).filter(c=>!known.has(c)).sort())
for(const [code,[path,title,stock]] of Object.entries(listings)){
 assert.equal(code,code.trim().toUpperCase())
 assert.equal(typeof stock,'boolean')
 assert.equal(new URL('https://www.samsung.com/sec/'+path).origin,'https://www.samsung.com')
 assert(!path.includes('..'))
 if(!known.has(code))assert(title)
}
