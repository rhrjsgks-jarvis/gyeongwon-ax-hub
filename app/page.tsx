'use client'

import { useEffect, useState } from 'react'
import { HIDDEN } from '@/lib/hidden'   // 잠시 감춘 도구(시크릿쿠폰 — 2026-10-27)
import styles from './home.module.css'
import ConsultHome from '@/components/ConsultHome'
import SalesDesk from '@/components/SalesDesk'
import ConsultTray from '@/components/ConsultTray'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { logEvent, LogModule } from '@/lib/logEvent'
import Icon, { IconName } from '@/components/Icon'
import SearchTrends from '@/components/SearchTrends'
import SearchBox from '@/components/SearchBox'
import TodayDesk from '@/components/TodayDesk'
import PersonalTools from '@/components/PersonalTools'
import MonthBenefits from '@/components/MonthBenefits'
import QRCode from '@/components/QRCode'
import { APP_VERSION, versionLabel } from '@/lib/version'
import { DEV_MODULES } from '@/lib/devModules'
import { STORE_LIST, getStoreCode } from '@/lib/stores'
import { openCalcWindow } from '@/lib/calcApps'

/*
 * 배포 주소. **`salescopilot.vercel.app` 은 쓸 수 없다** — 이미 다른 사람의 앱이 그 이름을
 * 쓰고 있다("Sales Copilot - Video Meeting"). 그래서 뒤에 `-store` 를 붙였다.
 * 화면에 적히는 주소도 이 상수에서 나온다 — 두 곳이 어긋난 적이 있다.
 * 프로젝트 이름을 바꾸면 여기만 고치면 된다.
 */
const HUB_URL = 'https://salescopilot-store.vercel.app'

type ModuleCard = {
  href: string
  icon: IconName
  title: string
  /* 옛 이름 — 제목 아래 작은 줄로 나온다. 없는 모듈은 그 줄이 아예 안 그려진다 */
  sub?: string
  desc: string
  color: string
  bg: string
  updated: string
  status: string
  external?: boolean
  logKey?: LogModule
}

