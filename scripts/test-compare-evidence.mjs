// 타사비교 근거 검사 (지시서 v1101) — 가격·판매 상태·공식 페이지·사양 대조 표식이 「출처와 함께」 있는가.
// 숫자를 새로 넣을 때 출처·기준을 빠뜨리면 여기서 걸린다. 근거가 없는 것의 개수는 늘어나지 못하게 상한으로 붙든다.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {JSDOM,VirtualConsole} from 'jsdom'
const src=fs.readFileSync(new URL('../public/compare-app.html',import.meta.url),'utf8')
const dom=new JSDOM(src,{runScripts:'dangerously',url:'https://example.com/',virtualConsole:new VirtualConsole(),beforeParse(w){w.scrollTo=()=>{};w.Element.prototype.scrollIntoView=()=>{}}})
const w=dom.window;for(let i=0;i<100&&typeof w.findComparisons!=='function';i++)await new Promise(r=>setTimeout(r,50))
const g=n=>w.eval(n)
const DB=g('DB'),rows=[]
for(const [cat,d] of Object.entries(DB))for(const [brand,list] of [['삼성',d.samsung],...Object.entries(d.competitors)])for(const m of list)rows.push({cat,brand,name:m.name})
const names=new Set(rows.map(r=>r.name))
const known=n=>names.has(n)||src.includes("name:'"+n+"'")       // 비교표 밖의 「이전 모델」 목록에만 있는 이름도 실재로 본다
const lp=g('launchPrices'),rp=g('referencePrices'),rm=g('releaseMonths'),mr=g('manufacturerRecords'),ck=g('checked835')
const dated=v=>/20\d\d[.\-]\d{1,2}/.test(v[2]||'')
// 1) 가격 — 값 · https 출처 · 기준 문구
for(const [label,t] of [['출고가',lp],['참고가',rp]])for(const [n,v] of Object.entries(t)){
  assert(known(n),label+' 가 가리키는 모델이 없다: '+n)
  assert(Number.isSafeInteger(v[0])&&v[0]>=10000&&v[0]<200000000,label+' 값 '+n)
  assert(/^https:\/\/[^\s]+$/.test(v[1]||''),label+' 출처 링크 없음: '+n);assert((v[2]||'').trim().length>=4,label+' 기준 문구 없음: '+n)}
// 2) 출고가와 참고가는 다른 것이다 — 출고가 기준 문구에 「판매가」가 섞이면 안 된다
assert(!Object.entries(lp).some(([n,v])=>/판매가|최저가/.test(v[2])),'출고가 칸에 판매가·최저가 자료')
// 3) 기준월을 모르는 가격은 화면이 「기준월 미기록」으로 적는다 — 그 수가 늘지 않게
const noMonth={launch:Object.values(lp).filter(v=>!dated(v)).length,ref:Object.values(rp).filter(v=>!dated(v)).length}
assert(noMonth.launch<=7&&noMonth.ref<=11,'기준월 없는 가격이 늘었다 '+JSON.stringify(noMonth))
assert(src.includes("' · 기준월 미기록'"),'기준월 미기록 표시가 사라졌다')
// 4) 판매 상태 — 제조사 근거가 있는 모델만, 표에 실재하는 이름으로
for(const [label,t] of [['checked1062',g('checked1062')],['checked616',g('checked616')],['exit835',g('exit835')]])for(const n of Object.keys(t))assert(names.has(n),label+' 의 모델이 비교표에 없다: '+n)
const dis=g('discontinuedModels');for(const [n,why] of dis){assert(names.has(n),'단종 표시 모델이 비교표에 없다: '+n);assert(/20\d\d\.\d\d\.\d\d/.test(why)&&why.length>8,'단종 근거에 확인일·출처가 없다: '+n)}
assert(Object.values(g('checked1062')).every(v=>['판매 중 표시','품절 표시','판매 중지 표시','단종 표시'].includes(v)),'판매 상태 말이 넷 밖')
// 5) 공식 제품 페이지 · 출시월
for(const [n,v] of Object.entries(mr)){assert(known(n),'공식 페이지가 가리키는 모델이 없다: '+n);assert(/^https:\/\//.test(v[0]),'공식 페이지 링크: '+n)}
for(const [n,v] of Object.entries(rm)){assert(known(n),'출시월이 가리키는 모델이 없다: '+n);assert(/^20\d\d-(0[1-9]|1[0-2])$/.test(v),'출시월 모양: '+n+' '+v)}
// 6) 사양 대조 표식 — 없는 모델은 화면이 「이번 사양 미대조」로 거른다. 그 수가 늘지 않게
const unchecked=rows.filter(r=>!ck[r.name]);assert(unchecked.length<=16,'사양 미대조 모델이 늘었다 '+unchecked.length)
for(const n of Object.keys(ck))assert(names.has(n),'사양 대조 표식이 가리키는 모델이 없다: '+n)
const cover={models:rows.length,samsung:rows.filter(r=>r.brand==='삼성').length,launch:rows.filter(r=>lp[r.name]).length,ref:rows.filter(r=>rp[r.name]).length,official:rows.filter(r=>mr[r.name]).length,month:rows.filter(r=>rm[r.name]).length,specChecked:rows.length-unchecked.length,status:Object.keys(g('checked1062')).length}
console.log('compare evidence PASS',JSON.stringify(cover),'기준월 없음',JSON.stringify(noMonth))
w.close()
