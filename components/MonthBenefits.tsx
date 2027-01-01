'use client'

import Link from 'next/link'
import ledger from '@/scripts/fixtures/freshness.json'
import { MONTH_BENEFITS, SAMSUNG_HOME } from '@/lib/monthBenefits'
import { statusOf, countStates, dot, type LedgerItem } from '@/lib/freshness'
import { useToday } from '@/lib/useToday'
import { openCalcWindow } from '@/lib/calcApps'

/*
 * 첫 화면 「이달 혜택 · 고객이 이렇게 물으면 · 자료 점검 현황」(2026-12-12 v317).
 * 사장님: "이달의혜택 첫화면은 좋은방향같습니다. 최신화표시 좋습니다" → "지금 운영에 올려주세요".
 *
 * 지키는 것
 *   · 제품 판매가는 싣지 않는다. 출고가는 삼성닷컴 원문 링크로만 보낸다.
 *   · 원문과 맞춰 본 값만 싣는다. 아직 못 본 것은 이름만 「확인 중」으로 둔다.
 *   · 날짜 계산은 렌더 중에 한다(useEffect 없음 — 오늘 날짜는 useToday).
 */

/* 고객 질문 → 이미 있는 화면. 새 화면을 만들지 않고 길만 놓는다 */
const ASKS = [
  { q: '구독 할인 있어요?', a: '블루패스 · 구독 케어', href: '/care' },
  { q: '구독이 이득이에요?', a: '구독계산기 · 위약금', href: '/subs-calc' },
  { q: '언제 와요? 들어가요?', a: '제품별 설치환경', href: '/install' },
  { q: '고장 나면요?', a: 'AS · 보증 · 수리비', href: '/as' },
]

const CHIP = {
  fresh: { label: '최신', bg: '#ECFDF5', fg: '#047857' },
  due: { label: '점검 지남', bg: '#FEF3C7', fg: '#92400E' },
  stale: { label: '오래됨', bg: '#FEE2E2', fg: '#B91C1C' },
} as const

