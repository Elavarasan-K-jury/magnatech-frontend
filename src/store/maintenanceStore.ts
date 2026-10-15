import { create } from 'zustand'
import type { MachineDetail, PlannedMaintenance, MaintenanceDetail, SparesManagement } from '@/types'
import * as api from '@/lib/api'

interface MaintenanceStore {
  machines: MachineDetail[]
  plannedMaintenances: PlannedMaintenance[]
  maintenanceDetails: MaintenanceDetail[]
  spares: SparesManagement[]
  loading: boolean

  fetchMachines: (params?: Record<string, string>) => Promise<void>
  fetchPlannedMaintenances: (params?: Record<string, string>) => Promise<void>
  fetchMaintenanceDetails: (params?: Record<string, string>) => Promise<void>
  fetchSpares: (params?: Record<string, string>) => Promise<void>

  addMachine: (data: Omit<MachineDetail, 'id' | 'createdAt' | 'updatedAt'>) => Promise<MachineDetail>
  updateMachine: (id: string, data: Partial<MachineDetail>) => Promise<void>
  deleteMachine: (id: string) => Promise<void>

  addPlannedMaintenance: (data: Omit<PlannedMaintenance, 'id' | 'createdAt' | 'updatedAt'>) => Promise<PlannedMaintenance>
  updatePlannedMaintenance: (id: string, data: Partial<PlannedMaintenance>) => Promise<void>
  deletePlannedMaintenance: (id: string) => Promise<void>

  addMaintenanceDetail: (data: Omit<MaintenanceDetail, 'id' | 'createdAt' | 'updatedAt'>) => Promise<MaintenanceDetail>
  updateMaintenanceDetail: (id: string, data: Partial<MaintenanceDetail>) => Promise<void>
  deleteMaintenanceDetail: (id: string) => Promise<void>

  addSpare: (data: Omit<SparesManagement, 'id' | 'createdAt' | 'updatedAt'>) => Promise<SparesManagement>
  updateSpare: (id: string, data: Partial<SparesManagement>) => Promise<void>
  deleteSpare: (id: string) => Promise<void>
}

export const useMaintenanceStore = create<MaintenanceStore>((set) => ({
  machines: [],
  plannedMaintenances: [],
  maintenanceDetails: [],
  spares: [],
  loading: false,

  fetchMachines: async (params) => {
    set({ machines: (await api.withPickerFallback(api.getMachines(params), api.getMachineOptions as unknown as () => Promise<MachineDetail[]>)) as MachineDetail[] })
  },
  fetchPlannedMaintenances: async (params) => {
    set({ plannedMaintenances: (await api.withPickerFallback(api.getPlannedMaintenances(params), api.getPlannedMaintenanceOptions as unknown as () => Promise<PlannedMaintenance[]>)) as PlannedMaintenance[] })
  },
  fetchMaintenanceDetails: async (params) => {
    const res = await api.getMaintenanceDetails(params)
    set({ maintenanceDetails: res.data as MaintenanceDetail[] })
  },
  fetchSpares: async (params) => {
    set({ spares: (await api.withPickerFallback(api.getSpares(params), api.getSpareOptions)) as SparesManagement[] })
  },

  addMachine: async (data) => {
    const record = await api.createMachine(data as Partial<MachineDetail>)
    set((s) => ({ machines: [record, ...s.machines] }))
    return record
  },
  updateMachine: async (id, data) => {
    const record = await api.updateMachine(id, data)
    set((s) => ({ machines: s.machines.map((m) => (m.id === id ? record : m)) }))
  },
  deleteMachine: async (id) => {
    await api.deleteMachine(id)
    set((s) => ({ machines: s.machines.filter((m) => m.id !== id) }))
  },

  addPlannedMaintenance: async (data) => {
    const record = await api.createPlannedMaintenance(data as Partial<PlannedMaintenance>)
    set((s) => ({ plannedMaintenances: [record, ...s.plannedMaintenances] }))
    return record
  },
  updatePlannedMaintenance: async (id, data) => {
    const record = await api.updatePlannedMaintenance(id, data)
    set((s) => ({ plannedMaintenances: s.plannedMaintenances.map((p) => (p.id === id ? record : p)) }))
  },
  deletePlannedMaintenance: async (id) => {
    await api.deletePlannedMaintenance(id)
    set((s) => ({ plannedMaintenances: s.plannedMaintenances.filter((p) => p.id !== id) }))
  },

  addMaintenanceDetail: async (data) => {
    const record = await api.createMaintenanceDetail(data as Partial<MaintenanceDetail>)
    set((s) => ({ maintenanceDetails: [record, ...s.maintenanceDetails] }))
    return record
  },
  updateMaintenanceDetail: async (id, data) => {
    const record = await api.updateMaintenanceDetail(id, data)
    set((s) => ({ maintenanceDetails: s.maintenanceDetails.map((m) => (m.id === id ? record : m)) }))
  },
  deleteMaintenanceDetail: async (id) => {
    await api.deleteMaintenanceDetail(id)
    set((s) => ({ maintenanceDetails: s.maintenanceDetails.filter((m) => m.id !== id) }))
  },

  addSpare: async (data) => {
    const record = await api.createSpare(data as Partial<SparesManagement>)
    set((s) => ({ spares: [record, ...s.spares] }))
    return record
  },
  updateSpare: async (id, data) => {
    const record = await api.updateSpare(id, data)
    set((s) => ({ spares: s.spares.map((sp) => (sp.id === id ? record : sp)) }))
  },
  deleteSpare: async (id) => {
    await api.deleteSpare(id)
    set((s) => ({ spares: s.spares.filter((sp) => sp.id !== id) }))
  },
}))
