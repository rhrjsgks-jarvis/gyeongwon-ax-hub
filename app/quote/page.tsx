'use client'

import IframeModule from '@/components/IframeModule'
import FreshnessBar, { FRESH_BAR_PX } from '@/components/FreshnessBar'

export default function QuotePage() {
  return (
    <div className="-m-4 lg:-m-6">
      <FreshnessBar route="/compare" />
      <IframeModule
        src="/compare-app.html?checkout=1"
        title="실구매가 계산"
        className="ax-fill"
        style={{ '--ax-top': String(60 + FRESH_BAR_PX) + 'px', marginBottom: '-6rem' } as React.CSSProperties}
      />
    </div>
  )
}
