'use client'

import { useEffect, useRef, useState } from 'react'
import { logEvent, logOnce, LogModule, LogAction } from '@/lib/logEvent'
import { zoomFor, ZOOM_EVENT } from '@/lib/viewZoom'
import { isFullscreen } from '@/lib/fullscreen'
import { getNavc, getSheet, setSheet, navView, NAVC_EVENT, LG_QUERY } from '@/lib/navCollapse'

/* 미니앱이 보내오는 값은 바깥에서 들어오는 값이다 — 아는 이름만 받는다 */
const ALLOWED_MODULE = new Set<string>([
  'finder', 'as', 'care', 'test', 'compare', 'quiz', 'hub',
  'install', 'installcost', 'place', 'poster', 'ownCompare',
])
const ALLOWED_ACTION = new Set<string>([
  'page_view', 'search', 'result_open', 'generate', 'tab_switch',
  /* 단계 — 상담이 어디까지 갔는지(도면·축척·배치·3D·저장). 세션당 한 번씩만 쌓인다 */
  'step',
])

/*
 * **미니앱이 보내는 사용 로그를 대신 기록한다**(2026-08-20 사장님 요청 — 점별 로그).
 *
 * 미니앱은 iframe 안이라 `logEvent` 를 직접 못 부른다. `share-kit.js` 의 `AX_LOG` 가
 * `postMessage` 로 알리고 여기서 받아 적는다.
 *
 * **모듈 이름은 미니앱이 말하는 대로 믿지 않는다** — 오타나 옛 이름이 오면 집계에
 * 없는 항목이 생겨 "안 쓰는 모듈"처럼 보인다. 아는 이름만 받는다.
 */
function useMiniAppLogs() {
  useEffect(() => {
    function onMsg(e: MessageEvent) {
      /* **우리 출처만 받는다.** 미니앱은 같은 도메인 iframe 이라 origin 이 우리 것이다 —
         다른 창이 postMessage 로 로그를 밀어 넣는 길을 잠근다. 화이트리스트가 피해를
         로그 오염으로 한정하고 있었지만, 문 자체를 잠그는 편이 맞다(2026-08-30). */
      if (e.origin !== window.location.origin) return
      const d = e.data as { sk?: string; module?: string; action?: string; extra?: string; once?: boolean }
      if (!d || d.sk !== 'log') return
      if (!d.module || !d.action) return
      if (!ALLOWED_MODULE.has(d.module) || !ALLOWED_ACTION.has(d.action)) return
      const extra = typeof d.extra === 'string' && d.extra ? d.extra.slice(0, 120) : undefined
      if (d.once) logOnce(d.module as LogModule, d.action as LogAction, extra)
      else logEvent(d.module as LogModule, d.action as LogAction, extra)
    }
    window.addEventListener('message', onMsg)
    return () => window.removeEventListener('message', onMsg)
  }, [])
}

/*
 * **늦게 뜬 문서를 위해 잠깐만 1초마다 다시 보낸다**(2026-12-12 속도 개선 1차).
 *
 * 탭바 높이·앱 메뉴·화면 확대·두 손가락 확대 네 가지를 미니앱에 알리는 일은 몇 번을 해도 결과가
 * 같아(멱등) 1초마다 **화면을 보는 내내** 다시 하고 있었다 — 미니앱 하나에 타이머 넷이 쉬지 않고
 * 돌아 폰 배터리를 조금씩 먹었다. 늦게 뜬 문서를 놓치지 않으려는 것이 목적이었으므로,
 * **처음 뜰 때와 문서가 새로 뜰 때(load) 10초 동안만** 1초마다 하고 멈춘다. 그 뒤에 바뀌는 것은
 * 모두 이벤트로 온다 — 화면 크기·전체화면(resize) · 메뉴 열고 닫기(NAVC_EVENT) · 보기 크기(ZOOM_EVENT).
 */
function pollBriefly(fn: () => void, el: HTMLIFrameElement | null, ms = 10000): () => void {
  let t: ReturnType<typeof setInterval> | undefined
  let stopAt = 0
  const start = () => {
    stopAt = Date.now() + ms
    if (t) return
    t = setInterval(() => {
      fn()
      if (Date.now() > stopAt && t) { clearInterval(t); t = undefined }
    }, 1000)
  }
  start()
  el?.addEventListener('load', start)
  return () => { if (t) clearInterval(t); el?.removeEventListener('load', start) }
}

