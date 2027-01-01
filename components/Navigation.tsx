'use client'

import { useEffect, useRef, useState } from 'react'
import { HIDDEN } from '@/lib/hidden'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import SamsungWordmark from './SamsungWordmark'
import Icon, { IconName } from './Icon'
import { versionLabel } from '@/lib/version'
import FeedbackButton from './FeedbackButton'
import HeaderSearch from './HeaderSearch'
import { getStoreCode, storeName, isTestStore } from '@/lib/stores'
import { openCalcWindow } from '@/lib/calcApps'
import { isFullscreen, fullscreenSupported, enterFullscreen, exitFullscreen } from '@/lib/fullscreen'
import { getZoom, nextZoom, setZoom, ZOOM_EVENT, ZOOM_PATHS } from '@/lib/viewZoom'
import { getNavc, setNavc, getSheet, setSheet, isAppPath, navView, NAVC_EVENT, LG_QUERY } from '@/lib/navCollapse'

/*
 * 전체화면 단추 (2026-10-23 사장님 — QR·즐겨찾기로 여는 브라우저 탭에서 전체화면).
 * 지점 「확인」이 손가락 기기에서 한 번 자동으로 요청하고(StorePicker), 새로고침·가장자리
 * 쓸기로 풀리면 이 단추로 다시 켠다. **지원하지 않는 곳(아이폰 사파리)·설치형 앱에서는
 * 아예 안 그린다** — 눌러도 아무 일이 없는 단추가 가장 나쁘다.
 * 공유·문의 아이콘과 같은 모양(30px · 흰색 18%)이다 — 같은 줄에서 하나만 달라 보이면 안 된다.
 */
/*
 * 폭 문턱을 JS 로 잰다 — **Tailwind 의 `min-[380px]:` 같은 임의 폭 변형이 이 저장소에서는 안 만들어진다.**
 * `lg` 를 raw 미디어(가로로 든 900px 포함)로 정의해 두어 Tailwind 가 임의 min/max 변형을 꺼 버린다
 * (클래스를 써도 CSS 가 없어 조용히 무시된다 — 실측으로 390px 에서도 단추가 사라졌다).
 */
function useMinWidth(px: number): boolean {
  const [ok, setOk] = useState(true)
  useEffect(() => {
    if (!window.matchMedia) return
    const m = window.matchMedia(`(min-width: ${px}px)`)
    const f = () => setOk(m.matches)
    f()
    m.addEventListener ? m.addEventListener('change', f) : m.addListener(f)
    return () => { m.removeEventListener ? m.removeEventListener('change', f) : m.removeListener(f) }
  }, [px])
  return ok
}

/*
 * 보기 크기 단추 (2026-10-23 사장님 승인 시안) — 누를 때마다 100 → 115 → 130 → 100%.
 * 앱 내용(iframe)만 키운다(lib/viewZoom.ts · IframeModule). 태블릿 폭·미니앱 화면에서만 그린다.
 * 지금 크기를 글자로 적는다 — 몇 번 눌렀는지 세지 않아도 어디쯤인지 보인다.
 */
function ZoomButton({ pathname }: { pathname: string }) {
  const wide = useMinWidth(720)
  const [z, setZ] = useState(1)
  useEffect(() => {
    setZ(getZoom())
    const f = () => setZ(getZoom())
    window.addEventListener(ZOOM_EVENT, f)
    return () => window.removeEventListener(ZOOM_EVENT, f)
  }, [])
  if (!wide || !ZOOM_PATHS.includes(pathname)) return null
  const pct = Math.round(z * 100)
  return (
    <button
      type="button"
      onClick={() => setZoom(nextZoom(z))}
      aria-label={`보기 크기 ${pct}% — 누르면 바뀝니다`}
      title="보기 크기 (100 → 115 → 130%)"
      className="flex items-center justify-center rounded-full shrink-0 font-bold"
      style={{ height: 30, padding: '0 10px', fontSize: 12, gap: 3,
        background: z === 1 ? 'rgba(255,255,255,0.18)' : '#fff', color: z === 1 ? '#fff' : '#1428A0' }}
    >
      <span style={{ fontSize: 13.5 }}>가</span>{pct}%
    </button>
  )
}

/*
 * 메뉴 단추 ☰ (2026-10-29 사장님 승인 시안 2차 — lib/navCollapse.ts).
 * **누를 때마다 열림 ↔ 닫힘, 그것만 한다.** 항목을 고르거나 본문을 눌러도 메뉴는 그대로다.
 * 메뉴 자리는 하나라, 무엇이 보일지(전체 메뉴 / 앱 메뉴)는 navView 가 정하고
 * 공통 사이드바는 html[data-gside] 로 걸어 CSS 가 들이고 낸다(globals.css).
 * 글자(「메뉴 닫기/열기」)는 1280px 이상에서만 — 그보다 좁으면 머리 줄이 넘친다.
 */
function useNavState(pathname: string) {
  const lgWide = useMedia(LG_QUERY)
  const [closed, setClosed] = useState(false)
  const [sheet, setSh] = useState(getSheet())
  useEffect(() => {
    const f = () => { setClosed(getNavc()); setSh(getSheet()) }
    f()
    window.addEventListener(NAVC_EVENT, f)
    return () => window.removeEventListener(NAVC_EVENT, f)
  }, [])
  return { lgWide, closed, sheet, view: navView(pathname, closed, sheet, lgWide) }
}

function useMedia(q: string): boolean {
  const [ok, setOk] = useState(true)
  useEffect(() => {
    if (!window.matchMedia) return
    const m = window.matchMedia(q)
    const f = () => setOk(m.matches)
    f()
    m.addEventListener ? m.addEventListener('change', f) : m.addListener(f)
    return () => { m.removeEventListener ? m.removeEventListener('change', f) : m.removeListener(f) }
  }, [q])
  return ok
}

