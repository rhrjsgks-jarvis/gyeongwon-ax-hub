// 견적·가격표 글자 해석 검사와 평가 (지시서 v1091~v1100)
//   node scripts/test-quote.mjs            검사
//   node scripts/test-quote.mjs --report   변경 전(옛 화면 로직)·후(quote-parse.js) 평가표를 함께 찍는다
// 예시는 전부 익명 합성본(scripts/fixtures/quote-samples.json)이다. 글자 인식 엔진은 돌리지 않는다 — 인식이 돌려줄 글에서 시작한다.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createRequire} from 'node:module'
import {JSDOM} from 'jsdom'
const require=createRequire(import.meta.url)
const Q=require('../public/quote-parse.js')
const {samples}=require('./fixtures/quote-samples.json')
const html=fs.readFileSync(new URL('../public/compare-app.html',import.meta.url),'utf8')
const dom=new JSDOM(html,{runScripts:'dangerously',url:'https://example.com/',virtualConsole:new (await import('jsdom')).VirtualConsole(),beforeParse(w){w.scrollTo=()=>{};w.Element.prototype.scrollIntoView=()=>{}}})
const w=dom.window
for(let i=0;i<100&&typeof w.findComparisons!=='function';i++)await new Promise(r=>setTimeout(r,50))
const codes=[];for(const d of Object.values(w.eval('DB')))for(const m of [d.samsung,...Object.values(d.competitors)].flat())for(const c of m.name.match(/[A-Z0-9][A-Z0-9-]{4,30}/g)||[])codes.push(c)
const idx=Q.buildIndex(codes)
assert(idx.list.length>80,'등록 코드 '+idx.list.length)
for(const s of samples)for(const [c] of s.expect)assert(idx.exact.has(c),s.id+' 의 정답 코드가 비교표에 없다: '+c)

// ── 새 해석 ──
const run=s=>{const pages=s.pages.map((t,i)=>Q.parseText(t,idx,{page:i+1}));const rows=Q.mergePages(pages.map(p=>p.rows));return {rows,removed:pages.reduce((a,p)=>a+p.removed,0)}}
const items=rows=>rows.filter(r=>r.kind==='item'&&!r.dup)
const want=s=>s.expect.map(([c,q])=>c+'×'+q).sort()
const score=(got,s)=>{const exp=want(s),g=got.slice().sort();let hit=0;const left=g.slice();for(const e of exp){const i=left.indexOf(e);if(i>=0){hit++;left.splice(i,1)}}return {hit,miss:exp.length-hit,extra:left.length,total:exp.length}}
const after={hit:0,miss:0,extra:0,total:0,review:0,fix:0,ms:0}
for(const s of samples){
  const t0=performance.now();const r=run(s);after.ms+=performance.now()-t0
  const it=items(r.rows),known=it.filter(x=>x.match!=='none')
  const sc=score(known.map(x=>x.code+'×'+x.qty),s)
  for(const k of ['hit','miss','extra','total'])after[k]+=sc[k]
  after.review+=it.filter(x=>x.review).length;after.fix+=it.filter(x=>x.match==='corrected'||x.match==='joined').length
  assert.equal(sc.miss,0,s.id+' 누락 '+JSON.stringify(known.map(x=>x.code+'×'+x.qty)));assert.equal(sc.extra,0,s.id+' 오탐 '+JSON.stringify(known.map(x=>x.code+'×'+x.qty)))
  // 합계·부대비용 줄은 제품이 아니다
  assert(!it.some(x=>/TOTAL|SUM|VAT|합계|소계/.test(x.raw)),s.id+' 합계 줄이 제품으로 세어짐')
  // 확신이 낮은 줄은 확정 전에는 넘기지 않는다
  for(const x of Q.confirmed(r.rows))assert(x.match==='exact',s.id+' 확정 전인데 넘어감: '+x.read+' '+x.match)
  if(s.review)for(const c of s.review){const x=it.find(y=>y.read===c);assert(x&&x.review&&x.match==='none',s.id+' 미등록 코드는 검토 대상')}
  // 개인정보가 남지 않는다
  if(s.pii){assert(r.removed>=3,s.id+' 걷어낸 개인정보 줄');for(const p of s.pii)assert(!JSON.stringify(r.rows).includes(p),s.id+' 개인정보가 남음: '+p)}
}
// ── 항목별 규칙 ──
const one=t=>Q.parseText(t,idx).rows
assert.deepEqual(one('RM9OH91BIW').map(r=>[r.read,r.code,r.match,r.review]),[['RM9OH91BIW','RM90H91B1W','corrected',true]],'0/O · 1/I 오독은 원문과 후보를 함께 낸다')
assert.equal(one('WD9OH25AH5 1')[0].code,'WD90H25AHS','5/S');assert.equal(one('16Z90UKU7HK')[0].code,'16Z90U-KU7HK','하이픈');assert.equal(one('16Z90U-KU7HK')[0].match,'exact')
assert.equal(one('RM90H91B1WXX 1')[0].match,'prefix','색상·유통 접미사는 후보로만');assert(one('RM90H91B1WXX 1')[0].review)
assert.deepEqual(one('RM90H91B1W 2대')[0].qty,2);assert.equal(one('RM90H91B1W X3')[0].qty,3);assert.equal(one('수량 4 RM90H91B1W')[0].qty,4);assert.equal(one('RM90H91B1W 4,990,000')[0].qty,1,'금액 앞자리를 수량으로 읽지 않는다')
assert.equal(one('RM90H91B1W 1 256GB 85INCH 4,990,000').length,1,'용량·크기 표기는 코드가 아니다')
assert.deepEqual(one('합계 RM90H91B1W 4,990,000').map(r=>r.kind),['total'],'합계 줄에 코드가 섞여도 제품으로 세지 않는다')
assert.deepEqual(one('설치비 55,000').map(r=>r.kind),['fee']);assert.equal(one('배송비').length,0,'금액 없는 부대비용 줄은 버린다')
assert.deepEqual(one('RM90H91B1W 1 4,990,000')[0].amounts,[4990000]);assert.deepEqual(Q.amounts('1,2 34 12345678901'),[],'금액 모양이 아닌 숫자')
assert.equal(Q.parseText('RM90H91B1W 1',idx,{lineConf:[40]}).rows[0].review,true,'글자 인식 신뢰도가 낮은 줄은 정확히 맞아도 검토')
// 개인정보
const sc=Q.scrub('성명: 홍길동\n연락처 02-123-4567\nRM90H91B1W test@example.com 900101-1234567 1234-5678-9012-3456\n배송지 서울')
assert.equal(sc.text.trim(),'RM90H91B1W');assert(sc.removed>=6)
assert.equal(Q.scrub('RM90H91B1W 4,990,000\nSM-S947N 1').text,'RM90H91B1W 4,990,000\nSM-S947N 1','모델 코드·금액은 개인정보로 오인하지 않는다')
// 여러 장
const two=samples.find(s=>s.id==='two-pages-overlap'),m2=run(two).rows
assert.equal(m2.filter(r=>r.dup).length,1,'장 경계에서 겹쳐 찍힌 줄 하나');assert.equal(m2.find(r=>r.dup).page,2,'뒤쪽 장의 것을 뺀다')
const rep=run(samples.find(s=>s.id==='two-pages-repeat-buy')).rows
assert.equal(rep.filter(r=>r.dup).length,0,'금액이 다르면 실제 복수 구매');assert.equal(rep.filter(r=>r.again).length,1,'같은 모델이 또 나온 줄을 표시')
const back=m2.map(r=>r.dup?{...r,dup:false}:r);assert.equal(items(back).length,items(m2).length+1,'겹침 판정은 되돌릴 수 있다(지우지 않고 표시만)')
// 사진 상태
const mk=(w,h,f)=>{const g=new Uint8Array(w*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++)g[y*w+x]=f(x,y);return g}
const sharp=mk(200,120,(x,y)=>(x>20&&x<180&&y>20&&y<100&&(x>>2)%2&&(y>>3)%2)?20:235)
const blur=mk(200,120,(x,y)=>128+40*Math.sin(x/40)*Math.sin(y/40))
assert.deepEqual(Q.imageQuality(sharp,200,120,2000,1200).issues,[],'또렷한 가격표');assert(Q.imageQuality(blur,200,120,2000,1200).issues.includes('blur'),'흐림')
assert(Q.imageQuality(mk(200,120,(x,y)=>(x+y)%7?255:236),200,120,2000,1200).issues.includes('glare'),'하얗게 날아간 사진')
assert(!Q.imageQuality(sharp,200,120,1400,410).issues.length,'흰 종이에 또렷한 글자 · 한쪽이 짧은 가격표 띠는 정상')
assert(Q.imageQuality(mk(200,120,(x,y)=>(x<8||y<6)?10:((x>>2)%2&&(y>>3)%2?20:235)),200,120,2000,1200).issues.includes('cut'),'가장자리에서 잘림')
assert(Q.imageQuality(sharp,200,120,400,240).issues.includes('small'),'작은 사진');assert(Q.qualityAdvice(Q.imageQuality(blur,200,120,2000,1200)).every(t=>/다시 찍/.test(t)))