const MODULE_GROUPS: { title: string; direct?: boolean; modules: ModuleCard[] }[] = [
  {
    /*
     * 「제품 상담 도구」 7개를 셋으로 나눴다(2026-10-23 사장님 승인 — 태블릿 개편안).
     * 한 묶음에 일곱이면 무엇이 어디 있는지 안 보인다. 찾는 질문이 다르다 —
     * 「이 제품 어때요」(제품 정보) · 「들어가나요·고장 나면」(설치 · AS) · 「구독하면 뭘 받나요」(구독 케어).
     * 사이드바 NAV_GROUPS 와 짝이다 — 한쪽만 고치면 화면마다 다른 말을 한다.
     */
    title: '제품 정보',
    modules: [
      {
        href: '/finder',
        icon: 'finder',
        title: '모델파인더',
        /* 옛 이름 — 제목 아래 작은 줄로 내린다(괄호로 한 줄에 붙이면 지저분하다) */
        sub: '제품 상세검색',
        desc: '치수·기능 조건으로 좁히는 전문 검색 — CE·MX·리빙·Harman 전 제품(2,068종)',
        color: '#1428A0',
        bg: '#EEF2FF',
        updated: '2026.08',
        status: 'live',
      },
      {
        href: '/eyewear',
        icon: 'display',
        title: '젠틀몬스터 인텔리전트 아이웨어',
        desc: '모델별 가격과 호환 기기 · 젠틀몬스터 구매처와 삼성 체험 매장 안내',
        color: '#1428A0',
        bg: '#EEF2FF',
        updated: '2026.12',
        status: 'live',
      },
      {
        href: '/compare',
        icon: 'compare',
        title: '타사비교 세일즈가이드',
        desc: '모델 선택 또는 URL 입력으로 즉시 비교표 + 셀링포인트 + 응대 스크립트 생성',
        color: '#1428A0',
        bg: '#EEF2FF',
        updated: '2026.07',
        status: 'live',
      },
      {
        href: 'https://www.samsungstore.com/event/catalog.sesc?menu=w110',
        icon: 'catalog',
        title: '모바일 카탈로그',
        desc: '삼성스토어 제품 카탈로그를 모바일로 바로 열람',
        color: '#1428A0',
        bg: '#EEF2FF',
        updated: '2026.07',
        status: 'live',
        external: true,
        logKey: 'catalog',
      },
    ],
  },
  {
    title: '설치 · AS',
    modules: [
      {
        href: '/install',
        icon: 'install',
        title: '제품별 설치환경 가이드',
        desc: '품목별 설치 공간·전기/급배수 요건 + 설치 전 준비(멀티탭 16A 안전 기준)',
        color: '#1428A0',
        bg: '#EEF2FF',
        updated: '2026.07',
        status: 'live',
      },
      {
        href: '/install-cost',
        icon: 'bolt',
        title: '설치비용',
        desc: '신규 설치 추가비 + 특수장비(사다리차·스카이·양중비) + 가구장 리폼(인테리어핏 정찰제·냉장고장 규격·품목별 타공) · 이전설치 요금은 AS 관련 정보 › 케어플러스',
        color: '#1428A0',
        bg: '#EEF2FF',
        updated: '2026.08',
        status: 'live',
      },
      {
        href: '/as',
        icon: 'warranty',
        title: 'AS 관련 정보',
        desc: '무상보증·핵심부품·부품보유기간 + 수리비(출장비·부품가·가전 소모품가·교환·환불) + 케어플러스 요금(이전설치·자기부담금) + AS센터 찾기 + 연락처',
        color: '#1428A0',
        bg: '#EEF2FF',
        updated: '2026.08',
        status: 'live',
      },
    ],
  },
  {
    /*
     * 부품·소모품 바로가기 (2026-10-29 사장님 승인 시안). 자료는 AS 관련 정보 › 수리비 그대로이고
     * 여기는 그 칸을 바로 여는 문이다(?fs=). 사이드바 NAV_GROUPS 의 같은 이름 그룹과 짝이다.
     */
    title: '부품 · 소모품',
    modules: [
      {
        href: '/as?fs=phone',
        icon: 'phone',
        title: '휴대폰 부품가',
        desc: '갤럭시 S·A · 폴더블 자가수리 부품 판매가·반납가 (삼성전자서비스 원문)',
        color: '#1428A0',
        bg: '#EEF2FF',
        updated: '2026.10',
        status: 'live',
      },
      {
        href: '/as?fs=tablet',
        icon: 'tablet',
        title: '태블릿 부품가',
        desc: '갤럭시 탭 자가수리 부품 판매가·반납가',
        color: '#1428A0',
        bg: '#EEF2FF',
        updated: '2026.10',
        status: 'live',
      },
      {
        href: '/as?fs=pc',
        icon: 'laptop',
        title: 'PC 부품가',
        desc: '갤럭시 북 Pro 시리즈 · 모니터 스탠드 부품가',
        color: '#1428A0',
        bg: '#EEF2FF',
        updated: '2026.10',
        status: 'live',
      },
      {
        href: '/as?fs=consum',
        icon: 'filter',
        title: '가전 소모품가',
        desc: '공기청정기·에어컨·냉장고 등 필터·소모품 가격 — 같은 라인끼리 묶어 찾기',
        color: '#1428A0',
        bg: '#EEF2FF',
        updated: '2026.10',
        status: 'live',
      },
    ],
  },
  {
    title: '구독 케어',
    modules: [
      {
        href: '/care',
        icon: 'care',
        title: 'AI구독 케어 안내',
        desc: '제품별 구독 기간·주기에 따라 받는 케어 서비스 안내',
        color: '#1428A0',
        bg: '#EEF2FF',
        updated: '2026.08',
        status: 'live',
      },
    ],
  },
  {
    /*
     * 「구독계산기」 — 별도 섹션 (2026-11-02 사장님 지시: 구독 케어와 휴대폰계산기 사이).
     * Apps Script 웹앱을 휴대폰계산기와 같은 방식으로 안는다(`app/subs-calc/page.tsx`).
     * 사이드바 `NAV_GROUPS` 의 같은 이름 그룹과 짝이다.
     */
    title: '구독계산기',
    /* 카드 하나뿐 — 섹션을 펼치지 않고 제목 줄이 바로 그 도구로 간다(2026-11-02 사장님 지시) */
    direct: true,
    modules: [
      {
        href: '/subs-calc',
        icon: 'ticket',
        title: '구독계산기',
        sub: 'AI 구독 계산기',
        desc: '모델별 구독료 찾기 · 선납 비율과 회차별 납부액 비교 · 기존 계산기 연결',
        color: '#1428A0',
        bg: '#EEF2FF',
        updated: '2027.01',
        status: 'live',
      },
    ],
  },
  {
    /*
     * 「휴대폰계산기」(옛 「통신향자급제상담도구」, 2026-11-02 사장님 지시로 이름 변경) — 별도 섹션 (2026-09-16 사장님 지시: *"개발중인서비스에서
     * 내보내고 왼쪽 사이드바에 제품상담도구 아래 [통신향자급제상담도구] 로 제목을 신설"*).
     * 제품 상담 도구 안에 넣지 않는 이유는 성격이 다르기 때문이다 — 저쪽은 가전 상담이고
     * 이쪽은 휴대폰 개통 조건(지원금·약정·할부·카드)을 견주는 도구다. 사이드바의 같은
     * 이름 그룹(`NAV_GROUPS`)과 짝이다 — 한쪽만 고치면 화면마다 다른 말을 한다.
     */
    title: '휴대폰계산기',
    /* 카드 하나뿐 — 섹션을 펼치지 않고 제목 줄이 바로 그 도구로 간다(2026-11-02 사장님 지시) */
    direct: true,
    modules: [
      {
        /*
         * Apps Script 웹앱을 iframe 으로 안는다(`app/mobile-calc/page.tsx`). 원본은
         * 로컬 `~/mobile phone/계산기_웹앱_v3`. 매장에 붙은 QR 로 열리는 그 화면과
         * **같은 도구**다 — 별개 사이트가 아니라 여기서 열어도 같은 시트에 로그가 쌓인다.
         */
        href: '/mobile-calc',
        icon: 'phone',
        title: '휴대폰계산기',
        // 옛 이름 — 통합검색이 그 말로도 찾는다(상담사가 「통신향 상담기」·「통신향 · 자급제 비교계산기」로 부른다)
        sub: '통신향 · 자급제 비교계산기 · 통신향 상담기',
        desc: '모델 고르면 출고가 자동 — 공시·매장 지원금 · 선택약정 · 할부수수료 5.9% · 제휴카드까지 넣어 24개월 총비용과 월 실부담을 비교',
        color: '#1428A0',
        bg: '#EEF2FF',
        updated: '2026.09',
        status: 'live',
      },
    ],
  },
  {
    title: '교육',
    modules: [
      {
        href: '/test',
        icon: 'quiz',
        title: '레벨업 챌린지',
        desc: '2026 제품 전문가 역량 평가 · 25문항 · 30분',
        color: '#1428A0',
        bg: '#EEF2FF',
        updated: '2026.08',
        status: 'live',
      },
      {
        href: '/quiz',
        icon: 'target',
        title: 'URL 퀴즈 생성기',
        desc: '자사·경쟁사 URL 입력 → 직원 평가용 인터랙티브 퀴즈 즉시 생성',
        color: '#1428A0',
        bg: '#EEF2FF',
        updated: '2026.07',
        status: 'live',
      },
    ],
  },
  {
    /*
     * 카드가 없는 섹션이다 — 이 섹션의 알맹이는 아래 두 「링크 카드」(쿠폰·컨시어지)이고
     * 접수 포스터는 **컨시어지 카드 안**으로 들어갔다(2026-08-30 사장님 지시).
     */
    title: '매장운영 도구',
    modules: [],
  },
  {
    /*
     * 자유게시판은 매장운영 도구에 넣지 않는다 — 2026-08-31 사장님 지시:
     * *"매장운영도구말고 별도로 빼주세요 위치는 매장운영도구 하단"*. 이름도
     * '팀 게시판'에서 바꿨다(같은 지시).
     */
    title: '자유게시판',
    modules: [
      {
        href: '/board',
        icon: 'chat',
        title: '자유게시판',
        desc: '공지·정보·질문·건의 — 경원영업팀이 함께 적는 자리',
        color: '#1428A0',
        bg: '#EEF2FF',
        updated: '2026.08',
        status: 'live',
      },
    ],
  },
  {
    // 아직 다듬는 중인 것. status 가 'live' 가 아니면 「구축중」 배지가 붙는다.
    // 목록은 `lib/devModules.ts` 한 곳에서만 적는다 — 사이드바의 '개발중인 서비스'가
    // 같은 것을 보여주므로, 두 곳에 적으면 어긋나고 어긋난 쪽을 본 상담사가 헤맨다.
    title: '개발 중',
    modules: DEV_MODULES as unknown as ModuleCard[],
  },
]