function NavToggle({ pathname }: { pathname: string }) {
  const wide = useMinWidth(720)
  const label = useMinWidth(1280)
  const { lgWide, closed, view } = useNavState(pathname)
  /* 공통 사이드바를 들일지 — 숨길 때만 표시를 단다(없으면 평소대로 lg:flex) */
  /* 바꿔 끼우기(앱 메뉴 → 전체 메뉴)면 옛 메뉴가 다 들어간 뒤 나오게 늦춘다(globals.css data-gdelay) */
  const prevApp = useRef(view.appMenu)
  useEffect(() => {
    const el = document.documentElement
    if (lgWide && !view.global) el.dataset.gside = '0'
    else {
      if (prevApp.current && view.global) {
        el.dataset.gdelay = '1'
        setTimeout(() => { delete el.dataset.gdelay }, 600)
      }
      delete el.dataset.gside
    }
    prevApp.current = view.appMenu
  }, [lgWide, view.global, view.appMenu])
  /* 공통 사이드바가 있는 폭이면 모든 화면, 그보다 좁으면 앱 메뉴가 있는 화면만 */
  if (!(lgWide || (wide && isAppPath(pathname)))) return null
  const txt = closed ? '메뉴 열기' : '메뉴 닫기'
  return (
    <button
      type="button"
      data-navtoggle
      onClick={() => setNavc(!closed)}
      aria-label={txt}
      aria-expanded={!closed}
      title={txt}
      className="flex items-center justify-center rounded-full text-white mr-1.5 shrink-0"
      style={{ height: 30, minWidth: 30, padding: label ? '0 11px 0 8px' : 0, gap: 5, fontSize: 12,
        background: closed ? 'rgba(255,255,255,0.32)' : 'rgba(255,255,255,0.18)' }}
    >
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        <path d="M4 7h16M4 12h16M4 17h16" />
      </svg>
      {label && <span>{txt}</span>}
    </button>
  )
}

function FullscreenButton() {
  /* 380px 아래(320·360 기기)에서는 감춘다 — 지점 칸이 SAMSUNG 글자를 덮었다(실측 53·13px 겹침).
     그 기기도 지점 「확인」 때 자동으로 한 번 켜진다 */
  const wide = useMinWidth(380)
  const [show, setShow] = useState(false)
  const [on, setOn] = useState(false)
  useEffect(() => {
    const mm = (q: string) => !!window.matchMedia && window.matchMedia(q).matches
    const installed = mm('(display-mode: standalone)') || mm('(display-mode: fullscreen)')
    setShow(fullscreenSupported() && !installed)
    const sync = () => setOn(isFullscreen())
    sync()
    document.addEventListener('fullscreenchange', sync)
    document.addEventListener('webkitfullscreenchange', sync)
    return () => {
      document.removeEventListener('fullscreenchange', sync)
      document.removeEventListener('webkitfullscreenchange', sync)
    }
  }, [])
  if (!show || !wide) return null
  const label = on ? '전체화면 끄기' : '전체화면'
  return (
    <button
      type="button"
      onClick={() => (on ? exitFullscreen() : enterFullscreen())}
      aria-label={label}
      title={label}
      className="flex items-center justify-center rounded-full text-white shrink-0"
      style={{ width: 30, height: 30, background: 'rgba(255,255,255,0.18)' }}
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {on
          ? <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
          : <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />}
      </svg>
    </button>
  )
}

/*
 * **지금 보고 있는 화면인가** — 경로는 글자가 아니라 **마디(segment)** 로 본다.
 *
 * 예전에는 `pathname.startsWith(href)` 였다. 그런데 `/install-cost` 는 `/install` 로
 * **시작**하므로, 설치비용을 열면 **설치환경 가이드까지 함께 켜져 보였다**
 * (2026-08-20 사장님 지적). 쓰는 데는 지장이 없지만 화면이 거짓말을 하는 셈이다.
 * 같거나 `href + '/'` 로 시작할 때만 그 아래 화면이다.
 *
 * **판정을 여기 한 곳에만 둔다.** 같은 검사가 파일 안에 다섯 군데 흩어져 있었고,
 * 한 곳만 고치면 나머지에서 또 난다(이 저장소가 허브 카드 수·앱 버전에서 반복해서
 * 데인 그 종류다).
 */
function isActive(pathname: string, href: string, search = ''): boolean {
  /* ?fs= 처럼 쿼리로 칸을 여는 바로가기 — 같은 경로이고 그 쿼리가 지금 주소에 있을 때만 켠다 */
  if (href.includes('?')) {
    const [hp, hq] = href.split('?')
    return pathname === hp && new URLSearchParams(search).toString().includes(hq)
  }
  if (href.includes('#') || href === '/') return pathname === href
  return pathname === href || pathname.startsWith(href + '/')
}

// 허브·통합검색은 **그룹 밖 최상단**이다. 둘 다 '도구'가 아니라 진입점이고,
// 좁은 화면에서는 하단 탭이, 넓은 화면에서는 사이드바 맨 위가 같은 역할을 한다.
const NAV_ENTRY = [
  { href: '/',       label: '허브',     icon: 'home' as IconName },
  { href: '/search', label: '통합검색', icon: 'search' as IconName },
]

