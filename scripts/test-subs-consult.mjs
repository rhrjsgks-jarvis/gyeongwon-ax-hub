// 구독 상담 시연 (지시서 v1090) — 프로덕션 빌드를 띄워 네 가지 상담을 실제 화면으로 돌린다.
//   신규 2품목 · 기존 고객 추가 · 첫 결제 이월 · 카드 미확인.  태블릿 가로/세로·휴대폰 캡처는 인자로 준 폴더에 남긴다.
//   node scripts/test-subs-consult.mjs [캡처 폴더]      (.next 가 있어야 한다 — npm run build)
import {chromium} from 'playwright';import {spawn,spawnSync} from 'node:child_process';import assert from 'node:assert/strict';import fs from 'node:fs'
const PORT=34391,BASE='http://localhost:'+PORT,shots=process.argv[2]
if(!fs.existsSync('.next/BUILD_ID')){console.log('SKIP — .next 가 없습니다(npm run build 먼저)');process.exit(0)}
const srv=spawn(process.execPath,['node_modules/next/dist/bin/next','start','-p',String(PORT)],{stdio:'ignore'})
const stop=()=>{try{process.platform==='win32'?spawnSync('taskkill',['/pid',String(srv.pid),'/T','/F']):srv.kill()}catch{}}
let fail=0;const ok=(c,m)=>{console.log((c?'OK: ':'FAIL: ')+m);if(!c)fail++}
try{
 for(let i=0;i<80;i++){try{if((await fetch(BASE+'/')).ok)break}catch{};await new Promise(r=>setTimeout(r,500))}
 const b=await chromium.launch(process.env.CHROME?{channel:'chrome'}:{})
 for(const [w,h,tag] of [[1280,800,'tab-가로'],[800,1280,'tab-세로'],[390,844,'폰']]){
  const c=await b.newContext({viewport:{width:w,height:h},hasTouch:true,serviceWorkers:'block'})
  await c.addInitScript(()=>{try{sessionStorage.setItem('axhub_store','Z000')}catch{}})
  const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text().slice(0,140))})
  await p.clock.install({time:new Date('2027-01-10T03:00:00Z')})
  await p.goto(BASE+'/subs-calc',{waitUntil:'networkidle'})
  const box=p.locator('details',{hasText:'카드별 조건'});await box.locator('summary').click()
  const row=id=>box.locator('tbody tr',{hasText:id})
  const state=async name=>(await row(name).locator('td').nth(1).innerText()).trim()
  const set=async(label,v)=>{const el=box.locator('label',{hasText:label}).locator('input,select');if(await el.evaluate(e=>e.tagName==='SELECT'))await el.selectOption(v);else await el.fill(v)}
  // ④ 카드 미확인 — 아무것도 안 넣으면 부적격이 아니라 「확인 필요」
  ok(await state('삼성전자 AI 구독 삼성카드')==='확인 필요',tag+' 카드 미확인 → 확인 필요');ok(await state('롯데카드')==='원문 확인 중',tag+' 기준 미확정 카드 → 원문 확인 중')
  // ① 신규 2품목 — 1월 계약 · 2월 첫 결제(달이 달라도 해당)
  await set('신규 계약일','2027-01-10');await set('첫 정기 결제일','2027-02-10');await set('그 카드로 구독 정기결제 이력','no');await set('직전 1년 그 카드 해지·탈회','no');await set('구독 이력','new');await set('구독 제품 수','2')
  ok((await box.innerText()).includes('먼저 확인'),tag+' 수량만으로 주문 확정 금지')
  await set('동일 주문번호','no')
  ok((await box.innerText()).includes('충족하지'),tag+' 다른 주문번호 제외')
  await set('동일 주문번호','yes')
  ok((await box.innerText()).includes('다품목·추가 구독 할인 미반영'),tag+' 미확인 할인 미차감')
  ok(await state('삼성전자 AI 구독 삼성카드')==='해당',tag+' 신규 · 1월 계약 2월 첫 결제 → 삼성카드 해당');ok(await state('광주은행BC카드')==='해당',tag+' BC 해당')
  ok((await box.innerText()).includes('최초 구독 · 같은 주문 2대 이상'),tag+' 신규 2품목 안내');ok(!/[0-9,]{4,}\s*원/.test(await box.innerText()),tag+' 확인표에 금액 없음')
  if(shots)await p.screenshot({path:shots+'/consult-신규2품목-'+tag+'.png',fullPage:true})
  // ② 기존 고객 추가 — 다품목과 함께 적용되지 않는다는 설명 + 정기결제 이력 있음 → 삼성카드 추가 캐시백 부적격
  await set('구독 이력','existing');await set('그 카드로 구독 정기결제 이력','yes')
  ok((await box.innerText()).includes('함께 적용되지 않습니다'),tag+' 기존 추가 + 2품목 → 충돌 설명');ok(await state('삼성전자 AI 구독 삼성카드')==='해당 안 됨',tag+' 정기결제 이력 있음 → 해당 안 됨')
  // ③ 첫 결제 이월 — 3월로 넘어가면 부적격, 계약일 이전이면 차단 문구
  await set('그 카드로 구독 정기결제 이력','no');await set('첫 정기 결제일','2027-03-10')
  ok(await state('삼성전자 AI 구독 삼성카드')==='해당 안 됨'&&(await row('삼성전자 AI 구독 삼성카드').innerText()).includes('기준'),tag+' 첫 결제 3월 → 해당 안 됨(기준 밖)')
  await box.locator('label',{hasText:'첫 정기 결제일'}).locator('input').evaluate(e=>{e.removeAttribute('min')});await set('첫 정기 결제일','2027-01-05')
  ok((await box.innerText()).includes('계약일보다 빠릅니다'),tag+' 계약일 이전 결제 → 차단 문구')
  // 모델 요금표 — 선납 비교와 할인 확인 무효화
  await set('첫 정기 결제일','2027-02-10')
  await p.getByRole('button',{name:/모델별 구독료/}).click();await p.getByLabel('구독 모델 검색').fill('RM80F91L1A')
  const ms=p.locator('label:has-text("모델 선택") select');await p.waitForFunction(()=>[...document.querySelectorAll('label')].some(l=>l.textContent.includes('모델 선택')&&l.querySelectorAll('option').length>1),null,{timeout:20000})
  await ms.selectOption({index:1});const term=p.getByLabel('기간 및 케어');const n=await term.locator('option').count();ok(n>1,tag+' 이 모델의 기간·케어만 '+n+'개')
  const last=await term.locator('option').evaluateAll(o=>o.map((x,i)=>[i,parseInt(x.textContent)]).sort((a,b)=>b[1]-a[1])[0][0]);await term.selectOption({index:last})
  const chk=p.getByRole('checkbox',{name:/2~8회차 할인 적용/});ok(await chk.count()===1,tag+' 최장 기간 → 회차 할인 확인칸');await chk.check()
  ok((await p.locator('body').innerText()).includes('선납 없음보다'),tag+' 선납 없음 대비 총액 차이 표시')
  await term.selectOption({index:last===0?1:0});ok(await p.getByRole('checkbox',{name:/2~8회차 할인 적용/}).count()===0||!(await p.getByRole('checkbox',{name:/2~8회차 할인 적용/}).isChecked()),tag+' 기간을 바꾸면 할인 확인이 풀린다')
  // A안 적용 후 덮어쓰기 확인
  let asked=0;p.on('dialog',d=>{asked++;d.dismiss()})
  await p.getByRole('button',{name:'A안 적용'}).first().click();const first=await p.getByLabel('제품명 또는 모델명').first().inputValue()
  await p.getByRole('button',{name:'A안 적용'}).nth(1).click();ok(asked===1&&await p.getByLabel('제품명 또는 모델명').first().inputValue()===first,tag+' 덮어쓰기 전에 묻고, 취소하면 그대로')
  ok(await p.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)<=0,tag+' 가로 넘침 없음');ok(!errs.length,tag+' 콘솔 오류 없음 '+errs.join('|'))
  if(shots)await p.screenshot({path:shots+'/consult-요금표-'+tag+'.png',fullPage:true})
  await c.close()}
 await b.close()
}finally{stop()}
console.log(fail?'FAIL '+fail:'subs consult ALL PASS');process.exit(fail?1:0)
