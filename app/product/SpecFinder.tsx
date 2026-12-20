"use client"
import {useState} from 'react'
import {normalize} from '@/lib/searchTerms'
import s from './product.module.css'

export default function SpecFinder({rows}:{rows:string[][]}){
  const [q,set]=useState('')
  const terms=normalize(q).split(' ')
  const matches=rows.filter(row=>{
    const text=normalize(row.join(' '))
    return terms.every(t=>text.includes(t))
  })
  return <div className={s.guide}>
    <input aria-label="나머지 사양 검색" type="search" placeholder="항목 또는 값 검색" value={q} onChange={e=>set(e.target.value)}/>
    <span role="status">{matches.length} / {rows.length}개</span>
    <dl>{matches.map(([k,...values],i)=><div key={i}><dt>{k}</dt><dd>{values.filter(Boolean).join(' · ')}</dd></div>)}</dl>
  </div>
}
