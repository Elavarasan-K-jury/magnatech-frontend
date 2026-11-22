import { create } from 'zustand'
import { getCapabilities } from '@/lib/api'

interface CapabilityState {
  /** true = multi-plant module enabled; false = single-facility mode. */
  multiLevelOrg: boolean
  loaded: boolean
  load: () => Promise<void>
}

let loadPromise: Promise<void> | null = null

export const useCapabilityStore = create<CapabilityState>((set, get) => ({
  // Fail open to the existing behaviour if the endpoint is unavailable.
  multiLevelOrg: true,
  loaded: false,
  load: () => {
    if (get().loaded) return Promise.resolve()
    if (loadPromise) return loadPromise

    loadPromise = getCapabilities()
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
