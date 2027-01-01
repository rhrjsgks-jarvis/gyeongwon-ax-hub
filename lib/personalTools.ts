import type { IconName } from '@/components/Icon'
import { getStoreCode } from './stores'

export const catalog = 'https://www.samsungstore.com/event/catalog.sesc?menu=w110'
export const tools: Record<string, [IconName, string]> = {
  '/consult': ['target', '맞춤 상담'],
  '/search': ['search','통합검색'],
  '/own-compare': ['compare','당사 비교'],
  '/quote': ['ruler', '실구매가 계산'],
  '/finder': ['finder', '모델파인더'],
  '/eyewear': ['display', '인텔리전트 아이웨어'],
  '/compare': ['compare', '타사 비교'],
  [catalog]: ['catalog', '카탈로그'],
  '/install': ['install', '설치환경'],
  '/install-cost': ['ruler', '설치비용'],
  '/as': ['warranty', 'AS 정보'],
  '/as?fs=phone': ['phone', '휴대폰 부품가'],
  '/as?fs=tablet': ['tablet', '태블릿 부품가'],
  '/as?fs=pc': ['laptop', 'PC 부품가'],
  '/as?fs=consum': ['filter', '가전 소모품가'],
  '/care': ['care', '구독 케어'],
  '/subs-calc': ['ticket', '구독계산기'],
  '/mobile-calc': ['phone', '휴대폰계산기'],
  '/test': ['quiz', '레벨업 챌린지'],
  '/quiz': ['target', '퀴즈 생성기'],
  '/poster': ['qr', '접수 포스터'],
  '/board': ['chat', '자유게시판'],
}
export const defaults = ['/finder', '/install-cost', '/subs-calc', '/as']
export const changed = 'ax-tools-changed'
type Kind = 'favorites' | 'recent'
const key = (kind: Kind) => 'axhub.tools.' + kind + '.' + getStoreCode()
const storage = (kind: Kind) => kind === 'favorites' ? localStorage : sessionStorage

export function readTools(kind: Kind): string[] {
  const fallback = kind === 'favorites' ? defaults : []
  try {
    const raw = JSON.parse(storage(kind).getItem(key(kind)) || 'null')
    if (!Array.isArray(raw)) return fallback
    const ids = raw.filter((v): v is string => typeof v === 'string' && Object.prototype.hasOwnProperty.call(tools, v))
    return ids.length ? Array.from(new Set(ids)).slice(0, kind === 'favorites' ? 4 : 5) : fallback
  } catch { return fallback }
}

export function saveTools(kind: Kind, ids: string[]) {
  try {
    storage(kind).setItem(key(kind), JSON.stringify(ids))
    window.dispatchEvent(new Event(changed))
    return true
  } catch { return false }
}

// Only fixed tool routes are stored. Never persist a search, model or customer query.
export function rememberTool(id: string) {
  if (!Object.prototype.hasOwnProperty.call(tools, id)) return
  try {
    const key = 'axhub.frequency.' + getStoreCode()
    const counts = JSON.parse(localStorage.getItem(key) || '{}')
    counts[id] = (Number(counts[id]) || 0) + 1
    localStorage.setItem(key, JSON.stringify(counts))
  } catch {}
  const recent = readTools('recent')
  if (recent[0] !== id) saveTools('recent', [id, ...recent.filter(v => v !== id)].slice(0, 5))
}

export function frequentTools() {
  try {
    const counts = JSON.parse(localStorage.getItem('axhub.frequency.' + getStoreCode()) || '{}')
    return Object.keys(tools).filter(k => counts[k] >= 2).sort((a,b) => counts[b]-counts[a]).slice(0,4)
  } catch { return [] }
}
