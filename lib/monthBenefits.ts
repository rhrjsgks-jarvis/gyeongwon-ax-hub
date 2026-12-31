/*
 * 첫 화면 「이달 혜택」 — 삼성닷컴 원문과 **맞춰 본 것만** 싣는다(2026-12-12 v317).
 *
 * 사장님 조건
 *   · 제품 판매가는 넣지 않는다. 삼성닷컴 출고가는 괜찮다 → 값은 싣지 않고 원문 링크로만.
 *   · 확인 못 한 값은 빼거나 「확인 중」으로 둔다. 지어내지 않는다.
 *
 * validUntil 이 지나면 카드는 값 대신 "다음 달 혜택은 원문 확인 후 올립니다"만 보인다.
 * 지난달 숫자가 이번 달처럼 남는 것이 제일 위험하기 때문이다. 매달 원문 대조 후 이 파일을 고친다.
 */

export type BenefitRow = {
  title: string
  detail: string
  href: string // 앱 안 화면(상세)
  checked: string // 원문 대조일
  source?: string // 원문 주소(삼성닷컴)
}

export const MONTH_BENEFITS = {
  month: '1월',
  validFrom: '2027-01-01',
  validUntil: '2027-01-31',
  checked: '2027-01-01',
  rows: [
    {
      title: '삼성전자 세일 페스타 · AI 구독 (1.1~2.15)',
      detail: '행사 모델 최장 기간 선택 시 가전·TV는 월 구독료 할인, 갤럭시북·탭은 포인트 지급. 스마트폰 제외 · 매장 적용 여부 확인',
      href: '/care', checked: '2027-01-01', source: 'https://www.samsung.com/sec/ai-subs/guide/',
    },
    {
      title: '다품목 구독 할인 · 멤버십 포인트',
      detail: '최초 가입 시 동일 주문번호에 2대 이상인지 확인하세요. 다품목 할인과 추가 구독 할인은 중복되지 않습니다.',
      href: '/care', checked: '2027-01-01', source: 'https://www.samsung.com/sec/ai-subs/guide/',
    },
    {
      title: '삼성전자 AI 구독 삼성카드 · 추가 캐시백',
      detail: '1월 계약과 2월 첫 정기결제 조건을 모두 확인하세요. 기존 정기결제 이력과 전월 실적 등 별도 심사가 필요합니다.',
      href: '/care', checked: '2027-01-01', source: 'https://www.samsung.com/sec/ai-subs/guide/',
    },
  ] as BenefitRow[],
  pending: ['카드사별 추가 행사', '모델별 적용 여부', '매장 전용 조건'],
}

/* 출고가는 값을 싣지 않고 삼성닷컴으로 보낸다 */
export const SAMSUNG_HOME = 'https://www.samsung.com/sec/'
