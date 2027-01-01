/*
 * 구독 행사 근거 원장 (2027-01-01, v1066)
 *
 * 행사마다 「무엇을 기준으로 날짜를 세는가」가 다르다 — 계약일 · 첫 정기결제일 · 카드 신청(발급)일 · 혜택 지급일.
 * 원문에서 그 기준을 확인한 것만 적고, **필요한 기준이 하나라도 비면 그 행사는 자동으로 적용·추천하지 않는다**
 * (`policyState` 가 'unverified' 를 돌려준다). 금액은 여기 싣지 않는다 — 날짜 기준과 대상만.
 *
 * 원문: 삼성닷컴 AI 구독 가이드(https://www.samsung.com/sec/ai-subs/guide/) 2027-01-01 대조.
 * 1월 세일 페스타 구독 유의사항에서 다품목 구간 확인. 동시구매 패키지 포인트는 별도 확인 필요.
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
  /* 카드 확인표(v1074)가 묻는 조건 — 원문에 적힌 것만 */
  noPriorAutoPay?: boolean // 이 카드로 구독 정기결제(자동납부) 이력이 없어야 한다
  noRecentCancel?: boolean // 직전 1년간 이 카드 탈회·해지 이력이 없어야 한다
  spendWindow?: string // 직전 이용 실적 조건이 걸려 있다(원문 기간) — 해당 여부는 카드사 확인
}
const GUIDE = 'https://www.samsung.com/sec/ai-subs/guide/'
const JAN: [string, string] = ['2027-01-01', '2027-01-31']

