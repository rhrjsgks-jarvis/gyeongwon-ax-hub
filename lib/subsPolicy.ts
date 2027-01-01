/*
 * 구독 행사 근거 원장 (2027-01-01, v1066)
 *
 * 행사마다 「무엇을 기준으로 날짜를 세는가」가 다르다 — 계약일 · 첫 정기결제일 · 카드 신청(발급)일 · 혜택 지급일.
 * 원문에서 그 기준을 확인한 것만 적고, **필요한 기준이 하나라도 비면 그 행사는 자동으로 적용·추천하지 않는다**
 * (`policyState` 가 'unverified' 를 돌려준다). 금액은 여기 싣지 않는다 — 날짜 기준과 대상만.
 *
 * 원문: 삼성닷컴 AI 구독 가이드(https://www.samsung.com/sec/ai-subs/guide/) 2027-01-01 대조.
 * 행사 페이지(/sec/event/2027-samsungsale/)는 접속 대기열로 읽지 못해 다품목·패키지 항목은 비워 두었다.
 * 매달 원문을 다시 보고 이 표를 고친다. 지난달 줄을 날짜만 바꿔 쓰지 말 것.
 */
export type Basis = 'contract' | 'firstPay' | 'apply' | 'payout'
export type Policy = {
  id: string
  name: string
  channel: '삼성닷컴' | '카드사'
  source: string
  checked: string // 원문 대조일
  target: string // 대상(원문 문구 요약)
  need: Basis[] // 이 행사를 안내하려면 확인돼 있어야 하는 기준
  contract?: [string, string] // 구독 계약일 범위
  firstPay?: [string, string] | string // 첫 정기결제 범위, 또는 범위 대신 적힌 원문 조건
  apply?: [string, string] // 카드 신청·발급 범위
  payout?: string // 혜택이 언제 적용·지급되는가(원문)
  exclude?: string
}
const GUIDE = 'https://www.samsung.com/sec/ai-subs/guide/'
const JAN: [string, string] = ['2027-01-01', '2027-01-31']

export const SUBS_POLICIES: Policy[] = [
  { id: 'festa-nmon', name: '삼성전자 세일 페스타 · 회차 할인', channel: '삼성닷컴', source: GUIDE, checked: '2027-01-01',
    target: '행사 모델 · 최장 구독기간 · 가전/TV(갤럭시북·탭은 포인트, 스마트폰 제외)', need: ['contract', 'payout'],
    contract: ['2027-01-01', '2027-02-15'], payout: '2~8회차 월 구독료에서 차감' },
  { id: 'card-samsung', name: '삼성전자 AI 구독 삼성카드 · 추가 캐시백', channel: '카드사', source: GUIDE, checked: '2027-01-01',
    target: '정기결제 이력이 없는 회원', need: ['contract', 'firstPay', 'payout'],
    contract: JAN, firstPay: ['2027-02-01', '2027-02-28'], payout: '첫 정기결제(카드 승인일) 다음 달 5일부터 매월 · 최대 72개월',
    exclude: '기존 정기결제 이력 보유 회원은 기본 결제일 할인만' },
  { id: 'card-bc', name: '삼성 AI 구독 장기할부 광주은행BC카드', channel: '카드사', source: GUIDE, checked: '2027-01-01',
    target: '대상카드로 구독요금 자동 납부', need: ['contract', 'firstPay', 'payout'],
    contract: JAN, firstPay: ['2027-02-01', '2027-02-28'], payout: '정기결제일 +2영업일' },
  { id: 'card-woori', name: '삼성 AI 구독 우리카드', channel: '카드사', source: GUIDE, checked: '2027-01-01',
    target: '직전 6개월(2026.07.01~12.31) 이용 조건 해당 회원', need: ['contract', 'firstPay'],
    contract: JAN, firstPay: '행사기간 익월까지 구독요금 자동납부 매입', payout: '최대 72개월',
    exclude: '직전 1년간 해당 카드 탈회·해지 이력 · 가족카드' },
  { id: 'card-kb', name: '삼성 AI 구독 KB국민카드', channel: '카드사', source: GUIDE, checked: '2027-01-01',
    target: '직전 6개월(2026.07.01~12.31) 이용 조건 해당 회원', need: ['contract', 'payout'],
    contract: JAN, payout: '2027년 2월~2030년 4월 중 최대 36개월',
    exclude: '행사기간 전 이 카드로 구독 자동납부 이력이 있는 고객' },
  { id: 'card-lotte', name: '삼성구독엔로카 롯데카드', channel: '카드사', source: GUIDE, checked: '2027-01-01',
    target: '직전 6개월(2026.07.01~12.31) 이용 조건 해당 회원', need: ['contract', 'firstPay'],
    contract: JAN }, // 첫 결제 기준 문구를 원문에서 확정하지 못했다 → 자동 안내하지 않는다
  { id: 'card-hana', name: '삼성 AI 구독 하나카드 · 첫 연회비', channel: '카드사', source: GUIDE, checked: '2027-01-01',
    target: '기간 내 발급 고객(신규·기존)', need: ['apply', 'payout'], apply: JAN, payout: '2027-03-31 이내' },
  { id: 'card-woori-platinum', name: '삼성 AI 구독 Platinum 우리카드 · 연회비 캐시백', channel: '카드사', source: GUIDE, checked: '2027-01-01',
    target: '기간 중 신청접수·발급완료 + 2027.01.01~02.28 이용 조건', need: ['apply', 'payout'], apply: JAN, payout: '2027년 3월 이내',
    exclude: '직전 1년간 해당 카드 탈회·해지 이력 · 가족카드' },
  { id: 'multi-item', name: '다품목 구독 할인', channel: '삼성닷컴', source: 'https://www.samsung.com/sec/event/2027-samsungsale/', checked: '',
    target: '', need: ['contract'] }, // 행사 원문 미확인
  { id: 'package-point', name: '동시구매 패키지 포인트', channel: '삼성닷컴', source: 'https://www.samsung.com/sec/event/2027-samsungsale/', checked: '',
    target: '', need: ['contract', 'payout'] }, // 행사 원문 미확인
]

export type PolicyState = 'active' | 'upcoming' | 'ended' | 'unverified'
const DAY = /^\d{4}-\d{2}-\d{2}$/
const has = (p: Policy, b: Basis) => {
  const v = p[b]
  return Array.isArray(v) ? v.length === 2 && v.every(x => DAY.test(x)) && v[0] <= v[1] : typeof v === 'string' && v.trim().length > 0
}
/** 빠진 기준 목록 — 비어 있어야 안내할 수 있다 */
export function missing(p: Policy): Basis[] {
  const out = p.need.filter(b => !has(p, b))
  return DAY.test(p.checked) && p.target ? out : out.length ? out : p.need.slice()
}
/** 기준일(계약일 또는 신청일)로 본 상태. 기준이 빠졌으면 날짜와 무관하게 'unverified' */
export function policyState(p: Policy, day: string): PolicyState {
  if (!DAY.test(day) || missing(p).length) return 'unverified'
  const span = (p.contract || p.apply) as [string, string] | undefined
  if (!span) return 'unverified'
  return day < span[0] ? 'upcoming' : day > span[1] ? 'ended' : 'active'
}
export const policyById = (id: string) => SUBS_POLICIES.find(p => p.id === id)
/** 자동 적용·추천에 쓸 수 있는가 */
export const policyUsable = (id: string, day: string) => { const p = policyById(id); return !!p && policyState(p, day) === 'active' }