// 데스크탑 사이드바 전용 그룹 — 허브 메인 섹션 구성과 동일하게 유지
const NAV_GROUPS = [
  /*
   * 「제품 상담 도구」를 셋으로 나눴다(2026-10-23 사장님 승인 — 태블릿 개편안). 허브 MODULE_GROUPS 와 짝이다.
   * 그룹 심벌은 안의 항목과 겹치지 않게 고른다(제품 정보 bulb · 설치·AS check · 구독 케어 star).
   */
  {
    title: '제품 정보',
    icon: 'bulb' as IconName,
    items: [
      { href: '/finder',          label: '모델파인더',     icon: 'finder' as IconName },
      { href: '/eyewear', label: '인텔리전트 아이웨어', icon: 'display' as IconName },
      { href: '/quote', label: '실구매가 계산', icon: 'ruler' as IconName },
      { href: '/consult', label: '고객 맞춤 상담', icon: 'target' as IconName },
      { href: '/compare',         label: '타사비교',         icon: 'compare' as IconName },
      { href: 'https://www.samsungstore.com/event/catalog.sesc?menu=w110', label: '모바일 카탈로그', icon: 'catalog' as IconName },
    ],
  },
  {
    title: '설치 · AS',
    icon: 'check' as IconName,
    items: [
      { href: '/install',         label: '설치환경 가이드',   icon: 'install' as IconName },
      { href: '/install-cost',     label: '설치비용', icon: 'bolt' as IconName },
      { href: '/as',               label: 'AS 관련 정보',     icon: 'warranty' as IconName },
    ],
  },
  {
    /* 부품·소모품 바로가기 (2026-10-29 사장님 승인 시안). 지금은 AS 관련 정보 → 수리비 → 칸으로
       세 번 들어가야 했다. AS 앱이 이미 칸을 바로 여는 주소(?fs=)를 갖고 있어 링크만 건다.
       허브 MODULE_GROUPS 의 같은 이름 섹션과 짝이다. 그룹 심벌 puzzle(부품) — 안의 항목과 겹치지 않는다 */
    title: '부품 · 소모품',
    icon: 'puzzle' as IconName,
    items: [
      { href: '/as?fs=phone',  label: '휴대폰 부품가', icon: 'phone' as IconName },
      { href: '/as?fs=tablet', label: '태블릿 부품가', icon: 'tablet' as IconName },
      { href: '/as?fs=pc',     label: 'PC 부품가',     icon: 'laptop' as IconName },
      { href: '/as?fs=consum', label: '가전 소모품가', icon: 'filter' as IconName },
    ],
  },
  {
    title: '구독 케어',
    icon: 'star' as IconName,
    items: [
      { href: '/care',            label: 'AI구독 케어',         icon: 'care' as IconName },
    ],
  },
  {
    /* 구독계산기 — 구독 케어와 휴대폰계산기 사이 (2026-11-02 사장님 지시). 허브의 같은 이름 섹션과 짝이다.
       그룹 심벌 timer(기간) · 항목 ticket — 안의 항목과 겹치지 않게 */
    title: '구독계산기',
    icon: 'timer' as IconName,
    /* 항목이 하나뿐이라 펼치지 않고 바로 들어간다(2026-11-02 사장님: *"대분류중분류없이 바로 들어가게"*) */
    direct: true,
    items: [
      { href: '/subs-calc', label: '구독계산기', icon: 'ticket' as IconName },
    ],
  },
  {
    /* 「휴대폰계산기」(옛 「통신향자급제상담도구」 · 2026-11-02 이름 변경). 제품 상담 도구 바로 아래 별도 그룹 (2026-09-16 사장님 지시). 허브의 같은 이름 섹션과 짝이다.
       그룹 심벌은 안의 항목과 겹치지 않게 — 그룹은 계산기(`ruler` 는 자 · 여기선 '재다'의 뜻),
       항목은 휴대폰(`phone`). 같으면 사이드바에서 그룹과 항목이 한 그림으로 보인다. */
    title: '휴대폰계산기',
    icon: 'ruler' as IconName,
    /* 항목이 하나뿐이라 펼치지 않고 바로 들어간다(2026-11-02 사장님: *"대분류중분류없이 바로 들어가게"*) */
    direct: true,
    items: [
      { href: '/mobile-calc', label: '휴대폰계산기', icon: 'phone' as IconName },
    ],
  },
  {
    title: '교육',
    icon: 'book' as IconName,
    items: [
      { href: '/test', label: '레벨업 챌린지',   icon: 'quiz' as IconName },
      { href: '/quiz', label: 'URL 퀴즈 생성기', icon: 'target' as IconName },
    ],
  },
  {
    title: '매장운영 도구',
    icon: 'store' as IconName,
    items: [
      ...(HIDDEN.coupon ? [] : [{ href: '/#coupon', label: '쿠폰 배포 프로그램', icon: 'coupon' as IconName }]),   // 잠시 감춤(lib/hidden.ts)
      { href: '/#concierge', label: '컨시어지',        icon: 'ticket' as IconName },
    ],
  },
  {
    /* 매장운영 도구가 아니라 별도 그룹, 자리는 그 하단 (2026-08-31 사장님 지시) */
    title: '자유게시판',
    icon: 'chat' as IconName,
    items: [
      { href: '/board', label: '자유게시판', icon: 'chat' as IconName },
    ],
  },
]

// 사용현황 대시보드 — 그룹에 속하지 않고 사이드바 최하단에 별도 운영
const ADMIN_LINK = { href: '/admin', label: '사용현황 대시보드[관리자용]', icon: 'dashboard' as IconName }
/*
 * 개발중인 서비스 — 사이드바 **최하단**에 잠긴 칸으로 둔다(2026-08-17 사용자 요청).
 * 아직 다듬는 중인 도구라 그대로 열어 두면 상담사가 반쯤 만든 화면을 고객에게 보여준다.
 * 자물쇠 아이콘을 함께 띄워 **누르기 전에 잠겨 있다는 것이 보이게** 한다.
 */
const DEV_LINK = { href: '/dev', label: '개발 중인 서비스', icon: 'build' as IconName }

