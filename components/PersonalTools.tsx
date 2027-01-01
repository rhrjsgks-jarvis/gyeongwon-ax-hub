'use client'

import { useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import Icon from './Icon'
import { catalog, changed, frequentTools, defaults, readTools, saveTools, tools } from '@/lib/personalTools'
import { openCalcWindow } from '@/lib/calcApps'
import { logEvent } from '@/lib/logEvent'
import styles from '@/app/home.module.css'

function ToolLink({ id, children }: { id: string; children: ReactNode }) {
  return id === catalog
    ? <a href={id} target="_blank" rel="noopener noreferrer" onClick={() => logEvent('catalog', 'page_view')}>{children}</a>
    : <Link prefetch={false} href={id} onClick={e => { if (openCalcWindow(id)) e.preventDefault() }}>{children}</Link>
}

export default function PersonalTools() {
  const [favorites, setFavorites] = useState(defaults)
  const [popular, setPopular] = useState<string[]>([])
  const [recent, setRecent] = useState<string[]>([])
  const [draft, setDraft] = useState<string[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    function refresh() {
      setPopular(frequentTools())
      setFavorites(readTools('favorites'))
      setRecent(readTools('recent'))
    }
    refresh()
    const events = [changed, 'storage', 'pageshow', 'focus', 'ax-store-changed']
    events.forEach(name => window.addEventListener(name, refresh))
    return () => events.forEach(name => window.removeEventListener(name, refresh))
  }, [])

  return (
    <section className={styles.personal} aria-label="내 도구">
      <div className={styles.line}>
        <h2>상담 바로가기</h2>
        <button aria-expanded={!!draft} onClick={() => { setError(''); setDraft(draft ? null : favorites) }}>
          <Icon name="star" size={16} />{draft ? '취소' : '즐겨찾기 편집'}
        </button>
      </div>
      {draft ? (
        <div className={styles.editor}>
          <strong aria-live="polite">선택한 순서로 표시됩니다 · {draft.length}/4</strong>
          <p>이 브라우저에 매장별로 저장됩니다. 자리가 없으면 선택한 도구를 먼저 해제하세요.</p>
          <div className={styles.choices}>
            {Object.entries(tools).map(([id, [icon, label]]) => {
              const index = draft.indexOf(id)
              return (
                <button key={id} aria-pressed={index >= 0} disabled={index < 0 && draft.length >= 4}
                  onClick={() => setDraft(index >= 0 ? draft.filter(v => v !== id) : [...draft, id])}>
                  {index >= 0 ? <b>{index + 1}</b> : <Icon name={icon} size={18} />}{label}
                </button>
              )
            })}
          </div>
          <div className={styles.line}>
            <button onClick={() => setDraft(defaults)}>기본값 복원</button>
            <button disabled={!draft.length} className={styles.save} onClick={() => {
              if (!saveTools('favorites', draft)) return setError('저장할 수 없습니다. 브라우저의 사이트 데이터 허용 설정을 확인해 주세요.')
              setError('')
              setDraft(null)
            }}>저장</button>
          </div>
        </div>
      ) : (
        <div className={styles.quick}>
          {favorites.map(id => (
            <ToolLink key={id} id={id}>
              <span><Icon name={tools[id][0]} size={26} /></span>{tools[id][1]}
            </ToolLink>
          ))}
        </div>
      )}
      {!draft && popular.length > 0 && <div className={styles.recent}>
        <h3>자주 쓰는 도구 · 사용 횟수순</h3>
        <div className={styles.chips}>{popular.map(id => <ToolLink key={id} id={id}><Icon name={tools[id][0]} size={18}/>{tools[id][1]}</ToolLink>)}</div>
      </div>}
      {recent.length > 0 && !draft && (
        <div className={styles.recent}>
          <div className={styles.line}>
            <h3>최근 사용 도구</h3>
            <button onClick={() => setError(saveTools('recent', []) ? '' : '목록을 지울 수 없습니다.')}>목록 지우기</button>
          </div>
          <div className={styles.chips}>
            {recent.map(id => <ToolLink id={id} key={id}><Icon name={tools[id][0]} size={18} />{tools[id][1]}</ToolLink>)}
          </div>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  )
}
