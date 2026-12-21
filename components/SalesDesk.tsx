'use client'

import { useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import Icon from './Icon'
import { getStoreCode } from '@/lib/stores'
import styles from '@/app/home.module.css'

export default function SalesDesk({ children }: { children: ReactNode }) {
  const [rows,setRows] = useState<{kind:string,name:string,brand:string,other:string}[]>([])
  const resumeKey = () => 'axhub.resume.'+getStoreCode()
  useEffect(()=>{
    function read(){
      try {
        const items=JSON.parse(sessionStorage.getItem(resumeKey())||'[]')
        setRows(items.filter((v:any)=>v && [v.kind,v.name,v.brand,v.other].every(x=>typeof x==='string')).slice(0,3))
      } catch { setRows([]) }
    }
    read()
    window.addEventListener('pageshow',read)
    window.addEventListener('ax-store-changed',read)
    return ()=>{
      window.removeEventListener('pageshow',read)
      window.removeEventListener('ax-store-changed',read)
    }
  },[])
  return <section className={styles.salesDesk} aria-label="통합 상담">
    <div className={styles.salesIntro}>
      <div><h2>오늘의 상담</h2><p>제품 추천부터 구매 결정까지</p></div>
      <span>상담 · 비교 · 견적</span>
    </div>
    {children}
    <nav aria-label="방문 목적별 상담" className={styles.purposes}>
      {['신혼','입주','이사','예산'].map((visit,i) =>
        <Link key={visit} href={'/consult?visit='+encodeURIComponent(visit)} prefetch={false}>
          <Icon name={(['home','install','finder','ticket'] as const)[i]} size={19} />
          {['혼수','입주','이사','예산 맞춤'][i]}
        </Link>)}
    </nav>
    <details className={styles.resumeList}>
      <summary>상담사 빠른 도구</summary>
      <nav aria-label="상담사 빠른 도구" className={styles.purposes}>
        {([['/install-cost','설치비'],['/care','구독 케어'],['/own-compare','당사 비교'],['/as','AS 정보']] as const).map(([url,label])=>
          <Link key={url} prefetch={false} href={url}>{label}</Link>)}
      </nav>
    </details>
    {rows.length>0 && <details className={styles.resumeList}>
      <summary>최근 상담·비교 다시 열기 · {rows.length}건</summary>
      {rows.map(({kind,name,brand,other},i)=>{
        const query=new URLSearchParams({item:name,category:kind,brand,other}).toString()
        return <div className={styles.salesResume} key={i}>
          <small>{name}{other && ' ↔ '+other}</small>
          <Link prefetch={false} href={(other?'/compare?':'/consult?')+query}>{other?'비교':'상담'} 열기</Link>
        </div>
      })}
      <div className={styles.salesResume}><small>이 탭의 모델만 저장 · 금액 제외</small>
        <button onClick={()=>{try{sessionStorage.removeItem(resumeKey());setRows([])}catch{}}}>기록 지우기</button>
      </div>
    </details>}
  </section>
}
