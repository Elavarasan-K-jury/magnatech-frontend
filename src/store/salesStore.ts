import { create } from 'zustand'
import type { SalesCustomer, Quotation, CustomerOrder, WorkOrder, SaleInvoice, SaveQuotationPayload, SaveCustomerOrderPayload } from '@/types'
import * as api from '@/lib/api'

interface SalesStore {
  customers: SalesCustomer[]
  quotations: Quotation[]
  customerOrders: CustomerOrder[]
  workOrders: WorkOrder[]
  saleInvoices: SaleInvoice[]
  loading: boolean

  fetchCustomers: (params?: Record<string, string>) => Promise<void>
  fetchQuotations: (params?: Record<string, string>) => Promise<void>
  fetchCustomerOrders: (params?: Record<string, string>) => Promise<void>
  fetchWorkOrders: (params?: Record<string, string>) => Promise<void>
  fetchSaleInvoices: (params?: Record<string, string>) => Promise<void>

  addCustomer: (data: Omit<SalesCustomer, 'id' | 'createdAt' | 'updatedAt'>) => Promise<SalesCustomer>
  updateCustomer: (id: string, data: Partial<SalesCustomer>) => Promise<void>
  deleteCustomer: (id: string) => Promise<void>

  addQuotation: (data: SaveQuotationPayload) => Promise<Quotation>
  updateQuotation: (id: string, data: Partial<SaveQuotationPayload>) => Promise<void>
  deleteQuotation: (id: string) => Promise<void>

  addCustomerOrder: (data: SaveCustomerOrderPayload) => Promise<CustomerOrder>
  updateCustomerOrder: (id: string, data: Partial<SaveCustomerOrderPayload>) => Promise<void>
  deleteCustomerOrder: (id: string) => Promise<void>

  addWorkOrder: (data: Omit<WorkOrder, 'id' | 'createdAt' | 'updatedAt'>) => Promise<WorkOrder>
  updateWorkOrder: (id: string, data: Partial<WorkOrder>) => Promise<void>
  deleteWorkOrder: (id: string) => Promise<void>

  addSaleInvoice: (data: Partial<SaleInvoice> & { lines?: SaleInvoice['lines'] }) => Promise<SaleInvoice>
  updateSaleInvoice: (id: string, data: Partial<SaleInvoice> & { lines?: SaleInvoice['lines'] }) => Promise<void>
  deleteSaleInvoice: (id: string) => Promise<void>
}

export const useSalesStore = create<SalesStore>((set) => ({
  customers: [],
  quotations: [],
  customerOrders: [],
  workOrders: [],
  saleInvoices: [],
  loading: false,

  fetchCustomers: async (params) => {
    set({ customers: (await api.withPickerFallback(api.getSalesCustomers(params), api.getSalesCustomerOptions)) as SalesCustomer[] })
  },
  fetchQuotations: async (params) => {
    set({ quotations: await api.withPickerFallback(api.getQuotations(params), api.getQuotationOptions as () => Promise<Quotation[]>) })
  },
  fetchCustomerOrders: async (params) => {
    set({ customerOrders: await api.withPickerFallback(api.getCustomerOrders(params), api.getCustomerOrderOptions as () => Promise<CustomerOrder[]>) })
  },
  fetchWorkOrders: async (params) => {
    set({ workOrders: await api.withPickerFallback(api.getWorkOrders(params), api.getWorkOrderOptions as () => Promise<WorkOrder[]>) })
  },
  fetchSaleInvoices: async (params) => {
    set({ saleInvoices: await api.withPickerFallback(api.getSaleInvoices(params), api.getSaleInvoiceOptions as () => Promise<SaleInvoice[]>) })
  },

  addCustomer: async (data) => {
    const record = await api.createSalesCustomer(data as Partial<SalesCustomer>)
    set((s) => ({ customers: [record, ...s.customers] }))
    return record
  },
  updateCustomer: async (id, data) => {
    const record = await api.updateSalesCustomer(id, data)
    set((s) => ({ customers: s.customers.map((c) => (c.id === id ? record : c)) }))
  },
  deleteCustomer: async (id) => {
    await api.deleteSalesCustomer(id)
    set((s) => ({ customers: s.customers.filter((c) => c.id !== id) }))
  },

  addQuotation: async (data) => {
    const record = await api.createQuotation(data)
    set((s) => ({ quotations: [record, ...s.quotations] }))
    return record
  },
  updateQuotation: async (id, data) => {
    const record = await api.updateQuotation(id, data)
    set((s) => ({ quotations: s.quotations.map((q) => (q.id === id ? record : q)) }))
  },
  deleteQuotation: async (id) => {
    await api.deleteQuotation(id)
    set((s) => ({ quotations: s.quotations.filter((q) => q.id !== id) }))
  },

  addCustomerOrder: async (data) => {
    const record = await api.createCustomerOrder(data)
    set((s) => ({ customerOrders: [record, ...s.customerOrders] }))
    return record
  },
  updateCustomerOrder: async (id, data) => {
    const record = await api.updateCustomerOrder(id, data)
    set((s) => ({ customerOrders: s.customerOrders.map((o) => (o.id === id ? record : o)) }))
  },
  deleteCustomerOrder: async (id) => {
    await api.deleteCustomerOrder(id)
    set((s) => ({ customerOrders: s.customerOrders.filter((o) => o.id !== id) }))
  },

  addWorkOrder: async (data) => {
    const record = await api.createWorkOrder(data as Partial<WorkOrder>)
    set((s) => ({ workOrders: [record, ...s.workOrders] }))
    return record
  },
  updateWorkOrder: async (id, data) => {
    const record = await api.updateWorkOrder(id, data)
    set((s) => ({ workOrders: s.workOrders.map((w) => (w.id === id ? record : w)) }))
  },
  deleteWorkOrder: async (id) => {
    await api.deleteWorkOrder(id)
    set((s) => ({ workOrders: s.workOrders.filter((w) => w.id !== id) }))
  },

  addSaleInvoice: async (data) => {
    const record = await api.createSaleInvoice(data)
    set((s) => ({ saleInvoices: [record, ...s.saleInvoices] }))
    return record
  },
  updateSaleInvoice: async (id, data) => {
    const record = await api.updateSaleInvoice(id, data)
    set((s) => ({ saleInvoices: s.saleInvoices.map((inv) => (inv.id === id ? record : inv)) }))
  },
  deleteSaleInvoice: async (id) => {
    await api.deleteSaleInvoice(id)
    set((s) => ({ saleInvoices: s.saleInvoices.filter((inv) => inv.id !== id) }))
  },
}))