export default function MonthBenefits() {
  const today = useToday()
  const b = MONTH_BENEFITS
  /* 기한이 지난 달의 숫자는 보이지 않는다 — 지난달 값이 이번 달처럼 남는 것이 가장 위험하다 */
  const expired = !today || today < b.validFrom || today > b.validUntil
  const status = today ? countStates(ledger.items as LedgerItem[], today) : null

  return (
    <div className="mb-6 grid gap-3 lg:grid-cols-2 lg:gap-4 lg:items-start" style={{ wordBreak: 'keep-all' }}>
      {/* ① 이달 혜택 */}
      <section className="rounded-[14px] bg-white p-4 lg:row-span-2" style={{ border: '1px solid #E5E7EB' }} aria-label="이달 혜택">
        <div className="flex items-center justify-between gap-2 mb-2">
          <h2 className="font-bold text-[17px] text-[#0B1220]">{expired ? '이달 혜택' : `${b.month} 혜택 · 바뀐 것`}</h2>
          <span className="text-xs font-bold px-2 py-0.5 rounded-md whitespace-nowrap" style={{ background: '#ECFDF5', color: '#047857' }}>
            {expired ? '원문 확인 필요' : '원문 대조 ' + dot(b.checked)}
          </span>
        </div>

        {expired ? (
          <p className="text-[13.5px] text-[#5B6476] py-2">
            이달 혜택을 확인 중입니다. 구독은 계약일과 첫 정기결제일을 구분해 주세요.{' '}
            <a className="underline" href="https://www.samsung.com/sec/ai-subs/guide/" target="_blank" rel="noopener noreferrer">삼성 AI 구독 가이드</a>
          </p>
        ) : (
          <ul className="flex flex-col">
            {b.rows.map((r) => (
              <li key={r.title} className="flex items-start gap-2 py-2 border-t border-gray-100 first:border-t-0">
                <Link href={r.href} className="flex-1 min-w-0 no-underline">
                  <p className="font-bold text-[13.5px] text-[#0B1220] leading-snug">{r.title}</p>
                  <p className="text-xs text-[#5B6476] mt-0.5 leading-relaxed">{r.detail}</p>
                </Link>
                {r.source && (
                  <a
                    href={r.source}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="shrink-0 text-xs font-bold text-[#1428A0] no-underline pt-0.5"
                  >
                    원문 ›
                  </a>
                )}
              </li>
            ))}
            <li className="flex items-start gap-2 py-2 border-t border-gray-100">
              <span className="shrink-0 text-xs font-bold px-2 py-0.5 rounded-md" style={{ background: '#FEF3C7', color: '#92400E' }}>
                확인 중
              </span>
              <p className="text-xs text-[#5B6476] leading-relaxed">
                {b.pending.join(' · ')} — 삼성닷컴 원문과 맞춰 본 뒤 올립니다
              </p>
            </li>
          </ul>
        )}

        <a
          href={SAMSUNG_HOME}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2 flex items-center justify-between text-xs text-[#5B6476] no-underline pt-2 border-t border-gray-100"
        >
          <span>제품 판매가는 싣지 않아요 · 출고가는 삼성닷컴 원문에서</span>
          <span className="font-bold text-[#1428A0] whitespace-nowrap">삼성닷컴 ›</span>
        </a>
      </section>

      {/* ② 고객이 이렇게 물으면 */}
      <section className="rounded-[14px] border border-gray-200 bg-white p-4" aria-label="고객이 이렇게 물으면">
        <h3 className="font-bold text-[17px] text-[#0B1220] mb-2">고객이 이렇게 물으면</h3>
        <div className="flex flex-col divide-y divide-gray-100">
          {ASKS.map((x) => (
            <Link
              key={x.q}
              href={x.href}
              onClick={(e) => { if (openCalcWindow(x.href)) e.preventDefault() }}
              className="flex justify-between items-center gap-2 py-4 hover:text-blue-700 no-underline active:scale-[.98] transition-transform"
            >
              <p className="font-bold text-[13.5px] text-[#0B1220] leading-snug">“{x.q}”</p>
              <p className="text-xs text-right text-[#5B6476]">{x.a} ›</p>
            </Link>
          ))}
        </div>
      </section>

      {/* ③ 자료 점검 현황 — 장부(freshness.json) 기준. 날짜를 알기 전에는 자리만 잡아 둔다 */}
      <section className="rounded-[14px] bg-white px-4 py-3 min-h-[76px]" style={{ border: '1px solid #E5E7EB' }} aria-label="자료 점검 현황">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-bold text-[13.5px] text-[#374151]">자료 점검 현황</h3>
          <span className="text-xs text-[#9CA3AF]">담당 지정 예정</span>
        </div>
        {status && (
          <>
            <div className="flex gap-1.5 mt-2">
              {(['fresh', 'due', 'stale'] as const).map((k) => (
                <span key={k} className="text-xs font-bold px-2 py-0.5 rounded-md tabular-nums" style={{ background: CHIP[k].bg, color: CHIP[k].fg }}>
                  {CHIP[k].label} {status.counts[k]}
                </span>
              ))}
            </div>
            <details className="mt-2 text-[13.5px]">
              <summary className="cursor-pointer py-2">자료별 확인일과 다음 점검일</summary>
              {ledger.items.map(i=>statusOf(i as LedgerItem,today)).sort((a,b)=>(a.nextCheck||'').localeCompare(b.nextCheck||'')).map(i=>
                <div key={i.key} className="border-t py-2">
                  <strong>{i.name} · {CHIP[i.state].label}</strong>
                  <p>확인 {dot(i.checkedAt)} · 다음 {i.nextCheck?dot(i.nextCheck):'일정 미정'}</p>
                </div>)}
            </details>
            {status.late.length > 0 && (
              <p className="text-xs text-[#5B6476] mt-2 leading-relaxed">
                점검이 지난 자료: {status.late.map((i) => `${i.name}(기준 ${dot(i.checkedAt)})`).join(' · ')} — 원문 확인 후 사용
              </p>
            )}
          </>
        )}
      </section>
    </div>
  )
}
