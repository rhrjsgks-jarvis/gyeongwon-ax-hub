// 타사비교 추천 평가 (지시서 v1104~v1110) — 전 품목 × 전 타사 모델로 추천을 돌려 규칙을 붙든다.
//   node scripts/test-compare-recommend.mjs [--report]
// 보는 것: 단종·유형 다른 제품이 후보에 없는가 · 급이 맞는가 · 예산 초과를 숨기지 않는가 · 가격 없는 제품이 「더 싸다」로 올라오지 않는가 ·
//          우열 표시가 수치와 맞는가(허위 우위) · 대표 쌍의 상위 후보(고정)
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {JSDOM,VirtualConsole} from 'jsdom'
const src=fs.readFileSync(new URL('../public/compare-app.html',import.meta.url),'utf8')
const dom=new JSDOM(src,{runScripts:'dangerously',url:'https://example.com/',virtualConsole:new VirtualConsole(),beforeParse(w){w.scrollTo=()=>{};w.Element.prototype.scrollIntoView=()=>{}}})
const w=dom.window;for(let i=0;i<100&&typeof w.rankSamsung!=='function';i++)await new Promise(r=>setTimeout(r,50))
const g=n=>w.eval(n),DB=g('DB'),fitKeys=g('fitKeys'),dis=g('discontinuedModels'),lp=g('launchPrices')
const msrp={source:'msrp',label:'출고가'}
let rivals=0,withTop=0,noTop=[],classOff=[],budgetChecks=0,gradePairs=0
const golden={}
for(const [cat,d] of Object.entries(DB)){
  const fk=fitKeys[cat]
  for(const [brand,list] of Object.entries(d.competitors))for(const comp of list){
    if(comp.custom)continue;rivals++
    const r=w.rankSamsung(cat,comp,'spec'),names=r.list.map(x=>x.m.name)
    // 후보 규칙
    assert.equal(new Set(names).size,names.length,cat+' '+comp.name+' 후보 중복')
    for(const x of r.list){assert(!dis.has(x.m.name),'단종 모델이 후보에: '+x.m.name);assert(!x.incompatible&&!x.differentSize&&!x.packageMismatch,'유형·급이 다른 후보: '+x.m.name)
      if(fk)assert(x.common.includes(fk),cat+' 급을 견줄 값이 없는 후보: '+x.m.name)}
    if(!r.list.length){noTop.push(cat+' · '+comp.name);continue}
    withTop++;golden[cat+' | '+comp.name]=names.slice(0,3)
    // 급 — 맨 위 후보의 크기·용량이 타사 모델의 0.6~1.67배 안
    if(fk&&typeof comp.specs[fk]==='number'&&typeof r.list[0].m.specs[fk]==='number'){const q=r.list[0].m.specs[fk]/comp.specs[fk];if(q<0.6||q>1.67)classOff.push(cat+' '+comp.name+' → '+r.list[0].m.name+' ×'+q.toFixed(2))}
    // 예산 — 초과를 숨기지 않고, 가격 모르는 제품을 「예산 안」에 넣지 않는다
    const priced=r.list.filter(x=>w.limitPrice(x.m,msrp)>0)
    if(priced.length){budgetChecks++
      const low=w.rankSamsung(cat,comp,'spec',null,{...msrp,amount:1})
      assert.equal(low.list.length,0,cat+' 1원 예산에 후보가 남음');assert(low.over&&w.limitPrice(low.over.m,msrp)>1,cat+' 예산 초과 후보를 알려 주지 않음')
      assert.equal(low.over.m.name,priced.slice().sort((a,b)=>w.limitPrice(a.m,msrp)-w.limitPrice(b.m,msrp))[0].m.name,cat+' 초과 후보는 가장 가까운(싼) 것')
      const mid=priced.map(x=>w.limitPrice(x.m,msrp)).sort((a,b)=>a-b)[Math.floor(priced.length/2)]
      const some=w.rankSamsung(cat,comp,'spec',null,{...msrp,amount:mid})
      for(const x of some.list){const p=w.limitPrice(x.m,msrp);assert(p>0&&p<=mid,cat+' 예산 안 목록에 가격 모르는/넘는 제품: '+x.m.name)}
      assert.equal(some.unknown,r.list.length-priced.length,cat+' 가격 모르는 제품 수를 따로 센다')
    }
    // 가격순 — 가격을 아는 것만 줄 세운다
    const byPrice=w.rankSamsung(cat,comp,'price');if(byPrice.priced)for(const x of byPrice.list)assert(x.gap!==null,cat+' 가격순에 가격 모르는 제품')
  }
  // 우열 표시 — 수치와 방향이 맞아야 한다(허위 우위 0)
  for(const item of d.specItems)for(const s of d.samsung)for(const list of Object.values(d.competitors))for(const c of list){
    const sv=s.specs[item.key],cv=c.specs[item.key],[gs,gc]=w.pairGrades(sv,cv,item)
    if(gs===null&&gc===null)continue;gradePairs++
    if(typeof sv!=='number'||typeof cv!=='number'||g('ABS_GRADE')[item.key])continue
    const sBetter=item.better==='high'?sv>cv:sv<cv,cBetter=item.better==='high'?cv>sv:cv<sv
    if(gs==='S'&&gc!=='S')assert(sBetter,cat+'.'+item.key+' 삼성 우위 표시인데 수치는 아님 '+sv+' vs '+cv)
    if(gc==='S'&&gs!=='S')assert(cBetter,cat+'.'+item.key+' 타사 우위를 인정해야 하는데 뒤집힘 '+sv+' vs '+cv)
    if(sv===cv)assert(gs==='S'&&gc==='S',cat+'.'+item.key+' 같은 값인데 우열을 갈랐다')
  }
}
// 우열을 매기지 않는 경우 — 값이 없거나 「미공개·비대상」이면 등급 없음
const anyItem=Object.values(DB)[0].specItems.find(x=>x.better&&!g('ABS_GRADE')[x.key]&&!g('CHOICE_KEYS').has(x.key))
assert.deepEqual([...w.pairGrades(100,'미공개',anyItem)],[null,null]);assert.deepEqual([...w.pairGrades(undefined,100,anyItem)],[null,null]);assert.deepEqual([...w.pairGrades(0,100,anyItem)],[null,null])
assert.deepEqual(classOff,[],'급이 크게 다른 제품이 맨 위 후보')
assert(withTop/rivals>=0.85,'후보가 나오는 타사 모델 비율 '+withTop+'/'+rivals)
// 후보가 없을 때 이유를 말하는가(화면 문구)
assert(src.includes('등록된 삼성 제품 중 비슷한 규격이 없습니다')&&src.includes('규격 확인용'),'후보가 없을 때 이유를 말하는 문구')
assert(noTop.length<=9,'후보가 없는 타사 모델이 늘었다: '+noTop.join(' / '))
// 반론 대응 (지시서 v1107·v1108) — 타사 브랜드마다 확인 질문이 있고, 타사가 앞서는 항목은 인정하게 안내한다. 근거 없는 우위 표현은 없다
const brands=[...new Set(Object.values(DB).flatMap(d=>Object.keys(d.competitors)))]
// rivalTalk 는 상담 화면 안쪽 함수라 밖에서 부를 수 없다 — 소스의 질문 표와 두 갈래 문구를 본다
const rt=src.slice(src.indexOf('function rivalTalk(pair,proof){'));const body=rt.slice(0,rt.indexOf('\nfunction coaching('))
assert(body.length>400&&body.length<4000,'rivalTalk 본문')
for(const b of brands){const m=new RegExp('\\n '+b.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+":'([^']+)'").exec(body);assert(m,b+' 전용 확인 질문이 없다(공통 문구로 떨어진다)');assert(/\?|알려주세요|보시죠|볼게요/.test(m[1]),b+' 확인 질문이 묻거나 확인을 청하는 말이 아니다')}
assert(body.includes("proof.includes('타사 우위')?'경쟁 제품이 앞서는 항목도 함께 안내하세요.'"),'타사 우위 인정 안내');assert(body.includes('확인된 사양 범위에서만 차이를 설명하세요'),'근거 범위 안내');assert(body.includes('우위 표현을 보류'),'짝이 없으면 우위 표현 보류')
assert(!/최고|유일|최초|압도|무조건|[0-9,]+\s*만?원/.test(body),'반론 문구에 근거 없는 우위·금액')
for(const [cat,d] of Object.entries(DB)){assert(d.counters.length>=1&&d.scripts.length>=1,cat+' 대응 전략·응대 문구');for(const c of d.counters)assert(c.issue&&c.strategy,cat+' 대응 전략 모양');for(const t of d.scripts)assert(t.trigger&&t.text,cat+' 응대 문구 모양')}
// 대표 쌍의 상위 후보 — 고정값(scripts/fixtures/compare-golden.json). 추천 규칙을 바꾸면 여기서 드러난다
const GP=new URL('./fixtures/compare-golden.json',import.meta.url)
if(process.argv.includes('--write')){const pick={};const cats=[...new Set(Object.keys(golden).map(k=>k.split(' | ')[0]))];for(const c of cats){const ks=Object.keys(golden).filter(k=>k.startsWith(c+' | '));for(const k of [ks[0],ks[ks.length-1]])if(k)pick[k]=golden[k].slice(0,1)}
  fs.writeFileSync(GP,JSON.stringify({_:'타사 모델 → 사양으로 가장 가까운 삼성 후보 1순위. 2027-01-01 추천 결과를 눈으로 확인하고 굳힌 값이다. 바뀌면 이유를 확인한 뒤 --write 로 다시 쓴다.',pairs:pick},null,1)+'\n')}
const fixed=JSON.parse(fs.readFileSync(GP,'utf8')).pairs;let hit=0
for(const [k,want] of Object.entries(fixed)){assert(golden[k],'고정 쌍의 타사 모델이 사라졌다: '+k);if(golden[k][0]===want[0])hit++;else console.log('  바뀜: '+k+' → '+golden[k][0]+' (고정: '+want[0]+')')}
assert.equal(hit,Object.keys(fixed).length,'고정한 상위 후보가 바뀌었다')
if(process.argv.includes('--report'))console.log(JSON.stringify({rivals,withTop,noTop,budgetChecks,gradePairs,fixed:Object.keys(fixed).length},null,1))
console.log('compare recommend PASS · 타사 '+rivals+'종 중 후보 '+withTop+' · 예산 검사 '+budgetChecks+' · 우열 판정 '+gradePairs+'쌍 · 고정 쌍 '+hit+'/'+Object.keys(fixed).length)
w.close()
