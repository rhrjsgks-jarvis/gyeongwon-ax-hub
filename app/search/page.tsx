'use client'

import registered from '@/lib/registered1250.json'
import secExtra from '@/lib/secExtra.json'
import {modelHints} from '@/lib/modelHints'
import { Suspense, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useSearchParams, useRouter } from 'next/navigation'
import { logEvent } from '@/lib/logEvent'
import Icon, { IconName } from '@/components/Icon'
import { parseQuery, fixedSearchTerm, hits, titleRelevance, ignoredWords, type Condition } from '@/lib/searchTerms'
import SearchBox from '@/components/SearchBox'

// 인덱스는 두 파일로 나뉜다(scripts/build-search-index.mjs 참고).
//  - search-index.json  : 검색에 필요한 필드만 담은 경량본. 첫 진입에 받는다.
//  - search-detail.json : 펼쳐볼 때만 쓰는 상세 스펙. 사용자가 처음 결과를 펼칠 때 한 번 받는다.
// 매장에서 폰으로 쓰는 도구라 첫 로딩에 상세까지 받을 이유가 없다. 두 파일은 `i`로 연결된다.
type Entry = {
  i: number      // 상세 파일과 연결되는 인덱스
  t: string      // product | category | care | module
  m: string      // 모듈 키
  title: string
  sub: string
  kw: string     // 소문자 정규화된 검색 키워드(토큰 중복 제거됨)
  href: string
  ext?: boolean | number
  catOk?: boolean | number
  d?: number     // 1이면 상세 스펙이 있다(내용은 search-detail.json에)
}

// 제품 항목 전용 — 카탈로그를 열지 않고 검색 화면에서 바로 펼쳐보는 상세 스펙
type Detail = {
  spec?: [string, string][]
  on?: string[]
  off?: string[]
  note?: string
  usp?: string[]
}

/* 아이콘은 **그 도구가 허브에서 쓰는 것과 같은 것**을 쓴다 — 같은 도구가 자리마다
   다른 그림이면 상담사가 앱을 옮겨 다닐 때 눈이 헤맨다 */
const MODULE_META: Record<string, { label: string; icon: IconName; color: string }> = {
  finder:  { label: '제품 · 모델',       icon: 'finder',   color: '#1428A0' },
  install: { label: '설치환경 가이드',   icon: 'install',  color: '#B45309' },
  compare: { label: '타사비교',         icon: 'compare',  color: '#EA580C' },
  care:    { label: 'AI구독 케어',         icon: 'care',     color: '#059669' },
  as:      { label: 'AS 관련 정보',      icon: 'warranty', color: '#0D9488' },
  place:   { label: '배치 시뮬레이터',   icon: 'place',    color: '#1428A0' },
  /* 색인에는 41건이 있는데 이 표에 없어 **결과가 통째로 안 그려졌다**(2026-08-30 전수조사).
     조건 칩은 색인 전체로 세므로 "N건"인데 아래는 "없습니다"가 되는 조합이었다.
     새 모듈을 색인에 넣으면 **여기(META·ORDER)도 함께** — 한쪽만 고치면 조용히 버려진다. */
  installcost: { label: '설치비용', icon: 'bolt', color: '#B45309' },
  hub:     { label: '허브 기능',        icon: 'home',     color: '#5b6476' },
}
/*
 * **'허브 기능'(앱 자체를 여는 링크)은 맨 뒤다.**
 *
 * 맨 앞이면 *"수원TC 물류센터"* 를 친 상담사에게 **'배치 시뮬레이터'·'AS 관련 정보'**
 * 가 먼저 뜨고 정작 찾은 물류센터는 그 아래에 있다. 맨 위를 누르면 앱 첫 화면이
 * 열리므로 **"눌러도 그 항목으로 안 간다"로 보인다** — 사용자가 지적한 증상의 절반이
 * 이것이었다(나머지 절반은 딥링크 누락, 2026-08-12 에 고쳤다).
 *
 * 모듈 카드는 찾는 말이 곧 앱 이름일 때만 쓸모가 있고, 그때는 자료 쪽 결과가 적어
 * 뒤에 있어도 바로 보인다. **찾은 자료가 먼저다.**
 *
 * (이 고침은 2026-08-12 에 `claude/mobile-code-working-k07dwn` 브랜치에서 만들어졌는데
 *  **main 에 합쳐지지 않아 배포본에는 없었다.** 2026-08-14 야간에 다시 반영한다.)
 */
