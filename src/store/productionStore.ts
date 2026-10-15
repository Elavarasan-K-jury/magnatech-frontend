import { create } from 'zustand'
import type { RouteCard, RouteCardLine, MachineSchedule, LogEntry, FixtureDetail, ProductionBatch, Tool } from '@/types'
import * as api from '@/lib/api'

interface ProductionStore {
  routeCards: RouteCard[]
  routeCardLines: RouteCardLine[]
  machineSchedules: MachineSchedule[]
  logEntries: LogEntry[]
  fixtureDetails: FixtureDetail[]
  batches: ProductionBatch[]
  tools: Tool[]
  loading: boolean

  fetchRouteCards: (params?: Record<string, string>) => Promise<void>
  fetchMachineSchedules: (params?: Record<string, string>) => Promise<void>
  fetchLogEntries: (params?: Record<string, string>) => Promise<void>
  fetchFixtureDetails: (params?: Record<string, string>) => Promise<void>
  fetchBatches: (params?: Record<string, string>) => Promise<void>
  fetchTools: (params?: Record<string, string>) => Promise<void>

  addRouteCard: (data: { header: Omit<RouteCard, 'id' | 'createdAt' | 'updatedAt'>; lines: Omit<RouteCardLine, 'id' | 'routeCardId'>[] }) => Promise<RouteCard>
  updateRouteCard: (id: string, data: { header: Partial<RouteCard>; lines: Omit<RouteCardLine, 'id' | 'routeCardId'>[] }) => Promise<void>
  deleteRouteCard: (id: string) => Promise<void>

  addMachineSchedule: (data: Omit<MachineSchedule, 'id' | 'createdAt' | 'updatedAt'>) => Promise<MachineSchedule>
  updateMachineSchedule: (id: string, data: Partial<MachineSchedule>) => Promise<void>
  deleteMachineSchedule: (id: string) => Promise<void>

  addLogEntry: (data: Omit<LogEntry, 'id' | 'createdAt' | 'updatedAt'>) => Promise<LogEntry>
  updateLogEntry: (id: string, data: Partial<LogEntry>) => Promise<void>
  deleteLogEntry: (id: string) => Promise<void>

  addFixtureDetail: (data: Omit<FixtureDetail, 'id' | 'createdAt' | 'updatedAt'>) => Promise<FixtureDetail>
  updateFixtureDetail: (id: string, data: Partial<FixtureDetail>) => Promise<void>
  deleteFixtureDetail: (id: string) => Promise<void>

  addBatch: (data: Omit<ProductionBatch, 'id' | 'createdAt' | 'updatedAt'>) => Promise<ProductionBatch>
  updateBatch: (id: string, data: Partial<ProductionBatch>) => Promise<void>
  deleteBatch: (id: string) => Promise<void>

  addTool: (data: Omit<Tool, 'id' | 'createdAt' | 'updatedAt'>) => Promise<Tool>
  updateTool: (id: string, data: Partial<Tool>) => Promise<void>
  deleteTool: (id: string) => Promise<void>
}

