'use client'

import { useEffect } from 'react'

export function NumberInputWheelGuard() {
  useEffect(() => {
    const handleWheel = (event: WheelEvent) => {
      const target = event.target
      if (!(target instanceof HTMLInputElement)) return
      if (target.type !== 'number') return
      if (document.activeElement === target) target.blur()
    }

    document.addEventListener('wheel', handleWheel, { capture: true, passive: true })
    return () => document.removeEventListener('wheel', handleWheel, { capture: true })
  }, [])

  return null
}
