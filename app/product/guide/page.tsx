import Link from 'next/link'
import {productFor} from '@/lib/productData'
import {guideFor} from '@/lib/customerGuide'
import Sheets from './Sheets'

export const metadata={title:'제품 사용 · 설치 안내서'}
export default function GuidePage({searchParams}:{searchParams:{model?:string|string[]}}){
 const raw=searchParams.model
 const models=Array.from(new Set((Array.isArray(raw)?raw:[raw||'']).map(m=>m.trim().toUpperCase())))
 const items=models.length<=3?models.flatMap(m=>{
   const p=m.length<=100&&m?productFor(m):null
   return p?[guideFor(p)]:[]
 }):[]
 if(!items.length||items.length!==models.length)return <p role="alert">등록 모델을 1~3개 선택하세요. <Link href="/search">제품 검색</Link></p>
 return <Sheets items={items}/>
}