export default function IframeModule({
  src, title, className, style,
}: {
  src: string
  title: string
  className?: string
  style?: React.CSSProperties
}) {
  useMiniAppLogs()
  const [loaded, setLoaded] = useState(false)
  const ref = useRef<HTMLIFrameElement>(null)

  // 허브 통합검색의 딥링크(/finder?q=..., /install?cat=...)는 Next 라우트에 붙는 쿼리라
  // 그대로 두면 iframe 안의 정적 앱까지 전달되지 않는다. 최초 렌더 시 현재 쿼리스트링을
  // iframe src에 합쳐 넘겨, 모듈이 자기 파라미터를 읽고 해당 화면을 바로 열 수 있게 한다.
  // 서버 렌더 HTML에는 쿼리가 없고, hydration은 속성 불일치를 DOM에 반영하지 않으므로
  // 마운트 후 ref로 직접 src를 교체한다(딥링크로 들어온 경우에만 한 번 더 로드됨).
  useEffect(() => {
    const qs = typeof window === 'undefined' ? '' : window.location.search.slice(1)
    if (!qs || !ref.current) return
    const next = src + (src.includes('?') ? '&' : '?') + qs
    if (!ref.current.src.endsWith(next)) {
      setLoaded(false)
      ref.current.src = next
    }
  }, [src])

  useEffect(() => {
    // 로컬 정적 파일은 로딩이 아주 빨라, React가 onLoad 리스너를 붙이기 전에 브라우저의
    // load 이벤트가 이미 끝나버리는 경우가 실제로 발생한다(그 경우 onLoad는 영원히 호출되지
    // 않아 스피너가 멈추지 않는다). 이벤트에만 의존하지 않고 같은 출처인 contentDocument의
    // readyState를 직접 짧은 간격으로 확인해 놓치지 않도록 한다.
    let timer: ReturnType<typeof setTimeout> | undefined
    const check = () => {
      if (ref.current?.contentDocument?.readyState === 'complete') {
        setLoaded(true)
      } else {
        timer = setTimeout(check, 100)
      }
    }
    check()
    return () => clearTimeout(timer)
  }, [])

  /*
   * **틀이 끝없이 남지 않게** — 다 떴다는 신호를 어떤 이유로든 놓치면 화면이 틀 뒤에 숨은 채로
   * 남는다(위 readyState 확인은 처음 한 번만 돈다). 8초가 지나면 틀을 걷는다 — 덜 떴더라도
   * 미니앱이 그리는 만큼은 보이는 편이 낫다.
   */
  useEffect(() => {
    if (loaded) return
    const t = setTimeout(() => setLoaded(true), 8000)
    return () => clearTimeout(t)
  }, [loaded])

  /*
   * **하단 탭바 높이를 미니앱에 알려 준다** (2026-08-30 전수조사).
   *
   * 미니앱 iframe 은 탭바 아래까지 차는데(`-6rem` 마진), 그 안의 `position:fixed;bottom:0`
   * 요소 — 케어의 정보바(`.btm`, AS 번호가 적혀 있다) · 레벨업의 **제출 버튼**(`#submitWrap`)
   * — 이 폰에서 탭바에 덮였다. iframe 안에서는 탭바 높이를 알 수 없고 앱마다 다르며
   * PC 에는 없다(share-kit 이 전화 팝업을 가운데로 옮기며 적어 둔 그 제약).
   * 그래서 **아는 쪽(부모)이 재서 알려 준다** — back-kit 이 받아 `--ax-tabbar` 변수로 깔고,
   * 미니앱 CSS 가 `bottom: var(--ax-tabbar, 0px)` 로 쓴다.
   *
   * display:none 인 요소는 ResizeObserver 관찰에서 빠지므로 resize 도 같이 듣는다
   * (telecom 래퍼가 실측으로 확인한 함정 — 초기 호출조차 0회였다).
   */
  useEffect(() => {
    const send = () => {
      const nav = document.querySelector<HTMLElement>('nav[data-tabbar]')
      const h = nav && getComputedStyle(nav).display !== 'none' ? nav.offsetHeight : 0
      try { ref.current?.contentWindow?.postMessage({ sk: 'tabbar', h }, window.location.origin) } catch { /* 아직 못 받는 상태면 다음 기회에 */ }
    }
    send()
    const stop = pollBriefly(send, ref.current)   // 미니앱이 늦게 뜨는 경우 — 받는 쪽은 멱등이다
    window.addEventListener('resize', send)
    return () => { stop(); window.removeEventListener('resize', send) }
  }, [])

  /*
   * **앱 메뉴를 보일지 미니앱에 알린다** (2026-10-29 메뉴 자리 하나 — lib/navCollapse.ts).
   *   {sk:'navc', on, g}  on = 앱 메뉴를 거둔다(닫힘이거나 전체 메뉴가 그 자리에 섬) · g = 「‹ 전체 메뉴」를 띄울 수 있다
   * 몇 번이고 보내도 같은 결과라(멱등) 늦게 뜬 문서를 위해 1초마다 다시 보낸다.
   * 미니앱이 「‹ 전체 메뉴」를 누르면 {sk:'navc-sheet'} 로 알려 오고, 메뉴 자리를 전체 메뉴로 바꾼다.
   * 열림/닫힘은 여기서 바꾸지 않는다 — 그것은 머리의 ☰ 만 한다.
   */
  useEffect(() => {
    const post = (msg: object) => {
      try { ref.current?.contentWindow?.postMessage(msg, window.location.origin) } catch { /* 아직 못 받으면 다음 기회에 */ }
    }
    /* 바꿔 끼우기(전체 메뉴 → 앱 메뉴)면 swap 을 실어 보낸다 — 앱 메뉴가 전체 메뉴가 다 들어간 뒤 나온다 */
    let prevGlobal = false
    const send = () => {
      const lg = !!window.matchMedia && window.matchMedia(LG_QUERY).matches
      const v = navView(window.location.pathname, getNavc(), getSheet(), lg)
      post({ sk: 'navc', on: window.innerWidth >= 720 && !v.appMenu, g: v.canGlobal, swap: prevGlobal && v.appMenu })
      prevGlobal = v.global
    }
    function onMsg(e: MessageEvent) {
      if (e.origin !== window.location.origin) return
      const d = e.data as { sk?: string }
      if (d && d.sk === 'navc-sheet') setSheet('g')
    }
    const el = ref.current
    send()
    const stop = pollBriefly(send, el)
    window.addEventListener(NAVC_EVENT, send)
    window.addEventListener('resize', send)
    window.addEventListener('message', onMsg)
    el?.addEventListener('load', send)
    return () => {
      stop()
      window.removeEventListener(NAVC_EVENT, send)
      window.removeEventListener('resize', send)
      window.removeEventListener('message', onMsg)
      el?.removeEventListener('load', send)
    }
  }, [])

  /*
   * **같은 앱 안의 다른 칸으로 가는 바로가기**(사이드바 「휴대폰 부품가」 → /as?fs=phone 를 /as 에서 누름).
   * 경로가 같아 이 컴포넌트가 다시 마운트되지 않으므로 위 딥링크 처리가 돌지 않는다.
   * 사이드바가 주소를 바꾼 뒤 알려 오면 그 쿼리로 미니앱을 다시 연다.
   */
  useEffect(() => {
    function onDeep(e: Event) {
      const qs = (e as CustomEvent<string>).detail
      if (!qs || !ref.current) return
      setLoaded(false)
      ref.current.src = src + (src.includes('?') ? '&' : '?') + qs
    }
    window.addEventListener('ax-deeplink', onDeep)
    return () => window.removeEventListener('ax-deeplink', onDeep)
  }, [src])

  /*
   * **보기 크기(화면 확대)를 미니앱에 건다** (2026-10-23, lib/viewZoom.ts).
   * 같은 출처라 부모가 iframe 문서에 직접 `zoom` 을 준다 — 앱마다 고칠 필요가 없다.
   * 문서가 새로 뜰 때마다(딥링크 재로드 포함) 다시 걸고, 단추·폭이 바뀌면 바로 따라간다.
   */
  useEffect(() => {
    const apply = () => {
      try {
        const d = ref.current?.contentDocument
        if (!d?.documentElement) return
        const z = zoomFor(src)
        d.documentElement.style.zoom = z === 1 ? '' : String(z)
      } catch { /* 다른 출처면 건드릴 수 없다 — 그대로 둔다 */ }
    }
    const el = ref.current
    apply()
    el?.addEventListener('load', apply)
    window.addEventListener(ZOOM_EVENT, apply)
    window.addEventListener('resize', apply)
    const stop = pollBriefly(apply, el)          // 늦게 뜬 문서·로드 이벤트를 놓친 경우 — 멱등이다
    return () => {
      el?.removeEventListener('load', apply)
      window.removeEventListener(ZOOM_EVENT, apply)
      window.removeEventListener('resize', apply)
      stop()
    }
  }, [src])

  /*
   * **전체화면에서 두 손가락 확대** (2026-11-03 사장님 — *"전체화면보기상태에서 화면을 확대 축소가
   * 안되는것같습니다 … 고객에게 가끔 화면을 확대해서 보여줘야"*).
   *
   * 크롬은 Fullscreen API 로 들어간 페이지의 확대 비율을 1 로 못 박는다 — 우리가 막은 것이 아니라
   * 브라우저 규칙이라 설정으로는 못 푼다. 그래서 전체화면일 때만 **돋보기를 직접 돌린다**:
   *   · 두 손가락 = 확대·축소(손가락 사이가 중심, 최대 400%)
   *   · 확대된 동안 한 손가락 = 끌어 보기(가로는 돋보기 창, 세로는 돋보기 창 → 끝나면 문서 스크롤)
   *   · 105% 아래로 줄이면 원래대로 · 오른쪽 위 「원래대로」
   * 「가」(CSS zoom)와 다르다 — 그쪽은 글자를 키워 다시 배치하고, 이쪽은 그림·규격도까지 그대로 키운다.
   * **iframe 요소 자체를 키운다**(transform) — 문서 안에 걸면 position:fixed 인 팝업·메뉴가 깨진다.
   * 전체화면이 아니면 손대지 않는다 — 브라우저의 두 손가락 확대가 그대로 돈다.
   * 배치 시뮬레이터는 제 확대·3D 조작이 있어 빼고, 다른 출처(계산기)는 문서에 손이 안 닿는다.
   */
  const boxRef = useRef<HTMLDivElement>(null)
  const magRef = useRef(1)
  const [mag, setMag] = useState(1)
  const resetMag = useRef<() => void>(() => {})
  useEffect(() => {
    if (/place-app|^https?:/.test(src)) return
    const el = ref.current, box = boxRef.current
    if (!el || !box) return
    const MAX = 4
    const active = () => isFullscreen() || (!!window.matchMedia && window.matchMedia('(display-mode: fullscreen)').matches)
    const setS = (s: number) => {
      magRef.current = s
      el.style.transformOrigin = '0 0'
      el.style.transform = s === 1 ? '' : `scale(${s})`
      setMag(Math.round(s * 20) / 20)
    }
    const reset = () => { setS(1); box.scrollLeft = 0; box.scrollTop = 0 }
    resetMag.current = reset
    let doc: Document | null = null
    let pinch: { x: number; y: number; d: number } | null = null
    let pan: { x: number; y: number } | null = null
    const two = (t: TouchList) => ({
      x: (t[0].clientX + t[1].clientX) / 2,
      y: (t[0].clientY + t[1].clientY) / 2,
      d: Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY) || 1,
    })
    const onStart = (e: TouchEvent) => {
      if (!active()) return
      if (e.touches.length >= 2) { pinch = two(e.touches); pan = null; e.preventDefault() }
      else if (e.touches.length === 1 && magRef.current > 1) pan = { x: e.touches[0].clientX, y: e.touches[0].clientY }
    }
    const onMove = (e: TouchEvent) => {
      if (!active()) return
      const s0 = magRef.current
      if (pinch && e.touches.length >= 2) {
        /* 터치 좌표는 iframe 안 좌표라 iframe 을 키워도 바뀌지 않는다 — 화면 위치 = s × 좌표 − 창 스크롤 */
        const m = two(e.touches)
        const s1 = Math.min(MAX, Math.max(1, s0 * m.d / pinch.d))
        const fx = s0 * m.x - box.scrollLeft, fy = s0 * m.y - box.scrollTop
        setS(s1)
        box.scrollLeft = s1 * pinch.x - fx
        box.scrollTop = s1 * pinch.y - fy
        pinch = m
        e.preventDefault()
      } else if (pan && e.touches.length === 1 && s0 > 1) {
        const t = e.touches[0]
        const dx = (t.clientX - pan.x) * s0, dy = (t.clientY - pan.y) * s0
        box.scrollLeft -= dx
        const before = box.scrollTop
        box.scrollTop -= dy
        const rest = -dy - (box.scrollTop - before)
        /* 돋보기 창이 끝에 닿으면 나머지는 문서를 굴린다 — 긴 화면의 아래쪽도 볼 수 있게 */
        if (rest && doc?.scrollingElement) doc.scrollingElement.scrollTop += rest / s0
        pan = { x: t.clientX, y: t.clientY }
        e.preventDefault()
      }
    }
    const onEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) pinch = null
      if (e.touches.length === 1 && magRef.current > 1) pan = { x: e.touches[0].clientX, y: e.touches[0].clientY }
      if (e.touches.length === 0) {
        pan = null
        if (magRef.current > 1 && magRef.current < 1.05) reset()
      }
    }
    const detach = () => {
      if (!doc) return
      doc.removeEventListener('touchstart', onStart)
      doc.removeEventListener('touchmove', onMove)
      doc.removeEventListener('touchend', onEnd)
      doc.removeEventListener('touchcancel', onEnd)
      doc = null
    }
    const attach = () => {
      let d: Document | null = null
      try { d = el.contentDocument } catch { return }
      if (!d || d === doc) return
      detach()
      doc = d
      d.addEventListener('touchstart', onStart, { passive: false })
      d.addEventListener('touchmove', onMove, { passive: false })
      d.addEventListener('touchend', onEnd)
      d.addEventListener('touchcancel', onEnd)
    }
    /* 새 화면이 뜨면(딥링크 재로드 포함) 원래 크기로 — 확대된 채 다른 화면이 뜨면 어디를 보는지 모른다 */
    const onLoad = () => { reset(); attach() }
    const onFs = () => { if (!active()) reset() }
    attach()
    const stop = pollBriefly(attach, el)          // 늦게 뜬 문서·load 를 놓친 경우 — 같은 문서면 아무 일도 안 한다
    el.addEventListener('load', onLoad)
    document.addEventListener('fullscreenchange', onFs)
    window.addEventListener('resize', reset)
    return () => {
      stop()
      detach()
      el.removeEventListener('load', onLoad)
      document.removeEventListener('fullscreenchange', onFs)
      window.removeEventListener('resize', reset)
    }
  }, [src])

  return (
    <div className={`relative ${className || ''}`} style={style}>
      {mag > 1 && (
        <button
          type="button"
          onClick={() => resetMag.current()}
          className="absolute top-2 right-2 z-20 px-3 py-1.5 rounded-full text-[13.5px] font-bold text-white shadow"
          style={{ background: 'rgba(20,40,160,.88)' }}
        >
          확대 {Math.round(mag * 100)}% · 원래대로
        </button>
      )}
      {/*
        **로딩 중에는 화면 틀을 먼저 보여준다**(2026-12-12 속도 개선 1차).
        흰 바탕에 빙글이 하나만 있으면 메뉴를 누를 때마다 화면이 하얗게 번쩍여 웹페이지처럼 느껴졌다.
        앱 바탕색 위에 카드 모양 틀을 깔고, 내용이 뜨면 틀은 빠지고 화면이 살짝 나타난다(opacity).
        aria-busy 로 읽기 프로그램에도 "불러오는 중"을 알린다.
      */}
      {!loaded && (
        <div
          className="absolute inset-0 z-10 p-4 lg:p-6 overflow-hidden"
          style={{ background: 'var(--color-bg)' }}
          role="status"
          aria-busy="true"
          aria-label="화면을 불러오는 중"
        >
          <div className="ax-skel h-11 rounded-full mb-4" />
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="rounded-[14px] bg-white p-4 mb-3" style={{ border: '1px solid #E5E7EB' }}>
              <div className="ax-skel h-4 rounded-md mb-3" style={{ width: '55%' }} />
              <div className="ax-skel h-3 rounded-md" style={{ width: '35%' }} />
            </div>
          ))}
        </div>
      )}
      {/* 돋보기 창 — overflow:hidden 이라 손으로는 안 굴러가고 위 처리만 굴린다(두 길이 겹치지 않게) */}
      <div ref={boxRef} className="w-full h-full overflow-hidden">
      <iframe
        ref={ref}
        src={src}
        title={title}
        onLoad={() => setLoaded(true)}
        /* 공유(navigator.share)·복사는 iframe 안에서 돈다. 허용을 안 주면 브라우저가 거부해
           공유창 대신 내려받기로 넘어가며 화면이 번쩍였다(2026-10-16 사장님 지적) */
        allow="web-share; clipboard-write"
        className="w-full h-full border-0"
        style={{ opacity: loaded ? 1 : 0, transition: 'opacity .18s ease-out' }}
        suppressHydrationWarning
      />
      </div>
    </div>
  )
}
