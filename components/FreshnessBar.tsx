'use client'

import ledger from '@/scripts/fixtures/freshness.json'
import { ROUTE_KEYS, STATE_LABEL, summarize, dot, type FreshState, type LedgerItem } from '@/lib/freshness'
import { useToday } from '@/lib/useToday'

/*
 * 화면 위 한 줄 「최신화 표시」(2026-12-12 v317 — 사장님 「최신화표시 좋습니다」).
 *
 * 상담 중에 "이 값 지금도 맞아요?"에 바로 답하게 한다 — 언제 원문과 맞춰 봤고, 다음 점검이 언제인지.
 * 담당자는 아직 정해지지 않아 「지정 예정」으로 둔다(사장님 지시).
 * 한 줄을 누르면 이 화면이 기대는 자료가 항목별로 펼쳐진다. 펼친 목록은 화면 위에 겹쳐 떠서
 * 아래 미니앱을 밀어내지 않는다(높이가 바뀌면 화면이 출렁인다).
 */
export const FRESH_BAR_PX = 28

const TONE: Record<FreshState, { bg: string; fg: string; dot: string; hint: string }> = {
  fresh: { bg: '#ECFDF5', fg: '#047857', dot: '#10B981', hint: '' },
  due: { bg: '#FEF3C7', fg: '#92400E', dot: '#F59E0B', hint: '점검 예정일이 지났어요 · 확인 중' },
  stale: { bg: '#FEE2E2', fg: '#B91C1C', dot: '#EF4444', hint: '원문 확인 후 사용' },
}

export default function FreshnessBar({ route }: { route: string }) {
  const today = useToday()
  const sum = summarize(ledger.items as LedgerItem[], ROUTE_KEYS[route] || [], today || '1970-01-01')
  if (!sum) return null
  const { lead, list } = sum
  /* 날짜를 아직 모르면(첫 그림) 색 없이 기준일만 — 잘못된 색이 한 번 번쩍이는 것보다 낫다 */
  const tone = today ? TONE[lead.state] : { bg: '#F3F4F6', fg: '#5B6476', dot: '#9CA3AF', hint: '' }

  return (
    <details className="relative z-30 group" style={{ height: FRESH_BAR_PX }}>
      <summary
        className="list-none [&::-webkit-details-marker]:hidden cursor-pointer flex items-center gap-1.5 px-3 text-xs font-bold whitespace-nowrap overflow-hidden"
        style={{ height: FRESH_BAR_PX, background: tone.bg, color: tone.fg, wordBreak: 'keep-all' }}
        aria-label="이 화면 자료의 기준일과 다음 점검일 보기"
      >
        <span aria-hidden="true" className="inline-block w-2 h-2 rounded-full shrink-0" style={{ background: tone.dot }} />
        <span>{today ? STATE_LABEL[lead.state] : '기준일'}</span>
        <span className="font-normal">· 기준일 {dot(lead.checkedAt)}</span>
        <span className="font-normal">· 다음 점검 {dot(lead.nextCheck)}</span>
        <span className="font-normal hidden sm:inline">· 담당 지정 예정</span>
        {tone.hint && <span className="font-normal truncate">· {tone.hint}</span>}
        <span aria-hidden="true" className="ml-auto font-normal group-open:rotate-180 transition-transform">▾</span>
      </summary>
      <div
        className="absolute left-0 right-0 top-full bg-white px-3 py-2 shadow-lg"
        style={{ borderBottom: '1px solid #E5E7EB', wordBreak: 'keep-all' }}
      >
        <p className="text-xs text-[#5B6476] mb-1.5">
          이 화면이 기대는 자료 · 담당 지정 예정 · 기준일은 원문과 실제로 맞춰 본 날에만 올립니다
        </p>
        <table className="w-full text-xs">
          <tbody>
            {list.map((i) => (
              <tr key={i.key} className="border-t border-gray-100">
                <td className="py-1 pr-2 text-[#374151]">{i.name}</td>
                <td className="py-1 pr-2 text-[#5B6476] whitespace-nowrap tabular-nums">기준 {dot(i.checkedAt)}</td>
                <td className="py-1 pr-2 text-[#5B6476] whitespace-nowrap tabular-nums">다음 {dot(i.nextCheck)}</td>
                <td className="py-1 text-right whitespace-nowrap font-bold" style={{ color: today ? TONE[i.state].fg : '#9CA3AF' }}>
                  {today ? STATE_LABEL[i.state] : ''}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  )
}
