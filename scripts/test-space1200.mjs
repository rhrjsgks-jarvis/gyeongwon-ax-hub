import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import path from 'node:path'
const [, ,base,out]=process.argv
const b=await chromium.launch(process.env.CHROME?{channel:'chrome'}:{})
try {
 for(const fail of [true,false]){
  const p=await b.newPage({serviceWorkers:'block',hasTouch:true,viewport:{width:1280,height:800}})
  let count=0
  await p.route('**/vendor/three/three.js',r=>{count++;return fail?r.abort():r.continue()})
  await p.goto(base+'/place-app.html')
  await p.waitForFunction(()=>window.__place?.makeBoxRoom && window.load3D,{},{timeout:8000})
  assert.equal(count,0)
  const dims=await p.evaluate(()=>{window.__place.makeBoxRoom(4200,3600);return window.__place.state.boxDims})
  assert.ok(dims)
  await p.evaluate(async()=>{const a=window.__place;await Promise.all([a.open3D(),a.open3D()])})
  assert.equal(count,1)
  assert.equal(await p.evaluate(()=>!!window.Place3D?.isOpen),!fail)
  assert.equal(await p.locator('#btn-3d').isDisabled(),false)
  if(!fail){
   await p.waitForSelector('#cv3',{timeout:5000})
   if(out) await p.screenshot({path:path.join(out,'space1200.png')})
   await p.evaluate(()=>window.Place3D.close())
   await p.evaluate(()=>window.__place.open3D())
   await p.evaluate(()=>document.getElementById('cv3').dispatchEvent(new Event('webglcontextlost',{cancelable:true})))
   assert.equal(await p.evaluate(()=>window.Place3D.isOpen),false)
  }
  assert.deepEqual(await p.evaluate(()=>window.__place.state.boxDims),dims)
  console.log('PASS',fail?'fallback':'open, close, reopen, context loss',dims)
  await p.close()
 }
}finally{await b.close()}
