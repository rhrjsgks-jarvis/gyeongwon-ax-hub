'use client'
import Link from 'next/link'
export default function SubscriptionLink({model}:{model:string}){
  return <Link prefetch={false} href={'/subs-calc?item='+encodeURIComponent(model)} target="_blank" rel="noopener">월 구독료 계산 ↗</Link>
}
