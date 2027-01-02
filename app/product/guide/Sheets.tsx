'use client'
import {useState} from 'react'
import Link from 'next/link'
import {axes,checkSpace,type Sheet} from '@/lib/customerGuide'
import s from './sheet.module.css'

function Outline({dims}:{dims:number[]}){
  const [w,h,d]=dims
  const scale=Math.min(175/Math.max(w,d),110/h)
  return <svg className={s.diagram} viewBox="0 0 540 164" role="img" aria-label="제품 외곽 치수 참고도">
    {[w,d].map((length,i)=>{
      const center=i?405:135,top=126-h*scale
      return <g key={i} fill="currentColor" textAnchor="middle" fontSize={13}>
        <rect x={center-length*scale/2} y={top} width={length*scale} height={h*scale} fill="none" stroke="currentColor" strokeWidth={1.5}/>
        <text x={center} y={top+h*scale/2+4}>{i?'측면':'정면'}</text>
        <text x={center} y={149}>{i?'깊이':'폭'} {length} mm</text>
        <text transform={'translate('+(center-105)+' 75) rotate(-90)'}>높이 {h} mm</text>
      </g>
    })}
  </svg>
}

function SheetView({item,index,count}:{item:Sheet,index:number,count:number}){
  const [variant,pick]=useState(item.variants.length===1?0:-1)
  const [style,choose]=useState(-1)
  const [values,set]=useState<string[]>([])
  const [done,mark]=useState<number[]>([])
  const size=item.variants[variant]
  const check=item.checks[style]
  const tasks=[item.note,...(check?.checks||[])]
  const clear=()=>{pick(item.variants.length===1?0:-1);choose(-1);set([]);mark([])}
  return <article className={s.sheet}>
    <header><div><small>제품 사용 · 설치 안내　/　{item.cat}</small><h2>{item.model}</h2></div><strong>{index+1} / {count}</strong></header>
    <div className={s.tools}><Link prefetch={false} href={'/product?model='+encodeURIComponent(item.model)}>제품 상세로</Link>
      <button onClick={clear}>이 제품 초기화</button></div>
    {item.manuals.length>0&&<div className={s.tools}>{item.manuals.map((url,i)=>
      <a href={url} key={url} target="_blank" rel="noopener noreferrer">삼성 공식 설치 가이드 {i+1} · PDF ↗</a>)}</div>}
    <h3>주요 사양과 기능</h3>
    <dl>{[...item.dimensions,...item.facts].map(([k,v],i)=><div key={i}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    {item.features.length>0&&<p>{item.features.join(' · ')}</p>}
    {!item.facts.length&&!item.features.length&&<p>세부 기능은 해당 모델의 사용설명서를 확인하세요.</p>}
    {!!item.variants.length&&<>
      <h3>설치 공간 실측 <small>단위 mm</small></h3>
      {item.variants.length>1&&<label className={s.tools}>비교할 규격<select value={variant} onChange={e=>{pick(+e.target.value);set([]);mark([])}}>
        <option value={-1}>규격 선택</option>{item.variants.map((v,i)=><option value={i} key={i}>{v.label} · {v.dims.join(' × ')}</option>)}
      </select></label>}
      {size?<><p>{size.label} · 제품 치수와 공간의 단순 비교입니다. 환기 간격과 문 열림 공간은 별도로 필요합니다.</p>
        <Outline dims={size.dims}/><small>제품 외곽 참고도 · 돌출부와 설치 간격은 공식 도면에서 확인하세요.</small>
        <div className={s.axes}>{axes.map((axis,i)=><div key={axis}>
          <label>{axis} · 제품 {size.dims[i]} mm<input aria-label={axis+' 실측 mm'} type="number" min="1" max="99999" step="any" inputMode="decimal" value={values[i]||''} placeholder="공간 입력" onChange={e=>{const next=values.slice();next[i]=e.target.value;set(next);mark([])}}/></label>
          <span className={s.paper}>공간 {checkSpace(values[i],size.dims[i])==='입력 확인'?'________':values[i]||'________'} mm</span>
          <strong aria-live="polite">{checkSpace(values[i],size.dims[i])}</strong>
        </div>)}</div></>:<p>제품 구성에 따라 치수가 다릅니다. 규격을 먼저 확인하세요.</p>}
    </>}
    {!item.variants.length&&<p>자동 비교할 규격이 없습니다. 사용설명서에서 치수와 단위를 확인하세요.</p>}
    <h3>사전 확인 사항</h3>
    {!!item.checks.length&&<label className={s.tools}>설치 유형<select value={style} onChange={e=>{choose(+e.target.value);mark([])}}>
      <option value={-1}>품목별 기준 선택</option>{item.checks.map((v,i)=><option value={i} key={i}>{v.title}</option>)}
    </select></label>}
    {check?<p>{check.title} · 품목 공통 기준이며 모델별 차이가 있습니다.</p>:!!item.checks.length&&<p>설치 유형 미선택 · 모델별 설치 기준을 별도로 확인하세요.</p>}
    {tasks.map((line,i)=><label className={s.task} key={i}>
      <input type="checkbox" checked={done.includes(i)} onChange={()=>mark(done.includes(i)?done.filter(n=>n!==i):[...done,i])}/>
      <span className={s.paper}>{done.includes(i)?'확인':'미확인'}</span>{line}</label>)}
    <footer>미확인 {tasks.length-done.length}건 · 최종 설치 여부는 반입 경로와 현장 여건을 확인한 뒤 결정됩니다.</footer>
  </article>
}
export default function Sheets({items}:{items:Sheet[]}){
 return <div className={s.page}>
   <div className={s.tools}><div><h1>고객 안내서</h1>제품 {items.length}종 · 이 화면의 실측값은 저장하지 않습니다.</div>
     <button onClick={()=>window.print()}>A4 인쇄 · PDF 저장</button></div>
   {items.map((item,i)=><SheetView key={item.model} item={item} index={i} count={items.length}/>)}
 </div>
}
