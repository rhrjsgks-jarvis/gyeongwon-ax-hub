// 견적 사진 화면 검사 (지시서 v1092~v1099) — public 을 그대로 띄우고 **지어낸 가격표 그림**을 올려 실제 글자 인식까지 돌린다.
//   node scripts/test-quote-ui.mjs [캡처 폴더]     (playwright 가 없으면 SKIP)
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict'
let chromium;try{({chromium}=await import('playwright'))}catch{console.log('SKIP — playwright 없음');process.exit(0)}
const root=path.resolve('public'),shots=process.argv[2]
const TYPES={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json','.css':'text/css','.wasm':'application/wasm','.gz':'application/gzip','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.woff2':'font/woff2'}
const srv=http.createServer((req,res)=>{const u=decodeURIComponent(new URL(req.url,'http://x').pathname);const f=path.join(root,u);if(!f.startsWith(root)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404);return res.end()}
 res.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(res)})
await new Promise(r=>srv.listen(0,'127.0.0.1',r));const BASE='http://127.0.0.1:'+srv.address().port
let fail=0;const ok=(c,m)=>{console.log((c?'OK: ':'FAIL: ')+m);if(!c)fail++}
const b=await chromium.launch(process.env.CHROME?{channel:'chrome'}:{})
try{
 for(const [vw,vh,tag] of [[1280,800,'tab-가로'],[800,1280,'tab-세로'],[390,844,'폰']]){
  const c=await b.newContext({viewport:{width:vw,height:vh},hasTouch:true,serviceWorkers:'block'});const p=await c.newPage()
  const errs=[],out=[];p.on('pageerror',e=>errs.push(e.message));p.on('request',r=>{const u=new URL(r.url());if(u.origin!==BASE&&!/^(data|blob):/.test(r.url()))out.push(r.url())})
  await p.goto(BASE+'/compare-app.html',{waitUntil:'load'});await p.waitForFunction(()=>!!window.quoteScan1078,null,{timeout:20000})
  // 가격표 그림을 브라우저에서 그려 PNG 로 만든다(지어낸 내용)
  const draw=(lines,opt={})=>p.evaluate(({lines,opt})=>{const c=document.createElement('canvas');c.width=opt.w||1400;c.height=opt.h||(140+lines.length*90);const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.fillStyle='#111';x.font='bold '+(opt.font||52)+'px Arial';lines.forEach((t,i)=>x.fillText(t,60,110+i*90));
   if(opt.blur){const d=document.createElement('canvas');d.width=c.width;d.height=c.height;const y=d.getContext('2d');y.filter='blur(14px)';y.drawImage(c,0,0);return d.toDataURL('image/png').split(',')[1]}
   if(opt.rot){const d=document.createElement('canvas');d.width=c.height;d.height=c.width;const y=d.getContext('2d');y.translate(d.width/2,d.height/2);y.rotate(Math.PI/2);y.drawImage(c,-c.width/2,-c.height/2);return d.toDataURL('image/png').split(',')[1]}
   return c.toDataURL('image/png').split(',')[1]},{lines,opt})
  const png=async(name,lines,opt)=>({name,mimeType:'image/png',buffer:Buffer.from(await draw(lines,opt),'base64')})
  await p.evaluate(()=>{const d=document.getElementById('tag-scan');d.open=true;d.scrollIntoView()})
  const file=p.locator('#tag-file'),msg=p.locator('#tag-message'),done=()=>p.waitForFunction(()=>/읽기 완료/.test(document.getElementById('tag-message').textContent),null,{timeout:120000})
  // ① 두 장 — 장 경계에서 겹친 줄, 합계, 수량
  await file.setInputFiles([await png('a.png',['RM90H91B1W  1  4,990,000','WD90H25AHS  2  5,780,000','VR90F01SAG  1  1,790,000']),await png('b.png',['VR90F01SAG  1  1,790,000','DF90H24R5C  1  1,890,000','TOTAL  14,450,000'])])
  await done()
  const rows=()=>p.evaluate(()=>[...document.querySelectorAll('#tag-review table tr')].slice(1).map(tr=>({text:tr.innerText.replace(/\s+/g,' '),ok:tr.querySelector('input[type=checkbox]').checked,dup:tr.className==='tag-dup',qty:tr.querySelector('input[type=number]').value})))
  let r=await rows();const sum=()=>p.locator('#tag-review .tag-sum').innerText()
  ok(r.length===5&&r.filter(x=>x.dup).length===1,tag+' 두 장 5줄 중 겹친 줄 1 ('+r.length+'줄)');ok(r.find(x=>x.text.includes('WD90H25AHS'))?.qty==='2',tag+' 수량 2 읽음')
  ok(!r.some(x=>/TOTAL/.test(x.text))&&/합계·부대비용 1줄/.test(await p.locator('#tag-review').innerText()),tag+' 합계 줄은 제품으로 세지 않음')
  ok(/확정 4줄/.test(await sum()),tag+' 확정 4줄 — '+(await sum()).slice(0,60));ok(await p.locator('#tag-pages canvas').count()===2,tag+' 미리보기 두 장')
  ok(await p.locator('#tag-pages .tag-warn').count()===0,tag+' 또렷한 사진에는 경고 없음')
  if(shots)await p.locator('#tag-scan').screenshot({path:shots+'/quote-두장-'+tag+'.png'})
  // 겹친 줄 되돌리기 → 수동 수정이 다시 그려도 남는다
  await p.getByRole('button',{name:'따로 산 것으로 되돌리기'}).click();r=await rows();ok(r.filter(x=>x.dup).length===0&&r.length===5,tag+' 겹침 판정 되돌리기')
  await p.locator('#tag-review input[type=number]').first().fill('3');await p.locator('#tag-review input[type=number]').first().dispatchEvent('change');r=await rows();ok(r[0].qty==='3',tag+' 수량을 고쳐도 유지')
  // 비교 열기 — 확정한 줄만
  await p.locator('#tag-review').getByRole('button',{name:'비교 열기'}).first().click();ok((await p.locator('#match-query').inputValue())==='RM90H91B1W',tag+' 확정한 모델을 비교 검색으로 넘김')
  r=await rows();ok(r[0].qty==='3'&&r.length===5,tag+' 비교로 넘긴 뒤에도 수정·순서 유지')
  // ② 오독 — 확정 전에는 넘기지 않는다
  await p.locator('#tag-erase').click();ok(await p.locator('#tag-pages canvas').count()===0&&(await p.locator('#tag-text').inputValue())==='',tag+' 지우면 미리보기·글 모두 비움')
  await p.locator('#tag-text').fill('RM9OH91BIW 1 4,990,000\nZZ99X8877QQ 1 1,000,000\n고객명 김상담 010-0000-0000');r=await rows()
  ok(r.length===2&&r.every(x=>!x.ok)&&/확정 0줄/.test(await sum())&&await p.locator('#tag-review').getByRole('button',{name:'비교 열기'}).count()===0,tag+' 오독·미등록 줄은 확정 전 비교 단추 없음')
  ok(/RM9OH91BIW/.test(r[0].text)&&/RM90H91B1W/.test(r[0].text),tag+' 읽은 글과 교정 후보를 함께 보임');ok(/걷어냈습니다/.test(await p.locator('#tag-review').innerText())&&!/김상담|010-0000/.test(await p.locator('#tag-review').innerText()),tag+' 개인정보 줄은 표에 없음')
  await p.locator('#tag-review input[type=checkbox]').first().check();ok(/확정 1줄/.test(await sum())&&await p.locator('#tag-review').getByRole('button',{name:'비교 열기'}).count()===1,tag+' 사람이 확정하면 넘길 수 있음')
  // ③ 흐린 사진 → 다시 찍기 안내, ④ 옆으로 누운 사진 → 돌리면 읽힘
  await p.locator('#tag-erase').click();await file.setInputFiles(await png('blur.png',['RM90H91B1W  1  4,990,000','WD90H25AHS  1  2,890,000'],{blur:true}));await done()
  await p.getByRole('button',{name:'대비 높여 다시 읽기'}).click();await done()
  ok(await p.getByRole('button',{name:'원본으로 다시 읽기'}).isVisible(),tag+' 대비 보정 후 원본 재인식 가능')

  ok(/다시 찍|직접 입력/.test(await p.locator('#tag-pages').innerText()),tag+' 흐린 사진 → 다시 찍기·직접 입력 안내')
  if(tag==='tab-가로'){await p.locator('#tag-erase').click();await file.setInputFiles(await png('rot.png',['RM90H91B1W  1  4,990,000','WD90H25AHS  1  2,890,000','DF90H24R5C  1  1,890,000'],{rot:true}));await done()
   const before=(await rows()).filter(x=>x.ok).length;await p.evaluate(()=>{document.getElementById('tag-message').textContent=''});await p.getByRole('button',{name:'왼쪽으로 돌리기'}).click();await done()
   const after=(await rows()).filter(x=>x.ok).length;ok(after===3&&after>before,tag+' 누운 사진: 돌리기 전 확정 '+before+' → 돌린 뒤 '+after)}
  ok(await p.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)<=0,tag+' 가로 넘침 없음');ok(!errs.length,tag+' 페이지 오류 없음 '+errs.join('|').slice(0,200));ok(!out.length,tag+' 바깥으로 나간 요청 0 '+out.slice(0,2).join(' '))
  await c.close()}
}finally{await b.close();srv.close()}
console.log(fail?'FAIL '+fail:'quote ui ALL PASS');process.exit(fail?1:0)
