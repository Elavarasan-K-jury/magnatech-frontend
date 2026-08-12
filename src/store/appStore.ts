import { create } from 'zustand'
import type {
  SalesCustomer, Quotation, CustomerOrder, WorkOrder, SaleInvoice,
  ProductDetail, PartDetail, BOM, EngineeringChangeNote, ProcessDetail, ProcessMachineMapping,
  SupplierDetail, MaterialPurchaseOrder, MaterialPurchaseOrderLine, MaterialInwardRecord, StockRegister, MaterialIssue, RejectionReturn,
  RouteCard, RouteCardLine, MachineSchedule, LogEntry, FixtureDetail,
  MachineDetail, PlannedMaintenance, MaintenanceDetail, SparesManagement,
  QualityPlan, IncomingInspection, InprocessInspection, FinalInspection, FAIReport, FAILine, DimensionReport, DimensionLine, Instrument, CalibrationPlan,
} from '@/types'

function genId() {
  return crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}
const now = () => new Date().toISOString()
function stamp<T>(obj: T, id: string): T & { id: string; createdAt: string; updatedAt: string } {
  return { ...obj, id, createdAt: now(), updatedAt: now() }
}

export interface AppStore {
  customers: SalesCustomer[]; quotations: Quotation[]; customerOrders: CustomerOrder[]; workOrders: WorkOrder[]; saleInvoices: SaleInvoice[]
  products: ProductDetail[]; parts: PartDetail[]; boms: BOM[]; ecns: EngineeringChangeNote[]; processDetails: ProcessDetail[]; processMachineMappings: ProcessMachineMapping[]
  suppliers: SupplierDetail[]; purchaseOrders: MaterialPurchaseOrder[]; purchaseOrderLines: MaterialPurchaseOrderLine[]; materialInwards: MaterialInwardRecord[]; stockRegister: StockRegister[]; materialIssues: MaterialIssue[]; rejectionReturns: RejectionReturn[]
  routeCards: RouteCard[]; routeCardLines: RouteCardLine[]; machineSchedules: MachineSchedule[]; logEntries: LogEntry[]; fixtureDetails: FixtureDetail[]
  machines: MachineDetail[]; plannedMaintenances: PlannedMaintenance[]; maintenanceDetails: MaintenanceDetail[]; spares: SparesManagement[]
  qualityPlans: QualityPlan[]; incomingInspections: IncomingInspection[]; inprocessInspections: InprocessInspection[]; finalInspections: FinalInspection[]; faiReports: FAIReport[]; faiLines: FAILine[]; dimensionReports: DimensionReport[]; dimensionLines: DimensionLine[]; instruments: Instrument[]; calibrationPlans: CalibrationPlan[]

  addCustomer: (d: Omit<SalesCustomer, 'id'|'createdAt'|'updatedAt'>) => SalesCustomer
  updateCustomer: (id: string, d: Partial<SalesCustomer>) => void
  deleteCustomer: (id: string) => void
  addQuotation: (d: Omit<Quotation, 'id'|'createdAt'|'updatedAt'>) => Quotation
  updateQuotation: (id: string, d: Partial<Quotation>) => void
  deleteQuotation: (id: string) => void
  addCustomerOrder: (d: Omit<CustomerOrder, 'id'|'createdAt'|'updatedAt'>) => CustomerOrder
  updateCustomerOrder: (id: string, d: Partial<CustomerOrder>) => void
  deleteCustomerOrder: (id: string) => void
  addWorkOrder: (d: Omit<WorkOrder, 'id'|'createdAt'|'updatedAt'>) => WorkOrder
  updateWorkOrder: (id: string, d: Partial<WorkOrder>) => void
  deleteWorkOrder: (id: string) => void
  addSaleInvoice: (d: Omit<SaleInvoice, 'id'|'createdAt'|'updatedAt'>) => SaleInvoice
  updateSaleInvoice: (id: string, d: Partial<SaleInvoice>) => void
  deleteSaleInvoice: (id: string) => void

