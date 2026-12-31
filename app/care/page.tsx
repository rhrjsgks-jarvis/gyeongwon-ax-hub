'use client'

import { useEffect } from 'react'
import { logOnce } from '@/lib/logEvent'
import IframeModule from '@/components/IframeModule'
import FreshnessBar, { FRESH_BAR_PX } from '@/components/FreshnessBar'

export default function CarePage() {
  /* **세션당 1회**(2026-08-20) — 제품 로그가 따로 남는다. 매번 쌓으면 같은 상담이 두 번 세어진다 */
  useEffect(() => { logOnce('care', 'page_view') }, [])

  /* 위 한 줄 = 이 화면 자료의 기준일·다음 점검(2026-12-12 v317). 그만큼 미니앱 높이를 줄인다 */
  return (
    <div className="-m-4 lg:-m-6">
      <FreshnessBar route="/care" />
      <div className="flex items-center px-4 bg-white text-[13.5px] h-11">
        <a href="/subs-calc" target="_blank" rel="noopener" className="font-bold text-[#1428a0]">모델별 구독료 · 선납 비교 ↗</a>
      </div>
      <IframeModule
        src="/care-app.html"
        title="AI구독 케어 안내"
        className="ax-fill"
        style={{ '--ax-top': `${104 + FRESH_BAR_PX}px`, marginBottom: '-6rem' } as React.CSSProperties}
      />
    </div>
  )
}
