'use client'

import { useSyncExternalStore } from 'react'
import { kstToday } from './freshness'

/*
 * 오늘 날짜(한국 시간) — useEffect 없이 읽는다.
 * 첫 화면은 빌드할 때 미리 만들어 두는 페이지라, 서버에서 날짜를 계산하면 "빌드한 날"이 박힌다.
 * 그래서 서버 몫은 '' 로 두고(날짜 모름 → 상태 칩을 아직 안 그림), 브라우저에서 시계를 읽는다.
 * useSyncExternalStore 는 이 차이를 하이드레이션 오류 없이 넘겨 준다.
 */
const listeners = new Set<() => void>()
let timer: number
function refresh() {
  window.clearTimeout(timer)
  listeners.forEach(fn => fn())
  if (listeners.size) timer = window.setTimeout(refresh, 86400000 - (Date.now() + 32400000) % 86400000)
}
function subscribe(fn: () => void) {
  listeners.add(fn)
  if (listeners.size === 1) {
    window.addEventListener('pageshow', refresh)
    document.addEventListener('visibilitychange', refresh)
    refresh()
  }
  return () => {
    listeners.delete(fn)
    if (!listeners.size) {
      window.clearTimeout(timer)
      window.removeEventListener('pageshow', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }
}
export function useToday(): string {
  return useSyncExternalStore(subscribe, () => kstToday(), () => '')
}
