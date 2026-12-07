import { create } from 'zustand'
import { getCapabilities } from '@/lib/api'

interface CapabilityState {
  /** true = multi-plant module enabled; false = single-facility mode. */
  multiLevelOrg: boolean
  loaded: boolean
  load: () => Promise<void>
}

let loadPromise: Promise<void> | null = null

const CAPABILITY_TIMEOUT_MS = 5000

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Capability request timed out')), ms)
    promise.then(
      (value) => { clearTimeout(timer); resolve(value) },
      (error) => { clearTimeout(timer); reject(error) },
    )
  })
}

export const useCapabilityStore = create<CapabilityState>((set, get) => ({
  // Fail open to the existing behaviour if the endpoint is unavailable.
  multiLevelOrg: true,
  loaded: false,
  load: () => {
    if (get().loaded) return Promise.resolve()
    if (loadPromise) return loadPromise

    loadPromise = withTimeout(getCapabilities(), CAPABILITY_TIMEOUT_MS)
      .then((caps) => {
        set({ multiLevelOrg: caps.multiLevelOrg !== false, loaded: true })
      })
      .catch(() => {
        set({ multiLevelOrg: true, loaded: true })
      })
      .finally(() => {
        loadPromise = null
      })

    return loadPromise
  },
}))
