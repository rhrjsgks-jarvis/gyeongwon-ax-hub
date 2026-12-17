'use client'

import { useEffect } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { catalog, rememberTool, tools } from '@/lib/personalTools'

export default function RecentTracker() {
  const path = usePathname()
  const fs = useSearchParams().get('fs')
  useEffect(() => {
    const part = '/as?fs=' + fs
    rememberTool(path === '/as' && tools[part] ? part : path)
  }, [path, fs])

  useEffect(() => {
    // The catalog opens outside Next, including from the desktop sidebar.
    function track(event: MouseEvent) {
      if (event.target instanceof Element && event.target.closest('a')?.href === catalog) rememberTool(catalog)
    }
    document.addEventListener('click', track, true)
    return () => document.removeEventListener('click', track, true)
  }, [])
  return null
}