/*
 * 좁은 화면 하단 바로가기 — **큰 분류만 담는다**(2026-08-11 사용자 요청).
 *
 * 한때 사이드바의 '제품 상담 도구' 여섯 개를 그대로 뽑아 8칸을 만들었는데, 한 줄에 여덟은
 * 글자가 두 줄로 접혀 읽히지 않았다. 하단 바는 **분류로 들어가는 문**이지 도구 목록이 아니다.
 *
 * '교육'·'매장운영'은 페이지가 아니라 분류라 도구가 여럿이므로, **허브의 그 섹션으로**
 * 데려간다(`app/page.tsx` 의 `SECTION_ID` · `ANCHOR_SECTION`). 링크만 걸고 섹션 id 를
 * 안 만들면 모바일에서 접힌 채라 아무 일도 안 일어난다 — 둘을 함께 볼 것.
 */
const NAV_ITEMS = [
  { href: '/',       label: '허브',           icon: 'home' as IconName },
  { href: '/search', label: '통합검색',        icon: 'search' as IconName },
  { href: '/#product',    label: '제품 정보',   icon: 'finder' as IconName },
  { href: '/#edu',        label: '교육',        icon: 'quiz' as IconName },
  /* AS 앱 하나만 올라가 있던 칸을 「설치 · AS」 분류로 바꿨다(2026-10-23) — 하단 바는 분류로 들어가는 문이다 */
  { href: '/#install-as', label: '설치 · AS',   icon: 'install' as IconName },
]

