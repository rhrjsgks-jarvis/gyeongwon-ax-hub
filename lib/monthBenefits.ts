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
  validFrom: '2026-12-01',
  validUntil: '2026-12-31',
  checked: '2026-12-12',
  rows: [
    {
      title: '블루패스 구독료 할인 (12.01~12.31)',
      detail: '선납 최대 5% · 다품목 최대 5% · 추가 구독 최대 3% · 포인트 최대 3% — 다품목과 추가 구독은 함께 못 받아요',
      href: '/care',
      checked: '2026-12-12',
      source: 'https://www.samsung.com/sec/ai-subs/guide/',
    },
    /* 2026-12-12 원문 대조로 추가(구독 제휴 혜택 · 카드 청구할인 · 배송·설치 옵션) — 금액은 원문 그대로, 판매가는 싣지 않는다 */
    {
      title: '구독 제휴카드 할인 (12.01~12.31)',
      detail: '삼성·롯데·우리·KB국민·하나·광주은행BC 6종 · 전월 실적 구간이 높을수록 할인이 커져요 · 삼성카드 높은 구간은 월 구독료 7만 원 이상일 때만',
      href: '/care',
      checked: '2026-12-12',
      source: 'https://www.samsung.com/sec/ai-subs/guide/',
    },
    {
      title: '삼성닷컴 Holiday Sale 카드 혜택 (12.01~12.31)',
      detail: '삼성·KB국민·롯데카드 50만 원 이상 결제일 7% 할인(월 누적 한도, 예산 소진 시 조기 종료) · 삼성카드 캐시백 · 100만 원 이상 12개월, 200만 원 이상 24개월 무이자 — 삼성닷컴 온라인 행사라 매장 구매에는 다를 수 있어요',
      href: '/finder',
      checked: '2026-12-12',
      source: 'https://www.samsung.com/sec/event/2026-holiday-sale/',
    },
    {
      title: '배송·설치 유료 옵션 (상시)',
      detail: '오늘보장 배송(모바일·PC, 수도권) 5천 원 · 오늘보장 설치(정오 전 주문, 평일) 10만 원 · 시간 맞춤·저녁 설치 2만~7만 원 — 에어컨·식기세척기·정수기 등은 오늘보장 설치가 안 돼요',
      href: '/install-cost',
      checked: '2026-12-12',
      source: 'https://www.samsung.com/sec/eventList/delivery-service/',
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
      checked: '2026-12-12',
    },
  ] as BenefitRow[],
  /* 아직 원문 대조 전 — 값은 싣지 않고 이름만 둔다 */
  /* 으뜸효율: 2026-12-12 기준 12월 진행 공지를 찾지 못함 — 정부 공지가 나오면 대조 후 올린다 */
  pending: ['으뜸효율 가전 환급'],
}

/* 출고가는 값을 싣지 않고 삼성닷컴으로 보낸다 */
export const SAMSUNG_HOME = 'https://www.samsung.com/sec/'