// 사용현황 대시보드는 그룹에 속하지 않고 허브 최하단에 별도 섹션으로 운영
const ADMIN_MODULE: ModuleCard = {
  href: '/admin',
  icon: 'dashboard',
  title: '사용현황 대시보드[관리자용]',
  desc: '모듈별 사용 현황 · 팀 AI 활용도 통계 · CSV 내보내기 (비밀번호 필요)',
  color: '#1428A0',
  bg: '#EEF2FF',
  updated: '2026.07',
  status: 'live',
}

const CONCIERGE_LINKS = [
  {
    href: 'https://script.google.com/macros/s/AKfycbzhQZIPSl8_bCnw4Sp0BRs2SkxWukAx5Eg0L3gE8U93e1SzvEsdoguGYIf4isur_SCZ/exec?s=ZN01',
    icon: 'ticket' as IconName,
    label: '컨시어지 접수',
    desc: '성함·연락처로 대기접수 · 대기번호 발급',
  },
  {
    href: 'https://script.google.com/macros/s/AKfycbzhQZIPSl8_bCnw4Sp0BRs2SkxWukAx5Eg0L3gE8U93e1SzvEsdoguGYIf4isur_SCZ/exec?page=admin&s=ZN01',
    icon: 'ticket' as IconName,
    label: '컨시어지 관리자',
    desc: '대기 호출 · 완료처리 (직원용)',
  },
  {
    href: 'https://script.google.com/macros/s/AKfycbzhQZIPSl8_bCnw4Sp0BRs2SkxWukAx5Eg0L3gE8U93e1SzvEsdoguGYIf4isur_SCZ/exec?page=board&s=ZN01',
    icon: 'display' as IconName,
    label: '매장 전광판',
    desc: '대기 현황 실시간 안내판',
  },
  /*
   * 접수 포스터는 **컨시어지 안에 둔다**(2026-08-30 사장님 지시). 예전에는 사이드바
   * 최상위 항목이자 별도 허브 카드였는데, 이 포스터가 하는 일은 **컨시어지 접수 QR 을
   * 벽에 붙이는 것** 하나뿐이라 컨시어지를 떠나면 뜻이 없다.
   *
   * **우리 앱 안의 화면이라 다르게 다룬다** — 지점 코드를 붙이지 않고(포스터가 스스로
   * 지점을 고르고 `withStoreCode` 는 상대경로에서 던진다) 같은 탭에서 연다(새 탭으로
   * 열면 방금 세운 뒤로가기가 끊긴다). 로그도 컨시어지가 아니라 제 이름으로 남긴다 —
   * 대시보드에서 포스터 사용량이 사라지면 안 된다.
   */
  {
    href: '/poster',
    icon: 'qr' as IconName,
    label: '컨시어지 접수 포스터',
    desc: '매장 접수 QR 포스터 — 인쇄해서 붙인다',
    internal: true,
    log: 'poster' as LogModule,
  },
]

/*
 * 매장별 확인하기 드롭다운 — 지점명을 고르면 컨시어지 접수/관리자/전광판 링크의 `s=`
 * 파라미터가 그 점코드로 바뀐다. 기본값은 이 기기가 고른 지점이고, 아직 안 골랐으면
 * 목록 첫 항목(스타필드 수원)이다.
 *
 * **목록은 `lib/stores.ts` 한 곳에 있다** — 첫 접속 지점 고르기·점별 로그가 같은 것을
 * 봐야 해서 옮겼다. 여기 다시 적으면 한쪽만 고쳤을 때 화면이 서로 다른 말을 한다.
 */

const CONCIERGE_USAGE = [
  { step: '1', text: '고객이 매장 방문 시 "컨시어지 접수"에서 성함·연락처를 입력해 대기 등록 → 대기번호가 발급됩니다.' },
  { step: '2', text: '"매장 전광판"을 매장 내 모니터·태블릿에 항상 띄워 두면 대기번호·순번이 고객에게 실시간으로 보입니다.' },
  { step: '3', text: '상담 가능해지면 담당 직원이 "컨시어지 관리자"에서 해당 대기번호를 호출·완료 처리합니다.' },
]

const COUPON_LINKS = [
  {
    href: 'https://script.google.com/macros/s/AKfycbzXMz57Vo-w15z_FOI2lg4iOMQBBoRW0p2JQIiB1kKXWs5cEKquVt_-Qug2r3MemA/exec',
    icon: 'coupon' as IconName,
    label: '시크릿쿠폰',
    desc: '매장별 쿠폰 재고 · 발급현황 조회',
  },
]


/*
 * 섹션 앵커 — 좁은 화면 하단 바로가기의 '교육'·'매장운영'이 이 자리로 데려간다.
 * 그 둘은 페이지가 아니라 **분류**라 도구가 여럿이므로, 허브의 그 섹션을 펼쳐 보여주는 것이 맞다.
 * ANCHOR_SECTION 에도 함께 넣어야 모바일에서 접힌 섹션이 펼쳐진다.
 */
