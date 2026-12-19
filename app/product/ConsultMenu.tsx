'use client'

import { useRef } from 'react'
import Link from 'next/link'
import s from './product.module.css'

export default function ConsultMenu({ model, own, rival }: { model: string; own?: string; rival?: string }) {
  const sheet = useRef<HTMLDialogElement>(null)
  const jump = (id: string) => {
    sheet.current?.close()
    const section = document.getElementById(id)
    if (!section) return
    section.tabIndex = -1
    section.focus({ preventScroll: true })
    section.scrollIntoView({ block: 'start' })
  }
  return (
    <div className={s.consult}>
      <button type="button" aria-haspopup="dialog" onClick={() => sheet.current?.showModal()}>상담 메뉴</button>
      <dialog ref={sheet} aria-label="상담 메뉴" onClick={e => {
        if (e.target === sheet.current) sheet.current?.close()
      }}>
        <div>
          <strong>{model}</strong>
          <div className={s.shortcuts}>
            {['사양과 사진', '설치환경', '설치비', 'AS 보증', '구독 케어'].map((label, i) =>
              <button type="button" key={label} onClick={() => jump('part' + i)}>{label}</button>)}
            <Link prefetch={false} href={'/search?q=' + encodeURIComponent(model)}>모델 검색</Link>
            {own && <Link prefetch={false} href={own}>당사제품 비교</Link>}
            {rival && <Link prefetch={false} href={rival}>타사비교</Link>}
          </div>
          <button type="button" onClick={() => sheet.current?.close()}>닫기</button>
        </div>
      </dialog>
    </div>
  )
}
