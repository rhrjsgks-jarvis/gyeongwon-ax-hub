import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
const read=f=>readFileSync('public/'+f,'utf8')
const core=JSON.parse(read('finder-core.json'))
const finder=JSON.parse(read('finder-app.html').split('let PRODUCTS = ')[1].split(/;\s*const HARMAN_PRODUCTS/)[0])
const install=JSON.parse(read('compare-app.html').split('const models755=')[1].split(/;\s*function model755/)[0])
const browser=await chromium.launch({channel:'chrome'})
try{
 const page=await browser.newPage()
 await page.route('https://**/*',r=>r.abort())
 await page.goto(pathToFileURL(resolve('public/compare-app.html')).href)
 const {rows,drift}=await page.evaluate(()=>{
   const rows=catalogRows()
   return {rows:rows.map(({m,name,cat,brand})=>({name,cat,brand,s:m.specs,code:manufacturerRecords[name]?.[1],flags:m.on.filter(x=>inflated875.test(x))})),
    drift:rows.filter(({m,name})=>verified875[name]&&(!official835(m)||checkedKeys835(m).length!==Object.keys(verified875[name][1]).length)).map(x=>x.name)}
 })
 assert.deepEqual(drift,[])
 const dims=x=>String(x).replaceAll(',','').split(/\s*[×xX]\s*/).map(Number)
 const issues=[]
 let compared=0,linked=0
 for(const {name,brand,cat,s,code,flags} of rows){
   if(flags.length)console.warn('표현 확인',name,flags)
   if(brand!=='삼성')continue
   const id=name.split(/[^A-Z0-9-]+/).find(x=>Object.hasOwn(install,x))||code||name.split(' ').at(-1)
   const ref=install[id]?.[0]
   if(!ref)continue
   linked++
   const check=(a,b,src)=>{compared++;if(JSON.stringify(a)!==JSON.stringify(b))issues.push({id,src,a,b})}
   const raw=s.dim||s.size
   if(typeof raw==='string'&&raw.includes('×')){
     const [w,h,d]=dims(raw)
     const expected=id==='KMR85RH95AFXKR'?[1880.6,1077,29.9]:ref
     check(cat==='인덕션'?[w,d,h]:[w,h,d],expected,'비교')
   }
   for(const pool of [finder,core]){
     const rec=pool.find(x=>x.model===id)
     if(!rec)continue
     for(const [label,value] of rec.fx||[]){
       if(/W×H×D/.test(label)&&!label.includes('제외')&&dims(value).length===3)check(dims(value),ref,'모델파인더')
       if(s.cutout&&label.includes('타공'))check(dims(value),dims(s.cutout),'타공')
     }
   }
 }
 assert(linked>=30&&compared>=40)
 assert.deepEqual(issues,[])
 console.log({linked,compared},'ALL PASS')
}finally{await browser.close()}
