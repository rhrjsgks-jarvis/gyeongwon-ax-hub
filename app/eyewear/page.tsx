'use client'
import { useState } from 'react'
import Link from 'next/link'
import { models, shops, demo } from './locations'
import s from './guide.module.css'

const gm='https://www.gentlemonster.com/kr/ko/'
const sec='https://www.samsung.com/sec/intelligent-eyewear/'
const external={target:'_blank',rel:'noopener noreferrer'}
const facts=[
 ['AI와 오디오','Gemini에 질문하거나 통화·음악 재생에 활용합니다. 오픈형 스피커 2개와 마이크 4개를 탑재했습니다.'],
 ['사진과 동영상','1,200만 화소 카메라로 사진과 3K 30fps 영상을 촬영합니다. 촬영 전 주변 사람의 동의를 확인하세요.'],
 ['배터리','혼합 사용 시 안경 단독 최대 9시간, 충전 케이스 포함 최대 72시간입니다. 안경은 약 30분에 60%까지 충전됩니다.'],
 ['무게와 사양','GGS002 렌즈 포함 41g, 케이스 194.5g입니다. 프레임에 따라 무게가 다릅니다. Snapdragon AR1 Gen 1 · 메모리 2GB · 저장공간 64GB'],
 ['연결','Bluetooth 5.4 · Wi-Fi 6E. 휴대폰에 글라스 앱과 Google Gemini를 설치한 뒤 블루투스로 연결하세요.'],
 ['고객 지원','젠틀몬스터 1600-2126으로 문의하세요. 구매한 판매처와 영수증을 먼저 확인해 주세요.']
]
export default function Eyewear(){
 const [tab,setTab]=useState(0)
 const [q,setQ]=useState('')
 const [frame,setFrame]=useState('전체')
 const [copy,setCopy]=useState('')
 const [fallback,setFallback]=useState('')
 const buying=tab===0
 const rows=buying?shops:demo
 const terms=q.trim().split(/\s+/)
 const filtered=rows.filter(([name,address])=>terms.every(t=>(name+address).replace(/\s/g,'').includes(t)))
 const frames=Array.from(new Set(models.map(([m])=>m.split(' ')[0])))
 function reset(){setCopy('');setFallback('')}
 function select(i:number){setTab(i);setQ('');reset()}
 async function share(name:string,address:string,url:string){
   const text=buying?'젠틀몬스터 인텔리전트 아이웨어 구매처 · '+name+'\n'+address+'\n방문 전 모델별 재고를 확인해 주세요.\n'+url:
   '젠틀몬스터 인텔리전트 아이웨어 체험처 · '+name+'\n'+address+'\n체험 문의 '+url+'\n구매는 젠틀몬스터 공식몰 또는 지정 매장에서 가능합니다.\n'+gm+'category/intelligent-eyewear/shop-all'
   reset()
   try{await navigator.clipboard.writeText(text);setCopy(name)}catch{setFallback(text)}
 }
 return <div className={s.page}>
 <div className={s.top}><Link href="/#product">← 제품 정보</Link><span>2026.12.16 확인</span></div>
 <header><small>GENTLE MONSTER　 ×　 SAMSUNG　 ×　 GOOGLE</small>
 <h1>젠틀몬스터<br/>인텔리전트 아이웨어</h1>
 <p>국내 출시 2026.12.10　·　6개 프레임　·　65만~70만 원</p>
 <svg viewBox="0 0 280 112" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="6"><path d="M12 28L58 7h43M268 28L222 7h-43" strokeWidth="4"/><path d="M10 28Q65 14 122 29Q140 33 158 29Q215 14 270 28L265 44C253 50 265 98 210 97Q166 100 157 57Q140 34 123 57Q114 100 70 97C15 98 27 50 15 44Z"/><circle cx="26" cy="37" r="5" strokeWidth="3"/><circle cx="254" cy="37" r="5" strokeWidth="3"/></svg></header>
 <div className={s.note}><strong>체험과 구매는 매장이 다릅니다.</strong> 삼성스토어에서는 체험을, 구매는 젠틀몬스터 공식몰 또는 아래 판매점에서 안내하세요.</div>
 <nav aria-label="아이웨어 안내">{['구매처 6곳','삼성 체험 7곳','모델·가격','제품·호환성'].map((name,i)=><button key={name} aria-pressed={tab===i} onClick={()=>select(i)}>{name}</button>)}</nav>
 {tab<2?<section>
 <h2>{buying?'젠틀몬스터 구매처':'삼성 체험 매장'}</h2>
 {buying?<><a className={s.cta} {...external} href={gm+'category/intelligent-eyewear/shop-all'}>공식 온라인 스토어에서 구매 ↗</a><p>오프라인 판매 지점은 서울 5곳, 부산 1곳입니다. 방문 당일 재고는 별도 확인하세요. 체험 예약만으로 제품이 확보되지는 않습니다.</p></>:<p>삼성 공식 체험처입니다. 방문 전 전시 상태와 체험 운영 시간을 전화로 확인하세요. 젠틀몬스터 체험 예약은 별도로 운영합니다.</p>}
 <div className={s.floor}>더현대 서울　체험 5층 · 구매 1층<br/>신세계 센텀시티　체험 7층 · 구매 지하 1층</div>
 <input type="search" aria-label="지역 또는 매장 검색" placeholder="지역·매장 검색 (예  부산, 강남, 더현대)" value={q} onChange={e=>{setQ(e.target.value);reset()}}/>
 <div className={s.grid}>{filtered.map(([name,address,url])=><article key={name}>
 <small>{buying?'젠틀몬스터 · 구매':'삼성 · 체험'}</small><h3>{name}</h3><p>{address}</p>
 <div className={s.links}>{buying?<a href={url} {...external}>지점 상세 ↗</a>:<a href={'tel:'+url}>{url}</a>}
 <a href={'https://map.naver.com/p/search/'+encodeURIComponent(name+' '+address.split(' ')[1])} {...external}>지도 ↗</a>
 <button onClick={()=>share(name,address,url)}>{copy===name?'복사 완료':'안내 복사'}</button></div>
 </article>)}</div>
 {!filtered.length&&<p role="status">이 지역에서 확인된 {buying?'판매점':'체험처'}이 없습니다. <button onClick={()=>setQ('')}>전체 보기</button></p>}
 {fallback&&<textarea readOnly aria-label="직접 복사할 안내" value={fallback} onFocus={e=>e.target.select()}/>}
 <div className={s.links}><a {...external} href={buying?'https://www.gamevu.co.kr/news/articleView.html?idxno=63094':sec+'retail-store-list/'}>{buying?'국내 판매점 공지 보도':'삼성 공식 체험처'} ↗</a><a {...external} href={gm+'intelligent-eyewear/book-a-demo'}>젠틀몬스터 체험 예약 ↗</a></div>
 </section>:tab===2?<section><h2>프레임별 공식몰 가격</h2><p>선택한 옵션의 공식 상품 페이지에서 렌즈 추가 비용과 현재 재고를 확인하세요.</p>
 <div className={s.filters}>{['전체',...frames].map(x=><button key={x} aria-pressed={x===frame} onClick={()=>setFrame(x)}>{x}</button>)}</div>
 <div className={s.grid}>{models.filter(([name])=>frame==='전체'||name.startsWith(frame)).map(([name,price,url])=><a key={name} className={s.item} href={url} {...external}><strong>{name}</strong><span>{price}원 ↗</span></a>)}</div></section>:
 <section><h2>구매 전 확인</h2><p>만 18세 이상 이용 가능합니다. 삼성 계정과 Google 계정의 국가가 모두 공식 판매 국가로 설정되어 있어야 활성화할 수 있습니다.</p>
 <div className={s.floor}>Galaxy S·S FE·Z Fold·Flip·Fold Ultra 계열 중 지원 기기　·　One UI 9.0 이상 및 Android 17 Q2 이상<br/>Google Pixel　·　Android 17 Q3 이상<br/>iPhone　·　iOS 26.6 이상</div>
 <p>기종과 운영체제에 따라 지원 기능이 다릅니다. 구매 전에 최신 호환 목록을 확인해 주세요.</p>
 <div className={s.grid}>{facts.map(([name,text])=><article key={name}><h3>{name}</h3><p>{text}</p></article>)}</div>
 <div className={s.links}><a {...external} href={sec+'specs/'}>삼성 상세 사양 ↗</a><a {...external} href={gm+'intelligent-eyewear/overview'}>제품·호환 안내 ↗</a><a {...external} href={gm+'customercare-intelligent-eyewear'}>고객 서비스 ↗</a><a href="tel:1600-2126">1600-2126</a></div></section>}
 </div>
}
