'use client'

import IframeModule from '@/components/IframeModule'
import FreshnessBar, { FRESH_BAR_PX } from '@/components/FreshnessBar'

export default function ConsultPage() {
  return (
    <div className="-m-4 lg:-m-6">
      <FreshnessBar route="/compare" />
      <IframeModule
        src="/compare-app.html?desk=1&standalone=1"
        title="고객 맞춤 상담"
        className="ax-fill"
        style={{ '--ax-top': String(60 + FRESH_BAR_PX) + 'px', marginBottom: '-6rem' } as React.CSSProperties}
      />
    </div>
  )
}
