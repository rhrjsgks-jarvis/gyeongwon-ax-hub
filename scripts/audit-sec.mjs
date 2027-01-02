import fs from 'node:fs'
const cats=JSON.parse(fs.readFileSync('scripts/fixtures/sec-catalog.json')).categories
if(!cats.some(c=>c.cat==='cooking'))cats.push({cat:'cooking',dispClsfNo:'36030000'})
const base='https://www.samsung.com/sec/'
const out={}
const queue=[...cats]
async function run(){while(queue.length){
 const {cat,dispClsfNo}=queue.shift()
 for(let attempt=0;attempt<2;attempt++){
 try{
 const page=async n=>{const url=base+'cxhr/pf/goodsList?dispClsfNo='+dispClsfNo+'&sortType=10&page='+n+'&rows=100'
 return await (await fetch(url,{headers:{Referer:base+cat+'/',Accept:'application/json','User-Agent':'Mozilla/5.0'},signal:AbortSignal.timeout(30000)})).json()
 }
 const j=await page(1)
 for(let n=2;n<=Math.ceil(j.count/100);n++){
   const next=await page(n)
   if(next.count!==j.count)throw Error('count changed')
   j.products.push(...next.products)
 }
 if(!j.count||j.products.length!==j.count)throw Error(j.products?.length+'/'+j.count)
 if(new Set(j.products.map(p=>p.goodsId)).size!==j.count)throw Error('duplicate page')
 out[cat]=j.products.map(p=>[p.mdlCode,p.mdlNm,p.goodsNm,p.saleStatCd,p.goodsPath,p.goodsDetailUrl,p.stockQty>0,p.thirdPartyYn])
 console.log(cat,j.count,new Set(j.products.map(p=>p.goodsId)).size)
 break
 }catch(e){console.log(cat,e.message)}
 }
 await new Promise(r=>setTimeout(r,400))
}
}
await Promise.all([run(),run(),run()])

if(!cats.every(c=>out[c.cat]?.length))throw Error('Incomplete Samsung listing')
const date=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'})
const local=new Set(JSON.parse(fs.readFileSync('public/search-index.json')).entries.filter(x=>x.m==='finder').map(x=>x.title.toUpperCase()))
const byCode=new Map()
for(const row of Object.values(out).flat()){
 const code=row[0].trim().toUpperCase()
 if(!code||!/^[-A-Za-z0-9_()./]+$/.test(row[5])||row[5].includes('..'))throw Error(code)
 if(!byCode.has(code))byCode.set(code,[])
 byCode.get(code).push(row)
}
const entries=[],extra=[],csv=[['대조일','모델코드','대조결과','상품 상태코드','상품명','공식 상세']]
for(const code of [...new Set([...local,...byCode.keys()])].sort()){
 const list=byCode.get(code)||[]
 const sorted=list.sort((a,b)=>score(b)-score(a))
 function score(row){return (row[3]==='12'&&row[6]?2:0)+Number(!/subs/i.test(row[5]))}
 const first=sorted[0]
 if(first){
   entries.push([code,[first[5],local.has(code)?'':first[2],first[3]==='12'&&first[6]]])
   if(!local.has(code))extra.push(code)
 }
 csv.push([date,code,!first?'목록 미일치':local.has(code)?'일치':'삼성닷컴만',[...new Set(list.map(r=>r[3]))].join('/'),first?.[2]||'',first?base+first[5]:''])
}
const json=(f,s)=>fs.writeFileSync(f,JSON.stringify(s)+'\n')
if(process.argv[2])fs.writeFileSync(process.argv[2],'\ufeff'+csv.map(row=>row.map(v=>'"'+String(v).replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"').join(',')).join('\r\n'))
json('lib/secListings.json',{date,models:Object.fromEntries(entries)})
json('lib/secExtra.json',extra)
console.log(date,entries.length,extra.length,entries.filter(x=>x[1][2]).length,entries.filter(x=>x[1][2]&&local.has(x[0])).length)
