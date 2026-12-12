/*
 * 화면별 「최신화 표시」 계산 — 순수 함수만 둔다(2026-12-12 v317, 사장님 「지금 운영에 올려주세요」).
 *
 * 근거는 점검 장부 `scripts/fixtures/freshness.json` 하나다. 이 파일은 장부를 읽기만 하고 날짜를 고치지 않는다.
 * 장부 규칙 그대로 — **원문과 실제로 맞춰 본 날에만 checkedAt 을 올린다.**
 *
 * 세 가지 상태(점검 주기 everyDays 기준)
 *   최신       경과일 ≤ 주기
 *   점검 지남  주기 < 경과일 ≤ 주기 × 2   → "점검 예정일이 지났어요 · 확인 중"
 *   오래됨     경과일 > 주기 × 2 또는 날짜 모름 → "원문 확인 후 사용"
 * `scripts/check-freshness.mjs` 의 overdue(left < 0)와 같은 경계다 — 둘이 어긋나면 안 된다.
 *
 * JSON 을 여기서 import 하지 않는다. Node 테스트(--experimental-strip-types)가 이 파일을 그대로 읽기 때문이다.
 */

export type LedgerItem = {
  key: string
  name: string
  everyDays: number
  checkedAt: string | null
  where?: string
  source?: string
}

export type FreshState = 'fresh' | 'due' | 'stale'

export type ItemStatus = LedgerItem & {
  state: FreshState
  nextCheck: string | null // 다음 점검일 = checkedAt + everyDays
}

/* 화면(주소) → 장부 항목. 장부의 where 칸과 맞춰 손으로 적는다(자동 매칭은 이름이 조금만 달라도 틀린다) */
export const ROUTE_KEYS: Record<string, string[]> = {
  '/finder': ['lineup', 'usp', 'catalog'],
  '/compare': ['usp', 'lg'],
  '/care': ['care', 'bluepass', 'subs-mx'],
  '/install-cost': ['cost-logitech', 'cost-careplus'],
  '/install': ['install-guide'],
  '/as': ['as-warranty', 'as-membership', 'svc-fee', 'svc-centers', 'logistics'],
}

export const STATE_LABEL: Record<FreshState, string> = {
  fresh: '최신',
  due: '점검 지남',
  stale: '오래됨',
}

const DAY = 86400000
const isYmd = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s)
const toUtc = (ymd: string) => Date.UTC(+ymd.slice(0, 4), +ymd.slice(5, 7) - 1, +ymd.slice(8, 10))

/* 한국 시간 기준 오늘(YYYY-MM-DD) — 매장 기기 시계가 UTC 여도 날짜가 하루 밀리지 않게 */
export function kstToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(now)
}

export function addDays(ymd: string, n: number): string {
  return new Date(toUtc(ymd) + n * DAY).toISOString().slice(0, 10)
}

export function daysBetween(from: string, to: string): number {
  return Math.round((toUtc(to) - toUtc(from)) / DAY)
}

/* 화면에 쓰는 날짜 — 2026.12.11 */
export function dot(ymd: string | null): string {
  return isYmd(ymd) ? ymd.replace(/-/g, '.') : '날짜 모름'
}

export function stateOf(item: LedgerItem, today: string): FreshState {
  if (!isYmd(item.checkedAt) || !(item.everyDays > 0)) return 'stale'
  const age = daysBetween(item.checkedAt, today)
  if (age <= item.everyDays) return 'fresh'
  if (age <= item.everyDays * 2) return 'due'
  return 'stale'
}

export function statusOf(item: LedgerItem, today: string): ItemStatus {
  return {
    ...item,
    state: stateOf(item, today),
    nextCheck: isYmd(item.checkedAt) ? addDays(item.checkedAt, item.everyDays) : null,
  }
}

const RANK: Record<FreshState, number> = { fresh: 0, due: 1, stale: 2 }

/*
 * 한 화면의 대표값 — 여러 항목 중 **가장 먼저 점검이 돌아오는 것**을 앞에 세운다.
 * 상태는 가장 나쁜 것을 따른다(하나라도 오래됐으면 그 화면은 "원문 확인 후 사용").
 */
export function summarize(items: LedgerItem[], keys: string[], today: string) {
  const list = keys
    .map((k) => items.find((i) => i.key === k))
    .filter((i): i is LedgerItem => !!i)
    .map((i) => statusOf(i, today))
  if (!list.length) return null
  const lead = [...list].sort(
    (a, b) => RANK[b.state] - RANK[a.state] || (a.nextCheck || '').localeCompare(b.nextCheck || ''),
  )[0]
  return { lead, list }
}

/* 첫 화면 「자료 점검 현황」 칩 — 최신 · 점검 지남 · 오래됨 개수 */
export function countStates(items: LedgerItem[], today: string) {
  const c: Record<FreshState, number> = { fresh: 0, due: 0, stale: 0 }
  const late: ItemStatus[] = []
  for (const i of items) {
    const s = statusOf(i, today)
    c[s.state]++
    if (s.state !== 'fresh') late.push(s)
  }
  return { counts: c, late }
}
