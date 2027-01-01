// Reviewed 2027-01-01 snapshot. Do not promote a future batch without a fresh policy review.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const root=process.argv[2]
const spec=require('../lib/subplan-spec.json')
assert(root,'Supply the local rental collector directory')
const dir=path.join(root,'data/raw_browser')
const read=f=>JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,''))
const rules=require(path.resolve(root,'src/rules.js')).makeRules(read(path.join(root,'config/config.json')))
const check=require('./lib/subplan-validate.cjs')
const entries=[],seen=new Set()
let groups=0, combos=0, affected=0, schedule=0, shorter=0
for(const name of fs.readdirSync(dir).filter(x=>x.endsWith('.json')).sort()){
  const file=path.join(dir,name)
  assert.equal(new Date(fs.statSync(file).mtimeMs+32400000).toISOString().slice(0,10),spec.asOf)
  const m=read(file)
  if(!m.rows?.length||m.noSubscription)continue
  assert(m.code&&!seen.has(m.code));seen.add(m.code)
  const max=Math.max(...m.rows.map(r=>r.months))
  const rows=m.rows.map(r=>{
    groups++
    assert(r.adv.length&&r.months>0&&r.months<=120)
    const errors=rules.checkRow(r)
    if(errors.length)affected++
    assert.equal(errors.length,r.adv.filter(a=>a.otherDcs.length).length)
    for(const msg of errors)assert.equal(msg,'새 할인 타입 NMON 발견 — 확인 필요')
    const advances=r.adv.map(a=>{
      combos++
      for(const v of [a.monthPrc,a.advPayAmt,a.advRate])assert(Number.isSafeInteger(v)&&v>=0)
      assert(a.monthPrc>0&&a.otherDcs.length<=1)
      const d=a.otherDcs[0]
      if(d){
        schedule++
        assert.equal(d.dcType,'NMON')
        assert(spec.nmonPolicyNos.includes(d.ssbPrmtPlcyNo))
        assert.equal(d.dcAplPrd,7);assert.equal(d.dcAplVal,50)
        assert.equal(d.dcAmtForCal,a.monthPrc/2)
        assert.equal(d.monthDcAmt,Math.ceil(a.monthPrc/220)*110)
        assert.equal(d.dcAmt,d.monthDcAmt*7)
        assert(d.monthDcAmt>0&&d.monthDcAmt<=a.monthPrc)
        if(r.months!==max)shorter++
      }
      // No schedule for shorter terms, device points, or unconfirmed categories.
      const applicable=d&&r.months===max&&['주방가전','리빙가전','TV·오디오'].includes(m.catName)
      return [a.advRate,a.monthPrc,a.advPayAmt,applicable?d.monthDcAmt:0]
    })
    return [r.months,r.svcTpCdNm+' · '+r.svcTpCd,r.svcTerm,advances]
  })
  if(check.eligible(m))entries.push([m.code,m.name,m.catName,rows])
}
assert.deepEqual(check.problems(entries),[])
assert.deepEqual({models:entries.length,groups,combos,affected,schedule,shorter},{models:spec.counts.models,...spec.raw})
assert.deepEqual(check.counts(entries),spec.counts)
console.log({models:entries.length,groups,combos,affected,schedule,shorter})
fs.writeFileSync('public'+spec.file,JSON.stringify(entries))
