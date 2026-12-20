"use client"
import Link from 'next/link'
import {useEffect,useState} from 'react'
import s from '@/app/home.module.css'

const key='axhub.consult.models'
export default function ConsultTray({model}:{model?:string}){
  const [items,set]=useState<string[]>([])
  const [error,warn]=useState(false)
  useEffect(()=>{
    function load(){
      try{
        const data=JSON.parse(sessionStorage.getItem(key)||'[]')
        if(Array.isArray(data))set(data.filter(v=>typeof v==='string'&&v.length<=100).slice(0,3))
      }catch{warn(true)}
    }
    load()
    window.addEventListener('pageshow',load)
    return ()=>window.removeEventListener('pageshow',load)
  },[])
  function save(next:string[]){
    try{
      sessionStorage.setItem(key,JSON.stringify(next))
      set(next)
      warn(false)
    }catch{warn(true)}
  }
  if(!model&&!items.length)return null
  return <aside aria-label="상담 작업 공간" className={s.today}>
    <strong>이 탭의 상담 제품 {items.length}/3</strong>
    {model&&!items.includes(model)&&(items.length<3?
      <button onClick={()=>save([model,...items])}>상담에 담기</button>:<span>제품을 하나 빼면 추가할 수 있습니다.</span>)}
    {!!items.length&&<button onClick={()=>save([])}>모두 비우기</button>}
    {error&&<span role="alert">이 탭에서 제품을 저장할 수 없습니다.</span>}
    {items.map(m=>{
      const url='/product?model='+encodeURIComponent(m)
      return <div className={s.trayRow} key={m}>
        <Link prefetch={false} href={url}>{m}</Link>
        <Link prefetch={false} href={url+'#part1'}>설치</Link>
        <Link prefetch={false} href={url+'#part2'}>비용</Link>
        <Link prefetch={false} href={url+'#part3'}>AS</Link>
        <button aria-label={m+' 빼기'} onClick={()=>save(items.filter(x=>x!==m))}>빼기</button>
      </div>
    })}
  </aside>
}
