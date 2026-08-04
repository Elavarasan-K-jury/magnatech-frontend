import { create } from 'zustand'
import type { SupplierDetail, MaterialPurchaseOrder, MaterialPurchaseOrderLine, MaterialInwardRecord, StockRegister, MaterialIssue, RejectionReturn, Vendor } from '@/types'
import * as api from '@/lib/api'

interface MaterialStore {
  suppliers: SupplierDetail[]
  purchaseOrders: MaterialPurchaseOrder[]
  purchaseOrderLines: MaterialPurchaseOrderLine[]
  materialInwards: MaterialInwardRecord[]
  stockRegister: StockRegister[]
  materialIssues: MaterialIssue[]
  rejectionReturns: RejectionReturn[]
  loading: boolean

  fetchSuppliers: (params?: Record<string, string>) => Promise<void>
  fetchPurchaseOrders: (params?: Record<string, string>) => Promise<void>
  fetchMaterialInwards: (params?: Record<string, string>) => Promise<void>
  fetchStockRegister: (params?: Record<string, string>) => Promise<void>
  fetchMaterialIssues: (params?: Record<string, string>) => Promise<void>
  fetchRejectionReturns: (params?: Record<string, string>) => Promise<void>

  addSupplier: (data: Omit<SupplierDetail, 'id' | 'createdAt' | 'updatedAt'>) => Promise<SupplierDetail>
  updateSupplier: (id: string, data: Partial<SupplierDetail>) => Promise<void>
  deleteSupplier: (id: string) => Promise<void>

  addPurchaseOrder: (data: { header: Omit<MaterialPurchaseOrder, 'id' | 'createdAt' | 'updatedAt'>; lines: Omit<MaterialPurchaseOrderLine, 'id' | 'purchaseOrderId'>[] }) => Promise<MaterialPurchaseOrder>
  updatePurchaseOrder: (id: string, data: { header: Partial<MaterialPurchaseOrder>; lines: Omit<MaterialPurchaseOrderLine, 'id' | 'purchaseOrderId'>[] }) => Promise<void>
  deletePurchaseOrder: (id: string) => Promise<void>

  addMaterialInward: (data: Omit<MaterialInwardRecord, 'id' | 'createdAt' | 'updatedAt'>) => Promise<MaterialInwardRecord>
  updateMaterialInward: (id: string, data: Partial<MaterialInwardRecord>) => Promise<void>
  deleteMaterialInward: (id: string) => Promise<void>

  addStockRegister: (data: Omit<StockRegister, 'id' | 'createdAt' | 'updatedAt'>) => Promise<StockRegister>
  updateStockRegister: (id: string, data: Partial<StockRegister>) => Promise<void>
  deleteStockRegister: (id: string) => Promise<void>

  addMaterialIssue: (data: Omit<MaterialIssue, 'id' | 'createdAt' | 'updatedAt'>) => Promise<MaterialIssue>
  updateMaterialIssue: (id: string, data: Partial<MaterialIssue>) => Promise<void>
  deleteMaterialIssue: (id: string) => Promise<void>

  addRejectionReturn: (data: Omit<RejectionReturn, 'id' | 'createdAt' | 'updatedAt'>) => Promise<RejectionReturn>
  updateRejectionReturn: (id: string, data: Partial<RejectionReturn>) => Promise<void>
  deleteRejectionReturn: (id: string) => Promise<void>
}