const SECTION_ID: Record<string, string> = {
  '제품 정보': 'product',
  '설치 · AS': 'install-as',
  '부품 · 소모품': 'parts',
  '구독 케어': 'care',
  '교육': 'edu',
  '매장운영 도구': 'store',
}

const TIPS = [
  { icon: 'compare' as IconName, situation: '고객이 타사 제품을 비교할 때', tool: '타사비교', href: '/compare' },
  { icon: 'care' as IconName, situation: 'AI구독 케어 항목을 안내할 때', tool: 'AI구독 케어 안내', href: '/care' },
  { icon: 'search' as IconName, situation: '무엇이든 빠르게 찾을 때', tool: '통합검색', href: '/search' },
  { icon: 'quiz' as IconName, situation: '팀 교육 퀴즈 자료를 만들 때', tool: 'URL 퀴즈 생성기', href: '/quiz' },
  { icon: 'install' as IconName, situation: '설치 가능 여부를 확인할 때', tool: '설치환경 가이드', href: '/install' },
]

const GUIDE = [
  { step: '01', text: '통합검색 — 조건을 띄어쓰기로 겹쳐 앱 안의 모든 자료를 한 번에' },
  { step: '02', text: 'AI구독 케어 — 제품별 케어 주기·항목 즉시 조회' },
  { step: '03', text: '타사비교 — URL 입력으로 비교표 자동 생성' },
  { step: '04', text: '사용현황 대시보드 — 내 사용 통계 확인 · CSV 내보내기' },
]

function StatusBadge({ status }: { status: string }) {
  if (status === 'live') {
    return (
      <span className="badge text-emerald-700 bg-emerald-50 border border-emerald-200">
        ✓ 운영중
      </span>
    )
  }
  return (
    <span className="badge text-amber-700 bg-amber-50 border border-amber-200">
      <Icon name="build" size={12} className="inline-block align-[-2px] mr-1" /> 구축중
    </span>
  )
}

