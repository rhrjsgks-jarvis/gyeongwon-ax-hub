import components from '@/lib/components1250.json'
import review from '@/lib/review1250.json'
import listings from '@/lib/secListings.json'
import ConsultTray from '@/components/ConsultTray'
import Link from 'next/link'
import extra from '@/public/compare-photos/sources.json'
import InstallCheck from './InstallCheck'
import SpecFinder from './SpecFinder'
import photos from '@/lib/productPhotos.json'
import Icon, { type IconName } from '@/components/Icon'
import { productFor } from '@/lib/productData'
import { kstToday, stateOf, dot } from '@/lib/freshness'
import ledger from '@/scripts/fixtures/freshness.json'
import ConsultMenu from './ConsultMenu'
import SubscriptionLink from './SubscriptionLink'
import s from './product.module.css'

export const metadata = { title: '제품 통합 상세 · 세일즈 코파일럿' }

function Checked({ id }: { id: string }) {
  const item = ledger.items.find(x => x.key === id)
  if (!item) return null
  const overdue = stateOf(item, kstToday()) !== 'fresh'
  return <small className={overdue ? s.due : ''}>{dot(item.checkedAt)} 확인{overdue && ' · 재확인 필요'}</small>
}

function Heading({ icon, label, source }: { icon: IconName; label: string; source: string }) {
  return <div className={s.heading}><Icon name={icon} size={21} /><h2>{label}</h2><Checked id={source} /></div>
}