  addProduct: (d: Omit<ProductDetail, 'id'|'createdAt'|'updatedAt'>) => ProductDetail
  updateProduct: (id: string, d: Partial<ProductDetail>) => void
  deleteProduct: (id: string) => void
  addPart: (d: Omit<PartDetail, 'id'|'createdAt'|'updatedAt'>) => PartDetail
  updatePart: (id: string, d: Partial<PartDetail>) => void
  deletePart: (id: string) => void
  addBOM: (d: Omit<BOM, 'id'|'createdAt'|'updatedAt'>) => BOM
  updateBOM: (id: string, d: Partial<BOM>) => void
  deleteBOM: (id: string) => void
  addECN: (d: Omit<EngineeringChangeNote, 'id'|'createdAt'|'updatedAt'>) => EngineeringChangeNote
  updateECN: (id: string, d: Partial<EngineeringChangeNote>) => void
  deleteECN: (id: string) => void
  addProcessDetail: (d: Omit<ProcessDetail, 'id'|'createdAt'|'updatedAt'>) => ProcessDetail
  updateProcessDetail: (id: string, d: Partial<ProcessDetail>) => void
  deleteProcessDetail: (id: string) => void
  addProcessMachineMapping: (d: Omit<ProcessMachineMapping, 'id'|'createdAt'|'updatedAt'>) => ProcessMachineMapping
  updateProcessMachineMapping: (id: string, d: Partial<ProcessMachineMapping>) => void
  deleteProcessMachineMapping: (id: string) => void

  addSupplier: (d: Omit<SupplierDetail, 'id'|'createdAt'|'updatedAt'>) => SupplierDetail
  updateSupplier: (id: string, d: Partial<SupplierDetail>) => void
  deleteSupplier: (id: string) => void
  addPurchaseOrder: (d: { header: Omit<MaterialPurchaseOrder, 'id'|'createdAt'|'updatedAt'>; lines: Omit<MaterialPurchaseOrderLine, 'id'|'purchaseOrderId'>[] }) => MaterialPurchaseOrder
  updatePurchaseOrder: (id: string, d: { header: Partial<MaterialPurchaseOrder>; lines: Omit<MaterialPurchaseOrderLine, 'id'|'purchaseOrderId'>[] }) => void
  deletePurchaseOrder: (id: string) => void
  addMaterialInward: (d: Omit<MaterialInwardRecord, 'id'|'createdAt'|'updatedAt'>) => MaterialInwardRecord
  updateMaterialInward: (id: string, d: Partial<MaterialInwardRecord>) => void
  deleteMaterialInward: (id: string) => void
  addStockRegister: (d: Omit<StockRegister, 'id'|'createdAt'|'updatedAt'>) => StockRegister
  updateStockRegister: (id: string, d: Partial<StockRegister>) => void
  deleteStockRegister: (id: string) => void
  addMaterialIssue: (d: Omit<MaterialIssue, 'id'|'createdAt'|'updatedAt'>) => MaterialIssue
  updateMaterialIssue: (id: string, d: Partial<MaterialIssue>) => void
  deleteMaterialIssue: (id: string) => void
  addRejectionReturn: (d: Omit<RejectionReturn, 'id'|'createdAt'|'updatedAt'>) => RejectionReturn
  updateRejectionReturn: (id: string, d: Partial<RejectionReturn>) => void
  deleteRejectionReturn: (id: string) => void

  addRouteCard: (d: { header: Omit<RouteCard, 'id'|'createdAt'|'updatedAt'>; lines: Omit<RouteCardLine, 'id'|'routeCardId'>[] }) => RouteCard
  updateRouteCard: (id: string, d: { header: Partial<RouteCard>; lines: Omit<RouteCardLine, 'id'|'routeCardId'>[] }) => void
  deleteRouteCard: (id: string) => void
  addMachineSchedule: (d: Omit<MachineSchedule, 'id'|'createdAt'|'updatedAt'>) => MachineSchedule
  updateMachineSchedule: (id: string, d: Partial<MachineSchedule>) => void
  deleteMachineSchedule: (id: string) => void
  addLogEntry: (d: Omit<LogEntry, 'id'|'createdAt'|'updatedAt'>) => LogEntry
  updateLogEntry: (id: string, d: Partial<LogEntry>) => void
  deleteLogEntry: (id: string) => void
  addFixtureDetail: (d: Omit<FixtureDetail, 'id'|'createdAt'|'updatedAt'>) => FixtureDetail
  updateFixtureDetail: (id: string, d: Partial<FixtureDetail>) => void
  deleteFixtureDetail: (id: string) => void

