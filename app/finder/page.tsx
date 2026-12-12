'use client'

import { useEffect } from 'react'
import { logEvent } from '@/lib/logEvent'
import IframeModule from '@/components/IframeModule'
import FreshnessBar, { FRESH_BAR_PX } from '@/components/FreshnessBar'

export default function FinderPage() {
  useEffect(() => { logEvent('finder', 'page_view') }, [])

  /* 위 한 줄 = 이 화면 자료의 기준일·다음 점검(2026-12-12 v317). 그만큼 미니앱 높이를 줄인다 */
  return (
    <div className="-m-4 lg:-m-6">
      <FreshnessBar route="/finder" />
      <IframeModule
        src="/finder-app.html"
        title="모델파인더 — 제품 상세검색"
        className="ax-fill"
        style={{ '--ax-top': `${60 + FRESH_BAR_PX}px`, marginBottom: '-6rem' } as React.CSSProperties}
      />
    </div>
  )
}
