import { create } from 'zustand'
import { getFinancialYear } from '@/lib/utils'

interface FYState {
  startYear: number
  setFY: (startYear: number) => void
}

export const useFYStore = create<FYState>((set) => ({
  startYear: getFinancialYear().startYear,
  setFY: (startYear) => set({ startYear }),
}))

export function useFY(): { start: string; end: string; startYear: number; endYear: number; label: string } {
  const startYear = useFYStore((s) => s.startYear)
  const endYear = startYear + 1
  return {
    start: `${startYear}-04-01`,
    end: `${endYear}-03-31`,
    startYear,
    endYear,
    label: `Apr ${startYear} - Mar ${endYear}`,
  }
}