export const SUBS_POLICIES: Policy[] = [
  { id: 'festa-nmon', name: '삼성전자 세일 페스타 · 회차 할인', channel: '삼성닷컴', source: GUIDE, checked: '2027-01-01',
    target: '행사 모델 · 최장 구독기간 · 가전/TV(갤럭시북·탭은 포인트, 스마트폰 제외)', need: ['contract', 'payout'],
    contract: ['2027-01-01', '2027-02-15'], payout: '2~8회차 월 구독료에서 차감' },
  { id: 'card-samsung', name: '삼성전자 AI 구독 삼성카드 · 추가 캐시백', channel: '카드사', source: GUIDE, checked: '2027-01-01',
    target: '정기결제 이력이 없는 회원', need: ['contract', 'firstPay', 'payout'],
    contract: JAN, firstPay: ['2027-02-01', '2027-02-28'], payout: '첫 정기결제(카드 승인일) 다음 달 5일부터 매월 · 최대 72개월', noPriorAutoPay: true,
    exclude: '기존 정기결제 이력 보유 회원은 기본 결제일 할인만' },
  { id: 'card-bc', name: '삼성 AI 구독 장기할부 광주은행BC카드', channel: '카드사', source: GUIDE, checked: '2027-01-01',
    target: '대상카드로 구독요금 자동 납부', need: ['contract', 'firstPay', 'payout'],
    contract: JAN, firstPay: ['2027-02-01', '2027-02-28'], payout: '정기결제일 +2영업일' },
  { id: 'card-woori', name: '삼성 AI 구독 우리카드', channel: '카드사', source: GUIDE, checked: '2027-01-01',
    target: '직전 6개월(2026.07.01~12.31) 이용 조건 해당 회원', need: ['contract', 'firstPay'],
    contract: JAN, firstPay: '행사기간 익월까지 구독요금 자동납부 매입', payout: '최대 72개월', noRecentCancel: true, spendWindow: '2026.07.01~12.31',
    exclude: '직전 1년간 해당 카드 탈회·해지 이력 · 가족카드' },
  { id: 'card-kb', name: '삼성 AI 구독 KB국민카드', channel: '카드사', source: GUIDE, checked: '2027-01-01',
    target: '직전 6개월(2026.07.01~12.31) 이용 조건 해당 회원', need: ['contract', 'payout'],
    contract: JAN, payout: '2027년 2월~2030년 4월 중 최대 36개월', noPriorAutoPay: true, spendWindow: '2026.07.01~12.31',
    exclude: '행사기간 전 이 카드로 구독 자동납부 이력이 있는 고객' },
  { id: 'card-lotte', name: '삼성구독엔로카 롯데카드', channel: '카드사', source: GUIDE, checked: '2027-01-01',
    target: '직전 6개월(2026.07.01~12.31) 이용 조건 해당 회원', need: ['contract', 'firstPay'],
    contract: JAN }, // 첫 결제 기준 문구를 원문에서 확정하지 못했다 → 자동 안내하지 않는다
  { id: 'card-hana', name: '삼성 AI 구독 하나카드 · 첫 연회비', channel: '카드사', source: GUIDE, checked: '2027-01-01',
    target: '기간 내 발급 고객(신규·기존)', need: ['apply', 'payout'], apply: JAN, payout: '2027-03-31 이내' },
  { id: 'card-woori-platinum', name: '삼성 AI 구독 Platinum 우리카드 · 연회비 캐시백', channel: '카드사', source: GUIDE, checked: '2027-01-01',
    target: '기간 중 신청접수·발급완료 + 2027.01.01~02.28 이용 조건', need: ['apply', 'payout'], apply: JAN, payout: '2027년 3월 이내', noRecentCancel: true,
    exclude: '직전 1년간 해당 카드 탈회·해지 이력 · 가족카드' },
  { id: 'multi-item', name: '다품목 구독 할인', channel: '삼성닷컴', source: 'https://www.samsung.com/sec/event/samsungsale/2701/', checked: '2027-01-01',
    target: '최초 가입 · 동일 주문번호 2대 이상', exclude:'스마트폰 · 추가 구독과 중복 불가', contract:['2027-01-01','2027-01-31'], need:['contract'] },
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

/*
 * 카드사별 확인표 (v1074) — 상담사가 넣은 날짜·이력으로 카드 행사마다 「해당 · 해당 안 됨 · 확인 필요」를 가른다.
 * **안 넣은 것(확인 필요)과 조건에 안 맞는 것(해당 안 됨)을 섞지 않는다.** 금액은 다루지 않는다.
 * 계약 월과 첫 결제 월이 다른 것은 탈락 사유가 아니다 — 원문이 정한 첫 결제 범위로만 본다.
 */
export type Tri = '' | 'yes' | 'no' // '' = 아직 확인 안 함
export type CardInput = { contract: string; firstPay: string; priorAutoPay: Tri; recentCancel: Tri }
export type CardVerdict = { id: string; name: string; state: 'ok' | 'no' | 'ask' | 'unverified'; why: string[] }
export function cardCheck(p: Policy, i: CardInput): CardVerdict {
  const out: CardVerdict = { id: p.id, name: p.name, state: 'ok', why: [] }
  if (missing(p).length) return { ...out, state: 'unverified', why: ['원문에서 날짜 기준을 확인하지 못했습니다'] }
  const no: string[] = [], ask: string[] = []
  const md = (d: string) => Number(d.slice(5, 7)) + '.' + Number(d.slice(8, 10))
  const span = (p.contract || p.apply) as [string, string]
  const word = p.contract ? '계약일' : '카드 신청·발급일'
  if (!DAY.test(i.contract)) ask.push(word + '을 넣으세요')
  else if (i.contract < span[0] || i.contract > span[1]) no.push(word + '이 행사 기간(' + md(span[0]) + '~' + md(span[1]) + ') 밖입니다')
  if (DAY.test(i.contract) && DAY.test(i.firstPay) && i.firstPay < i.contract) no.push('첫 정기결제일이 계약일보다 빠릅니다')
  else if (Array.isArray(p.firstPay)) {
    if (!DAY.test(i.firstPay)) ask.push('첫 정기결제일을 넣으세요')
    else if (i.firstPay < p.firstPay[0] || i.firstPay > p.firstPay[1]) no.push('첫 정기결제가 기준(' + md(p.firstPay[0]) + '~' + md(p.firstPay[1]) + ') 밖입니다')
  } else if (typeof p.firstPay === 'string') ask.push('첫 결제 조건: ' + p.firstPay)
  if (p.noPriorAutoPay) { if (i.priorAutoPay === 'yes') no.push('이 카드로 구독 정기결제 이력이 있습니다'); else if (!i.priorAutoPay) ask.push('이 카드의 구독 정기결제 이력을 확인하세요') }
  if (p.noRecentCancel) { if (i.recentCancel === 'yes') no.push('직전 1년 안에 이 카드를 해지·탈회했습니다'); else if (!i.recentCancel) ask.push('직전 1년 해지·탈회 이력을 확인하세요') }
  if (p.spendWindow) ask.push('직전 이용 실적 조건(' + p.spendWindow + ')은 카드사에서 확인')
  return no.length ? { ...out, state: 'no', why: no } : ask.length ? { ...out, state: 'ask', why: ask } : out
}
export const cardChecks = (i: CardInput) => SUBS_POLICIES.filter(p => p.channel === '카드사').map(p => cardCheck(p, i))

// 수량과 주문번호는 별개다. 미확인 구간은 금액 산출에 사용하지 않는다.
export function bundleReview(kind:string, count:string, same:Tri){
  if(kind==='existing') return '기존 구독 고객은 추가 구독 조건을 확인하세요. 다품목 할인과 추가 구독 할인은 함께 적용되지 않습니다.'
  if(kind!=='new') return '최초 구독인지 기존 구독 중인지 확인하세요.'
  if(count==='1') return '한 대는 다품목 할인 대상이 아닙니다.'
  if(count!=='2') return '같은 주문에 포함할 제품 수를 확인하세요.'
  if(same==='no') return '주문번호가 달라 다품목 할인 조건을 충족하지 않습니다.'
  if(same!=='yes') return '최초 구독 · 같은 주문 2대 이상인지 주문번호를 먼저 확인하세요.'
  return '최초 구독 · 같은 주문 2대 이상을 확인했습니다. 대상 모델과 계약 기간은 주문서로 대조하세요. 추가 구독 할인과 중복되지 않습니다.'
}

/** 1월 검증 범위만 안내한다. 계산액에 적용할 확정 할인율이 아니다. */
export function bundleGuide(today:string, contract:string, kind:string, count:string, same:Tri){
  if(!policyUsable('multi-item',today)||!policyUsable('multi-item',contract)) return []
  if(kind==='existing') return ['추가 구독 최대 3% · 최고 가입 기간에 한함','가전 6년 · 청소기와 모니터 5년 · PC와 탭 4년']
  if(kind!=='new'||count!=='2'||same!=='yes') return []
  return ['가전 · 6년 7% / 5년 5% / 4년 3% / 3년 2%',
    '청소기·일부 모니터 · 5년 7% / 4년 3% / 3년 2%',
    'PC·탭·일부 모니터 · 4년 7% / 3년 3% / 2년 2%']
}