function ModuleTile({ mod }: { mod: ModuleCard }) {
  const cardBody = (
    <div className="module-card group">
      <div className="flex items-start justify-between mb-2 md:mb-3 gap-1">
        <div
          className="w-8 h-8 md:w-10 md:h-10 rounded-[10px] md:rounded-[10px] flex items-center justify-center text-[15px] md:text-[22px] shrink-0"
          style={{ background: mod.bg, color: mod.color }}
        >
          <Icon name={mod.icon} size={20} className="md:hidden" />
          <Icon name={mod.icon} size={24} className="hidden md:block" />
        </div>
        <StatusBadge status={mod.status} />
      </div>
      {/*
        **꺾쇠 꼬리(`[관리자용]`)는 다음 줄로 내린다**(2026-08-29 사장님 지시).
        폰에서 카드가 2열이라 폭이 174px 뿐이고, `사용현황 대시보드[관리자용]` 이
        **`…대시보드[관리자` / `용]` 로 단어 가운데에서 잘렸다**(실측).

        **문자열 자체는 그대로 둔다** — 이 명칭은 사이드바·관리자 화면과 같아야 하고
        `test-admin` 이 문자열로, 통합검색 색인이 카드 제목으로 들고 있다. 자르는 것은
        **화면에서만** 한다(사이드바도 같은 방식이다).
      */}
      <h2 className="font-bold text-[13.5px] md:text-[15px] mb-1 group-hover:text-[#1428A0] transition-colors leading-snug">
        {mod.title.replace(/\s*\[.*$/, '')}
        {mod.external && <Icon name="external" size={12} className="inline-block align-[-1px] ml-1 text-[#d1d5db]" />}
        {/\[(.+)\]/.test(mod.title) && (
          <span className="block text-xs font-bold text-[#9ca3af] mt-0.5">
            {(mod.title.match(/\[(.+)\]/) || [])[1]}
          </span>
        )}
      </h2>
      {/* 옛 이름이 있는 모듈만 한 줄 더 — 없는 모듈은 이 줄이 아예 안 그려진다 */}
      {mod.sub && <p className="text-xs md:text-xs text-[#9ca3af] font-normal -mt-0.5 mb-1">{mod.sub}</p>}
      <p className="text-xs md:text-xs text-[#5b6476] leading-relaxed mb-2">{mod.desc}</p>
      <p className="text-xs text-[#d1d5db] font-normal">DB {mod.updated} 기준</p>
    </div>
  )

  if (mod.external) {
    return (
      <a
        href={mod.href}
        target="_blank"
        rel="noopener noreferrer"
        className="no-underline"
        onClick={() => mod.logKey && logEvent(mod.logKey, 'page_view')}
      >
        {cardBody}
      </a>
    )
  }

  return (
    <Link prefetch={false} href={mod.href} className="no-underline">
      {cardBody}
    </Link>
  )
}

function withStoreCode(href: string, code: string): string {
  const url = new URL(href)
  url.searchParams.set('s', code)
  return url.toString()
}

function LinkListCard({
  id, icon, title, subtitle, links, logKey, usage, note, stores,
}: {
  id: string
  /* 이모지가 아니라 아이콘 이름이다 — 허브와 도구가 같은 그림을 쓰게 한다 */
  icon: IconName
  title: string
  subtitle: string
  links: { href: string; icon: IconName; label: string; desc: string; internal?: boolean; log?: LogModule }[]
  logKey: LogModule
  usage?: { step: string; text: string }[]
  note?: string
  stores?: { code: string; name: string }[]
}) {
  // 기본값을 특정 지점(스타필드 수원)으로 두면 다른 매장 사용자가 선택 없이 눌렀을 때 남의
  // 매장 정보가 열리므로, 처음에는 빈 값으로 두고 지점 선택을 먼저 유도한다.
  //
  // **접속 지점은 예외다**(2026-08-30 사장님 지시 — 매장별로 확인하기와 접수 포스터의
  // 지점이 자동으로 일치해야 한다). 지점 문에서 고른 자기 매장(axhub_store)으로 미리
  // 맞춘다 — 남의 매장이 아니라 그 사람의 매장이라 예전 결정(하드코딩 금지)과
  // 어긋나지 않는다. 테스트점(Z000)은 채우지 않는다. SSR 하이드레이션이 어긋나지
  // 않게 마운트 뒤에 넣는다.
  const [storeCode, setStoreCode] = useState('')
  useEffect(() => {
    if (!stores || storeCode) return
    try {
      const mine = sessionStorage.getItem('axhub_store')
      if (mine && mine !== 'Z000' && stores.some((x) => x.code === mine)) setStoreCode(mine)
    } catch { /* sessionStorage 를 못 쓰면 예전처럼 직접 고른다 */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const storeReady = !stores || !!storeCode
  // 지점명 ㄱ~ㅎ 순 정렬 (영문·숫자로 시작하는 매장명은 한글 앞에 배치됨)
  const sortedStores = stores ? [...stores].sort((a, b) => a.name.localeCompare(b.name, 'ko')) : []

  return (
    <div id={id} className="bg-white rounded-[14px] p-4 border border-gray-100 scroll-mt-20">
      <h3 className="font-bold text-[13.5px] text-[#374151] mb-0.5 flex items-center gap-1.5"><Icon name={icon} size={16} style={{ color: '#1428A0' }} /> {title}</h3>
      <p className="text-xs text-[#d1d5db] font-normal mb-3">{subtitle}</p>
      {stores && stores.length > 0 && (
        <div className="mb-3 pb-3 border-b border-gray-100">
          <p className="text-xs font-bold text-[#9ca3af] mb-1.5 flex items-center gap-1"><Icon name="store" size={12} /> 매장별로 확인하기</p>
          <select
            value={storeCode}
            onChange={(e) => setStoreCode(e.target.value)}
            className={`w-full border rounded-[10px] px-3 py-2.5 text-[13.5px] focus:outline-none focus:border-blue-400 ${
              storeCode ? 'border-gray-200 text-[#374151]' : 'border-blue-300 text-blue-700 font-bold'
            }`}
          >
            <option value="">지점명 선택하기</option>
            {sortedStores.map((s) => (
              <option key={s.code} value={s.code}>{s.name}</option>
            ))}
          </select>
        </div>
      )}
      <div className="flex flex-col gap-1">
        {links.map((l) => (
          <a
            key={l.href}
            /* 내부 링크(접수 포스터)에도 고른 지점을 실어 보낸다(2026-08-30 사장님 지시 —
               "강릉점을 골랐으면 접수포스터도 자동으로 강릉점"). IframeModule 이 쿼리를
               iframe 까지 전달하고, 포스터가 ?s= 를 최우선으로 읽는다. */
            href={l.internal ? (stores && storeCode ? l.href + '?s=' + storeCode : l.href) : stores ? (storeCode ? withStoreCode(l.href, storeCode) : undefined) : l.href}
            target={l.internal ? undefined : '_blank'}
            rel={l.internal ? undefined : 'noopener noreferrer'}
            className={`no-underline ${l.internal || storeReady ? '' : 'pointer-events-none opacity-40'}`}
            aria-disabled={!l.internal && !storeReady}
            /* 내부 링크(예: /poster)는 그 라우트가 page_view 를 쌓는다 — 여기서도 쌓으면
               한 번 연 것이 두 건이 된다(실측: 포스터가 그랬다). 외부 링크만 여기서 쌓는다. */
            onClick={() => !l.internal && logEvent(l.log || logKey, 'page_view')}
          >
            <div className="flex items-center gap-3 rounded-[10px] px-3 py-2.5 hover:bg-gray-50 transition-colors">
              <Icon name={l.icon} size={17} className="flex-shrink-0" style={{ color: '#1428A0' }} />
              <div className="flex-1 min-w-0">
                <p className="text-[13.5px] font-bold text-[#0b1220]">{l.label}</p>
                <p className="text-xs text-[#9ca3af]">{l.desc}</p>
              </div>
              <Icon name="external" size={12} className="text-[#d1d5db]" />
            </div>
          </a>
        ))}
        {!storeReady && (
          <p className="text-xs text-blue-600 px-3 pt-1">
            위에서 지점명을 먼저 선택하면 해당 매장 정보로 연결됩니다.
          </p>
        )}
      </div>
      {usage && usage.length > 0 && (
        <div className="mt-3 pt-3 border-t border-gray-100">
          <p className="text-xs font-bold text-[#9ca3af] mb-1.5 flex items-center gap-1"><Icon name="book" size={12} /> 사용 방법</p>
          <div className="flex flex-col gap-1">
            {usage.map((u) => (
              <div key={u.step} className="flex items-start gap-2">
                <span
                  className="shrink-0 mt-0.5 text-xs font-bold text-white rounded-full w-4 h-4 flex items-center justify-center"
                  style={{ background: '#1428A0' }}
                >
                  {u.step}
                </span>
                <p className="text-xs text-[#5b6476] leading-relaxed">{u.text}</p>
              </div>
            ))}
          </div>
        </div>
      )}
      {note && (
        <div className="mt-3 rounded-[10px] px-3 py-2.5" style={{ background: '#EFF6FF' }}>
          <p className="text-xs text-blue-700 leading-relaxed flex items-start gap-1.5"><Icon name="bulb" size={13} className="flex-shrink-0 mt-0.5" /> <span>{note}</span></p>
        </div>
      )}
    </div>
  )
}

function AccordionHeader({
  title, isOpen, onClick,
}: {
  title: string
  isOpen: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full flex items-center justify-between mb-2 px-1 text-left"
    >
      <h3 className="font-bold text-[13.5px] text-[#374151]">{title}</h3>
      <span
        className="text-xs text-[#9ca3af] transition-transform md:hidden"
        style={{ transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)' }}
      >
        ▼
      </span>
    </button>
  )
}

const filters: Record<string, string[]> = {
  '전체': [],
  '제품 정보': ['제품 정보'],
  '설치 · AS': ['설치 · AS'],
  '부품 · 소모품': ['부품 · 소모품'],
  '구독 · 계산기': ['구독 케어', '구독계산기', '휴대폰계산기'],
  '교육 · 매장': ['교육', '매장운영 도구', '자유게시판', '개발 중'],
}

export default function Home() {
  const router = useRouter()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('전체')
  function chooseFilter(label: string) {
    // ?? ?? ????? ?? ??? hashchange? ????? ?? ??? ???.
    if (window.location.hash) {
      window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search)
    }
    setFilter(label)
    setOpenSections(prev => ({ ...prev, ...Object.fromEntries(filters[label].map(key => [key, true])) }))
  }
  const [copied, setCopied] = useState(false)
  // 모바일에서는 클릭해야 펼쳐지는 아코디언, md 이상(데스크탑)에서는 항상 펼침 — 기본은 전부 접힘
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({})
  function toggleSection(key: string) {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  // 허브 메인 페이지뷰는 더 이상 기록하지 않는다 — 모든 모듈의 진입점이라
  // 링크를 타고 들어오거나 카드를 누르기만 해도 조회수가 쌓여 집계를 왜곡했다.
  // 통합검색(hub/search)·건의(hub/feedback)는 의도적인 행동이라 그대로 기록한다.

  // 통합검색에서 /#coupon · /#concierge 같은 앵커로 들어오는 경로 처리.
  // 모바일은 섹션이 접힌 채로 시작해 대상 요소가 hidden이라 브라우저가 스크롤 대상으로 잡지
  // 못하고, 클릭해도 아무 일이 없는 것처럼 보인다. 앵커가 속한 섹션을 먼저 펼친 뒤 스크롤한다.
  // (Next 클라이언트 네비게이션에서는 해시가 있어도 브라우저 기본 스크롤이 일어나지 않는
  //  경우가 있어 직접 scrollIntoView를 호출한다)
  const ANCHOR_SECTION: Record<string, string> = {
    coupon: '매장운영 도구',
    concierge: '매장운영 도구',
    product: '제품 정보',
    'install-as': '설치 · AS',
    parts: '부품 · 소모품',
    care: '구독 케어',
    tools: '제품 정보',   // 옛 주소(/#tools) — 저장해 둔 링크가 깨지지 않게
    edu: '교육',
    store: '매장운영 도구',
  }
  /*
   * **해시가 바뀔 때마다** 그 섹션을 펼치고 그 자리로 데려간다.
   *
   * 예전에는 마운트될 때 한 번만 봤다. 그런데 하단 바로가기의 분류 탭('제품 상담 도구' ·
   * '교육' · '매장운영')은 **허브에 있는 상태에서 누르면 주소의 해시만 바뀐다** — 화면을
   * 새로 띄우지 않으므로 그 한 번이 다시 오지 않는다. 실측으로 눌러도 **섹션이 접힌 채
   * 그대로**였다(2026-08-11). 하단 탭이 하는 일이 바로 이것이라 그러면 탭이 아무 일도
   * 안 하는 셈이다. `hashchange` 를 함께 듣는다.
   */
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined
    function openFromHash() {
      const id = window.location.hash.slice(1)
      if (!id) return
      setFilter('전체')
      const section = ANCHOR_SECTION[id]
      if (section) setOpenSections((prev) => (prev[section] ? prev : { ...prev, [section]: true }))
      // 섹션이 펼쳐져 레이아웃이 잡힌 다음 프레임에 스크롤
      clearTimeout(t)
      t = setTimeout(() => {
        document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }, 60)
    }
    openFromHash()
    window.addEventListener('hashchange', openFromHash)
    return () => { clearTimeout(t); window.removeEventListener('hashchange', openFromHash) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function handleCopy() {
    navigator.clipboard.writeText(HUB_URL).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }).catch(() => {
      /* 실패를 조용히 삼키면 버튼이 "눌렸나?"가 된다 — 주소를 직접 보여 손으로 복사하게 한다 */
      window.prompt('복사가 막혔습니다 — 주소를 길게 눌러 복사하세요', HUB_URL)
    })
  }

  /*
   * 날짜는 **하이드레이션이 끝난 뒤에** 채운다.
   *
   * 서버에서 그린 날짜와 브라우저가 하이드레이션할 때의 날짜가 다르면 React 가
   * hydration mismatch(#418·#425)를 내고 화면이 통째로 다시 그려진다. 이 페이지는 빌드
   * 시점에 미리 그려지므로, 빌드와 접속 사이에 날이 바뀌면 반드시 어긋난다 —
   * 실제로 CI 가 00:00 UTC 를 넘기며 돌다가 이 오류로 실패했다. 매장에서도 자정을 넘겨
   * 열어 두면 어제 날짜가 남는다.
   *
   * 첫 렌더에는 비워 두고(서버와 같은 결과) useEffect 에서 채운다. 자리를 미리 잡아 두어
   * 글자가 나타날 때 아래 내용이 밀리지 않게 한다.
   */
  const [todayStr, setTodayStr] = useState('')
  useEffect(() => {
    setTodayStr(new Date().toLocaleDateString('ko-KR', {
      month: 'long', day: 'numeric', weekday: 'short',
    }))
  }, [])

  /* 본문 폭 — 넓은 화면에서 768px(max-w-3xl)에 묶여 좌우가 통째로 비어 있었다.
   * 단계적으로 넓히되 한 줄이 너무 길어져 읽기 어려워지지 않게 6xl 에서 멈춘다. */
  return (
    <div className="max-w-3xl xl:max-w-5xl 2xl:max-w-6xl mx-auto">
      <div className={styles.brand}>
        <svg aria-hidden="true" width="32" height="32" viewBox="0 0 32 32"><rect width="32" height="32" rx="10" fill="#164ce1"/><path d="M23 9H13a4 4 0 000 8h6a3 3 0 010 6H8" stroke="white" strokeWidth="3.4" fill="none"/><circle cx="23" cy="9" r="3" fill="#68f4df"/></svg>
        <h1>세일즈 코파일럿</h1>
        <small title={APP_VERSION}>{versionLabel()}</small>
        <time>{todayStr}</time>
      </div>
      <section className={styles.hero} aria-label="통합검색">
        <svg aria-hidden="true" className={styles.art} viewBox="0 0 300 192" fill="none" stroke="#e0f2ff" strokeWidth="1.6" strokeLinejoin="round"><path d="M5 175h288M115 9v176M9 60h278M219 8v174" strokeDasharray="4 5" opacity=".44"/><g fill="#fff" fillOpacity=".14"><rect x="123" y="16" width="90" height="155" rx="5"/><rect x="52" y="82" width="84" height="90" rx="6" fill="#2452c6" fillOpacity="1"/><rect x="225" y="44" width="42" height="128" rx="10"/></g><path d="M168 16v155m-45-71h90M52 102h84M144 92h15m18 0h26M225 146h42"/><circle cx="94" cy="135" r="28"/><circle cx="94" cy="135" r="22" fill="#102d81"/><path d="M73 134q10-8 21 0t21 0" stroke="#6fffe6"/><circle cx="94" cy="92" r="6"/><path d="M63 92h12m35 0h16M232 57h28m-28 5h28m-28 5h28m-28 5h28M183 42h21v28h-21z"/><path stroke="#87ffe8" d="M33 38v24M21 50h24M65 23v14M58 30h14"/></svg>
        <div className={styles.search}>
          <h2>무엇을 찾으세요?</h2>
          <SearchBox
            value={query}
            onChange={setQuery}
            onSubmit={(v) => router.push(`/search?q=${encodeURIComponent(v)}`)}
            placeholder="제품명, 모델코드, 기능 검색"
            inputClassName="flex-1 min-w-0 bg-white text-[15px] text-[#0b1220] outline-none"
          />
          <div className={styles.terms}>
            추천 검색
            {['무풍', '식기세척기', '보증기간'].map(term => (
              <Link prefetch={false} key={term} href={`/search?q=${encodeURIComponent(term)}`}>{term}</Link>
            ))}
          </div>
        </div>
      </section>
      <ConsultHome />
      <SalesDesk>
      <Link href="/consult" prefetch={false} className={styles.fitStart}>
        <strong><Icon name="target" size={20} />고객 맞춤 상담 시작</strong>
        <span>조건 입력부터 제안서까지 →</span>
      </Link>
      <nav aria-label="상담 도구 이동" className={styles.actions}>
        <Link href="/compare"><Icon name="compare" size={18} />타사비교 · 견적</Link>
        <Link href="/quote" prefetch={false}><Icon name="ruler" size={18} />실구매가 계산</Link>
        <button type="button" onClick={() => {
          chooseFilter('전체')
          requestAnimationFrame(() => {
            const title = document.getElementById('hub-tools')
            title?.focus({ preventScroll: true })
            title?.scrollIntoView({ block: 'start' })
          })
        }}><Icon name="dashboard" size={18} />전체 도구 보기</button>
      </nav>
      </SalesDesk>
      <Journey />
      <ConsultTray />
      <PersonalTools />
      <TodayDesk />

      {/* 이달 혜택 · 고객 질문 바로가기 · 자료 점검 현황(2026-12-12 v317 — 사장님 「지금 운영에 올려주세요」) */}
      <MonthBenefits />

      {/* 지금 팀이 많이 찾는 것 — 검색어·도구 순위(2026-08-28 사장님 요청).
          자료가 없거나 얇으면 스스로 안 그린다. */}
      <SearchTrends />

      <h2 id="hub-tools" tabIndex={-1} className={styles.heading}>전체 도구</h2>
      <div className={styles.tabs} role="group" aria-label="도구 분류">
        {Object.keys(filters).map(label => (
          <button key={label} type="button" aria-pressed={filter === label} onClick={() => chooseFilter(label)}>
            {label}
          </button>
        ))}
      </div>
      {/* 모듈 그리드 (섹션별) — 모바일: 클릭해야 펼쳐지는 아코디언 / 데스크탑: 항상 펼침 */}
      {MODULE_GROUPS.map((group) => {
        const filteredOut = filter !== '전체' && !filters[filter].includes(group.title)
        const isOpen = !!openSections[group.title]
        if (group.direct) {
          return (
            <Link
              key={group.title}
              href={group.modules[0].href}
              /* 계산기 둘은 새 창으로 연다(2026-11-02 사장님 지시) */
              onClick={(e) => { if (openCalcWindow(group.modules[0].href)) e.preventDefault() }}
              className={filteredOut ? 'hidden' : styles.direct}
            >
              <h3 className="font-bold text-[13.5px] text-[#374151]">{group.title}</h3>
              <span aria-hidden="true" className="text-[15px] text-[#9ca3af]">›</span>
            </Link>
          )
        }
        return (
          <div key={group.title} hidden={filteredOut} id={SECTION_ID[group.title]} className="mb-5 scroll-mt-20">
            <AccordionHeader title={group.title} isOpen={isOpen} onClick={() => toggleSection(group.title)} />
            <div className={`${isOpen ? 'grid' : 'hidden'} md:grid grid-cols-2 xl:grid-cols-3 gap-2.5 md:gap-3`}>
              {group.modules.map((mod) => (
                <ModuleTile key={mod.href} mod={mod} />
              ))}
            </div>
            {group.title === '매장운영 도구' && (
              <div className={`${isOpen ? 'flex' : 'hidden'} md:flex flex-col gap-3 mt-3`}>
                {!HIDDEN.coupon && <LinkListCard
                  id="coupon"
                  icon="coupon"
                  title="쿠폰 배포 프로그램"
                  subtitle="매장 쿠폰 재고·발급현황 관리"
                  links={COUPON_LINKS}
                  logKey="coupon"
                />}
                <LinkListCard
                  id="concierge"
                  icon="ticket"
                  title="컨시어지 프로그램"
                  subtitle="스타필드 수원 매장 대기접수 시스템"
                  links={CONCIERGE_LINKS}
                  logKey="concierge"
                  usage={CONCIERGE_USAGE}
                  note="고건한 프로에게 연락 주시면 우리 매장에도 동일하게 적용 가능합니다."
                  stores={STORE_LIST}
                />
              </div>
            )}
          </div>
        )
      })}

      {/* 사용현황 대시보드 — 그룹에 속하지 않고 최하단에 별도 운영 */}
      <div className="mb-5">
        <AccordionHeader
          title="사용현황 대시보드[관리자용]"
          isOpen={!!openSections['admin']}
          onClick={() => toggleSection('admin')}
        />
        <div className={`${openSections['admin'] ? 'grid' : 'hidden'} md:grid grid-cols-2 xl:grid-cols-3 gap-2.5 md:gap-3`}>
          <ModuleTile mod={ADMIN_MODULE} />
        </div>
      </div>

      {/* 상황별 도구 추천 */}
      <div className="bg-white rounded-[14px] p-4 border border-gray-100 mb-4">
        <AccordionHeader
          title="상황별 도구 추천"
          isOpen={!!openSections['tips']}
          onClick={() => toggleSection('tips')}
        />
        <div className={`${openSections['tips'] ? 'flex' : 'hidden'} md:flex flex-col gap-1`}>
          {TIPS.map((tip, i) => (
            <Link prefetch={false} key={i} href={tip.href} className="no-underline">
              <div className="flex items-center gap-3 rounded-[10px] px-3 py-2.5 hover:bg-gray-50 transition-colors">
                <Icon name={tip.icon} size={16} className="flex-shrink-0" style={{ color: '#1428A0' }} />
                <div className="flex-1 min-w-0">
                  <p className="text-xs text-[#9ca3af]">{tip.situation}</p>
                  <p className="text-[13.5px] font-bold" style={{ color: '#1428A0' }}>→ {tip.tool}</p>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </div>

      {/* 팀 공유 */}
      <div className="bg-white rounded-[14px] p-4 border border-gray-100 mb-4">
        <AccordionHeader
          title="팀에 공유하기"
          isOpen={!!openSections['qr']}
          onClick={() => toggleSection('qr')}
        />
        <div className={`${openSections['qr'] ? 'flex' : 'hidden'} md:flex gap-4 items-center`}>
          <QRCode
            text={HUB_URL}
            className="w-[88px] h-[88px] rounded-[10px] border border-gray-100 shrink-0"
          />
          <div className="flex-1 min-w-0">
            <p className="text-xs text-[#9ca3af] mb-0.5">경원영업팀 세일즈 코파일럿</p>
            <p className="text-xs font-bold text-[#374151] mb-3 truncate">{HUB_URL.replace('https://', '')}</p>
            <button
              onClick={handleCopy}
              className="w-full py-2 rounded-[10px] text-[13.5px] font-bold text-white transition-colors"
              style={{ background: copied ? '#059669' : '#1428A0' }}
            >
              {copied ? <span className="inline-flex items-center gap-1"><Icon name="check" size={14} /> 복사됨!</span> : <span className="inline-flex items-center gap-1"><Icon name="link" size={14} /> 링크 복사</span>}
            </button>
          </div>
        </div>
      </div>

      {/* 빠른 시작 가이드 */}
      <div className="bg-white rounded-[14px] p-4 border border-gray-100 mb-4">
        <AccordionHeader
          title="처음이라면 — 4가지 도구"
          isOpen={!!openSections['guide']}
          onClick={() => toggleSection('guide')}
        />
        <div className={`${openSections['guide'] ? 'flex' : 'hidden'} md:flex flex-col gap-2`}>
          {GUIDE.map((g) => (
            <div key={g.step} className="flex items-start gap-3">
              <span
                className="shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold text-white"
                style={{ background: '#1428A0' }}
              >
                {g.step}
              </span>
              <p className="text-xs text-[#5b6476] leading-relaxed pt-0.5">{g.text}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

const shortcuts = [['/finder','finder','제품 찾기'],['/own-compare','compare','당사 비교'],['/install','install','설치환경'],['/install-cost','ruler','설치비'],['/as','warranty','AS 보증'],['/care','care','구독 케어'],['/subs-calc','ticket','구독계산기'],['/quote','ruler','견적 상담'],['/consult','target','맞춤 상담'],['/search','search','통합검색']] as const
function Journey(){
  const key='axhub.home.shortcuts'
  const [hidden,set]=useState<string[]>([])
  const [failed,warn]=useState(false)
  useEffect(()=>{
    try{
      const saved=JSON.parse(localStorage.getItem(key)||'[]')
      if(Array.isArray(saved)&&shortcuts.some(([url])=>!saved.includes(url)))set(shortcuts.map(([url])=>url).filter(url=>saved.includes(url)))
    }catch{warn(true)}
  },[])
  function update(next:string[]){
    set(next)
    try{localStorage.setItem(key,JSON.stringify(next));warn(false)}catch{warn(true)}
  }
  const visible=shortcuts.filter(([url])=>!hidden.includes(url))
  return <>
    <nav className={styles.journey} aria-label="상담 단계별 이동">
      {visible.map(([href,icon,label])=>
        <Link key={href} href={href} onClick={e=>{if(openCalcWindow(href))e.preventDefault()}} prefetch={false}><Icon name={icon} size={21}/>{label}</Link>)}
    </nav>
    <details className={styles.customize}>
      <summary>바로가기 편집 · {visible.length}/{shortcuts.length}</summary>
      <p>이 브라우저에서 표시할 도구를 하나 이상 선택하세요.</p>
      {shortcuts.map(([url,,label])=><label key={url}>
        <input type="checkbox" checked={!hidden.includes(url)} disabled={visible.length===1&&!hidden.includes(url)}
          onChange={e=>update(e.target.checked?hidden.filter(x=>x!==url):[...hidden,url])}/> {label}
      </label>)}
      <button onClick={()=>update([])}>기본 구성 복원</button>
      {failed&&<p role="alert">설정을 저장하지 못했습니다.</p>}
    </details>
  </>
}
