"use client"
import {useState} from 'react'
import s from './product.module.css'
export default function InstallCheck({checks}:{checks:string[]}){
  const [answers,set]=useState<Record<number,string>>({})
  const pending=checks.filter((_,i)=>!answers[i]).length
  const issues=checks.filter((_,i)=>answers[i]==='review').length
  return <div className={s.guide}>
    {checks.map((item,i)=><label key={i}>{item}<br/>
      <select value={answers[i]||''} onChange={e=>set({...answers,[i]:e.target.value})}>
        <option value="">미확인</option><option value="ok">조건 충족</option><option value="review">현장 검토 필요</option>
      </select>
    </label>)}
    <span role="status">미확인 {pending}건 · 현장 검토 {issues}건</span>
    <small>{issues?'설치 전 해당 조건과 추가 작업 필요 여부를 담당자에게 확인하세요.':'설치 가능 여부와 최종 비용은 현장 확인이 필요합니다.'}</small>
    <a href="#part2">추가 작업 단가 확인 →</a>
    <button type="button" onClick={()=>set({})}>설치 확인 초기화</button>
  </div>
}