  addMachine: (d: Omit<MachineDetail, 'id'|'createdAt'|'updatedAt'>) => MachineDetail
  updateMachine: (id: string, d: Partial<MachineDetail>) => void
  deleteMachine: (id: string) => void
  addPlannedMaintenance: (d: Omit<PlannedMaintenance, 'id'|'createdAt'|'updatedAt'>) => PlannedMaintenance
  updatePlannedMaintenance: (id: string, d: Partial<PlannedMaintenance>) => void
  deletePlannedMaintenance: (id: string) => void
  addMaintenanceDetail: (d: Omit<MaintenanceDetail, 'id'|'createdAt'|'updatedAt'>) => MaintenanceDetail
  updateMaintenanceDetail: (id: string, d: Partial<MaintenanceDetail>) => void
  deleteMaintenanceDetail: (id: string) => void
  addSpare: (d: Omit<SparesManagement, 'id'|'createdAt'|'updatedAt'>) => SparesManagement
  updateSpare: (id: string, d: Partial<SparesManagement>) => void
  deleteSpare: (id: string) => void

  addQualityPlan: (d: Omit<QualityPlan, 'id'|'createdAt'|'updatedAt'>) => QualityPlan
  updateQualityPlan: (id: string, d: Partial<QualityPlan>) => void
  deleteQualityPlan: (id: string) => void
  addIncomingInspection: (d: Omit<IncomingInspection, 'id'|'createdAt'|'updatedAt'>) => IncomingInspection
  updateIncomingInspection: (id: string, d: Partial<IncomingInspection>) => void
  deleteIncomingInspection: (id: string) => void
  addInprocessInspection: (d: Omit<InprocessInspection, 'id'|'createdAt'|'updatedAt'>) => InprocessInspection
  updateInprocessInspection: (id: string, d: Partial<InprocessInspection>) => void
  deleteInprocessInspection: (id: string) => void
  addFinalInspection: (d: Omit<FinalInspection, 'id'|'createdAt'|'updatedAt'>) => FinalInspection
  updateFinalInspection: (id: string, d: Partial<FinalInspection>) => void
  deleteFinalInspection: (id: string) => void
  addFAIReport: (d: { header: Omit<FAIReport, 'id'|'createdAt'|'updatedAt'>; lines: Omit<FAILine, 'id'|'faiReportId'>[] }) => FAIReport
  updateFAIReport: (id: string, d: { header: Partial<FAIReport>; lines: Omit<FAILine, 'id'|'faiReportId'>[] }) => void
  deleteFAIReport: (id: string) => void
  addDimensionReport: (d: { header: Omit<DimensionReport, 'id'|'createdAt'|'updatedAt'>; lines: Omit<DimensionLine, 'id'|'dimensionReportId'>[] }) => DimensionReport
  updateDimensionReport: (id: string, d: { header: Partial<DimensionReport>; lines: Omit<DimensionLine, 'id'|'dimensionReportId'>[] }) => void
  deleteDimensionReport: (id: string) => void
  addInstrument: (d: Omit<Instrument, 'id'|'createdAt'|'updatedAt'>) => Instrument
  updateInstrument: (id: string, d: Partial<Instrument>) => void
  deleteInstrument: (id: string) => void
  addCalibrationPlan: (d: Omit<CalibrationPlan, 'id'|'createdAt'|'updatedAt'>) => CalibrationPlan
  updateCalibrationPlan: (id: string, d: Partial<CalibrationPlan>) => void
  deleteCalibrationPlan: (id: string) => void
}

