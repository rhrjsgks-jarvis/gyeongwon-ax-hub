'use client'

import { useEffect } from 'react'
import { logOnce } from '@/lib/logEvent'
import IframeModule from '@/components/IframeModule'
import FreshnessBar, { FRESH_BAR_PX } from '@/components/FreshnessBar'

export default function InstallPage() {
  /* **세션당 1회**(2026-08-20) — 품목 클릭 로그가 따로 남는다. 매번 쌓으면 같은 상담이 두 번 세어진다 */
  useEffect(() => { logOnce('install', 'page_view') }, [])

  /* 위 한 줄 = 이 화면 자료의 기준일·다음 점검(2026-12-12 v317). 그만큼 미니앱 높이를 줄인다 */
  return (
    <div className="-m-4 lg:-m-6">
      <FreshnessBar route="/install" />
      <IframeModule
        src="/install-app.html"
        title="제품별 설치환경 가이드"
        className="ax-fill"
        style={{ '--ax-top': `${60 + FRESH_BAR_PX}px`, marginBottom: '-6rem' } as React.CSSProperties}
      />
    </div>
  )
}