const MODULE_ORDER = ['finder', 'compare', 'install', 'installcost', 'as', 'place', 'care', 'hub']
const MAX_PER_MODULE = 12

// 검색 결과에서 바로 펼쳐보는 상세 스펙 — 카탈로그 PDF를 열지 않고 확인하기 위한 화면
function SpecDetail({ e, detail }: { e: Entry; detail: Detail | null }) {
  if (!detail) {
    return (
      <div className="mx-2.5 mb-2 rounded-[10px] border border-blue-100 px-3 py-4 text-center text-xs text-[#9ca3af]" style={{ background: '#F8FAFF' }}>
        상세 스펙 불러오는 중…
      </div>
    )
  }
  return <SpecDetailBody e={e} d={detail} />
}

function ProductLink({ model }: { model: string }) {
  return <Link prefetch={false} href={`/product?model=${encodeURIComponent(model)}`}
    className="inline-flex items-center px-3 py-2 text-[13.5px] font-bold text-[#1428a0] rounded-[10px] bg-blue-50 hover:bg-blue-100 whitespace-nowrap">
    통합 상세 ›
  </Link>
}

function SpecDetailBody({ e, d }: { e: Entry; d: Detail }) {
  return (
    <div className="mx-2.5 mb-2 rounded-[10px] border border-blue-100 overflow-hidden" style={{ background: '#F8FAFF' }}>
      <div className="px-3 py-2.5 border-b border-blue-100 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs text-[#9ca3af]">{e.sub}</p>
          <p className="text-[15px] font-bold text-[#0b1220] break-all">
            {e.title}
            {e.catOk && (
              <span className="ml-2 align-middle text-xs font-bold px-1.5 py-0.5 rounded-md border border-emerald-300 bg-emerald-50 text-emerald-700">
                카탈로그 동일모델
              </span>
            )}
          </p>
        </div>
      </div>

      {d.note && <p className="px-3 pt-2 text-xs text-amber-700 flex items-start gap-1"><Icon name="warn" size={12} className="flex-shrink-0 mt-0.5" /> <span>{d.note}</span></p>}

      <table className="w-full text-[13.5px]">
        <tbody>
          {(d.spec || []).map(([k, v], i) => (
            <tr key={i} className="border-b border-blue-50 last:border-0">
              <th className="text-left align-top font-bold text-[#5b6476] px-3 py-1.5 w-[38%] break-keep">{k}</th>
              <td className="text-[#0b1220] px-3 py-1.5 break-all">{v}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {!!(d.on && d.on.length) && (
        <div className="px-3 py-2.5 border-t border-blue-100">
          <p className="text-xs font-bold text-[#9ca3af] mb-1.5 flex items-center gap-1"><Icon name="check" size={12} /> 지원 기능</p>
          <div className="flex flex-wrap gap-1">
            {d.on.map((f, i) => (
              <span key={i} className="text-xs px-2 py-0.5 rounded-full bg-white border border-blue-200 text-blue-700">{f}</span>
            ))}
          </div>
        </div>
      )}
      {!!(d.off && d.off.length) && (
        <div className="px-3 pb-2.5">
          <p className="text-xs font-bold text-[#9ca3af] mb-1.5 flex items-center gap-1"><Icon name="x" size={12} /> 미지원</p>
          <div className="flex flex-wrap gap-1">
            {d.off.map((f, i) => (
              <span key={i} className="text-xs px-2 py-0.5 rounded-full bg-gray-100 text-[#9ca3af]">{f}</span>
            ))}
          </div>
        </div>
      )}

      {!!(d.usp && d.usp.length) && (
        <div className="px-3 py-2.5 border-t border-blue-100">
          <p className="text-xs font-bold text-amber-600 mb-1.5 flex items-center gap-1"><Icon name="star" size={12} /> 핵심 키워드 · USP</p>
          <div className="flex flex-wrap gap-1">
            {d.usp.map((f, i) => (
              <span key={i} className="text-xs font-bold px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-700">{f}</span>
            ))}
          </div>
        </div>
      )}

      <div className="px-3 pb-3">
        <Link href={e.href} className="no-underline">
          <span className="inline-block text-xs font-bold px-3 py-1.5 rounded-[10px] text-white" style={{ background: '#1428A0' }}>
            모델파인더에서 열기 →
          </span>
        </Link>
      </div>
    </div>
  )
}

/*
 * **묶음 안은 제목이 친 말을 많이 담은 순으로**(2026-10-21). 예전에는 색인 순서 그대로라
 * 「모니터 수리비」 에서 휴대폰 부품가 스무 줄이 「모니터 스탠드 수리비」 보다 먼저 나왔다
 * (휴대폰 줄도 '화면·디스플레이' 로 '모니터' 에 걸린다). 걸리는 것은 그대로 두고 **순서만** 바꾼다.
 * 한 글자 낱말(「북」)도 센다 — 조건에서는 빠지지만 순서를 가르는 데는 쓸모가 있다.
 */
function rankByTitle(items: Entry[], q: string, conditions: Condition[]): Entry[] {
  const words = q.toLowerCase().split(/\s+/).map((w) => w.replace(/[^0-9a-z가-힣]/g, '')).filter(Boolean)
  if (!words.length) return items
  const score = (e: Entry) => { const t = e.title.toLowerCase().replace(/\s+/g, ''); return titleRelevance(e.title, e.m, conditions) + words.filter((w) => t.includes(w)).length }
  return items.map((e, i) => ({ e, i, s: score(e) })).sort((a, b) => b.s - a.s || a.i - b.i).map((x) => x.e)
}

function SearchResults() {
  const params = useSearchParams()
  const router = useRouter()
  const q = params.get('q') || ''
  const official=useMemo(()=>{
    const term=q.trim().toUpperCase()
    if(term.length<2)return []
    const terms=term.split(/\s+/)
    return registered.filter(([code,name])=>terms.every(t=>code.includes(t)||name.toUpperCase().includes(t)))
      .sort(([a],[b])=>Number(b===term)-Number(a===term)).slice(0,6)
  },[q])
  const directExtra=secExtra.includes(q.trim().toUpperCase())&&!official.some(([code])=>code===q.trim().toUpperCase())
  const [input, setInput] = useState(q)
  const [index, setIndex] = useState<Entry[] | null>(null)
  const [openKey, setOpenKey] = useState<string | null>(null)
  // 상세 스펙은 첫 "상세 ▼" 클릭 때 한 번만 받아 인덱스별로 캐시한다
  const [details, setDetails] = useState<Record<number, Detail> | null>(null)
  const [failed,fail]=useState(false)
  const [retry,attempt]=useState(0)
  const [detailError,detailFail]=useState(false)
  const hints=useMemo(()=>index?modelHints(index,q):[],[index,q])
  const [detailLoading, setDetailLoading] = useState(false)

  useEffect(() => { setInput(q); setOpenKey(null) }, [q])

  useEffect(() => {
    const controller = new AbortController()
    fail(false)
    const timeout = window.setTimeout(() => { controller.abort(); fail(true) }, 20000)
    fetch('/search-index.json', { signal: controller.signal, priority: 'high' })
      .then((r) => r.json())
       .then(d=>{
        if(!Array.isArray(d?.entries)||!d.entries.length)throw Error()
        if(!controller.signal.aborted)setIndex(d.entries)
      })
      .catch(() => { if (!controller.signal.aborted) fail(true) })
      .finally(() => window.clearTimeout(timeout))
    return () => { window.clearTimeout(timeout); controller.abort() }
  }, [retry])

  // 상세 스펙 파일은 사용자가 실제로 펼칠 때만 받는다(첫 진입 로딩량을 줄이기 위함).
  const loadDetails = () => {
    if (details || detailLoading) return
    detailFail(false)
    setDetailLoading(true)
    fetch('/search-detail.json')
      .then((r) => r.json())
      .then((d: { entries: (Detail & { i: number })[] }) => {
        if(!Array.isArray(d?.entries)||!d.entries.length)throw Error()
        const map: Record<number, Detail> = {}
        for (const { i, ...rest } of d.entries || []) map[i] = rest
        setDetails(map)
      })
      .catch(() => detailFail(true))
      .finally(() => setDetailLoading(false))
  }

  /*
   * **인기 검색어 칩으로 들어온 것은 세지 않는다**(2026-08-28, `from=trend`).
   *
   * 허브의 「지금 많이 찾는 것」이 이 로그로 만들어진다. 칩을 눌러 온 검색까지 세면
   * 그 말이 스스로 더 위로 올라가는 **자기강화 고리**가 생겨, 며칠이면 목록이 굳어
   * *"지금 많이 찾는 것"* 이 아니라 *"어제 1위였던 것"* 이 된다. 상담사가 **직접 친 말**만
   * 순위에 넣어야 그 목록이 실제 수요를 말한다.
   *
   * (칩을 눌러 연 화면은 그것대로 유용한 진입이지만, 그 쓸모는 '검색 수요'가 아니라
   *  '이 기능이 쓰이는가'라 성격이 다르다 — 세려면 별도 행동으로 세야 한다.)
   */
  const fromTrend = params.get('from') === 'trend'
  useEffect(() => { if (q && !fromTrend) logEvent('hub', 'search', q) }, [q, fromTrend])

  /*
   * 조건은 **AND** 로 걸린다 — 세 가지를 물으면 세 가지가 모두 맞는 것만 남는다.
   * 조건 하나 안에서는 표기가 여러 개라 그중 하나만 맞으면 된다(용어 세분화, lib/searchTerms.ts).
   *
   * 그리고 **어느 조건이 몇 건을 걸렀는지 함께 낸다.** 결과가 0건일 때 "없습니다" 한 줄만
   * 띄우면 상담사는 세 조건 중 무엇이 문제인지 알 수가 없어 통째로 다시 친다. 조건별 건수가
   * 보이면 "1등급이 0건이구나" 하고 그 하나만 빼면 된다.
   */
  const salesIndex = useMemo(() => {
    const items = new Map<string,Entry | null>()
    for (const row of index || []) {
      if (row.m !== 'compare' || row.t !== 'product' || !row.sub.includes('삼성 대표모델')) continue
      items.set(row.title,row)
      for (const token of row.title.toUpperCase().split(/[^A-Z0-9*-]+/)) {
        if (token.length < 6 || !/[0-9]/.test(token)) continue
        items.set(token,items.has(token) && items.get(token) !== row ? null : row)
      }
    }
    return items
  },[index])
  function salesLinks(e:Entry) {
    if(e.t !== 'product' || !['finder','compare'].includes(e.m)) return null
    const row=salesIndex.get(e.m==='finder'?e.title.toUpperCase():e.title)
    if(!row) return null
    const query=new URLSearchParams({item:row.title,category:row.sub.split(' · ')[0]}).toString()
    return <nav aria-label={e.title+' 상담 이동'} className="flex gap-1 px-2 pb-2">
      {['consult','compare','quote'].map((route,i)=><Link key={route} prefetch={false}
        className="flex-1 flex items-center justify-center rounded-[10px] text-xs font-bold min-h-[44px] text-[#1428a0] bg-blue-50 hover:bg-blue-100"
        href={'/'+route+'?'+query}>{['맞춤 상담','타사 비교','견적 계산'][i]}</Link>)}
      <Link className="flex-1 flex items-center justify-center rounded-[10px] text-xs font-bold bg-blue-50 text-[#1428a0]" prefetch={false} target="_blank" href={'/subs-calc?item='+encodeURIComponent(e.title)}>구독료</Link>
    </nav>
  }

  const found = useMemo(() => {
    if (!index) return null
    const conds = parseQuery(q)
    if (!conds.length) return { conds, groups: [], per: [], dropped: [] as string[], soft: [] as string[] }

    // 조건 완화 시에도 같은 키워드를 다시 분석하지 않는다. 긴 입력은 메모리 사용을 제한한다.
    const masks = new Map<Condition, Uint8Array>()
    const per = conds.map(c => {
      const mask = masks.size < 32 ? new Uint8Array(index.length) : null
      let n = 0
      index.forEach((e, i) => {
        if (hits(e.kw, c)) { n++; if (mask) mask[i] = 1 }
      })
      if (mask) masks.set(c, mask)
      return { c, n }
    })
    const matches = (terms: Condition[], e: Entry, i: number) =>
      terms.every(c => masks.get(c)?.[i] ?? hits(e.kw, c))

    /*
     * **앱 안에 없는 말은 조건에서 뺀다.** 자연어로 물으면 "수원은 어느 물류센터야" 처럼
     * 조사·어미가 붙은 조각이 섞이는데, AND 라 그 하나가 0건이면 문장 전체가 0건이 된다.
     * 불용어 목록으로는 활용형을 다 못 잡으므로 **실제로 0건인 조건을 뺀다** — 데이터가
     * 스스로 판정하는 셈이라 목록을 관리할 필요가 없다.
     *
     * 조용히 빼지 않는다. 조건별 건수 칩이 그 말을 빨갛게 보여주고, 아래 한 줄이
     * "이건 빼고 찾았습니다"라고 밝힌다 — 안 그러면 "왜 이게 나오지"가 된다.
     */
    const live = per.filter((x) => x.n > 0).map((x) => x.c)
    const dropped = per.filter((x) => !x.n).map((x) => x.c.raw)
    const missingFixed = dropped.some(fixedSearchTerm)
    let all = !missingFixed && live.length ? index.filter((e, i) => matches(live, e, i)) : []

    /*
     * **0건인 조건만 빼는 것으로는 모자란다.** 뜻 없는 조각이 **하필 한 건에 걸리면**
     * 살아남아 문장 전체를 0건으로 만든다. 세 번 겪었다 —
     * '놓을'(1건) · '년이야'가 '3년이'에 걸린 것. 데이터가 늘수록 이런 우연은 더 생긴다.
     *
     * 그래서 **다 걸어 0건이면 하나를 빼고 다시 본다.** 뺄 것은 빼서 가장 많이 나오는 조건.
     * 상담 중에 "없습니다"로 끝나는 것보다, 결과를 주고 **무엇을 뺐는지 밝히는** 편이 낫다.
     * (조용히 빼지 않는다 — 아래 안내 줄이 그 말을 적는다.)
     */
    const soft: string[] = []
    if (!missingFixed && !all.length && live.length > 1) {
      let pick: null | { raw: string; rest: Condition[]; n: number } = null
      for (const c of live) {
        if (fixedSearchTerm(c.raw)) continue
        const rest = live.filter((x) => x !== c)
        const n = index.reduce((n, e, i) => n + Number(matches(rest, e, i)), 0)
        if (n > 0 && (!pick || n > pick.n)) pick = { raw: c.raw, rest, n }
      }
      if (pick) {
        all = index.filter((e, i) => matches(pick!.rest, e, i))
        soft.push(pick.raw)
      }
    }

    const active = live.filter(c => !soft.includes(c.raw))
    const buckets = new Map<string, Entry[]>()
    for (const item of all) {
      const group = buckets.get(item.m)
      if (group) group.push(item)
      else buckets.set(item.m, [item])
    }
    const groups = MODULE_ORDER
      .map((m) => ({ m, items: rankByTitle(buckets.get(m) ?? [], q, active) }))
      .filter((g) => g.items.length > 0)
    // 복합 질의만 묶음 순서를 조정한다. 동점일 때는 기존 모듈 순서 유지.
    if (active.length > 1) {
      const top = (g: typeof groups[number]) => titleRelevance(g.items[0].title, g.m, active)
      groups.sort((a, b) => top(b) - top(a))
    }
    const exact=q.trim().toUpperCase()
    const pos=groups.findIndex(g=>g.m==='finder'&&g.items.some(x=>x.title.toUpperCase()===exact))
    if(pos>=0){
      const [first]=groups.splice(pos,1)
      first.items=[...first.items].sort((a,b)=>Number(b.title.toUpperCase()===exact)-Number(a.title.toUpperCase()===exact))
      groups.unshift(first)
    }
    return { conds, groups, per, dropped, soft }
  }, [index, q])

  const grouped = found ? found.groups : null
  const total = grouped ? grouped.reduce((s, g) => s + g.items.length, 0) : 0


  return (
    <div className="ax-service max-w-3xl mx-auto">
      <div className="flex items-center gap-2 text-xs text-[#9ca3af] mb-3">
        <Link href="/" className="hover:text-[#5b6476] no-underline inline-flex items-center gap-1"><Icon name="home" size={13} /> 허브</Link>
        <span>›</span>
        <span className="text-[#5b6476]">통합검색</span>
      </div>

      <div className="ax-mast ax-query flex mb-3">
        <SearchBox
          value={input}
          onChange={setInput}
          onSubmit={(v) => router.push(`/search?q=${encodeURIComponent(v)}`)}
          placeholder="예: 무풍 에어컨 1등급 / 식세기 이전설치 / 냉장고 키친핏"
          autoFocus
          inputClassName="flex-1 min-w-0 border border-gray-200 rounded-[10px] px-4 py-3 text-[13.5px] focus:outline-none focus:border-blue-400"
        />
      </div>
      <p className="text-xs text-[#9ca3af] mb-5 px-1">
        조건을 <b className="text-[#5b6476]">띄어쓰기로 여러 개</b> 넣으면 모두 맞는 것만 남습니다. 줄여 쓴 말도 알아듣습니다(식세기·김냉·로청·안방).
      </p>

      {/구독|선납|월납|렌탈|블루패스/.test(q)&&<nav className="flex gap-2 mb-3">
        <Link className="rounded-[10px] bg-blue-700 text-white p-3" href="/subs-calc" target="_blank">모델별 구독료 · 선납 비교 ↗</Link>
        <Link className="rounded-[10px] bg-white p-3" href="/care">구독 행사 · 케어</Link>
      </nav>}
      {/* 자연어로 물으면 '몇'·'수원은' 같은 말이 섞인다. 무엇을 뺐는지 밝힌다 */}
      {q && found && (ignoredWords(q).length > 0 || (found.dropped.length > 0 && total > 0)) && (
        <p className="text-xs text-[#9ca3af] mb-2 px-1">
          <span className="text-[#5b6476]">
            {[...ignoredWords(q), ...(total > 0 ? found.dropped : [])].join(' · ')}
          </span>
          {' '}은(는) 앱 안에 없는 말이라 빼고 찾았습니다.
        </p>
      )}

      {/* 함께 걸면 0건이라 하나를 빼고 찾은 경우 — 결과보다 먼저, 눈에 띄게 밝힌다 */}
      {q && found && found.soft.length > 0 && total > 0 && (
        <p className="text-xs mb-2 px-1 text-amber-700">
          <b>{found.soft.join(' · ')}</b>
          {' '}까지 함께 맞는 자료는 없어, 그 조건은 <b>빼고</b> 찾았습니다.
        </p>
      )}

      {/* 조건별로 몇 건이 걸렸는지 — 세 가지를 물었을 때 셋 다 인식됐는지 눈으로 확인된다 */}
      {q && found && found.conds.length > 1 && (
        <div className="flex flex-wrap gap-1.5 mb-3">
          {found.per.map((p) => (
            <span
              key={p.c.raw}
              className={`text-xs font-bold px-2.5 py-1 rounded-full border ${
                p.n ? 'bg-blue-50 border-blue-200 text-blue-700' : 'bg-red-50 border-red-200 text-red-600'
              }`}
            >
              {p.c.raw} {p.n ? `${p.n}건` : '0건'}
            </span>
          ))}
          <span className="text-xs text-[#9ca3af] px-1 py-1">→ {found.soft.length || found.dropped.length ? '검색 결과' : '모두 만족'} <b className="text-[#374151]">{total}건</b></span>
        </div>
      )}

      {!!official.length&&<aside className="mb-3 rounded-[14px] bg-white p-4">
        <strong>삼성닷컴 신규 등록 · 주요 결과</strong>
        {official.map(([code,name])=><Link className="block py-3 text-[#1428a0]" prefetch={false} key={code} href={'/product?model='+encodeURIComponent(code)}>{code} · 삼성닷컴 등록 모델 확인 ›<br/>{name}</Link>)}
      </aside>}
      {directExtra&&<aside className="mb-3 rounded-[14px] bg-white p-4">
        <Link prefetch={false} className="font-bold text-[#1428a0]" href={'/product?model='+encodeURIComponent(q.trim())}>
          {q.trim().toUpperCase()} · 삼성닷컴 등록 모델 확인 ›
        </Link>
        <p>상담용 사양 미등록 · 공식 제품 정보로 연결됩니다.</p>
      </aside>}
      {!!hints.length&&<aside className="mb-3 rounded-[14px] bg-white p-4">
        <strong>한 글자가 다른 모델</strong> · 제품 라벨을 확인하고 선택하세요.
        <div className="flex flex-wrap gap-3">{hints.map(m=><Link prefetch={false} className="py-3 text-[#1428a0]" key={m} href={'/search?q='+encodeURIComponent(m)}>{m}</Link>)}</div>
      </aside>}
      {failed?<div role="alert">검색 자료를 불러오지 못했습니다. <button className="p-3" onClick={()=>attempt(retry+1)}>다시 시도</button></div>:!q ? (
        <p className="text-[13.5px] text-[#9ca3af] text-center py-10">검색어를 입력해주세요.</p>
      ) : !grouped ? (
        <p className="text-[13.5px] text-[#9ca3af] text-center py-10">검색 중…</p>
      ) : total === 0 && (directExtra || official.length) ? null : total === 0 ? (
        <div className="text-center py-10">
          <p className="text-[13.5px] text-[#5b6476] mb-1">&ldquo;{q}&rdquo; 검색 결과가 없습니다.</p>
          {found?.dropped.some(fixedSearchTerm) ? (
            <p className="text-[13.5px] text-[#5b6476]">
              {found.dropped.filter(fixedSearchTerm).join(' · ')} 조건을 확인할 자료가 없습니다. 모델 코드와 단위를 확인해 주세요.
            </p>
          ) : found && found.per.every((p) => !p.n) ? (
            <p className="text-xs text-[#9ca3af]">
              앱 안에 없는 말입니다 —{' '}
              <b className="text-red-500">{found.per.map((p) => p.c.raw).join(' · ')}</b>
            </p>
          ) : found && found.conds.length > 2 ? (
            <p className="text-xs text-[#9ca3af]">
              조건이 <b>{found.conds.length}가지</b>입니다 — 하나만 빼서는 맞는 자료가 없습니다.
              위 칩에서 건수가 적은 조건을 빼고 다시 물어보세요.
            </p>
          ) : (
            <p className="text-xs text-[#9ca3af]">제품명·모델코드·카테고리·기능명으로 검색해보세요.</p>
          )}
        </div>
      ) : (
        <>
          <p className="text-xs text-[#9ca3af] mb-3">
            <b className="text-[#374151]">{q}</b> · 총 {total}건
          </p>
          <div className="flex flex-col gap-4">
            {grouped.map((g) => {
              const meta = MODULE_META[g.m]
              const shown = g.items.slice(0, MAX_PER_MODULE)
              return (
                <div key={g.m} className="bg-white rounded-[14px] p-4 border border-gray-100">
                  <h2 className="font-bold text-[13.5px] mb-2.5" style={{ color: meta.color }}>
                    <Icon name={meta.icon} size={13} className="inline-block align-[-2px] mr-1" /> {meta.label}
                    <span className="text-[#d1d5db] font-normal ml-1.5">{g.items.length}건</span>
                  </h2>
                  <div className="flex flex-col gap-0.5">
                    {shown.map((e, i) => {
                      // 스펙이 있는 제품은 페이지 이동 대신 그 자리에서 상세를 펼친다
                      // (카탈로그 PDF를 뒤지지 않고 검색 화면에서 바로 확인하기 위함)
                      const key = `${g.m}-${i}`
                      const hasDetail = !!e.d
                      if (hasDetail) {
                        const open = openKey === key
                        return (
                          <div key={key}>
                            <div className="flex items-center gap-1 pr-1">
                              <button
                                type="button"
                                onClick={() => { loadDetails(); setOpenKey(open ? null : key) }}
                                className="min-w-0 flex-1 text-left"
                              >
                                <div className={`flex items-center gap-2.5 rounded-[10px] px-2.5 py-2 transition-colors ${open ? 'bg-blue-50' : 'hover:bg-gray-50'}`}>
                                  <div className="flex-1 min-w-0">
                                    <p className="text-[13.5px] font-bold text-[#0b1220] truncate">{e.title}</p>
                                    <p className="text-xs text-[#9ca3af] truncate">{e.sub}</p>
                                  </div>
                                  <span className="text-[#9ca3af] text-xs shrink-0">
                                    {open ? '닫기 ▲' : '상세 ▼'}
                                  </span>
                                </div>
                              </button>
                              <ProductLink model={e.title} />
                            </div>
                            {salesLinks(e)}
                            {open && (detailError?<button onClick={loadDetails}>상세 자료 다시 불러오기</button>:<SpecDetail e={e} detail={details ? details[e.i] || {} : null} />)}
                          </div>
                        )
                      }
                      const body = (
                        <div className="flex items-center gap-2.5 rounded-[10px] px-2.5 py-2 hover:bg-gray-50 transition-colors">
                          <div className="flex-1 min-w-0">
                            <p className="text-[13.5px] font-bold text-[#0b1220] truncate">
                              {e.title}{e.ext && <Icon name="external" size={11} className="inline-block align-[-1px] ml-1 text-[#d1d5db]" />}
                            </p>
                            <p className="text-xs text-[#9ca3af] truncate">{e.sub}</p>
                          </div>
                          <span className="text-[#d1d5db] text-xs shrink-0">›</span>
                        </div>
                      )
                      if (e.m === 'finder' && e.t === 'product') return (
                        <div key={key}><div className="flex items-center gap-1 pr-1">
                          <Link href={e.href} className="min-w-0 flex-1 no-underline">{body}</Link>
                          <ProductLink model={e.title} />
                        </div>{salesLinks(e)}</div>
                      )
                      if(e.m==='compare' && e.t==='product') return <div key={key}>
                        <Link href={e.href} className="no-underline">{body}</Link>{salesLinks(e)}
                      </div>
                      return e.ext ? (
                        <a key={key} href={e.href} target="_blank" rel="noopener noreferrer" className="no-underline">{body}</a>
                      ) : (
                        <Link key={key} href={e.href} className="no-underline">{body}</Link>
                      )
                    })}
                  </div>
                  {g.items.length > shown.length && (
                    <p className="text-xs text-[#9ca3af] px-2.5 pt-1.5">
                      외 {g.items.length - shown.length}건 — {meta.label}에서 더 보기
                    </p>
                  )}
                </div>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}

export default function SearchPage() {
  return (
    <Suspense fallback={<p className="text-[13.5px] text-[#9ca3af] text-center py-10">로딩 중…</p>}>
      <SearchResults />
    </Suspense>
  )
}
