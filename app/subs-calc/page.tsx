'use client'

import { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import AppsScriptCalc from '@/components/AppsScriptCalc'
import { CALC_APPS, calcUrl, SUBS_NOTICE } from '@/lib/calcApps'
import { logOnce } from '@/lib/logEvent'
import { blank, calculate, type Plan } from './plan'
import {useToday} from '@/lib/useToday'
import Catalog from './Catalog'
import spec from '@/lib/subplan-spec.json'
import {bundleGuide,bundleReview,cardChecks,type Tri} from '@/lib/subsPolicy'
import css from './plan.module.css'

const won=(v:number)=>v.toLocaleString('ko-KR')+'원'
const titles={months:'전체 회차',monthly:'기본 월 납부액',advance:'별도 선납금',first:'첫 회 납부액',from:'시작 회차',to:'종료 회차',rate:'변경 월 납부액'}

function Checklist(){
  const today=useToday()
  const [contract,date]=useState('')
  const [payment,pay]=useState('')
  const [kind,select]=useState('')
  const [count,change]=useState('')
  const [same,order]=useState<Tri>('')
  const [prior,autoPay]=useState<Tri>('')
  const [cancel,cancelled]=useState<Tri>('')
  const invalid=payment&&contract&&payment<contract
  // 날짜 기준은 근거 원장에서 읽는다(lib/subsPolicy.ts) — 달이 바뀌면 원장만 고친다. 금액은 여기서 다루지 않는다
  const guide=invalid?[]:bundleGuide(today,contract,kind,count,same)
  const cards=useMemo(()=>today?cardChecks({contract,firstPay:payment,priorAutoPay:prior,recentCancel:cancel}):[],[today,contract,payment,prior,cancel])
  const word={ok:'해당',no:'해당 안 됨',ask:'확인 필요',unverified:'원문 확인 중'}
  const tone={ok:'#0a7a3d',no:'#b42318',ask:'#8a5a00',unverified:'#5b6476'}
  const tri=(v:Tri,set:(v:Tri)=>void,label:string)=><label>{label}<select value={v} onChange={e=>set(e.target.value as Tri)}>
    <option value="">확인 중</option><option value="no">없음</option><option value="yes">있음</option></select></label>
  return <details className={css.catalog}>
    <summary style={{cursor:'pointer'}}>계약일 · 첫 결제일 · 카드별 조건 · 중복 할인 확인</summary>
    <div className={css.fields}>
      <label>신규 계약일<input type="date" value={contract} onChange={e=>{date(e.target.value);order('')}}/></label>
      <label>첫 정기 결제일<input type="date" value={payment} min={contract||undefined} onChange={e=>pay(e.target.value)}/></label>
      {tri(prior,autoPay,'그 카드로 구독 정기결제 이력')}
      {tri(cancel,cancelled,'직전 1년 그 카드 해지·탈회')}
      <label>구독 이력<select value={kind} onChange={e=>{select(e.target.value);order('')}}>
        <option value="">확인 중</option><option value="new">최초 구독</option><option value="existing">기존 구독 중</option>
      </select></label>
      <label>구독 제품 수<select value={count} onChange={e=>{change(e.target.value);order('')}}>
        <option value="">확인 중</option>
        <option value="1">1대</option><option value="2">2대 이상</option>
      </select></label>
      {kind==='new'&&count==='2'&&<label>동일 주문번호<select value={same} onChange={e=>order(e.target.value as Tri)}>
        <option value="">확인 중</option><option value="yes">같은 주문번호</option><option value="no">서로 다른 주문번호</option>
      </select></label>}
    </div>
    <div aria-live="polite">
      <p><strong>다품목·추가 구독 할인 미반영</strong> · 동시구매 포인트는 확인 중입니다.</p>
      {!invalid&&<p>{bundleReview(kind,count,same)}</p>}
      {guide.length>0&&<div className={css.bundle}>
        <strong>2027년 1월 · {kind==='new'?'신규 다품목':'기존 고객 추가 구독'} 기준</strong>
        {guide.map(text=><div key={text}>{text}</div>)}
        <small>스마트폰 제외 · 모니터는 모델별 구간 확인 · 중도 해지 시 할인액이 회수될 수 있습니다.</small>
        <a href="https://www.samsung.com/sec/event/samsungsale/2701/" target="_blank" rel="noopener noreferrer">공식 행사 유의사항 ↗</a>
      </div>}
      {invalid&&<p style={{color:tone.no,fontWeight:700}}>첫 정기 결제일이 계약일보다 빠릅니다. 날짜를 다시 확인하세요.</p>}
      <table aria-label="카드사별 행사 조건 확인" style={{textAlign:'left'}}><thead><tr><th>카드 행사</th><th>판정</th><th>이유 · 더 확인할 것</th></tr></thead>
      <tbody>{cards.map(c=><tr key={c.id}><td>{c.name}</td><td style={{color:tone[c.state],fontWeight:700,whiteSpace:'nowrap'}}>{word[c.state]}</td>
        <td>{c.why.length?c.why.join(' · '):'날짜·이력 조건에 맞습니다. 전월 실적 등 카드사 조건은 별도입니다.'}</td></tr>)}</tbody></table>
      <small>「확인 필요」는 아직 넣지 않은 항목이 있다는 뜻이고 「해당 안 됨」과 다릅니다. 계약 월과 첫 결제 월이 달라도 기준 안이면 해당합니다. 할인 금액은 이 표에 싣지 않습니다.</small>
    </div>
    <p>선납은 요금표에 반영됩니다. 위 선택은 계산액에 영향을 주지 않습니다. 멤버십 포인트는 지급 기준과 시점이 따로 정해지며 납부액에서 빼지 않습니다.</p>
    <p><a href="https://www.samsung.com/sec/ai-subs/guide/" target="_blank" rel="noopener noreferrer">삼성닷컴 조건 확인 ↗</a></p>
  </details>
}

export default function SubsCalcPage(){
  const today=useToday()
  const [plans,set]=useState([blank(),blank()])
  const [both,compare]=useState(false)
  const [embed,show]=useState(false)
  const [purchase,buy]=useState('')
  const [at,move]=useState(1)
  useEffect(()=>{logOnce('subsCalc','page_view')},[])
  const visible=plans.slice(0,both?2:1)
  const results=visible.map(calculate)
  const [a,b]=results
  const limit=Math.max(...results.map(r=>r.term||1))
  const peak=Math.max(1,...results.map(r=>Math.max(0,...(r.rows||[]).map(y=>y.due))))
  const month=Math.min(at,limit)
  const [session,clear]=useState(0)
  const [notice,notify]=useState('')
  function apply(plan:Plan,i:number){
    if(JSON.stringify(plans[i])!==JSON.stringify(blank())&&!confirm((i?'B':'A')+'안의 입력값을 선택한 조건으로 바꿀까요?'))return
    set(prev=>prev.map((p,j)=>i===j?plan:p))
    if(i)compare(true)
    notify((i?'B':'A')+'안에 적용했습니다. '+plan.label+(plan.special?' · 2~8회 할인':' · 기본 요금'))
  }
  const reset=()=>{if(window.confirm('두 안의 입력값을 모두 지울까요?')){set([blank(),blank()]);compare(false);move(1);buy('');clear(x=>x+1);notify('');history.replaceState(history.state,'',location.pathname)}}
  return <main className={css.page}>
    <div className={css.head}><div><small>상담사용　/　견적 비교</small><h1>구독계산기</h1><small>{today>=spec.validFrom&&today<=spec.validUntil?'모델 요금표 · '+Number(spec.asOf.slice(0,4))+'년 '+Number(spec.asOf.slice(5,7))+'월 자료':'당월 요금표 확인 중'}</small></div>
      <div className={css.actions}><Link href="/care" target="_blank">구독 정책 ↗</Link>
      <button onClick={()=>{if(confirm(SUBS_NOTICE+'\n모델별 계산기를 새 창에서 여시겠습니까?'))window.open(calcUrl(CALC_APPS['/subs-calc'].url),'_blank','noopener')}}>카드 추천 · 모델별 계산기 ↗</button>
      <button onClick={()=>show(!embed)}>{embed?'비교로 돌아가기':'카드 추천 계산기 열기'}</button></div>
    </div>
    {embed?<div style={{margin:24}}><AppsScriptCalc route="/subs-calc"/></div>:<>
    <Checklist key={session}/>
    <Catalog key={session} apply={apply}/>
    {notice&&<p className={css.delta} role="status">{notice}</p>}
    <p className={css.note}>견적서의 선납 반영 후 월 납부액을 입력하세요. 선납금은 한 번만 더합니다. 다품목·추가 구독 할인, 카드 할인과 포인트는 자동 차감하지 않습니다.</p>
    <div className={css.head}><div className={css.actions}>
      <button aria-pressed={!both} onClick={()=>compare(false)}>한 가지 안</button>
      <button aria-pressed={both} onClick={()=>compare(true)}>두 가지 안 비교</button>
      {both&&<button onClick={()=>{if(JSON.stringify(plans[1])===JSON.stringify(blank())||confirm('B안에 A안을 덮어쓸까요?'))set([plans[0],{...plans[0]}])}}>A안 → B안 복사</button>}
    </div><button onClick={reset}>전체 초기화</button></div>
    <div className={css.grid}>
    {visible.map((p,i)=>{
      const r=results[i]

      function change(patch:Partial<Plan>){notify('');set(prev=>prev.map((v,j)=>j===i?{...v,...patch}:v))}
      function field(key:keyof typeof titles,placeholder=''){
        const number=['months','from','to'].includes(key)
        return <label>{titles[key]}<span><input inputMode="numeric" autoComplete="off" value={number?p[key]:p[key].replace(/\B(?=(\d{3})+(?!\d))/g,',')} placeholder={placeholder}
          onChange={e=>{const raw=e.target.value.replace(/,/g,'');if(/^\d*$/.test(raw))change({[key]:raw})}}/>{number?'회':'원'}</span></label>
      }
      return <section key={i} aria-label={i?'B안':'A안'}>
        <div className={css.title}><b>{i?'B안':'A안'}</b><input value={p.label} aria-label="제품명 또는 모델명" maxLength={60} placeholder="제품명 또는 모델명 (선택)" onChange={e=>change({label:e.target.value})}/></div>
        <div className={css.result} role="status">{r.rows?<><div>입력 기준 총 납부액 <strong>{won(r.total)}</strong></div>
        <div>선납 포함 월평균 <b>{won(r.average)}</b></div>
        <small>선납 {won(r.upfront)} + {r.term}회 납부 {won(r.total-r.upfront)}</small></>:r.error}</div>
        {r.rows&&<div className={css.strip} aria-label="회차별 납부액 그래프" title="회차별 납부액 · 두 안 공통 눈금">{r.rows.map(x=><i key={x.n} title={x.n+'회 '+won(x.due)} style={{height:Math.max(4,100*x.due/peak)+'%'}}/>)}</div>}
        <div className={css.fields}>{field('months','필수')}{field('monthly','필수')}{field('advance','0')}{field('first','기본 월액')}</div>
        <label className={css.check}><input type="checkbox" checked={p.special} onChange={e=>change({special:e.target.checked})}/>특정 회차에 다른 금액 적용</label>
        {p.special&&<><div className={css.fields}>{field('from')}{field('to')}{field('rate','확인된 금액')}</div><small>해당 회차에는 기본 월액 대신 이 금액을 적용합니다. 포인트 지급은 제외하세요.</small></>}
      </section>
    })}
    </div>
    {a.rows&&b?.rows&&<p className={css.delta}>{a.term!==b.term?'계약 기간이 달라 동일 회차의 누적액을 먼저 확인하세요.':a.total===b.total?'두 안의 총 납부액이 같습니다.':(a.total<b.total?'A안':'B안')+'의 총 납부액이 '+won(Math.abs(a.total-b.total))+' 적습니다.'}</p>}
    {results.some(r=>r.rows)&&<section>
    <h2>회차별 납부 흐름</h2>
    <label>{month}회차까지 누적 납부액<input type="range" aria-label="비교 회차" min={1} max={limit} value={month} onChange={e=>move(Number(e.target.value))}/></label>
    {results.map((r,i)=>r.rows&&<p key={i}>{i?'B':'A'}안　{month>r.term?'계약 종료': '이번 회차 '+won(r.rows[month-1].due)}　<b>누적 {won(r.rows[Math.min(month,r.term)-1].total)}</b></p>)}
    <details><summary>전체 회차표 보기</summary><table><thead><tr><th>회차</th>{results.map((_,i)=><th key={i}>{i?'B':'A'}안 납부 / 누적</th>)}</tr></thead>
    <tbody>{Array.from({length:limit},(_,n)=><tr key={n}><td>{n+1}</td>{results.map((r,i)=>{const row=r.rows?.[n];return <td key={i}>{row?won(row.due)+' / '+won(row.total):'—'}</td>})}</tr>)}</tbody></table></details>
    <label>일반 구매 비교액 (선택, 원)<input inputMode="numeric" value={purchase.replace(/\B(?=(\d{3})+(?!\d))/g,',')} onChange={e=>{const raw=e.target.value.replace(/,/g,'');if(/^\d{0,11}$/.test(raw))buy(raw)}}/></label>
    {Number(purchase)>0&&results.map((r,i)=>r.rows&&<p key={i}>{i?'B안':'A안'} 총액은 일반 구매 대비 {r.total===Number(purchase)?'동일':won(Math.abs(r.total-Number(purchase)))+(r.total>Number(purchase)?' 높음':' 낮음')}</p>)}
    </section>}
    <small>매장 상담용 단순 합계입니다. 케어 범위·소유권·중도 해지 조건은 별도로 확인하세요. 입력값은 이 화면을 벗어나면 사라집니다.</small>
    </>}
  </main>
}
