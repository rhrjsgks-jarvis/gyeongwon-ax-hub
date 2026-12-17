'use client'

import Link from 'next/link'
import { openCalcWindow } from '@/lib/calcApps'

export default function SubscriptionLink() {
  return <Link href="/subs-calc" onClick={event => {
    if (openCalcWindow('/subs-calc')) event.preventDefault()
  }}>월 구독료 계산 ↗</Link>
}
