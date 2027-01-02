import type {productFor} from './productData'

export const axes=['폭','높이','깊이']
type Product=NonNullable<ReturnType<typeof productFor>>
const clean=(s:string)=>s.replace(/<[^>]*>|&nbsp;/gi,' ').replace(/\s+/g,' ').trim()
const safe=(s:string)=>s.length>0&&s.length<=135&&!/₩|\d\s*(만|천|억)?\s*원|포인트|할인|출고가|견적|혜택|실구매|결제|카드사|캐시백|상담사|판매가|구독료|총액|납부|우위|원\/|요금|가격|비용|무이자|적립|지원금|쿠폰|https?:|@|01[016789][- ]?\d{3,4}[- ]?\d{4}/i.test(s)
export function sizes(key:string,value:string){
  const match=key.match(/^(?:(실내기|실외기|판넬|제품)\s*)?(?:(?:제품\s*)?(?:크기|치수)\s*(?:\(\s*(?:mm|㎜)\s*\))?\s*\(?)?(W\s*[×x*]\s*H\s*[×x*]\s*D|H\s*[×x*]\s*W\s*[×x*]\s*D|가로\s*[×x*]\s*(?:높이|세로)\s*[×x*]\s*깊이|폭\s*[×x*]\s*높이\s*[×x*]\s*깊이)(.*)$/i)
  if(!match||!/mm|㎜/i.test(key+value)||/cm|㎝|인치/i.test(key+value))return []
  const context=[match[1]==='제품'?'':match[1],match[3].replace(/\(?\s*(?:mm|㎜)\s*\)?/ig,'').replace(/^[)·\s]+/,'').trim()].filter(Boolean)
  return value.split(/\s*\/\s*/).flatMap(part=>{
    if(/\d,\d{1,2}(?!\d)/.test(part))return []
    const m=part.replace(/,/g,'').match(/^([^0-9]*?)(\d{2,4}(?:\.\d+)?)\s*[×x*]\s*(\d{2,4}(?:\.\d+)?)\s*[×x*]\s*(\d{2,4}(?:\.\d+)?)\s*(?:mm|㎜)?$/i)
    if(!m)return []
    const dims=m.slice(2).map(Number)
    if(/^H/i.test(match[2]))[dims[0],dims[1]]=[dims[1],dims[0]]
    return dims.every(n=>n>0)?[{label:[...context,m[1].replace(/[:：]\s*$/,'').trim()].filter(Boolean).join(' · ')||'제품 본체',dims}]:[]
  })
}
export function checkSpace(measured:string,d:number){
  if(!measured)return '미측정'
  const n=Number(measured)
  if(!Number.isFinite(n)||n<=0||n>99999)return '입력 확인'
  const delta=Math.round((n-d)*100)/100
  return delta===0?'여유 없음':Math.abs(delta)+' mm '+(delta<0?'부족':'차이')
}
export function guideFor(p:Product){
  const spec=p.spec.map(r=>r.map(clean)).filter(r=>safe(r.join(' ')))
  const dimensions=spec.filter(([k])=>!/포장/.test(k)&&/H.*W.*D|W.*H.*D|크기|치수|폭.*높이|사이즈/i.test(k))
  const dimensionKeys=new Set(dimensions.map(([k])=>k))
  const facts=spec.filter(([k])=>!dimensionKeys.has(k)&&/제품 타입|설치 타입|용량|무게|소비전력|색상|해상도|에너지|디스플레이|화면 크기|냉방면적|청정면적|기능|^종류$|^모델번호$|^화면$|배터리|^구분$|호환|^제품명$|대상모델|^타입$|실내기명|실외기명|장착 방식|설치 가능 TV|^제품$|^제품군$|^제품 \(가로/.test(k))
  const checks=p.install.map(i=>({title:clean(i.title),checks:i.checks.map(clean).filter(safe)})).filter(i=>safe(i.title)&&i.checks.length)
  const note=p.accessory?'호환 본체의 모델명과 구성품을 대조하세요.':
    /스마트폰|태블릿|갤럭시|노트북|버즈|워치/.test(p.cat)?'연결 기기와 운영체제의 호환 여부, 충전기와 케이블 구성을 확인하세요.':
    /냉장|김치/.test(p.cat)?'문을 열 공간과 후면 환기, 장 깊이 및 반입 동선을 확인하세요.':
    /건조|세탁|식기|정수/.test(p.cat)?'급수·배수 위치, 수평과 전원, 문 열림 공간을 확인하세요. 직렬 설치는 호환 확인이 필요합니다.':
    /TV|모니터/.test(p.cat)?'받침대 폭과 단자 위치를 확인하세요. 벽걸이는 벽체와 브래킷을 확인하세요.':
    /에어컨/.test(p.cat)?'실외기 위치와 배관, 전원은 설치 기사와 확인하세요.':
    '사용 장소와 연결 기기, 구성품의 호환 여부를 확인하세요.'
  return {manuals:p.manuals,model:p.e.title,cat:p.cat,features:(p.d?.on||[]).map(clean).filter(safe).slice(0,4),
    facts:facts.slice(0,p.e.i<0?4:5),dimensions:dimensions.slice(0,3),variants:dimensions.flatMap(([k,v])=>sizes(k,v)),
    checks,note}
}
export type Sheet=ReturnType<typeof guideFor>
