'use client'

import { useEffect } from 'react'

function disable(el: Element) {
  if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
    el.setAttribute('autocomplete', 'off')
    el.setAttribute('data-lpignore', 'true')
    el.setAttribute('data-form-type', 'other')
  }
  if (el.tagName === 'FORM') {
    el.setAttribute('autocomplete', 'off')
  }
}

export function AutofillGuard() {
  useEffect(() => {
    document.querySelectorAll('input, textarea, form').forEach(disable)
    const observer = new MutationObserver((mutations) => {
      mutations.forEach((m) => {
        m.addedNodes.forEach((n) => {
          if (n.nodeType === 1) {
            const el = n as Element
            disable(el)
            if (el.querySelectorAll) el.querySelectorAll('input, textarea, form').forEach(disable)
          }
        })
      })
    })
    observer.observe(document.body, { childList: true, subtree: true })
    return () => observer.disconnect()
  }, [])

  return null
}