// ── 변경 전(옛 화면 로직) ──  #tag-text 에 넣고 후보 단추를 읽는다. 옛 화면은 수량·합계·여러 장을 모른다
const before={hit:0,miss:0,extra:0,total:0,ms:0,codeHit:0}
if(!w.QuoteParse){   // jsdom 은 바깥 스크립트를 싣지 않아 옛 경로가 돈다
  const tag=w.document.getElementById('tag-text')
  for(const s of samples){const t0=performance.now();tag.value=s.pages.join('\n');tag.oninput();before.ms+=performance.now()-t0
    const got=[...w.document.querySelectorAll('#tag-candidates button')].map(b=>b.textContent.replace(/^보정 후보 · /,'').split(' · ')[0])
    const sc=score(got.map(c=>c+'×1'),{expect:s.expect});for(const k of ['hit','miss','extra','total'])before[k]+=sc[k]
    const exp=[...new Set(s.expect.map(e=>e[0]))];before.codeHit+=exp.filter(c=>got.includes(c)).length}
}
const pct=(a,b)=>b?Math.round(1000*a/b)/10+'%':'-'
const table=[['','변경 전(옛 화면)','변경 후(quote-parse)'],
 ['예시',samples.length+'건 · 품목 '+after.total+'줄','같음'],
 ['모델·수량 정확 일치',pct(before.hit,before.total),pct(after.hit,after.total)],
 ['누락',before.miss,after.miss],['오탐(정답에 없는 줄)',before.extra,after.extra],
 ['사람이 확정해야 하는 줄','구분 없음(전부 눌러 확인)',after.review+'줄 (오독 교정 '+after.fix+')'],
 ['처리 시간(예시 전체)',Math.round(before.ms)+'ms',Math.round(after.ms)+'ms']]
if(process.argv.includes('--report'))console.log(table.map(r=>'| '+r.join(' | ')+' |').join('\n'))
assert(after.hit===after.total,'새 해석의 정확 일치율이 100% 가 아니다')
console.log('quote PASS · 예시 '+samples.length+'건 · 품목 '+after.total+'줄 · 옛 화면 '+pct(before.hit,before.total)+' → '+pct(after.hit,after.total))
w.close()
