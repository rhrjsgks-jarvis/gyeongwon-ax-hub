import {useState,useEffect,useMemo} from 'react'
import {useToday} from '@/lib/useToday'
import {blank,type Plan} from './plan'
import {policyUsable} from '@/lib/subsPolicy'
import spec from '@/lib/subplan-spec.json'
import css from './plan.module.css'

type Option=[number,number,number,number]
type Row=[number,string,number,Option[]]
type Model=[string,string,string,Row[]]
const won=(v:number)=>v.toLocaleString('ko-KR')+'원'
const norm=(v:string)=>v.toUpperCase().replace(/[\s-]/g,'')

export default function Catalog({apply}:{apply:(p:Plan,index:number)=>void}){
  const [data,load]=useState<Model[]>([])
  const [error,fail]=useState(false)
  const [open,toggle]=useState(false)
  const [q,query]=useState('')
  const [code,choose]=useState('')
  const [idx,row]=useState(0)
  const [promo,check]=useState(false)
  const today=useToday()
  useEffect(()=>{
    const item=new URLSearchParams(location.search).get('item')
    if(item||new URLSearchParams(location.search).has("catalog")){toggle(true)}
    if(item){query(item.slice(0,80));toggle(true)}
  },[])
  useEffect(()=>{
    if(!open||data.length)return
    const controller=new AbortController()
    fail(false)
    fetch(spec.file,{signal:controller.signal}).then(r=>r.json()).then(models=>{
      if(!Array.isArray(models)||models.length!==spec.counts.models)throw Error()
      load(models)
    }).catch(()=>{if(!controller.signal.aborted)fail(true)})
    return ()=>controller.abort()
  },[open,data.length])
  const term=norm(q)
  const allowed=today>=spec.validFrom&&today<=spec.validUntil
  const searchable=useMemo(()=>data.map(m=>({m,key:norm(m.slice(0,3).join(' ')),token:norm(m[0])})),[data])
  const matches=useMemo(()=>open&&allowed?searchable.filter(({key,token})=>key.includes(term)||term.includes(token)).map(({m})=>m):[],[open,allowed,searchable,term])
  const exact=matches.filter(m=>norm(m[0])===term)
  const current=code||matches.find(m=>m[0].toUpperCase()===q.trim().toUpperCase())?.[0]||(exact.length===1?exact[0][0]:'')
  const model=matches.find(m=>m[0]===current)
  const active=model?.[3][idx]
  // 회차 할인은 근거 원장에서 계약일 기준이 확인된 동안에만 고를 수 있다(lib/subsPolicy.ts)
  const eligible=allowed&&policyUsable('festa-nmon',today)&&active?.[3].some(o=>o[3]>0)
  return <div className={css.catalog}>
    <button type="button" aria-expanded={open} onClick={()=>toggle(!open)}>{open?'모델 선택 접기 ↑':'모델별 구독료 · 선납 비교 열기 ↓'}</button>
    {open&&<>
      <p>삼성닷컴 {spec.asOf.replace(/-/g,'.')} 판매 중 확인 · {spec.counts.models}개 모델 · 상담용 참고액입니다. 매장 견적과 대조하세요. 카드·포인트와 다품목·추가 구독 할인은 합산하지 않습니다.</p>
      {!allowed&&<p>자료 적용 기간이 지났습니다. 새 견적을 직접 입력하세요.</p>}
      {!allowed?null:error?<p>자료를 읽지 못했습니다. 접었다가 다시 열어 주세요.</p>:!data.length?<p>모델을 불러오는 중입니다.</p>:<>
        <input aria-label="구독 모델 검색" type="search" value={q} placeholder="품목 또는 모델 코드 검색" onChange={e=>{query(e.target.value);choose('');row(0);check(false)}}/>
        {term&&!matches.length&&<p role="status">이 모델은 삼성닷컴 판매 중 구독 목록에 없어 새 구독 견적에는 쓸 수 없습니다. 이미 계약한 건은 아래 칸에 계약서 금액을 직접 입력해 확인하세요.</p>}
        <div className={css.fields}>
          <label>모델 선택 · {matches.length}개<select value={current} onChange={e=>{choose(e.target.value);row(0);check(false)}}>
            <option value="">제품을 선택하세요</option>{term&&matches.length===0&&<option disabled>운영 목록에 없는 모델입니다</option>}{matches.slice(0,80).map(m=><option key={m[0]} value={m[0]}>{m[0]} · {m[1]}</option>)}
          </select>{matches.length>80&&<small>상위 80개 표시 · 검색어를 더 입력해 주세요.</small>}</label>
          <label>기간 · 케어 서비스<select aria-label="기간 및 케어" disabled={!model} value={idx} onChange={e=>{row(Number(e.target.value));check(false)}}>
            {model?.[3].map(([term,svc,cycle],i)=><option value={i} key={i}>{term}개월 · {svc}{cycle?' · '+cycle+'개월 주기':''}</option>)}
          </select></label>
        </div>
        {model&&active&&<>
          {eligible?<label className={css.check}><input type="checkbox" checked={promo} onChange={e=>check(e.target.checked)}/>1월 행사 모델·최장 기간·매장 적용을 확인했습니다. 2~8회차 할인 적용</label>:<small>회차 할인 미적용 · 행사 대상과 최장 기간을 확인하세요. 갤럭시북·탭의 포인트는 납부액에서 빼지 않습니다.</small>}
          {active[3].map(([pct,monthly,advance,discount])=>{
            const reduction=eligible&&promo?discount:0
            const total=advance+monthly*active[0]-reduction*7
            // 선납 없음(0%)과 같은 조건으로 견준 총액 — 회차 할인도 같은 쪽 값으로
            const zero=active[3].find(o=>o[0]===0)
            const base=zero?zero[1]*active[0]-(eligible&&promo?zero[3]:0)*7:0
            const plan={...blank(),label:model[0]+' · '+active[1]+(active[2]?' '+active[2]+'개월':'')+' · 선납 '+pct+'%',months:String(active[0]),monthly:String(monthly),advance:String(advance),special:!!reduction,from:'2',to:'8',rate:String(monthly-reduction)}
            return <div className={css.choice} key={pct}>
              <b>선납 {pct}%　{won(advance)}</b><span>월 {won(monthly)}{reduction>0&&<small>2~8회 {won(monthly-reduction)}</small>}</span>
              <strong>총 {won(total)}{pct>0&&base>total&&<small>　선납 없음보다 {won(base-total)} 적음</small>}</strong>
              <div className={css.actions}>{['A안','B안'].map((name,i)=><button disabled={!allowed} key={name} onClick={()=>apply(plan,i)}>{name} 적용</button>)}</div>
            </div>
          })}
        </>}
      </>}
    </>}
  </div>
}