function clean(text: string) {
  return String(text).replace(/<br\s*\/?>/gi, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()
}

function Rows({ rows }: { rows: string[][] }) {
  return <dl>{rows.map(([k, ...values], i) => (
    <div key={i}><dt>{clean(k)}</dt><dd>{values.filter(Boolean).map(clean).join(' · ')}</dd></div>
  ))}</dl>
}

export default function ProductPage({ searchParams }: { searchParams: { model?: string | string[] } }) {
  const model = typeof searchParams.model === 'string' ? searchParams.model.trim() : ''
  const data = productFor(model)
  const search = '/search?q=' + encodeURIComponent(model)
  const code=model.toUpperCase()
  const rows:Record<string,(string|boolean)[]>=listings.models
  const row=Object.hasOwn(rows,code)?rows[code]:null
  const related:Record<string,string[]>=review
  const packages:Record<string,string[]>=components
  const parents=Object.hasOwn(packages,code)?packages[code]:[]
  const family=Object.hasOwn(related,code)?related[code]:[]
  const listing=row?<p>삼성닷컴 · {listings.date} {row[2]?'판매 목록 및 재고 응답 확인':'목록 등재 · 판매 여부 확인 필요'}<br/>
    <a className="underline" href={'https://www.samsung.com/sec/'+row[0]} target="_blank" rel="noopener noreferrer">현재 주문 가능 여부 확인 ↗</a></p>:
    <p>삼성닷컴 {listings.date} 대조 목록에 없는 코드입니다. 판매 여부는 별도 확인해 주세요.
      {parents.length>0&&<><br/>구성품으로 등록된 패키지 · 단품 구매 여부 별도 확인<br/>
        {parents.map(c=><Link key={c} prefetch={false} href={'/product?model='+encodeURIComponent(c)}>{c} </Link>)}</>}
      {family.length>0&&<><br/>같은 기본 모델명의 판매 코드 후보 · 색상과 구성 확인 필요<br/>
        {family.slice(0,4).map(c=><Link key={c} prefetch={false} href={'/product?model='+encodeURIComponent(c)}>{c} </Link>)}</>}</p>
  if (!data && row) return <div className={s.page}><section>
    <h1>{code}</h1><p>{row[1]}</p>{listing}
    <p>상담용 사양이 등록되기 전입니다. 설치 규격은 공식 상세에서 확인해 주세요.</p>
    <Link href={search}>‹ 모델 검색</Link>
  </section></div>
  if (!data) return (
    <div className={s.page}><section>
      <h1>{model ? '등록된 모델을 찾지 못했습니다' : '모델명을 입력해 주세요'}</h1>
      <p>통합검색에서 모델명을 확인하고 제품 옆의 ‘통합 상세’를 누르세요.</p>
      <Link href={search}>통합검색 열기 →</Link>
    </section></div>
  )
  const { e, d, spec, cat, accessory, warranty, terms, install, care, fee, notices } = data
  const original = Object.prototype.hasOwnProperty.call(photos, e.title) ? photos[e.title as keyof typeof photos] : null
  const other = Object.prototype.hasOwnProperty.call(extra,e.title) ? extra[e.title as keyof typeof extra] : null
  const photo = original || (other?.source.startsWith('https://www.samsung.com/sec/') ? {...other,alt:e.title} : null)
  const directory = original ? '/product-photos/' : '/compare-photos/'
  const primary = spec.filter(([key]) => /용량|색상|컬러|크기|에너지|등급|W.*H.*D|화면 크기|사이즈|규격|치수/i.test(key)).slice(0, 4)
  const summary = primary.length ? primary : spec.slice(0, 3)
  const more = spec.filter(row => !summary.includes(row))
  return (
    <article className={s.page}>
      <div className={s.crumb}><Link href={search}>‹ 모델 검색</Link><span>제품 통합 상세</span></div>
      <header>
        <div>{cat}{accessory && ' · 액세서리'}{e.catOk ? '  /  카탈로그 동일모델' : ''}</div>
        <h1>{e.title}</h1>
        {listing}
        <p>{clean(e.sub.split(' · ').slice(1).join(' · '))}</p>
        <div className={s.actions}>
          {data.ownHref && <Link prefetch={false} href={data.ownHref}>당사제품 비교</Link>}
          {data.rivalHref && <Link prefetch={false} href={data.rivalHref}>타사비교</Link>}
          {data.rivalHref && <Link prefetch={false} href={data.rivalHref+'&quote=1'}>비교 견적 입력</Link>}
          {!!install.length && <a href="#part1">설치 조건 확인</a>}
          {!accessory&&<SubscriptionLink model={e.title}/>}
          <Link prefetch={false} href={'/product/guide?model='+encodeURIComponent(e.title)}>설치 사전 점검·안내서</Link>
          {e.i>=0&&<Link href={e.href}>모델파인더에서 열기 →</Link>}
        </div>
      </header>
      <ConsultTray model={e.title} />
      <nav aria-label="상세 항목">
        {['주요 사양','설치환경','설치비','AS 보증','구독 케어'].map((label, i) =>
          <a key={label} href={'#part' + i}>{label}</a>)}
      </nav>
      <section id="part0">
        {e.i<0?<><h2>삼성닷컴 {d?.note} · {listings.date}</h2>
          <p>{d?.note==='기능'?'수치 사양 미공개 · 확인된 기능만 표시합니다.':d?.note==='구성품'?'항목 옆 모델코드는 패키지 구성품입니다. 설치 공간은 구성품별로 확인하세요.':'제품 상세 사양 기준'}</p></>:<Heading label="주요 사양" icon="finder" source="lineup" />}
        <div className={photo ? s.visualSpecs : undefined}>
          {photo && <figure className={s.photo}>
            <a href={directory + photo.file} target="_blank" rel="noopener noreferrer" aria-label={e.title + ' 제품 사진 확대'}>
              <img src={directory + photo.file} width={220} height={220} alt={photo.alt} />
            </a>
            <figcaption><a href={photo.source} target="_blank" rel="noopener noreferrer">삼성전자 제품 정보 ↗</a></figcaption>
          </figure>}
          <div className={s.keyFacts}>
            <Rows rows={summary} />
            {!photo && <p>이 모델의 사진은 확인 중입니다.</p>}
          </div>
        </div>
        {!!d?.on?.length && <p><strong>지원 기능</strong>　{d.on.join(' · ')}</p>}
        {!!d?.off?.length && <p><strong>미지원</strong>　{d.off.join(' · ')}</p>}
        {d?.note && <p>{d.note}</p>}
        {!!more.length && <details><summary>나머지 사양 {more.length}개 보기</summary><SpecFinder key={e.title} rows={more.map(row=>row.map(clean))} /></details>}
      </section>
      <p className={s.notice}>{accessory ? '액세서리는 본체와 적용 조건이 다릅니다. 원문에서 별도 확인하세요.' :
        '아래는 품목별 참고 자료입니다. 설치 방식, 구매 시점, 가입 상품에 따라 달라질 수 있습니다.'}</p>
      <div className={s.grid}>
        <section id="part1">
          <Heading icon="install" label="설치환경" source="install-guide" />
          {data.manuals.map((url,i)=><p key={url}><a href={url} target="_blank" rel="noopener noreferrer" className="underline">삼성 공식 설치 가이드 {i+1} · PDF ↗</a></p>)}
          {!install.length && !data.manuals.length && <p>이 제품에 연결된 설치 기준이 없습니다.</p>}
          {install.length > 1 && <p>설치 형태를 선택해 공간 기준을 확인하세요.</p>}
          {install.map(x => (
            <details key={x.href} open={install.length === 1}>
              <summary>{x.title}</summary>
              <Rows rows={x.space.slice(0, 3)} />
              {!!x.checks.length && <InstallCheck key={e.title+x.href} checks={x.checks} />}
              <Link href={x.href}>전체 설치 조건 확인 →</Link>
            </details>
          ))}
          {!install.length && <Link href="/install">설치환경 가이드 →</Link>}
        </section>
        <section id="part2">
          <Heading icon="ruler" label="설치비" source="cost-logitech" />
          {fee ? <>
            <h3>{fee.title}</h3>
            <p>추가 작업별 참고 단가입니다. 현장 견적과 다를 수 있습니다.</p>
            {notices?.map(n => <p key={n} className={s.due}>{n}</p>)}
            <details>
              <summary>작업 조건과 단가 예시 보기</summary>
              {fee.grid.slice(fee.headRows, fee.headRows + 4).map((row, i) => (
                <div key={i} className={s.fee}>{row.map((v, j) => v && v !== row[j - 1] ?
                  <p key={j}><strong>{fee.grid[fee.headRows - 1][j]} </strong>{v}</p> : null)}</div>
              ))}
              {fee.foot && <p>{fee.foot}</p>}
            </details>
          </> : <p>연결된 작업 단가가 없습니다. 추가 비용은 설치 조건에 따라 확인하세요.</p>}
          <Link href={data.feeHref}>전체 설치비용 확인 →</Link>
        </section>
        <section id="part3">
          <Heading icon="warranty" label="AS 보증" source="as-warranty" />
          <details>
            <summary>삼성케어플러스 · 서비스 상담</summary>
            <p>어떤 도움이 필요하신가요? 모델명과 구매일, 가입한 서비스명을 먼저 확인하세요.</p>
            <div className={s.guide}>
              <Link href={warranty?.href || '/as'}>고장·수리 → 보증기간과 제외 조건</Link>
              <Link href="/as?fs=careplus">가전·TV 케어플러스 → 유료 서비스와 이전설치</Link>
              <a href="#part4">구독 관리 → 품목별 케어 범위</a>
            </div>
            <p>가전·TV 기준은 모바일에 적용하지 마세요. 가입 가능 여부와 본인 부담금은 해당 모델의 계약 조건을 확인한 뒤 안내하세요.</p>
          </details>
          {warranty ? <>
            <h3>{warranty.sub}</h3>
            <p>{warranty.title} 기준</p>
            {terms?.note && <p className={s.due}>{terms.note}</p>}
            {!!terms?.core.length && <details><summary>핵심 부품별 보증 조건</summary><Rows rows={terms.core} /></details>}
          </> : <p>이 제품에 연결된 보증 기준이 없습니다.</p>}
          <Link href={warranty?.href || '/as'}>보증 조건과 예외 확인 →</Link>
        </section>
        <section id="part4">
          <Heading icon="care" label="구독 케어" source={data.mobileCare ? 'subs-mx' : 'care'} />
          {care.length ? <p>품목별 케어 예시입니다. 해당 모델의 가입 가능 여부는 별도 확인하세요.</p>
            : <p>이 제품에 연결된 구독 정보가 없습니다. 가입 가능 여부는 별도 확인하세요.</p>}
          {care.map(x => <div key={x.href}>
            <h3>{x.plan?.title || x.title}</h3>
            {!x.plan && <p>{clean(x.sub)}</p>}
            {x.plan && <><p>{x.plan.kinds.join(' · ')}</p><p>{x.plan.plans.join(' · ')}</p></>}
            <Link href={x.href}>{x.title} 케어 조건 →</Link>
          </div>)}
          {!care.length && <Link href="/care">구독 안내 →</Link>}
          {!accessory && <SubscriptionLink model={e.title} />}
        </section>
      </div>
      <ConsultMenu model={e.title} own={data.ownHref || undefined} rival={data.rivalHref || undefined} />
    </article>
  )
}
