import assert from 'node:assert/strict'
import {blank,calculate} from '../app/subs-calc/plan.ts'
const p={...blank(),months:'72',monthly:'50000',advance:'200000',first:'30000',special:true,from:'2',to:'8',rate:'25000'}
const r=calculate(p)
assert.equal(r.total,3605000)
assert.equal(r.rows[7].total,405000)
assert.equal(r.rows[8].due,50000)
assert.equal(calculate({...p,special:false}).total,3780000)
assert.equal(calculate({...p,rate:'0'}).total,3430000)
for(const patch of [{from:'1'},{from:'9'},{to:'73'},{monthly:'-1'},{first:'2.1'},{months:'0'},{months:'121'},{rate:''}])assert(calculate({...p,...patch}).error)
console.log('plan PASS')
