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
const fresh=read('lib/registered1250.json')
assert.equal(new Set(fresh.map(([code])=>code)).size,297)
for(const row of [...rows,...fresh.map(([title])=>({title}))]){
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
console.log(JSON.stringify({models:rows.length+fresh.length,dims,checks,features,missing:missing.length,late:late.length}))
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

const ac=guideFor(productFor('AF60F17D14B1T'))
assert(ac.variants.some(v=>v.label.includes('AF60F17D14B1N')&&v.dims[0]===360))
assert(ac.variants.some(v=>v.label.includes('AF60F17D1QB1X')&&v.dims[0]===880))
assert.equal(productFor('DW-S02D').d.note,'기능')
assert.equal(productFor('SM-F776NLIVKOO').d.note,'사양표')
for(const [c,links] of Object.entries(read('lib/install1250.json'))){
 assert(productFor(c))
 for(const u of links)assert.equal(new URL(u).hostname,'downloadcenter.samsung.com')
}
assert.equal(Object.keys(read('lib/review1250.json')).length,660)

assert(guideFor(productFor('AC040CS1PBH1ST')).variants.some(v=>v.label.includes('AC040CN1PBH1')&&v.dims[0]===970))
assert.equal(Object.keys(read('lib/components1250.json')).length,21)