export default function Navigation() {
  const pathname = usePathname()
  const searchWide = useMinWidth(720)
  const router = useRouter()

  /*
   * ── 뒤로가기 ───────────────────────────────────────────────────
   * **설치해서 쓰면 브라우저 뒤로가기가 없다**(`manifest.json` 이 `display:standalone`).
   * 매장 태블릿은 대개 홈 화면에 설치해서 쓰므로, 미니앱 안의 배선(`back-kit.js`)이
   * 다 맞아도 **누를 버튼이 없어서** 뒤로가기가 없는 앱이 된다(2026-08-28 사장님 지적).
   *
   * **브라우저 뒤로가기와 같은 일을 한다** — 미니앱이 시트·모달을 열며 쌓아 둔 칸이 있으면
   * 그것부터 닫히고, 없으면 앞 화면으로 간다. 버튼을 따로 만들지 않고 히스토리를 쓰는 이유가
   * 그것이다(두 갈래로 만들면 "버튼은 닫는데 뒤로가기는 벗어난다"가 된다).
   *
   * **셀 수 없을 때는 허브로 보낸다.** 카카오톡 링크로 곧장 들어온 경우 앞에 우리 화면이
   * 없어 `history.back()` 이 앱을 통째로 벗어난다. 부모 프레임은 자식 iframe 이 쌓은
   * 칸을 못 읽으므로(실측: `history.state` 가 null) 정확히 셀 방법이 없다 —
   * 대신 **틀려도 안전한 쪽**으로 물러선다. 허브는 언제나 옳은 목적지다.
   */
  const moves = useRef(0)
  const first = useRef(true)
  useEffect(() => {
    if (first.current) { first.current = false; return }
    moves.current++
  }, [pathname])
  useEffect(() => {
    const onPop = () => { moves.current = Math.max(0, moves.current - 1) }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])
  const goBack = () => {
    if (moves.current > 0 || window.history.length > 2) window.history.back()
    else router.push('/')
  }
  /*
   * 공유는 **앱 헤더 우측 상단**이 맡는다(2026-08-11 사용자 요청). 미니앱 안에 떠 있던
   * 버튼은 본문을 덮었고(AS 안내문 첫 줄이 실제로 가려져 자리를 비워 두고 있었다)
   * 화면마다 자리가 달라 눈이 헤맸다.
   *
   * 만들 것이 있을 때만 보인다 — 미니앱이 `share-state` 로 알려 준다. 띄워 두고 눌렀을 때
   * "공유할 내용이 없습니다"만 뜨면 고장으로 읽힌다(네 앱이 이미 지키던 규칙이다).
   */
  /*
   * 헤더에 **지금 이 기기가 어느 매장인지** 띄운다(2026-08-20). 점별 로그가 이 값으로
   * 쌓이므로 **틀린 채로 오래 가면 통계가 통째로 어긋난다** — 늘 보이는 자리에 두어
   * 눈으로 검산되게 한다(상태줄에 미배포 커밋 수를 띄운 것과 같은 이유다).
   * 누르면 다시 고를 수 있다.
   */
  const [store, setStore] = useState('')
  /* 360px 아래에서는 지점 칸을 60px 로 — 74px 이면 SAMSUNG 글자에 걸친다(320px 실측) */
  const chipNarrow = !useMinWidth(360)
  /* 본사(테스트점) 칩 — 폰에서는 「로그 미기록」만 적는다. 전체 문구가 워드마크를 덮었다(2026-10-25 실물). 경고 뜻은 그대로 남는다 */
  const testShort = !useMinWidth(480)
  useEffect(() => {
    const read = () => setStore(getStoreCode())
    read()
    window.addEventListener('ax-store-changed', read)
    return () => window.removeEventListener('ax-store-changed', read)
  }, [])

  const [canShare, setCanShare] = useState(false)
  useEffect(() => {
    setCanShare(false) // 페이지를 옮기면 새 화면이 알려 줄 때까지 감춘다
    let answered = false
    function onMsg(e: MessageEvent) {
      if (e.origin !== window.location.origin) return
      if (e.data && e.data.sk === 'share-state') { answered = true; setCanShare(!!e.data.on) }
    }
    window.addEventListener('message', onMsg)
    /*
     * **알림만 기다리지 않고 물어본다.** 미니앱이 먼저 뜨고 헤더가 나중에 듣기 시작하면
     * 그 한 번이 유실돼, 공유할 것이 있는데도 아이콘이 끝내 안 떴다(AS 에서 실제로 그랬다).
     * 미니앱이 뜰 때까지 잠깐 되물어 본다 — 답이 오면 멈춘다.
     */
    const t = setInterval(() => {
      if (answered) { clearInterval(t); return }
      document.querySelector('iframe')?.contentWindow?.postMessage({ sk: 'share-ping' }, window.location.origin)
    }, 250)
    const stop = setTimeout(() => clearInterval(t), 6000)
    return () => { clearInterval(t); clearTimeout(stop); window.removeEventListener('message', onMsg) }
  }, [pathname])

  function share() {
    // 카드를 그리는 데 필요한 DOM 이 미니앱 안에 있으므로, 만들기는 그쪽에 맡긴다
    const f = document.querySelector('iframe')
    // 인쇄물 머리에 지점명을 적는다 — 미니앱은 매장 목록을 모르므로 이름을 함께 넘긴다
    f?.contentWindow?.postMessage({ sk: 'share-click', store: store ? storeName(store) || store : '' }, window.location.origin)
  }
  /*
   * ── 메뉴 자리 하나 (lib/navCollapse.ts) ─────────────────────────
   * 화면을 옮기면 그 화면의 메뉴가 자리에 선다 — 앱 화면이면 앱 메뉴, 아니면 전체 메뉴.
   * 열림/닫힘은 건드리지 않는다(그것은 ☰ 만 바꾼다).
   */
  const [search, setSearch] = useState('')
  useEffect(() => {
    setSheet(isAppPath(pathname) ? 'a' : 'g')
    setSearch(window.location.search)
  }, [pathname])
  useEffect(() => {
    const f = () => setSearch(window.location.search)
    window.addEventListener('ax-deeplink', f)
    window.addEventListener('popstate', f)
    return () => { window.removeEventListener('ax-deeplink', f); window.removeEventListener('popstate', f) }
  }, [])
  /*
   * 전체 메뉴에서 항목을 누를 때 — 앱 화면(›)으로 가면 앱 메뉴로 바꿔 끼운다.
   * **지금 보고 있는 앱을 다시 누르면** 주소가 같아 Next 가 아무 일도 안 하므로 메뉴만 바꾼다.
   * 같은 앱의 다른 칸(?fs=)이면 주소만 바꾸고 iframe 에 그 칸을 다시 열라고 알린다(IframeModule).
   */
  function onNavClick(e: React.MouseEvent, href: string) {
    filterMenu('')
    if (/^https?:/.test(href) || href.includes('#')) return
    const [hp, hq] = href.split('?')
    if (isAppPath(hp)) setSheet('a')
    if (hp !== pathname) return
    e.preventDefault()
    if (hq && '?' + hq !== window.location.search) {
      window.history.pushState(window.history.state, '', href)
      window.dispatchEvent(new CustomEvent('ax-deeplink', { detail: hq }))
    }
  }
  /* ?fs= 바로가기가 켜졌으면 같은 앱의 맨 링크(AS 관련 정보)는 끈다 — 둘이 함께 켜지면 어디 있는지 헷갈린다 */
  const queryHit = (href: string) => NAV_GROUPS.some((g) => g.items.some((it) =>
    it.href.includes('?') && it.href.split('?')[0] === href && isActive(pathname, it.href, search)))
  const navActive = (href: string) => isActive(pathname, href, search) && !(!href.includes('?') && queryHit(href))

  const [menuText,filterMenu]=useState('')
  const menuQuery=menuText.toLowerCase().replace(/\s/g,'')
  const aliases:Record<string,string>={'/subs-calc':'선납 월납 회차 구독료 렌탈 제휴카드 다품목 첫결제 비교','/care':'블루패스 행사 포인트 제휴카드 다품목 추가구독','/quote':'견적 사진 작업실 OCR 가격표','/consult':'이사 혼수 교체 추가구매 상담사 인계 이어서 잠시보관','/eyewear':'젠틀몬스터 체험 구매처','/install-cost':'시공비 단가','/compare':'경쟁사 비교','/finder':'모델 검색 사양 제품 상세 안내서 출력','/as':'수리 보증','/install':'치수 도면 설치환경 실측 반입'}
  const words=menuText.toLowerCase().trim().split(/\s+/)
  const visibleGroups=NAV_GROUPS.map(group=>({
    group,items:menuQuery?group.items.filter(item=>{
      const name=(group.title+item.label+(aliases[item.href]||'')).toLowerCase().replace(/\s/g,'')
      return name.includes(menuQuery)||words.every(word=>name.includes(word))
    }):group.items
  })).filter(entry=>entry.items.length>0)
  const matches=visibleGroups.reduce((n,x)=>n+x.items.length,0)
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {}
    NAV_GROUPS.forEach((group) => {
      initial[group.title] = group.items.some(
        (item) => isActive(pathname, item.href)
      )
    })
    return initial
  })

  function toggleGroup(title: string) {
    setOpenGroups((prev) => ({ ...prev, [title]: !prev[title] }))
  }

  return (
    <>
      <header
        style={{ height: 'var(--nav-height)', background: 'var(--ax-banner, var(--color-primary))' }}
        className="fixed top-0 left-0 right-0 z-50 flex items-center justify-between px-4 shadow-md"
      >
        {/*
          **뒤로가기와 로고를 한 덩어리로 묶는다**(2026-08-30 사장님 지시:
          *"최상단 SAMSUNG 세일즈코파일럿 로고가 중앙으로 이동합니다. 이것은 항상
          좌측상단에 위치하고있어야합니다."*).

          헤더가 `justify-between` 이라 **뒤로가기 · 로고 · 오른쪽 셋을 고르게 벌리고**,
          그 결과 미니앱 화면(뒤로가기가 있는 화면)에서만 로고가 가운데로 밀렸다.
          허브에서는 뒤로가기가 없어 왼쪽에 붙으므로 **화면마다 자리가 달라 보였다.**
          둘을 한 상자에 넣으면 벌어지는 것은 [뒤로가기+로고] ↔ [오른쪽] 둘뿐이다.
        */}
        <div className="flex items-center min-w-0">
        {pathname !== '/' && (
          <button
            type="button"
            onClick={goBack}
            aria-label="뒤로 가기"
            title="뒤로 가기"
            className="flex items-center justify-center rounded-full text-white mr-1.5 shrink-0"
            style={{ width: 30, height: 30, background: 'rgba(255,255,255,0.18)' }}
          >
            <Icon name="back" size={17} />
          </button>
        )}
        <NavToggle pathname={pathname} />
        <Link href="/" aria-label="세일즈 코파일럿 홈" className="flex min-h-[44px] items-center gap-2 text-white no-underline">
          {/* 공식 워드마크 — 글꼴로 친 "SAMSUNG" 은 글자 모양이 달라 로고가 아니다 */}
          <SamsungWordmark height={17} />
          {/*
            **좁은 화면에서는 이름 배지를 숨긴다**(2026-08-28). 헤더가 워드마크+배지+지점+
            문의+공유로 빽빽해져 320·360px 에서 **공유 아이콘이 잘려 있었다** — 뒤로가기
            버튼이 들어오며 390px 까지 번졌다. 팀 이름·버전이 이미 같은 방식으로 물러선다.
            앱 이름은 허브 본문 h1 과 탭 제목이 계속 들고 있고, 미니앱은 바로 아래 자기
            헤더에 제 이름을 적으므로 **폰에서 이름을 잃지 않는다.**
            (재려면 `node .scratch/_hdrfit.mjs` — fixed 요소라 scrollWidth 로는 안 잡힌다)
          */}
          <span
            className="hidden sm:inline text-xs font-normal px-2 py-0.5 rounded-full whitespace-nowrap"
            style={{ background: 'rgba(255,255,255,0.2)' }}
          >
            세일즈 코파일럿
          </span>
        </Link>
        </div>
        {/* 통합검색 — 모든 화면 맨 위(2026-10-23 사장님: 「검색은 한곳에서 · 검색창은 항상 최상단」).
            허브·/search 는 본문 맨 위에 큰 칸이 있어 감춘다 */}
        {pathname !== '/' && pathname !== '/search' && searchWide && <HeaderSearch wide />}
        {/* 오른쪽 — 팀 이름은 왼쪽으로 밀고 그 자리에 공유 아이콘을 고정한다 */}
        <div className="flex items-center gap-2.5">
          {/* 버전 — 미니앱을 보고 있을 때도 최신인지 확인돼야 해서 상단바에 함께 둔다.
              좁은 화면에서는 팀 이름과 겹쳐 두 줄이 되므로 넓은 화면에서만 띄운다. */}
          <span className="hidden sm:inline text-white text-xs opacity-50 tracking-wide">
            {versionLabel()}
          </span>
          {/*
            **좁은 화면에서는 팀 이름을 숨긴다.** 문의 아이콘이 들어오면서 우측이
            워드마크+배지+팀이름+공유+문의로 빽빽해졌다 — 320px 기기에서 가로가 넘친다.
            이 앱은 "가로 스크롤 넘침 0건"을 기준으로 삼아 왔고, 버전 표시가 이미
            같은 방식으로 넓은 화면에서만 뜬다.
          */}
          {/* 지점 — 좁은 화면에서도 남긴다. 로그가 이 값으로 쌓이므로 팀 이름보다 중요하다 */}
          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event('ax-store-open'))}
            title="지점 바꾸기"
            /* 긴 이름(현대기아차연구소모바일 11자)이 320px 에서 공유 아이콘을 밀어냈다.
               **감추지 않고 줄인다** — 로그가 이 값으로 쌓이므로 사라지면 안 된다.
               눌러서 전체 이름을 볼 수 있다 */
            className={`text-white text-xs font-bold rounded-full px-2 min-h-[36px] truncate ${
              /* **본사 칩은 줄이지 않는다** — 그 글자 전체가 「로그 미기록」이라는 경고라,
                 잘리면 「경원영업팀…」만 남아 **경고가 통째로 사라진다**(실물에서 그랬다).
                 매장명은 눌러서 볼 수 있지만 이 경고는 볼 길이 없다. 본사는 몇 사람만
                 쓰는 상태라 그 폭을 내주어도 매장 화면이 좁아지지 않는다. */
              isTestStore(store) ? '' : chipNarrow ? 'max-w-[60px]' : 'max-w-[74px] sm:max-w-none'
            }`}
            style={{
              /* 테스트점은 **다른 색으로 표시한다** — 로그가 안 쌓이는 상태인데 평소와
                 똑같아 보이면, 점검이 끝난 뒤 되돌리는 것을 잊어 그 매장 통계가 통째로 빈다 */
              background: isTestStore(store) ? 'rgba(255,193,7,.9)' : 'rgba(255,255,255,0.18)',
              color: isTestStore(store) ? '#4a3200' : '#fff',
            }}
          >
            {store ? (isTestStore(store) ? (testShort ? '로그 미기록' : '경원영업팀 · 로그 미기록') : storeName(store) || store) : '지점 선택'}
          </button>
          <span className="hidden lg:inline text-white text-xs opacity-60">경원영업팀</span>
          {/* 개발자 문의 — 떠 있던 버튼을 여기로 옮겼다(FeedbackButton 주석 참조) */}
          <FeedbackButton />
          <FullscreenButton />
          <ZoomButton pathname={pathname} />
          {canShare && (
            <button
              type="button"
              onClick={share}
              aria-label="이 화면 공유·인쇄"
              title="이 화면 공유·인쇄"
              className="flex items-center justify-center rounded-full text-white"
              style={{ width: 30, height: 30, background: 'rgba(255,255,255,0.18)' }}
            >
              <Icon name="share" size={16} />
            </button>
          )}
        </div>
      </header>

      {/*
        하단 탭 — 5개 전체 표시 (slice 제거)

        `data-tabbar` 는 **높이를 재 가라고 붙여 둔 표시**다(2026-08-30).
        `IframeModule` 이 이 높이를 재서 미니앱에 알려 준다(`--ax-tabbar`) — 미니앱의
        하단 고정 요소(케어 정보바 · 레벨업 제출 버튼)가 이 탭바에 덮이지 않게 하려는
        것이다. 클래스 이름으로 찾게 두면 Tailwind 를 손대는 순간 조용히 어긋나므로
        붙잡을 자리를 따로 준다. (처음 붙인 계기는 옛 통신향 상담기였고 그 도구는
        2026-09-16 에 폐기했지만 이 표시는 위 이유로 그대로 필요하다.)
      */}
      <nav
        data-tabbar
        className="fixed bottom-0 left-0 right-0 z-50 bg-white border-t border-gray-200 flex lg:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        {NAV_ITEMS.map((item) => {
          const active = isActive(pathname, item.href)
          /*
           * 분류 탭('제품 정보'·'교육'·'설치 · AS')은 **평범한 `<a>`** 로 둔다.
           * Next 의 `<Link>` 는 해시만 다른 이동에서 `hashchange` 를 일으키지 않아,
           * 허브에 있는 상태에서 누르면 **주소만 바뀌고 섹션이 접힌 채 그대로**였다
           * (2026-08-11 실측). 브라우저에 맡기면 같은 화면에서는 hashchange 가,
           * 다른 화면에서는 새로 뜨면서 마운트가 그 일을 한다.
           */
          const Tag: any = item.href.includes('#') ? 'a' : Link
          return (
            <Tag
              key={item.href}
              href={item.href}
              className="flex-1 min-w-0 flex flex-col items-center justify-center py-1.5 gap-0.5 text-center no-underline transition-colors relative"
              style={{ color: active ? 'var(--color-primary)' : 'var(--color-text-muted)' }}
            >
              <Icon name={item.icon} size={19} />
              <span className="text-xs font-normal leading-tight break-keep px-0.5">{item.label}</span>
              {active && (
                <span
                  className="absolute bottom-0 w-5 h-0.5 rounded-full"
                  style={{ background: 'var(--color-primary)' }}
                />
              )}
            </Tag>
          )
        })}
      </nav>

      {/* 사이드바 (데스크탑) */}
      <aside className="ax-gside hidden lg:flex fixed left-0 top-0 bottom-0 w-56 flex-col pt-16 pb-4 bg-white border-r border-gray-200 z-40">
        {/* 통합검색을 '제품 상담 도구' 그룹에 넣었더니 상단 검색창·하단 탭과 겹쳐
            한 화면에 셋이 됐다(2026-08-11 사용자 지적: *"너무 중복입니다"*). */}
        <div className="px-3 py-4 flex flex-col gap-1">
          {NAV_ENTRY.map((item) => {
            const active = pathname === item.href
            return (
              <Link
                key={item.href}
                href={item.href}
                className="flex items-center gap-3 px-3 py-2.5 rounded-[10px] text-[13.5px] font-normal no-underline transition-all"
                style={{
                  background: active ? 'rgba(20, 40, 160, 0.08)' : 'transparent',
                  color: active ? 'var(--color-primary)' : 'var(--color-text-muted)',
                  fontWeight: active ? 700 : 500,
                }}
              >
                <Icon name={item.icon} size={19} />
                <span>{item.label}</span>
              </Link>
            )
          })}
        </div>
        <div className="px-3 pt-3 mt-2 border-t border-gray-100 flex-1 overflow-y-auto flex flex-col gap-3">
          <div className="sticky top-0 z-10 bg-white pb-1">
            <input type="search" aria-label="전체 메뉴 찾기" placeholder="메뉴 찾기 · 선납, 도면…" value={menuText}
              onChange={e=>filterMenu(e.target.value)} onKeyDown={e=>{
                if(e.nativeEvent.isComposing)return
                if(e.key==='Escape'){e.stopPropagation();filterMenu('')}
                if(menuQuery&&(e.key==='ArrowDown'||e.key==='Enter')){
                  e.preventDefault()
                  const first=e.currentTarget.parentElement?.parentElement?.querySelector<HTMLAnchorElement>('a[href]')
                  if(e.key==='Enter'&&matches===1)first?.click()
                  else first?.focus()
                }
              }}
              className="w-full min-w-0 rounded-[10px] border px-3 py-2 text-[13.5px]"/>
          </div>
          {menuQuery&&matches>0&&<div className="flex justify-between text-[13.5px]"><span role="status">메뉴 {matches}개</span><button onClick={()=>filterMenu('')}>전체 보기</button></div>}
          {menuQuery&&!matches&&
            <button className="text-[13.5px] py-3" onClick={()=>filterMenu('')}>일치하는 메뉴 없음 · 전체 보기</button>}
          {visibleGroups.map(({group,items}) => {
            const isOpen = !!menuQuery || !!openGroups[group.title]
            /* 바로 가는 그룹 — 그룹 줄 자체가 그 항목으로 가는 링크다(접고 펴는 단계가 없다) */
            if ('direct' in group && group.direct) {
              const item = group.items[0]
              const active = navActive(item.href)
              return (
                <Link
                  key={group.title}
                  href={item.href}
                  /* 계산기 둘은 새 창으로 연다(2026-11-02 사장님 지시) — 이 화면은 그대로 둔다 */
                  onClick={(e) => { if (openCalcWindow(item.href)) { e.preventDefault(); return } onNavClick(e, item.href) }}
                  className="w-full flex items-center gap-3 px-3 py-2 rounded-[10px] text-[13.5px] font-bold no-underline transition-colors hover:bg-gray-50"
                  style={{
                    background: active ? 'rgba(20, 40, 160, 0.08)' : undefined,
                    color: active ? 'var(--color-primary)' : '#5b6476',
                    boxShadow: active ? 'inset 0 0 0 1.5px var(--color-primary)' : 'none',
                  }}
                >
                  <Icon name={group.icon} size={19} />
                  <span className="flex-1 text-left">{group.title}</span>
                </Link>
              )
            }
            return (
              <div key={group.title}>
                <button
                  type="button"
                  onClick={() => {if(menuQuery)filterMenu('');toggleGroup(group.title)}}
                  className="w-full flex items-center gap-3 px-3 mb-1 py-2 rounded-[10px] text-[13.5px] font-bold text-[#5b6476] hover:bg-gray-50 hover:text-[#374151] transition-colors"
                >
                  <Icon name={group.icon} size={19} />
                  <span className="flex-1 text-left">{group.title}</span>
                  <Icon
                    name="chevron"
                    size={11}
                    className="transition-transform shrink-0"
                    style={{ transform: isOpen ? 'rotate(90deg)' : 'rotate(0deg)' }}
                  />
                </button>
                {isOpen && (
                  <div className="flex flex-col gap-0.5">
                    {items.map((item) => {
                      const active = navActive(item.href)
                      /* 앱 메뉴가 따로 있는 화면 — 고르면 메뉴가 그 앱 메뉴로 바뀐다는 표시(›) */
                      const hasMenu = isAppPath(item.href.split('?')[0])
                      /* 바깥 주소(모바일 카탈로그)는 새 창으로 — 같은 창이면 앱을 벗어난다 */
                      const ext = /^https?:/.test(item.href)
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          {...(ext ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                          onClick={(e) => onNavClick(e, item.href)}
                          className="flex items-center gap-3 pl-6 pr-3 py-2 rounded-[10px] text-[13.5px] font-normal no-underline transition-all"
                          style={{
                            background: active ? 'rgba(20, 40, 160, 0.08)' : 'transparent',
                            color: active ? 'var(--color-primary)' : 'var(--color-text-muted)',
                            fontWeight: active ? 700 : 500,
                            /* 고른 것은 파란 테두리 — 미니앱의 고른 칸과 같은 규칙(2026-10-23) */
                            boxShadow: active ? 'inset 0 0 0 1.5px var(--color-primary)' : 'none',
                          }}
                        >
                          <Icon name={item.icon} size={19} />
                          <span className="flex-1">{item.label}</span>
                          {hasMenu && <span aria-hidden="true" className="text-[#9ca3af]">›</span>}
                        </Link>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}

          {/*
            최하단 두 칸. 그룹에 속하지 않는다.
            **개발중인 서비스가 위, 대시보드가 아래**다. 상담사가 쓸 일이 있는 쪽이 위에 온다.

            **개발중인 서비스에는 자물쇠를 붙이지 않는다**(2026-08-17 사용자 요청:
            *"이제 잠금을 해제했기 때문에 자물쇠 마크는 필요없습니다"*). 실제로 비밀번호를
            묻지 않는데 자물쇠가 그려져 있으면 **상담사가 들어가 보지도 않는다** — 화면이
            사실과 다른 말을 하는 셈이다. 대시보드는 여전히 잠기므로 그쪽에만 남는다.
          */}
          <div className="pt-2 border-t border-gray-100">
            <Link
              href={DEV_LINK.href}
              className="flex items-center gap-3 px-3 py-2.5 rounded-[10px] text-[13.5px] font-normal no-underline transition-all"
              style={{
                background: isActive(pathname, DEV_LINK.href) ? 'rgba(20, 40, 160, 0.08)' : 'transparent',
                color: isActive(pathname, DEV_LINK.href) ? 'var(--color-primary)' : 'var(--color-text-muted)',
                fontWeight: isActive(pathname, DEV_LINK.href) ? 700 : 500,
              }}
            >
              <Icon name={DEV_LINK.icon} size={19} />
              <span>{DEV_LINK.label}</span>
            </Link>
            <Link
              href={ADMIN_LINK.href}
              className="flex items-center gap-3 px-3 py-2.5 rounded-[10px] text-[13.5px] font-normal no-underline transition-all"
              style={{
                background: isActive(pathname, ADMIN_LINK.href) ? 'rgba(20, 40, 160, 0.08)' : 'transparent',
                color: isActive(pathname, ADMIN_LINK.href) ? 'var(--color-primary)' : 'var(--color-text-muted)',
                fontWeight: isActive(pathname, ADMIN_LINK.href) ? 700 : 500,
              }}
            >
              <Icon name={ADMIN_LINK.icon} size={19} />
              {/*
                **'관리자용'을 다음 줄로 내린다**(2026-08-29 사장님 지시).
                `사용현황 대시보드[관리자용]` 은 사이드바 폭(224px)에서 14px 로는 한 줄에
                안 들어가 아무 데서나 접혔다 — 대괄호가 줄 끝에 홀로 남기도 한다.
                **문자열 자체는 그대로 둔다**(`ADMIN_LINK.label`) — 이 명칭은 허브 카드·
                관리자 화면과 같아야 하고 `test-admin` 이 문자열로 검사한다. 자르는 것은
                **화면에서만** 한다.
              */}
              <span className="leading-tight">
                {ADMIN_LINK.label.replace(/\[.*$/, '')}
                <span className="block text-xs font-normal opacity-60">관리자용</span>
              </span>
            </Link>
          </div>
        </div>
        <div className="mt-auto px-4 py-3 mx-3 rounded-[10px] bg-gray-50 text-xs text-[#9ca3af] text-center shrink-0">
          경원영업팀 AX 경진대회<br />
          <span className="font-bold text-[#5b6476]">2026</span>
        </div>
      </aside>
    </>
  )
}
