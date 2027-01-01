// 구독 요금표(public/subplan-*.json)에 들어갈 수 있는 모델과 행의 조건 — 빌드와 검사가 같은 함수를 쓴다.
// 형식: [code, name, cat, [[months, "서비스명 · 코드", cycle, [[선납률, 월납, 선납금, 회차월감액]…]]…]]
const isInt=v=>Number.isSafeInteger(v)&&v>=0
// 신규 구독 선택에 올릴 수 있는가 — 상품 상세의 판매 상태가 **문자열 '12'** 이고 요금 행이 있어야 한다.
// 숫자 12·'13'·누락은 통과시키지 않는다(목록의 saleStat 은 상세와 달라 쓰지 않는다).
exports.eligible=m=>!!m&&m.meta?.saleStatCd==='12'&&!m.noSubscription&&Array.isArray(m.rows)&&m.rows.length>0&&typeof m.code==='string'&&m.code.length>0
// 산출물 전체를 훑어 문제를 글로 돌려준다(빈 배열이면 통과).
exports.problems=entries=>{
  const out=[],seen=new Set()
  if(!Array.isArray(entries))return ['배열이 아님']
  for(const e of entries){
    const [code,name,cat,rows]=Array.isArray(e)?e:[]
    const at=String(code)
    if(typeof code!=='string'||!code||code!==code.trim())out.push(at+': 모델 코드 없음/공백')
    if(seen.has(code))out.push(at+': 모델 코드 중복');seen.add(code)
    if(typeof name!=='string'||!name||typeof cat!=='string'||!cat)out.push(at+': 이름·분류 없음')
    if(!Array.isArray(rows)||!rows.length){out.push(at+': 요금 행 없음');continue}
    const keys=new Set()
    for(const r of rows){
      const [months,svc,cycle,opts]=Array.isArray(r)?r:[]
      const key=months+'|'+svc+'|'+cycle
      if(keys.has(key))out.push(at+': 같은 기간·서비스·주기 행 중복 '+key);keys.add(key)
      if(!Number.isInteger(months)||months<1||months>120)out.push(at+': 기간 범위 밖 '+months)
      if(typeof svc!=='string'||!svc.includes(' · '))out.push(at+': 서비스 표기 없음')
      if(!Array.isArray(opts)||!opts.length){out.push(at+': 선납 옵션 없음 '+key);continue}
      const rates=new Set()
      for(const o of opts){
        const [rate,monthly,advance,cut]=Array.isArray(o)?o:[]
        if(rates.has(rate))out.push(at+': 같은 선납률 중복 '+key+' '+rate);rates.add(rate)
        if(![rate,monthly,advance,cut].every(isInt)||o.length!==4)out.push(at+': 금액이 0 이상 정수가 아님 '+key)
        else{
          if(monthly<=0)out.push(at+': 월 납부액 0 '+key)
          if(rate>100||(rate===0)!==(advance===0))out.push(at+': 선납률과 선납금이 어긋남 '+key+' '+rate+'%/'+advance)
          if(cut>monthly)out.push(at+': 회차 감액이 월 납부액보다 큼 '+key)
        }
      }
    }
  }
  return out
}
exports.counts=entries=>{let rows=0,options=0,cut=0;for(const e of entries)for(const r of e[3]){rows++;for(const o of r[3]){options++;if(o[3]>0)cut++}}return {models:entries.length,rows,options,cut}}
