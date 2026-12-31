const { chromium } = require('playwright')
const assert = require('node:assert/strict')
;(async () => {
  const browser = await chromium.launch(process.env.CHROME ? {channel:'chrome'} : {})
  try {
    const page = await browser.newPage({timezoneId:'America/New_York',serviceWorkers:'block'})
    const errors=[]
    page.on('pageerror', e=>errors.push(e.message))
    await page.route('**/*',r=>{
      const u=new URL(r.request().url())
      if(u.origin!=='http://localhost:34123'||u.pathname.includes('..'))return r.abort()
      return r.fulfill({path:'public'+u.pathname}).catch(()=>r.abort())
    })
    await page.clock.install({time:new Date('2026-12-31T14:59:00Z')})
    await page.goto('http://localhost:34123/care-app.html')
    await page.clock.pauseAt(new Date('2026-12-31T14:59:59Z'))
    const pane=page.locator('#bluepassPane')
    assert.match(await pane.innerText(),/다품목 구독 할인/)
    assert(await page.evaluate(()=>!!bluepassShareBuild()))
    await page.evaluate(()=>{curCat=pickedCat='ai2_book6';render()})
    assert.match(await page.locator('#body').textContent(),/선납 할인율/)
    await page.clock.runFor(1001)
    assert.match(await pane.innerText(),/신규 계약 혜택 확인 중/)
    assert.doesNotMatch(await pane.innerText(),/%|2026.12/)
    assert.equal(await page.evaluate(()=>bluepassShareBuild()),null)
    assert.doesNotMatch(await page.locator('#body').textContent(),/선납 할인율|제휴카드 6종/)
    for(const [width,height] of [[1280,800],[800,1280],[390,844]]){
      await page.setViewportSize({width,height})
      assert(await pane.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
      if(process.argv[2])await page.screenshot({path:process.argv[2]+'/jan-care-'+width+'.png'})
    }
    await page.reload()
    assert.match(await pane.innerText(),/신규 계약 혜택 확인 중/)
    assert.deepEqual(errors,[])
    console.log('KST rollover PASS')
  } finally { await browser.close() }
})()
