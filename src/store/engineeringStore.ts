import { create } from 'zustand'
import type { ProductDetail, PartDetail, BOM, SubAssembly, SubAssemblyInput, EngineeringChangeNote, EngineeringChangeNoteInput, ProcessDetail, ProcessMachineMapping, Project, ProjectInput } from '@/types'
import * as api from '@/lib/api'
import { normalizeStringList } from '@/lib/utils'

interface EngineeringStore {
  products: ProductDetail[]
  parts: PartDetail[]
  boms: BOM[]
  subAssemblies: SubAssembly[]
  ecns: EngineeringChangeNote[]
  processDetails: ProcessDetail[]
  processMachineMappings: ProcessMachineMapping[]
  projects: Project[]
  loading: boolean

  fetchProducts: (params?: Record<string, string>) => Promise<void>
  fetchParts: (params?: Record<string, string>) => Promise<void>
  fetchBoms: (params?: Record<string, string>) => Promise<void>
  fetchAllBoms: (params?: Record<string, string>) => Promise<void>
  fetchSubAssemblies: (params?: Record<string, string>) => Promise<void>
  fetchEcns: (params?: Record<string, string>) => Promise<void>
  fetchProcessDetails: (params?: Record<string, string>) => Promise<void>
  fetchProcessMachineMappings: (params?: Record<string, string>) => Promise<void>
  fetchProjects: (params?: Record<string, string>) => Promise<void>

  addProduct: (data: Omit<ProductDetail, 'id' | 'createdAt' | 'updatedAt'>) => Promise<ProductDetail>
  updateProduct: (id: string, data: Partial<ProductDetail>) => Promise<void>
  activateProduct: (id: string) => Promise<ProductDetail>
  deleteProduct: (id: string) => Promise<void>

  addPart: (data: Omit<PartDetail, 'id' | 'createdAt' | 'updatedAt'>) => Promise<PartDetail>
  updatePart: (id: string, data: Partial<PartDetail>) => Promise<void>
  deletePart: (id: string) => Promise<void>

  addBOM: (data: Omit<BOM, 'id' | 'createdAt' | 'updatedAt' | 'status'>) => Promise<BOM>
  updateBOM: (id: string, data: Partial<BOM>) => Promise<void>
  activateBOMRevision: (id: string) => Promise<BOM>
  deleteBOM: (id: string) => Promise<void>

  addSubAssembly: (data: SubAssemblyInput) => Promise<SubAssembly>
  updateSubAssembly: (id: string, data: Partial<SubAssemblyInput>) => Promise<SubAssembly>
  activateSubAssemblyRevision: (id: string) => Promise<SubAssembly>
  deleteSubAssembly: (id: string) => Promise<void>

  addECN: (data: EngineeringChangeNoteInput) => Promise<EngineeringChangeNote>
  updateECN: (id: string, data: Partial<EngineeringChangeNoteInput>) => Promise<void>
  deleteECN: (id: string) => Promise<void>
  approveECN: (id: string) => Promise<void>
  updateECNActionStatus: (ecnId: string, actionId: string, status: string) => Promise<void>

  addProcessDetail: (data: Omit<ProcessDetail, 'id' | 'createdAt' | 'updatedAt'>) => Promise<ProcessDetail>
  updateProcessDetail: (id: string, data: Partial<ProcessDetail>) => Promise<void>
  deleteProcessDetail: (id: string) => Promise<void>

  addProcessMachineMapping: (data: Omit<ProcessMachineMapping, 'id' | 'createdAt' | 'updatedAt'>) => Promise<ProcessMachineMapping>
  updateProcessMachineMapping: (id: string, data: Partial<ProcessMachineMapping>) => Promise<void>
  deleteProcessMachineMapping: (id: string) => Promise<void>

  addProject: (data: ProjectInput) => Promise<Project>
  updateProject: (id: string, data: Partial<ProjectInput>) => Promise<Project>
  deleteProject: (id: string) => Promise<void>
}

function normalizePart(part: PartDetail): PartDetail {
  return {
    ...part,
    make: normalizeStringList(part.make),
    manufacturingNo: normalizeStringList(part.manufacturingNo),
  }
}