export const useProductionStore = create<ProductionStore>((set) => ({
  routeCards: [],
  routeCardLines: [],
  machineSchedules: [],
  logEntries: [],
  fixtureDetails: [],
  batches: [],
  tools: [],
  loading: false,

  fetchRouteCards: async (params) => {
    const cards = await api.withPickerFallback(api.getRouteCards(params), api.getRouteCardOptions as unknown as () => Promise<RouteCard[]>)
    const lines = cards.flatMap((c) => (c.lines || []).map((l) => l))
    set({ routeCards: cards, routeCardLines: lines })
  },
  fetchMachineSchedules: async (params) => {
    const res = await api.getMachineSchedules(params)
    set({ machineSchedules: res.data as MachineSchedule[] })
  },
  fetchLogEntries: async (params) => {
    const res = await api.getLogEntries(params)
    set({ logEntries: res.data as LogEntry[] })
  },
  fetchFixtureDetails: async (params) => {
    set({ fixtureDetails: await api.withPickerFallback(api.getFixtureDetails(params), api.getFixtureDetailOptions as unknown as () => Promise<FixtureDetail[]>) })
  },
  fetchBatches: async (params) => {
    set({ batches: await api.withPickerFallback(api.getProductionBatches(params), api.getProductionBatchOptions as unknown as () => Promise<ProductionBatch[]>) })
  },
  fetchTools: async (params) => {
    set({ tools: await api.withPickerFallback(api.getTools(params), api.getToolOptions as unknown as () => Promise<Tool[]>) })
  },

  addRouteCard: async (data) => {
    const rc = await api.createRouteCard(data)
    set((s) => ({ routeCards: [rc, ...s.routeCards], routeCardLines: [...s.routeCardLines, ...(rc.lines || [])] }))
    return rc
  },
  updateRouteCard: async (id, data) => {
    const rc = await api.updateRouteCard(id, data)
    set((s) => ({
      routeCards: s.routeCards.map((r) => (r.id === id ? rc : r)),
      routeCardLines: [...s.routeCardLines.filter((l) => l.routeCardId !== id), ...(rc.lines || [])],
    }))
  },
  deleteRouteCard: async (id) => {
    await api.deleteRouteCard(id)
    set((s) => ({ routeCards: s.routeCards.filter((r) => r.id !== id), routeCardLines: s.routeCardLines.filter((l) => l.routeCardId !== id) }))
  },

  addMachineSchedule: async (data) => {
    const record = await api.createMachineSchedule(data as Partial<MachineSchedule>)
    set((s) => ({ machineSchedules: [record, ...s.machineSchedules] }))
    return record
  },
  updateMachineSchedule: async (id, data) => {
    const record = await api.updateMachineSchedule(id, data)
    set((s) => ({ machineSchedules: s.machineSchedules.map((m) => (m.id === id ? record : m)) }))
  },
  deleteMachineSchedule: async (id) => {
    await api.deleteMachineSchedule(id)
    set((s) => ({ machineSchedules: s.machineSchedules.filter((m) => m.id !== id) }))
  },

  addLogEntry: async (data) => {
    const record = await api.createLogEntry(data as Partial<LogEntry>)
    set((s) => ({ logEntries: [record, ...s.logEntries] }))
    return record
  },
  updateLogEntry: async (id, data) => {
    const record = await api.updateLogEntry(id, data)
    set((s) => ({ logEntries: s.logEntries.map((l) => (l.id === id ? record : l)) }))
  },
  deleteLogEntry: async (id) => {
    await api.deleteLogEntry(id)
    set((s) => ({ logEntries: s.logEntries.filter((l) => l.id !== id) }))
  },

  addFixtureDetail: async (data) => {
    const record = await api.createFixtureDetail(data as Partial<FixtureDetail>)
    set((s) => ({ fixtureDetails: [record, ...s.fixtureDetails] }))
    return record
  },
  updateFixtureDetail: async (id, data) => {
    const record = await api.updateFixtureDetail(id, data)
    set((s) => ({ fixtureDetails: s.fixtureDetails.map((f) => (f.id === id ? record : f)) }))
  },
  deleteFixtureDetail: async (id) => {
    await api.deleteFixtureDetail(id)
    set((s) => ({ fixtureDetails: s.fixtureDetails.filter((f) => f.id !== id) }))
  },

  addBatch: async (data) => {
    const record = await api.createProductionBatch(data as Partial<ProductionBatch>)
    set((s) => ({ batches: [record, ...s.batches] }))
    return record
  },
  updateBatch: async (id, data) => {
    const record = await api.updateProductionBatch(id, data)
    set((s) => ({ batches: s.batches.map((b) => (b.id === id ? record : b)) }))
  },
  deleteBatch: async (id) => {
    await api.deleteProductionBatch(id)
    set((s) => ({ batches: s.batches.filter((b) => b.id !== id) }))
  },

  addTool: async (data) => {
    const record = await api.createTool(data as Partial<Tool>)
    set((s) => ({ tools: [record, ...s.tools] }))
    return record
  },
  updateTool: async (id, data) => {
    const record = await api.updateTool(id, data)
    set((s) => ({ tools: s.tools.map((t) => (t.id === id ? record : t)) }))
  },
  deleteTool: async (id) => {
    await api.deleteTool(id)
    set((s) => ({ tools: s.tools.filter((t) => t.id !== id) }))
  },
}))
