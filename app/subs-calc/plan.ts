export type Plan = {
  label: string; months: string; monthly: string; advance: string; first: string
  special: boolean; from: string; to: string; rate: string
}

export function blank(): Plan {
  return {label:'',months:'',monthly:'',advance:'',first:'',special:false,from:'',to:'',rate:''}
}

export function calculate(p: Plan) {
  const term = Number(p.months)
  if (!/^\d{1,3}$/.test(p.months) || term<1 || term>120) return {error:'견적서의 전체 납부 회차를 입력하세요. (1~120회)'}
  const money = [p.monthly,p.advance||'0',p.first||p.monthly]
  if (p.special) money.push(p.rate)
  if (money.some(x=>!/^\d{1,10}$/.test(x)) || !Number(p.monthly)) return {error:'기본 월 납부액과 적용할 회차 금액을 원 단위 정수로 입력하세요.'}
  const [normal,upfront,first,reduced] = money.map(Number)
  const a=Number(p.from), b=Number(p.to)
  if(p.special && (!/^\d{1,3}$/.test(p.from)||!/^\d{1,3}$/.test(p.to)||a<1||a>b||b>term))
    return {error:'변경 구간은 계약 회차 안에서 시작과 끝을 순서대로 입력하세요.'}
  if(p.special && a===1 && p.first!=='') return {error:'첫 회 금액과 변경 구간이 겹칩니다. 한 곳에만 입력하세요.'}
  let total=upfront
  const rows=Array.from({length:term},(_,i)=>{
    const n=i+1
    const due=p.special && a<=n && n<=b?reduced:n===1?first:normal
    total+=due
    return {n,due,total}
  })
  return {total,rows,average:Math.round(total/term),upfront,term}
}
