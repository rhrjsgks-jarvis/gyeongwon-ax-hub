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
// 7) 코드 찾기 (지시서 v1102) — 정확 일치가 먼저, 접미사가 붙은 코드는 후보로만, 입력한 글자는 그대로
const f=q=>w.findComparisons(q)
assert(f('RM90H91B1W').length>=1&&f('RM90H91B1W')[0].exact&&!f('RM90H91B1W').some(m=>m.partial),'정확한 코드')
const part=f('RM90H91B1WXX');assert(part.length>=1&&part.every(m=>m.partial&&!m.exact)&&part[0].tail==='XX'&&part[0].model.name.includes('RM90H91B1W'),'접미사 붙은 코드는 후보로만')
assert.equal(f('ZZ99X8877QQ').length,0,'등록되지 않은 코드는 후보를 지어내지 않는다');assert.equal(f('RM90').filter(m=>m.partial).length,0,'짧은 조각은 접두 후보 규칙을 타지 않는다')
assert(f('16z90u-ku7hk')[0]?.exact,'하이픈·대소문자');assert(f('16Z90UKU7HKAB').every(m=>m.partial),'하이픈 없는 접미 코드')
const q=w.document.getElementById('match-query'),qo=w.document.getElementById('quick-options')
q.value='RM90H91B1WXX';q.oninput();assert(/똑같은 모델은 비교표에 없습니다/.test(qo.textContent)&&/후보 · /.test(qo.textContent),'화면이 후보임을 밝힌다');assert.equal(q.value,'RM90H91B1WXX','입력한 코드를 고쳐 쓰지 않는다')
q.value='M876GBB231XY';q.oninput();assert(/후보 · /.test(qo.textContent)&&w.document.getElementById('quick-picks').children.length===0,'후보일 뿐인 타사 모델로 자동 추천을 만들지 않는다')
q.value='M876GBB231';q.oninput();assert(!/후보 · /.test(qo.textContent),'정확 일치에는 후보 표시 없음');q.value='';q.oninput()
// 8) 사양 칸 (지시서 v1103) — 한 칸에는 한 단위만. 숫자와 글자가 섞이거나 자릿수가 다른 값(단위 착오)이 들어오면 잡는다
const undeclared=[]
for(const [cat,d] of Object.entries(DB)){
  const decl=new Map(d.specItems.map(x=>[x.key,x])),vals={}
  for(const x of d.specItems)assert(x.key&&x.label&&typeof x.unit==='string',cat+' 사양 칸 정의 '+JSON.stringify(x))
  for(const m of [d.samsung,...Object.values(d.competitors)].flat())for(const [k,v] of Object.entries(m.specs||{})){(vals[k]=vals[k]||[]).push([v,m.name]);if(!decl.has(k))undeclared.push(cat+'.'+k)}
  for(const [k,list] of Object.entries(vals)){
    const nums=list.filter(x=>typeof x[0]==='number'),strs=list.filter(x=>typeof x[0]==='string'&&!/^(없음|미공개|비대상)$/.test(x[0]))
    assert(!(nums.length&&strs.length),cat+'.'+k+' 에 숫자와 글자가 섞였다: '+strs[0]?.[1])
    for(const [v,n] of nums)assert(Number.isFinite(v)&&v>=0,cat+'.'+k+' 값 '+n)
    const pos=nums.map(x=>x[0]).filter(v=>v>0);if(pos.length>1)assert(Math.max(...pos)/Math.min(...pos)<=60,cat+'.'+k+' 값의 자릿수가 크게 다르다(단위 착오?) '+Math.min(...pos)+'~'+Math.max(...pos))
  }
}
assert.deepEqual([...new Set(undeclared)].sort(),['김치냉장고.noise','김치냉장고.power','정수기.ice'],'화면에 칸이 없는 사양 값이 늘었다')
// 단위가 달라 견줄 수 없는 값은 넣지 않고 그 사실을 적는다(다이슨 AW · 홈봇 W↔Pa)
assert(src.includes('Pa와 비교 불가')&&/표기 기준이 달라/.test(src),'측정 기준이 다른 값의 안내')
const cover={models:rows.length,samsung:rows.filter(r=>r.brand==='삼성').length,launch:rows.filter(r=>lp[r.name]).length,ref:rows.filter(r=>rp[r.name]).length,official:rows.filter(r=>mr[r.name]).length,month:rows.filter(r=>rm[r.name]).length,specChecked:rows.length-unchecked.length,status:Object.keys(g('checked1062')).length}
console.log('compare evidence PASS',JSON.stringify(cover),'기준월 없음',JSON.stringify(noMonth))
w.close()