export const useEngineeringStore = create<EngineeringStore>((set) => ({
  products: [],
  parts: [],
  boms: [],
  subAssemblies: [],
  ecns: [],
  processDetails: [],
  processMachineMappings: [],
  projects: [],
  loading: false,

  fetchProducts: async (params) => {
    set({ products: await api.withPickerFallback(api.getProducts(params), api.getProductOptions as () => Promise<ProductDetail[]>) })
  },
  fetchParts: async (params) => {
    const parts = (await api.withPickerFallback(api.getParts(params), api.getPartOptions)) as PartDetail[]
    set({ parts: parts.map(normalizePart) })
  },
  fetchBoms: async (params) => {
    set({ boms: await api.withPickerFallback(api.getBoms(params), api.getBOMOptions as () => Promise<BOM[]>) })
  },
  fetchAllBoms: async (params) => {
    const pageSize = 200
    const all: BOM[] = []
    for (let page = 1; ; page += 1) {
      const res = await api.getBoms({ ...params, page: String(page), limit: String(pageSize) })
      const rows = res.data || []
      all.push(...rows)
      if (rows.length < pageSize) break
    }
    set({ boms: all })
  },
  fetchSubAssemblies: async (params) => {
    const res = await api.getSubAssemblies(params)
    set({ subAssemblies: res.data })
  },
  fetchEcns: async (params) => {
    const res = await api.getEcns(params)
    set({ ecns: res.data as EngineeringChangeNote[] })
  },
  fetchProcessDetails: async (params) => {
    set({ processDetails: await api.withPickerFallback(api.getProcessDetails(params), api.getProcessDetailOptions as () => Promise<ProcessDetail[]>) })
  },
  fetchProcessMachineMappings: async (params) => {
    set({ processMachineMappings: await api.withPickerFallback(api.getProcessMachineMappings(params), api.getProcessMachineMappingOptions as () => Promise<ProcessMachineMapping[]>) })
  },
  fetchProjects: async (params) => {
    const res = await api.getProjects(params)
    set({ projects: res.data })
  },

  addProduct: async (data) => {
    const record = await api.createProduct(data as Partial<ProductDetail>)
    set((s) => ({ products: [record, ...s.products] }))
    return record
  },
  updateProduct: async (id, data) => {
    const record = await api.updateProduct(id, data)
    set((s) => ({ products: s.products.map((p) => (p.id === id ? record : p)) }))
  },
  activateProduct: async (id) => {
    const record = await api.activateProduct(id)
    set((s) => ({
      products: s.products.map((p) => {
        if (p.id === record.id) return record
        if (record.productNo && p.productNo === record.productNo && p.status === 'Active') return { ...p, status: 'Inactive', approvalStatus: 'Closed' }
        return p
      }),
    }))
    return record
  },
  deleteProduct: async (id) => {
    await api.deleteProduct(id)
    set((s) => ({ products: s.products.filter((p) => p.id !== id) }))
  },

  addPart: async (data) => {
    const record = normalizePart(await api.createPart(data as Partial<PartDetail>))
    set((s) => ({ parts: [record, ...s.parts] }))
    return record
  },
  updatePart: async (id, data) => {
    const record = normalizePart(await api.updatePart(id, data))
    set((s) => ({ parts: s.parts.map((p) => (p.id === id ? record : p)) }))
  },
  deletePart: async (id) => {
    await api.deletePart(id)
    set((s) => ({ parts: s.parts.filter((p) => p.id !== id) }))
  },

  addBOM: async (data) => {
    const record = await api.createBom(data as Partial<BOM>)
    set((s) => ({ boms: [record, ...s.boms] }))
    return record
  },
  updateBOM: async (id, data) => {
    const record = await api.updateBom(id, data)
    set((s) => ({ boms: s.boms.map((b) => (b.id === id ? record : b)) }))
  },
  activateBOMRevision: async (id) => {
    const record = await api.activateBomRevision(id)
    set((s) => ({
      boms: s.boms.map((row) => {
        if (row.productPartNo !== record.productPartNo) return row
        return row.revision === record.revision
          ? { ...row, status: 'Active' }
          : { ...row, status: 'Inactive' }
      }),
    }))
    return record
  },
  deleteBOM: async (id) => {
    await api.deleteBom(id)
    set((s) => ({ boms: s.boms.filter((b) => b.id !== id) }))
  },

  addSubAssembly: async (data) => {
    const record = await api.createSubAssembly(data)
    set((s) => ({
      subAssemblies: [
        record,
        ...s.subAssemblies.map((row) => (
          row.productId === record.productId && row.code === record.code
            ? { ...row, status: 'Inactive' }
            : row
        )),
      ],
    }))
    return record
  },
  updateSubAssembly: async (id, data) => {
    const record = await api.updateSubAssembly(id, data)
    set((s) => ({ subAssemblies: s.subAssemblies.map((row) => (row.id === id ? record : row)) }))
    return record
  },
  activateSubAssemblyRevision: async (id) => {
    const record = await api.activateSubAssemblyRevision(id)
    set((s) => ({
      subAssemblies: s.subAssemblies.map((row) => {
        if (row.productId !== record.productId || row.code !== record.code) return row
        return row.id === record.id ? { ...row, status: 'Active' } : { ...row, status: 'Inactive' }
      }),
    }))
    return record
  },
  deleteSubAssembly: async (id) => {
    await api.deleteSubAssembly(id)
    set((s) => ({ subAssemblies: s.subAssemblies.filter((row) => row.id !== id) }))
  },

  addECN: async (data) => {
    const record = await api.createEcn(data)
    set((s) => ({ ecns: [record, ...s.ecns] }))
    return record
  },
  updateECN: async (id, data) => {
    const record = await api.updateEcn(id, data)
    set((s) => ({ ecns: s.ecns.map((e) => (e.id === id ? record : e)) }))
  },
  deleteECN: async (id) => {
    await api.deleteEcn(id)
    set((s) => ({ ecns: s.ecns.filter((e) => e.id !== id) }))
  },
  approveECN: async (id) => {
    const record = await api.approveEcn(id)
    set((s) => ({ ecns: s.ecns.map((e) => (e.id === id ? record : e)) }))
  },
  updateECNActionStatus: async (ecnId, actionId, status) => {
    const record = await api.updateEcnActionStatus(ecnId, actionId, status)
    set((s) => ({ ecns: s.ecns.map((e) => (e.id === ecnId ? record : e)) }))
  },

  addProcessDetail: async (data) => {
    const record = await api.createProcessDetail(data as Partial<ProcessDetail>)
    set((s) => ({ processDetails: [record, ...s.processDetails] }))
    return record
  },
  updateProcessDetail: async (id, data) => {
    const record = await api.updateProcessDetail(id, data)
    set((s) => ({ processDetails: s.processDetails.map((p) => (p.id === id ? record : p)) }))
  },
  deleteProcessDetail: async (id) => {
    await api.deleteProcessDetail(id)
    set((s) => ({ processDetails: s.processDetails.filter((p) => p.id !== id) }))
  },

  addProcessMachineMapping: async (data) => {
    const record = await api.createProcessMachineMapping(data as Partial<ProcessMachineMapping>)
    set((s) => ({ processMachineMappings: [record, ...s.processMachineMappings] }))
    return record
  },
  updateProcessMachineMapping: async (id, data) => {
    const record = await api.updateProcessMachineMapping(id, data)
    set((s) => ({ processMachineMappings: s.processMachineMappings.map((m) => (m.id === id ? record : m)) }))
  },
  deleteProcessMachineMapping: async (id) => {
    await api.deleteProcessMachineMapping(id)
    set((s) => ({ processMachineMappings: s.processMachineMappings.filter((m) => m.id !== id) }))
  },

  addProject: async (data) => {
    const record = await api.createProject(data)
    set((s) => ({ projects: [record, ...s.projects] }))
    return record
  },
  updateProject: async (id, data) => {
    const record = await api.updateProject(id, data)
    set((s) => ({ projects: s.projects.map((p) => (p.id === id ? record : p)) }))
    return record
  },
  deleteProject: async (id) => {
    await api.deleteProject(id)
    set((s) => ({ projects: s.projects.filter((p) => p.id !== id) }))
  },
}))