export const useAppStore = create<AppStore>((set, get) => ({
  customers: [], quotations: [], customerOrders: [], workOrders: [], saleInvoices: [],
  products: [], parts: [], boms: [], ecns: [], processDetails: [], processMachineMappings: [],
  suppliers: [], purchaseOrders: [], purchaseOrderLines: [], materialInwards: [], stockRegister: [], materialIssues: [], rejectionReturns: [],
  routeCards: [], routeCardLines: [], machineSchedules: [], logEntries: [], fixtureDetails: [],
  machines: [], plannedMaintenances: [], maintenanceDetails: [], spares: [],
  qualityPlans: [], incomingInspections: [], inprocessInspections: [], finalInspections: [], faiReports: [], faiLines: [], dimensionReports: [], dimensionLines: [], instruments: [], calibrationPlans: [],

  addCustomer: (d) => { const id = genId(); const r = stamp(d, id) as SalesCustomer; set((s) => ({ customers: [...s.customers, r] })); return r },
  updateCustomer: (id, d) => set((s) => ({ customers: s.customers.map((x) => (x.id === id ? { ...x, ...d, updatedAt: now() } : x)) })),
  deleteCustomer: (id) => set((s) => ({ customers: s.customers.filter((x) => x.id !== id) })),
  addQuotation: (d) => { const id = genId(); const r = stamp(d, id) as Quotation; set((s) => ({ quotations: [...s.quotations, r] })); return r },
  updateQuotation: (id, d) => set((s) => ({ quotations: s.quotations.map((x) => (x.id === id ? { ...x, ...d, updatedAt: now() } : x)) })),
  deleteQuotation: (id) => set((s) => ({ quotations: s.quotations.filter((x) => x.id !== id) })),
  addCustomerOrder: (d) => { const id = genId(); const r = stamp(d, id) as CustomerOrder; set((s) => ({ customerOrders: [...s.customerOrders, r] })); return r },
  updateCustomerOrder: (id, d) => set((s) => ({ customerOrders: s.customerOrders.map((x) => (x.id === id ? { ...x, ...d, updatedAt: now() } : x)) })),
  deleteCustomerOrder: (id) => set((s) => ({ customerOrders: s.customerOrders.filter((x) => x.id !== id) })),
  addWorkOrder: (d) => { const id = genId(); const r = stamp(d, id) as WorkOrder; set((s) => ({ workOrders: [...s.workOrders, r] })); return r },
  updateWorkOrder: (id, d) => set((s) => ({ workOrders: s.workOrders.map((x) => (x.id === id ? { ...x, ...d, updatedAt: now() } : x)) })),
  deleteWorkOrder: (id) => set((s) => ({ workOrders: s.workOrders.filter((x) => x.id !== id) })),
  addSaleInvoice: (d) => { const id = genId(); const r = stamp(d, id) as SaleInvoice; set((s) => ({ saleInvoices: [...s.saleInvoices, r] })); return r },
  updateSaleInvoice: (id, d) => set((s) => ({ saleInvoices: s.saleInvoices.map((x) => (x.id === id ? { ...x, ...d, updatedAt: now() } : x)) })),
  deleteSaleInvoice: (id) => set((s) => ({ saleInvoices: s.saleInvoices.filter((x) => x.id !== id) })),

  addProduct: (d) => { const id = genId(); const r = stamp(d, id) as ProductDetail; set((s) => ({ products: [...s.products, r] })); return r },
  updateProduct: (id, d) => set((s) => ({ products: s.products.map((x) => (x.id === id ? { ...x, ...d, updatedAt: now() } : x)) })),
  deleteProduct: (id) => set((s) => ({ products: s.products.filter((x) => x.id !== id) })),
  addPart: (d) => { const id = genId(); const r = stamp(d, id) as PartDetail; set((s) => ({ parts: [...s.parts, r] })); return r },
  updatePart: (id, d) => set((s) => ({ parts: s.parts.map((x) => (x.id === id ? { ...x, ...d, updatedAt: now() } : x)) })),
  deletePart: (id) => set((s) => ({ parts: s.parts.filter((x) => x.id !== id) })),
  addBOM: (d) => { const id = genId(); const r = stamp(d, id) as BOM; set((s) => ({ boms: [...s.boms, r] })); return r },
  updateBOM: (id, d) => set((s) => ({ boms: s.boms.map((x) => (x.id === id ? { ...x, ...d, updatedAt: now() } : x)) })),
  deleteBOM: (id) => set((s) => ({ boms: s.boms.filter((x) => x.id !== id) })),
  addECN: (d) => { const id = genId(); const r = stamp(d, id) as EngineeringChangeNote; set((s) => ({ ecns: [...s.ecns, r] })); return r },
  updateECN: (id, d) => set((s) => ({ ecns: s.ecns.map((x) => (x.id === id ? { ...x, ...d, updatedAt: now() } : x)) })),
  deleteECN: (id) => set((s) => ({ ecns: s.ecns.filter((x) => x.id !== id) })),
  addProcessDetail: (d) => { const id = genId(); const r = stamp(d, id) as ProcessDetail; set((s) => ({ processDetails: [...s.processDetails, r] })); return r },
  updateProcessDetail: (id, d) => set((s) => ({ processDetails: s.processDetails.map((x) => (x.id === id ? { ...x, ...d, updatedAt: now() } : x)) })),
  deleteProcessDetail: (id) => set((s) => ({ processDetails: s.processDetails.filter((x) => x.id !== id) })),
  addProcessMachineMapping: (d) => { const id = genId(); const r = stamp(d, id) as ProcessMachineMapping; set((s) => ({ processMachineMappings: [...s.processMachineMappings, r] })); return r },
  updateProcessMachineMapping: (id, d) => set((s) => ({ processMachineMappings: s.processMachineMappings.map((x) => (x.id === id ? { ...x, ...d, updatedAt: now() } : x)) })),
  deleteProcessMachineMapping: (id) => set((s) => ({ processMachineMappings: s.processMachineMappings.filter((x) => x.id !== id) })),

  addSupplier: (d) => { const id = genId(); const r = stamp(d, id) as SupplierDetail; set((s) => ({ suppliers: [...s.suppliers, r] })); return r },
  updateSupplier: (id, d) => set((s) => ({ suppliers: s.suppliers.map((x) => (x.id === id ? { ...x, ...d, updatedAt: now() } : x)) })),
  deleteSupplier: (id) => set((s) => ({ suppliers: s.suppliers.filter((x) => x.id !== id) })),
  addPurchaseOrder: (d) => {
    const poId = genId(); const po = stamp(d.header, poId) as MaterialPurchaseOrder
    const lines = d.lines.map((l) => stamp({ ...l, purchaseOrderId: poId }, genId()) as MaterialPurchaseOrderLine)
    set((s) => ({ purchaseOrders: [...s.purchaseOrders, po], purchaseOrderLines: [...s.purchaseOrderLines, ...lines] }))
    return po
  },
  updatePurchaseOrder: (id, d) => {
    set((s) => ({
      purchaseOrders: s.purchaseOrders.map((po) => (po.id === id ? { ...po, ...d.header, updatedAt: now() } : po)),
      purchaseOrderLines: [...s.purchaseOrderLines.filter((l) => l.purchaseOrderId !== id), ...d.lines.map((l) => stamp({ ...l, purchaseOrderId: id }, genId()) as MaterialPurchaseOrderLine)],
    }))
  },
  deletePurchaseOrder: (id) => set((s) => ({ purchaseOrders: s.purchaseOrders.filter((x) => x.id !== id), purchaseOrderLines: s.purchaseOrderLines.filter((l) => l.purchaseOrderId !== id) })),
  addMaterialInward: (d) => {
    const id = genId(); const r = stamp(d, id) as MaterialInwardRecord
    set((s) => {
      const entry = s.stockRegister.find((x) => x.partNumber === d.partNumber)
      const currentStock = entry ? (entry.currentStock || 0) : 0
      const newQty = d.quantityReceived || 0
      if (entry) {
        return {
          materialInwards: [...s.materialInwards, r],
          stockRegister: s.stockRegister.map((x) => x.id === entry.id ? { ...x, currentStock: currentStock + newQty, updatedAt: now() } : x),
        }
      }
      const srId = genId()
      const sr = stamp({ partNumber: d.partNumber, description: d.description || null, unit: d.unit || null, locationBin: null, currentStock: newQty, reorderLevel: null, lastUpdated: now() }, srId) as unknown as StockRegister
      return { materialInwards: [...s.materialInwards, r], stockRegister: [...s.stockRegister, sr] }
    })
    return r
  },
  updateMaterialInward: (id, d) => set((s) => ({ materialInwards: s.materialInwards.map((x) => (x.id === id ? { ...x, ...d, updatedAt: now() } : x)) })),
  deleteMaterialInward: (id) => set((s) => ({ materialInwards: s.materialInwards.filter((x) => x.id !== id) })),
  addStockRegister: (d) => { const id = genId(); const r = stamp(d, id) as StockRegister; set((s) => ({ stockRegister: [...s.stockRegister, r] })); return r },
  updateStockRegister: (id, d) => set((s) => ({ stockRegister: s.stockRegister.map((x) => (x.id === id ? { ...x, ...d, updatedAt: now() } : x)) })),
  deleteStockRegister: (id) => set((s) => ({ stockRegister: s.stockRegister.filter((x) => x.id !== id) })),
  addMaterialIssue: (d) => {
    const id = genId(); const r = stamp(d, id) as MaterialIssue
    set((s) => {
      const entry = s.stockRegister.find((x) => x.partNumber === d.partNumber)
      if (entry) {
        const currentStock = (entry.currentStock || 0) - (d.quantityIssued || 0)
        return {
          materialIssues: [...s.materialIssues, r],
          stockRegister: s.stockRegister.map((x) => x.id === entry.id ? { ...x, currentStock: Math.max(0, currentStock), updatedAt: now() } : x),
        }
      }
      return { materialIssues: [...s.materialIssues, r] }
    })
    return r
  },
  updateMaterialIssue: (id, d) => set((s) => ({ materialIssues: s.materialIssues.map((x) => (x.id === id ? { ...x, ...d, updatedAt: now() } : x)) })),
  deleteMaterialIssue: (id) => set((s) => ({ materialIssues: s.materialIssues.filter((x) => x.id !== id) })),
  addRejectionReturn: (d) => {
    const id = genId(); const r = stamp(d, id) as RejectionReturn
    set((s) => {
      const entry = s.stockRegister.find((x) => x.partNumber === d.partNumber)
      if (entry) {
        const currentStock = (entry.currentStock || 0) - (d.quantityRejected || 0)
        return {
          rejectionReturns: [...s.rejectionReturns, r],
          stockRegister: s.stockRegister.map((x) => x.id === entry.id ? { ...x, currentStock: Math.max(0, currentStock), updatedAt: now() } : x),
        }
      }
      return { rejectionReturns: [...s.rejectionReturns, r] }
    })
    return r
  },
  updateRejectionReturn: (id, d) => set((s) => ({ rejectionReturns: s.rejectionReturns.map((x) => (x.id === id ? { ...x, ...d, updatedAt: now() } : x)) })),
  deleteRejectionReturn: (id) => set((s) => ({ rejectionReturns: s.rejectionReturns.filter((x) => x.id !== id) })),

  addRouteCard: (d) => {
    const rcId = genId(); const rc = stamp(d.header, rcId) as RouteCard
    const lines = d.lines.map((l, i) => stamp({ ...l, routeCardId: rcId, sequenceNo: i + 1 }, genId()) as RouteCardLine)
    set((s) => ({ routeCards: [...s.routeCards, rc], routeCardLines: [...s.routeCardLines, ...lines] }))
    return rc
  },
  updateRouteCard: (id, d) => set((s) => ({
    routeCards: s.routeCards.map((rc) => (rc.id === id ? { ...rc, ...d.header, updatedAt: now() } : rc)),
    routeCardLines: [...s.routeCardLines.filter((l) => l.routeCardId !== id), ...d.lines.map((l, i) => stamp({ ...l, routeCardId: id, sequenceNo: i + 1 }, genId()) as RouteCardLine)],
  })),
  deleteRouteCard: (id) => set((s) => ({ routeCards: s.routeCards.filter((x) => x.id !== id), routeCardLines: s.routeCardLines.filter((l) => l.routeCardId !== id) })),
  addMachineSchedule: (d) => { const id = genId(); const r = stamp(d, id) as MachineSchedule; set((s) => ({ machineSchedules: [...s.machineSchedules, r] })); return r },
  updateMachineSchedule: (id, d) => set((s) => ({ machineSchedules: s.machineSchedules.map((x) => (x.id === id ? { ...x, ...d, updatedAt: now() } : x)) })),
  deleteMachineSchedule: (id) => set((s) => ({ machineSchedules: s.machineSchedules.filter((x) => x.id !== id) })),
  addLogEntry: (d) => { const id = genId(); const r = stamp(d, id) as LogEntry; set((s) => ({ logEntries: [...s.logEntries, r] })); return r },
  updateLogEntry: (id, d) => set((s) => ({ logEntries: s.logEntries.map((x) => (x.id === id ? { ...x, ...d, updatedAt: now() } : x)) })),
  deleteLogEntry: (id) => set((s) => ({ logEntries: s.logEntries.filter((x) => x.id !== id) })),
  addFixtureDetail: (d) => { const id = genId(); const r = stamp(d, id) as FixtureDetail; set((s) => ({ fixtureDetails: [...s.fixtureDetails, r] })); return r },
  updateFixtureDetail: (id, d) => set((s) => ({ fixtureDetails: s.fixtureDetails.map((x) => (x.id === id ? { ...x, ...d, updatedAt: now() } : x)) })),
  deleteFixtureDetail: (id) => set((s) => ({ fixtureDetails: s.fixtureDetails.filter((x) => x.id !== id) })),

  addMachine: (d) => { const id = genId(); const r = stamp(d, id) as MachineDetail; set((s) => ({ machines: [...s.machines, r] })); return r },
  updateMachine: (id, d) => set((s) => ({ machines: s.machines.map((x) => (x.id === id ? { ...x, ...d, updatedAt: now() } : x)) })),
  deleteMachine: (id) => set((s) => ({ machines: s.machines.filter((x) => x.id !== id) })),
  addPlannedMaintenance: (d) => { const id = genId(); const r = stamp(d, id) as PlannedMaintenance; set((s) => ({ plannedMaintenances: [...s.plannedMaintenances, r] })); return r },
  updatePlannedMaintenance: (id, d) => set((s) => ({ plannedMaintenances: s.plannedMaintenances.map((x) => (x.id === id ? { ...x, ...d, updatedAt: now() } : x)) })),
  deletePlannedMaintenance: (id) => set((s) => ({ plannedMaintenances: s.plannedMaintenances.filter((x) => x.id !== id) })),
  addMaintenanceDetail: (d) => {
    const id = genId(); const r = stamp(d, id) as MaintenanceDetail
    if (d.sparesUsed) {
      const spare = get().spares.find((s) => `${s.sparePartId} - ${s.sparePartName}` === d.sparesUsed)
      if (spare) {
        const newQty = (spare.quantityInStock || 0) - 1
        set((s) => ({ spares: s.spares.map((x) => x.id === spare.id ? { ...x, quantityInStock: Math.max(0, newQty), updatedAt: now() } : x) }))
      }
    }
    set((s) => ({ maintenanceDetails: [...s.maintenanceDetails, r] }))
    return r
  },
  updateMaintenanceDetail: (id, d) => set((s) => ({ maintenanceDetails: s.maintenanceDetails.map((x) => (x.id === id ? { ...x, ...d, updatedAt: now() } : x)) })),
  deleteMaintenanceDetail: (id) => set((s) => ({ maintenanceDetails: s.maintenanceDetails.filter((x) => x.id !== id) })),
  addSpare: (d) => { const id = genId(); const r = stamp(d, id) as SparesManagement; set((s) => ({ spares: [...s.spares, r] })); return r },
  updateSpare: (id, d) => set((s) => ({ spares: s.spares.map((x) => (x.id === id ? { ...x, ...d, updatedAt: now() } : x)) })),
  deleteSpare: (id) => set((s) => ({ spares: s.spares.filter((x) => x.id !== id) })),

  addQualityPlan: (d) => { const id = genId(); const r = stamp(d, id) as QualityPlan; set((s) => ({ qualityPlans: [...s.qualityPlans, r] })); return r },
  updateQualityPlan: (id, d) => set((s) => ({ qualityPlans: s.qualityPlans.map((x) => (x.id === id ? { ...x, ...d, updatedAt: now() } : x)) })),
  deleteQualityPlan: (id) => set((s) => ({ qualityPlans: s.qualityPlans.filter((x) => x.id !== id) })),
  addIncomingInspection: (d) => { const id = genId(); const r = stamp(d, id) as IncomingInspection; set((s) => ({ incomingInspections: [...s.incomingInspections, r] })); return r },
  updateIncomingInspection: (id, d) => set((s) => ({ incomingInspections: s.incomingInspections.map((x) => (x.id === id ? { ...x, ...d, updatedAt: now() } : x)) })),
  deleteIncomingInspection: (id) => set((s) => ({ incomingInspections: s.incomingInspections.filter((x) => x.id !== id) })),
  addInprocessInspection: (d) => { const id = genId(); const r = stamp(d, id) as InprocessInspection; set((s) => ({ inprocessInspections: [...s.inprocessInspections, r] })); return r },
  updateInprocessInspection: (id, d) => set((s) => ({ inprocessInspections: s.inprocessInspections.map((x) => (x.id === id ? { ...x, ...d, updatedAt: now() } : x)) })),
  deleteInprocessInspection: (id) => set((s) => ({ inprocessInspections: s.inprocessInspections.filter((x) => x.id !== id) })),
  addFinalInspection: (d) => { const id = genId(); const r = stamp(d, id) as FinalInspection; set((s) => ({ finalInspections: [...s.finalInspections, r] })); return r },
  updateFinalInspection: (id, d) => set((s) => ({ finalInspections: s.finalInspections.map((x) => (x.id === id ? { ...x, ...d, updatedAt: now() } : x)) })),
  deleteFinalInspection: (id) => set((s) => ({ finalInspections: s.finalInspections.filter((x) => x.id !== id) })),
  addFAIReport: (d) => {
    const id = genId(); const header = stamp(d.header, id) as FAIReport
    const lines = d.lines.map((l) => stamp({ ...l, faiReportId: id }, genId()) as FAILine)
    set((s) => ({ faiReports: [...s.faiReports, header], faiLines: [...s.faiLines, ...lines] }))
    return header
  },
  updateFAIReport: (id, d) => set((s) => ({
    faiReports: s.faiReports.map((r) => (r.id === id ? { ...r, ...d.header, updatedAt: now() } : r)),
    faiLines: [...s.faiLines.filter((l) => l.faiReportId !== id), ...d.lines.map((l) => stamp({ ...l, faiReportId: id }, genId()) as FAILine)],
  })),
  deleteFAIReport: (id) => set((s) => ({ faiReports: s.faiReports.filter((x) => x.id !== id), faiLines: s.faiLines.filter((l) => l.faiReportId !== id) })),
  addDimensionReport: (d) => {
    const id = genId(); const header = stamp(d.header, id) as DimensionReport
    const lines = d.lines.map((l) => stamp({ ...l, dimensionReportId: id }, genId()) as DimensionLine)
    set((s) => ({ dimensionReports: [...s.dimensionReports, header], dimensionLines: [...s.dimensionLines, ...lines] }))
    return header
  },
  updateDimensionReport: (id, d) => set((s) => ({
    dimensionReports: s.dimensionReports.map((r) => (r.id === id ? { ...r, ...d.header, updatedAt: now() } : r)),
    dimensionLines: [...s.dimensionLines.filter((l) => l.dimensionReportId !== id), ...d.lines.map((l) => stamp({ ...l, dimensionReportId: id }, genId()) as DimensionLine)],
  })),
  deleteDimensionReport: (id) => set((s) => ({ dimensionReports: s.dimensionReports.filter((x) => x.id !== id), dimensionLines: s.dimensionLines.filter((l) => l.dimensionReportId !== id) })),
  addInstrument: (d) => { const id = genId(); const r = stamp(d, id) as Instrument; set((s) => ({ instruments: [...s.instruments, r] })); return r },
  updateInstrument: (id, d) => set((s) => ({ instruments: s.instruments.map((x) => (x.id === id ? { ...x, ...d, updatedAt: now() } : x)) })),
  deleteInstrument: (id) => set((s) => ({ instruments: s.instruments.filter((x) => x.id !== id) })),
  addCalibrationPlan: (d) => { const id = genId(); const r = stamp(d, id) as CalibrationPlan; set((s) => ({ calibrationPlans: [...s.calibrationPlans, r] })); return r },
  updateCalibrationPlan: (id, d) => set((s) => ({ calibrationPlans: s.calibrationPlans.map((x) => (x.id === id ? { ...x, ...d, updatedAt: now() } : x)) })),
  deleteCalibrationPlan: (id) => set((s) => ({ calibrationPlans: s.calibrationPlans.filter((x) => x.id !== id) })),
}))