export const useMaterialStore = create<MaterialStore>((set) => ({
  suppliers: [],
  purchaseOrders: [],
  purchaseOrderLines: [],
  materialInwards: [],
  stockRegister: [],
  materialIssues: [],
  rejectionReturns: [],
  loading: false,

  fetchSuppliers: async (params) => {
    const res = await api.getVendors(params)
    const mapped = (res.data as unknown as Vendor[]).map((v) => ({
      id: v.id, supplierName: v.name, supplierId: v.code,
      contactPerson1: v.contactPerson || '', contactPerson2: null,
      phone1: v.phone || '', phone2: null,
      addressLine1: v.address || '', addressLine2: null, addressLine3: null, addressLine4: null,
      gstinNo: v.taxId || null, panNo: null,
      gstDocUrl: v.gstDocUrl || null, panDocUrl: v.panDocUrl || null,
      isSupplierActive: v.status !== 'inactive', supplierScope: '',
      createdAt: v.createdAt, updatedAt: v.updatedAt,
    })) as SupplierDetail[]
    set({ suppliers: mapped })
  },
  fetchPurchaseOrders: async (params) => {
    const res = await api.getPurchaseOrders(params)
    set({ purchaseOrders: res.data as unknown as MaterialPurchaseOrder[], purchaseOrderLines: [] })
  },
  fetchMaterialInwards: async (params) => {
    const res = await api.getMaterialInward(params)
    set({ materialInwards: res.data as unknown as MaterialInwardRecord[] })
  },
  fetchStockRegister: async (params) => {
    const res = await api.getStockRegister(params)
    set({ stockRegister: res.data as StockRegister[] })
  },
  fetchMaterialIssues: async (params) => {
    const res = await api.getMaterialIssues(params)
    set({ materialIssues: res.data as MaterialIssue[] })
  },
  fetchRejectionReturns: async (params) => {
    const res = await api.getRejectionReturns(params)
    set({ rejectionReturns: res.data as RejectionReturn[] })
  },

  addSupplier: async (data) => {
    const payload = {
      name: data.supplierName, code: data.supplierId,
      contactPerson: data.contactPerson1 || undefined,
      phone: data.phone1 || undefined,
      address: data.addressLine1 || undefined,
      taxId: data.gstinNo || undefined,
      gstDocUrl: data.gstDocUrl || undefined,
      panDocUrl: data.panDocUrl || undefined,
      isActive: data.isSupplierActive,
    }
    const record = await api.createVendor(payload as any)
    const mapped = {
      id: record.id, supplierName: record.name, supplierId: record.code,
      contactPerson1: record.contactPerson || '', contactPerson2: null,
      phone1: record.phone || '', phone2: null,
      addressLine1: record.address || '', addressLine2: null, addressLine3: null, addressLine4: null,
      gstinNo: record.taxId || null, panNo: null,
      gstDocUrl: record.gstDocUrl || null, panDocUrl: record.panDocUrl || null,
      isSupplierActive: record.status !== 'inactive', supplierScope: '',
      createdAt: record.createdAt, updatedAt: record.updatedAt,
    } as SupplierDetail
    set((s) => ({ suppliers: [...s.suppliers, mapped] }))
    return mapped
  },
  updateSupplier: async (id, data) => {
    const payload = {
      name: data.supplierName, code: data.supplierId,
      contactPerson: data.contactPerson1 || undefined,
      phone: data.phone1 || undefined,
      address: data.addressLine1 || undefined,
      taxId: data.gstinNo || undefined,
      gstDocUrl: data.gstDocUrl || undefined,
      panDocUrl: data.panDocUrl || undefined,
      isActive: data.isSupplierActive,
    }
    const record = await api.updateVendor(id, payload as any)
    const mapped = {
      id: record.id, supplierName: record.name, supplierId: record.code,
      contactPerson1: record.contactPerson || '', contactPerson2: null,
      phone1: record.phone || '', phone2: null,
      addressLine1: record.address || '', addressLine2: null, addressLine3: null, addressLine4: null,
      gstinNo: record.taxId || null, panNo: null,
      gstDocUrl: record.gstDocUrl || null, panDocUrl: record.panDocUrl || null,
      isSupplierActive: record.status !== 'inactive', supplierScope: '',
      createdAt: record.createdAt, updatedAt: record.updatedAt,
    } as SupplierDetail
    set((s) => ({ suppliers: s.suppliers.map((c) => (c.id === id ? mapped : c)) }))
  },
  deleteSupplier: async (id) => {
    await api.deleteVendor(id)
    set((s) => ({ suppliers: s.suppliers.filter((c) => c.id !== id) }))
  },

  addPurchaseOrder: async (data) => {
    const po = await api.createPurchaseOrder(data as any)
    set((s) => ({ purchaseOrders: [...s.purchaseOrders, po as unknown as MaterialPurchaseOrder] }))
    return po as unknown as MaterialPurchaseOrder
  },
  updatePurchaseOrder: async (id, data) => {
    const po = await api.updatePurchaseOrder(id, data as any)
    set((s) => ({ purchaseOrders: s.purchaseOrders.map((p) => (p.id === id ? po as unknown as MaterialPurchaseOrder : p)) }))
  },
  deletePurchaseOrder: async (id) => {
    await api.deletePurchaseOrder(id)
    set((s) => ({ purchaseOrders: s.purchaseOrders.filter((p) => p.id !== id) }))
  },

  addMaterialInward: async (data) => {
    const record = await api.createMaterialInward(data as any)
    set((s) => ({ materialInwards: [...s.materialInwards, record as unknown as MaterialInwardRecord] }))
    return record as unknown as MaterialInwardRecord
  },
  updateMaterialInward: async (id, data) => {
    const record = await api.updateMaterialInward(id, data as any)
    set((s) => ({ materialInwards: s.materialInwards.map((m) => (m.id === id ? record as unknown as MaterialInwardRecord : m)) }))
  },
  deleteMaterialInward: async (id) => {
    await api.deleteMaterialInward(id)
    set((s) => ({ materialInwards: s.materialInwards.filter((m) => m.id !== id) }))
  },

  addStockRegister: async (data) => {
    const record = await api.createStockRegister(data as Partial<StockRegister>)
    set((s) => ({ stockRegister: [...s.stockRegister, record] }))
    return record
  },
  updateStockRegister: async (id, data) => {
    const record = await api.updateStockRegister(id, data)
    set((s) => ({ stockRegister: s.stockRegister.map((r) => (r.id === id ? record : r)) }))
  },
  deleteStockRegister: async (id) => {
    await api.deleteStockRegister(id)
    set((s) => ({ stockRegister: s.stockRegister.filter((r) => r.id !== id) }))
  },

  addMaterialIssue: async (data) => {
    const record = await api.createMaterialIssue(data as Partial<MaterialIssue>)
    set((s) => ({ materialIssues: [...s.materialIssues, record] }))
    return record
  },
  updateMaterialIssue: async (id, data) => {
    const record = await api.updateMaterialIssue(id, data)
    set((s) => ({ materialIssues: s.materialIssues.map((i) => (i.id === id ? record : i)) }))
  },
  deleteMaterialIssue: async (id) => {
    await api.deleteMaterialIssue(id)
    set((s) => ({ materialIssues: s.materialIssues.filter((i) => i.id !== id) }))
  },

  addRejectionReturn: async (data) => {
    const record = await api.createRejectionReturn(data as Partial<RejectionReturn>)
    set((s) => ({ rejectionReturns: [...s.rejectionReturns, record] }))
    return record
  },
  updateRejectionReturn: async (id, data) => {
    const record = await api.updateRejectionReturn(id, data)
    set((s) => ({ rejectionReturns: s.rejectionReturns.map((r) => (r.id === id ? record : r)) }))
  },
  deleteRejectionReturn: async (id) => {
    await api.deleteRejectionReturn(id)
    set((s) => ({ rejectionReturns: s.rejectionReturns.filter((r) => r.id !== id) }))
  },
}))
