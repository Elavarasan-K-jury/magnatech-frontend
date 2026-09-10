import { create } from 'zustand'
import type { SupplierScope, CustomerSegment, NameConfiguration, MachineType } from '@/types'
import * as api from '@/lib/api'

interface SettingsStore {
  supplierScopes: SupplierScope[]
  customerSegments: CustomerSegment[]
  nameConfigurations: NameConfiguration[]
  machineTypes: MachineType[]
  loading: boolean

  fetchSupplierScopes: (params?: Record<string, string>) => Promise<void>
  addSupplierScope: (data: Partial<SupplierScope>) => Promise<SupplierScope>
  updateSupplierScope: (id: string, data: Partial<SupplierScope>) => Promise<void>
  deleteSupplierScope: (id: string) => Promise<void>

  fetchCustomerSegments: (params?: Record<string, string>) => Promise<void>
  addCustomerSegment: (data: Partial<CustomerSegment>) => Promise<CustomerSegment>
  updateCustomerSegment: (id: string, data: Partial<CustomerSegment>) => Promise<void>
  deleteCustomerSegment: (id: string) => Promise<void>

  fetchMachineTypes: (params?: Record<string, string>) => Promise<void>
  addMachineType: (data: Partial<MachineType>) => Promise<MachineType>
  updateMachineType: (id: string, data: Partial<MachineType>) => Promise<void>
  deleteMachineType: (id: string) => Promise<void>

  fetchNameConfigurations: () => Promise<void>
  updateNameConfigurations: (configurations: { key: string; displayName: string }[]) => Promise<void>
  resetNameConfigurations: () => Promise<void>
}

export const useSettingsStore = create<SettingsStore>((set) => ({
  supplierScopes: [],
  customerSegments: [],
  nameConfigurations: [],
  machineTypes: [],
  loading: false,

  fetchSupplierScopes: async (params) => {
    const res = await api.getSupplierScopes(params)
    set({ supplierScopes: res.data as SupplierScope[] })
  },
  addSupplierScope: async (data) => {
    const record = await api.createSupplierScope(data)
    set((s) => ({ supplierScopes: [...s.supplierScopes, record] }))
    return record
  },
  updateSupplierScope: async (id, data) => {
    const record = await api.updateSupplierScope(id, data)
    set((s) => ({ supplierScopes: s.supplierScopes.map((x) => (x.id === id ? record : x)) }))
  },
  deleteSupplierScope: async (id) => {
    await api.deleteSupplierScope(id)
    set((s) => ({ supplierScopes: s.supplierScopes.filter((x) => x.id !== id) }))
  },

  fetchCustomerSegments: async (params) => {
    const res = await api.getCustomerSegments(params)
    set({ customerSegments: res.data as CustomerSegment[] })
  },
  addCustomerSegment: async (data) => {
    const record = await api.createCustomerSegment(data)
    set((s) => ({ customerSegments: [...s.customerSegments, record] }))
    return record
  },
  updateCustomerSegment: async (id, data) => {
    const record = await api.updateCustomerSegment(id, data)
    set((s) => ({ customerSegments: s.customerSegments.map((x) => (x.id === id ? record : x)) }))
  },
  deleteCustomerSegment: async (id) => {
    await api.deleteCustomerSegment(id)
    set((s) => ({ customerSegments: s.customerSegments.filter((x) => x.id !== id) }))
  },

  fetchMachineTypes: async (params) => {
    const res = await api.getMachineTypes(params)
    set({ machineTypes: res.data as MachineType[] })
  },
  addMachineType: async (data) => {
    const record = await api.createMachineType(data)
    set((s) => ({ machineTypes: [...s.machineTypes, record] }))
    return record
  },
  updateMachineType: async (id, data) => {
    const record = await api.updateMachineType(id, data)
    set((s) => ({ machineTypes: s.machineTypes.map((x) => (x.id === id ? record : x)) }))
  },
  deleteMachineType: async (id) => {
    await api.deleteMachineType(id)
    set((s) => ({ machineTypes: s.machineTypes.filter((x) => x.id !== id) }))
  },

  fetchNameConfigurations: async () => {
    const res = await api.getNameConfigurations()
    set({ nameConfigurations: res.data as NameConfiguration[] })
  },
  updateNameConfigurations: async (configurations) => {
    const records = await api.updateNameConfigurations(configurations)
    set({ nameConfigurations: records })
  },
  resetNameConfigurations: async () => {
    const records = await api.resetNameConfigurations()
    set({ nameConfigurations: records })
  },
}))