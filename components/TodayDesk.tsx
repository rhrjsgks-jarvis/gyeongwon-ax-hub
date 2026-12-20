"use client"
import {useState,useEffect} from 'react'
import Link from 'next/link'
import s from '@/app/home.module.css'
const models = [['냉장고','RM90H91B1W'],['세탁기','WF21CB6650BW'],['에어컨','AR60F11D11WT'],['건조기','DV20CB8890BW']]
export default function TodayDesk(){
  const [day,setDay]=useState(0)
  const [posts,setPosts]=useState<string[]>([])
  const [status,setStatus]=useState('')
  useEffect(()=>{
    const tick=()=>setDay(Math.floor((Date.now()+9*3600000)/86400000))
    tick()
    const timer=setInterval(tick,60000)
    return ()=>clearInterval(timer)
  },[])
  async function check(){
    setStatus('확인 중')
    setPosts([])
    try{
      const r=await fetch('/api/board',{cache:'no-store',signal:AbortSignal.timeout(9000)})
      const data=await r.json()
      if(!r.ok||!data.connected)throw Error()
      const titles=data.posts.filter((x:{title:string,topic:string})=>x.topic==='공지'||/^\s*\[공지\]/.test(x.title)).slice(0,3).map((x:{title:string})=>x.title)
      setPosts(titles)
      setStatus(data.stale?'이전 자료입니다. 게시판에서 다시 확인하세요.':titles.length?'최근 공지':'최근 글에 공지가 없습니다.')
    }catch{setStatus('공지를 불러오지 못했습니다. 다시 확인해 주세요.')}
  }
  return <section className={s.today}><strong>오늘 살펴볼 제품</strong>
    {!!day && [0,1].map(i=>{
      const [label,model]=models[(day+i)%models.length]
      return <Link key={model} prefetch={false} href={'/product?model='+model}>{label} · {model}</Link>
    })}
    <div><button disabled={status==='확인 중'} onClick={check}>공지 확인</button> <Link href="/board" prefetch={false}>게시판 →</Link></div>
    <div role="status">{status}{posts.map((t,i)=><p key={i}>{t}</p>)}</div>
  </section>
}
