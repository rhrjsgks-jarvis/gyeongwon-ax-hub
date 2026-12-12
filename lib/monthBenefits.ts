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
  month: '12월',
  validUntil: '2026-12-31',
  checked: '2026-12-11',
  rows: [
    {
      title: '블루패스 구독료 할인 (12.01~12.31)',
      detail: '선납 최대 5% · 다품목 최대 5% · 추가 구독 최대 3% · 포인트 최대 3% — 다품목과 추가 구독은 함께 못 받아요',
      href: '/care',
      checked: '2026-12-11',
      source: 'https://www.samsung.com/sec/ai-subs/guide/',
    },
    {
      title: '케어플러스 이전설치 단가 인상 예정 (2027.01.01)',
      detail: '삼성닷컴 원문 공지예요. 내년에 접수하는 고객에게는 비용이 달라질 수 있다고 함께 말해 주세요',
      href: '/install-cost',
      checked: '2026-12-11',
    },
    {
      title: 'New 갤럭시 AI 구독클럽 신규 가입 종료',
      detail: '삼성닷컴 원문에서 가입 종료로 바뀌었어요. 이미 가입한 고객 안내만 남았어요',
      href: '/care',
      checked: '2026-12-11',
    },
  ] as BenefitRow[],
  /* 아직 원문 대조 전 — 값은 싣지 않고 이름만 둔다 */
  pending: ['으뜸효율 가전 환급', '카드 청구할인', '배송·설치 옵션 요금', '구독 제휴 혜택'],
}

/* 출고가는 값을 싣지 않고 삼성닷컴으로 보낸다 */
export const SAMSUNG_HOME = 'https://www.samsung.com/sec/'
