// Run locally against public assets, or read only the deployed /consult with CONSULT_ORIGIN.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import path from 'node:path'
import fs from 'node:fs'
const prod=process.env.CONSULT_ORIGIN, origin=prod||'http://localhost:34182'
const browser=await chromium.launch(process.env.CHROME?{channel:'chrome'}:{})
try{
 for(const [width,height] of [[1280,800],[800,1280],[390,844]]){
  const p=await browser.newPage({viewport:{width,height},hasTouch:true,serviceWorkers:'block'})
  p.setDefaultTimeout(7000)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('dialog',d=>d.accept())
  await p.addInitScript(()=>{if(!sessionStorage.getItem('axhub_store'))sessionStorage.setItem('axhub_store','ZN01')})
  await p.route('**/*',r=>{
   const u=new URL(r.request().url())
   if(u.origin!==origin||r.request().method()!=='GET')return r.fulfill({status:204})
   if(prod)return r.continue()
   const local=path.resolve('public','.'+decodeURIComponent(u.pathname))
   if(!local.startsWith(path.resolve('public')+path.sep)||!fs.existsSync(local)||!fs.statSync(local).isFile())return r.fulfill({status:404})
   return r.fulfill({path:local})
  })
  await p.goto(origin+(prod?'/consult':'/compare-app.html?desk=1&standalone=1'),{waitUntil:'domcontentloaded'})
  const f=prod?p.frameLocator('iframe[title="고객 맞춤 상담"]'):p
  const box=f.locator('#consult1100'),field=n=>f.locator('#fit-form [name="'+n+'"]')
  const tap=n=>box.getByRole('button',{name:n,exact:true}).click()
  const snap=async suffix=>{
   if(process.argv[2])await p.screenshot({path:path.join(process.argv[2],'v1100-'+width+suffix+'.png')})
  }
  await box.waitFor()
  await field('limit').fill('350')
  for(const name of ['교체','혼수','추가 구매','이사']){
   await tap(name)
   assert.equal(await field('limit').inputValue(),'350')
   assert(await box.locator('.flow-help').isVisible())
  }
  await tap('건너뛰기')
  assert(await box.locator('.flow-help').isHidden())
  await tap('이사')
  await field('reply').selectOption({label:'가격 부담'})
  await field('space').fill('1050')
  await box.locator('summary').click()
  await box.getByLabel('일정 확인').check()
  assert.match(await box.locator('.flow-review p').innerText(),/1050mm/)
  await box.evaluate(e=>window.scrollTo(0,0));await p.evaluate(()=>window.scrollTo(0,0));await p.waitForTimeout(250)
  assert(await box.evaluate(e=>e.ownerDocument.documentElement.scrollWidth<=innerWidth+1))
  await snap('')
  await f.locator('#fit-form button[type=submit]').click()
  await f.locator('.coach1100').waitFor()
  assert.match(await f.locator('.coach1100').innerText(),/새집.*예산/)
  assert.match(await box.locator('.flow-review p').innerText(),/검토 모델/)
  await snap('-result')
  await f.locator('#fit-ask').fill('테스트 자유 문장')
  await field('rival').fill('비공개 입력')
  await tap('잠시 보관')
  const saved=()=>p.evaluate(()=>sessionStorage.getItem('axhub.consult1100'))
  assert.doesNotMatch(await saved(),/테스트|비공개/)
  assert.equal(await field('limit').inputValue(),'')
  assert.equal(await f.locator('#fit-ask').inputValue(),'')
  await p.reload({waitUntil:'domcontentloaded'})
  await tap('이어서 상담')
  assert.equal(await field('limit').inputValue(),'350')
  assert.equal(await field('space').inputValue(),'1050')
  assert(await box.getByLabel('일정 확인').isChecked())
  assert.equal(await saved(),null)
  await tap('잠시 보관')
  await p.evaluate(()=>{const k='axhub.consult1100',d=JSON.parse(sessionStorage.getItem(k));d.at-=1800001;sessionStorage.setItem(k,JSON.stringify(d))})
  await tap('이어서 상담')
  assert.equal(await saved(),null)
  await field('limit').fill('210')
  await tap('잠시 보관')
  await p.evaluate(()=>sessionStorage.setItem('axhub_store','TEST2'))
  await tap('이어서 상담')
  assert.equal(await saved(),null)
  await field('limit').fill('300')
  await tap('잠시 보관')
  await tap('상담 종료')
  await p.waitForTimeout(550)
  assert.equal(await saved(),null)
  assert.equal(await field('limit').inputValue(),'')
  assert.deepEqual(errors,[])
  console.log(width,'상담·인계·복원·만료·매장 변경·종료 PASS')
  await p.close()
 }
}finally{await browser.close()}
