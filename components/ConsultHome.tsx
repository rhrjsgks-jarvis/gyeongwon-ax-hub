'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Icon, { type IconName } from './Icon'
import styles from '@/app/home.module.css'
import { getStoreCode } from '@/lib/stores'

const routes = {
 story: ['맞춤 추천','target'], photo: ['견적 사진','qr'], search: ['제품 검색','search'],
 pack: ['혼수·입주·이사','home'], budget: ['예산 상담','ticket'], quote: ['견적 작성','ruler'], compare: ['타사 비교','compare']
} as const
type Mode = keyof typeof routes
const modes = Object.keys(routes) as Mode[]

function detect(q:string):Mode{
 if(/사진|촬영|스캔|PDF|견적서|견적.{0,6}(받|가져|비교)/i.test(q))return 'photo'
 if(/혼수|신혼|입주|이사|새집/.test(q))return 'pack'
 if(/예산|만원|만 원|원 이하/.test(q))return 'budget'
 if(/비교|타사/.test(q))return 'compare'
 if(/추천|가족|구입|구매|필요|반려동물|고양이|강아지|자녀 계획|출산 준비/.test(q))return 'story'
 if(/견적|결제|실구매/.test(q))return 'quote'
 return q?'search':'story'
}

const recentKey=()=> 'axhub.home705.'+getStoreCode()
function read():Mode[]{
 try{
  const raw=JSON.parse(sessionStorage.getItem(recentKey())||'[]')
  return Array.isArray(raw)?raw.filter(x=>modes.includes(x)).slice(0,3):[]
 }catch{return []}
}

export default function ConsultHome(){
 const router=useRouter()
 const [value,set]=useState('')
 const [mode,pick]=useState<Mode|null>(null)
 const [recent,save]=useState<Mode[]>([])
 const [error,warn]=useState('')
 const q=value.trim(),active=mode||detect(q)
 useEffect(()=>{
   function sync(){ save(read());set('');pick(null);warn('') }
   sync()
   window.addEventListener('ax-store-changed',sync)
   window.addEventListener('pageshow',sync)
   return ()=>{window.removeEventListener('ax-store-changed',sync);window.removeEventListener('pageshow',sync)}
 },[])
 function start(route:Mode){
   if(/01[016789][ -]?\d{3,4}[ -]?\d{4}|\S+@\S+\.\S+/.test(q)){
     warn('연락처를 지우고 제품과 구매 조건만 입력해 주세요.');return
   }
   const list=[route,...read().filter(x=>x!==route)].slice(0,3)
   try{sessionStorage.setItem(recentKey(),JSON.stringify(list))}catch{}
   save(list);warn('')
   if(route==='search'){router.push(q?'/search?q='+encodeURIComponent(q):'/finder');return}
   if(route==='compare'&&!q){router.push('/compare');return}
   const id=crypto.getRandomValues(new Uint32Array(4)).join('-')
   if(q){
     const receive=(e:Event)=>{
       const data=(e as CustomEvent).detail
       if(data?.id!==id)return
       data.value=q
       window.removeEventListener('consult705',receive)
     }
     window.addEventListener('consult705',receive)
     window.setTimeout(()=>window.removeEventListener('consult705',receive),60000)
   }
   set('')
   router.push((route==='compare'?'/compare':'/quote')+'?start='+route+'&handoff='+id)
 }
 const example='34평 아파트로 이사하는 4인 가족, 냉장고와 세탁기 추천. 예산 500만원'
 function tool(route:Mode){
   const [title,icon]=routes[route]
   return <button key={route} type="button" onClick={()=>start(route)}><Icon name={icon as IconName} size={19}/>{title}</button>
 }
 return <section className={styles.entry705} aria-label="고객 요청 상담">
   <div className={styles.top705}><h2>어떤 상담을 시작할까요?</h2><button type="button" onClick={()=>{set(example);pick(null);warn('')}}>예시 넣기</button></div>
   <form onSubmit={e=>{e.preventDefault();start(active)}}>
    <textarea aria-label="고객 요청 입력" rows={2} maxLength={900} value={value} onChange={e=>{set(e.target.value);pick(null);warn('')}} placeholder="예) 4인 가족 이사, 냉장고와 세탁기 500만원 안에서 추천해 주세요"/>
    <div className={styles.go705}>
     <label>{mode?'선택 경로':'추천 경로'} <select aria-label="상담 경로" value={active} onChange={e=>pick(e.target.value as Mode)}>
      {modes.map(k=><option key={k} value={k}>{routes[k][0]}</option>)}
     </select></label>
     <button type="submit">상담 시작 →</button>
    </div>
   </form>
   <small>{active==='search'?'제품 검색은 검색 주소에 입력 내용이 포함됩니다. 모델명이나 제품명만 입력하세요.':'개인정보 없이 품목과 구매 조건을 입력하세요.'}</small>
   {error&&<p role="alert">{error}</p>}
   <nav aria-label="상담 바로가기">{(['photo','search','compare','pack','budget','quote'] as Mode[]).map(tool)}</nav>
   {recent.length>0&&<div className={styles.recent705}>최근 상담 도구 {recent.map(k=><button type="button" key={k} onClick={()=>start(k)}>{routes[k][0]}</button>)}
    <button type="button" onClick={()=>{try{sessionStorage.removeItem(recentKey())}catch{}save([])}}>기록 지우기</button></div>}
 </section>
}
