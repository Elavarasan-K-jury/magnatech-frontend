import { create } from 'zustand'
import type { QualityPlan, QualityPlanLine, IncomingInspection, InprocessInspection, FinalInspection, FAIReport, FAILine, DimensionReport, DimensionLine, Instrument, CalibrationPlan, CalibrationHistory, NonConformanceReport, CustomerComplaint } from '@/types'
import * as api from '@/lib/api'

interface QualityStore {
  qualityPlans: QualityPlan[]
  incomingInspections: IncomingInspection[]
  inprocessInspections: InprocessInspection[]
  finalInspections: FinalInspection[]
  faiReports: FAIReport[]
  faiLines: FAILine[]
  dimensionReports: DimensionReport[]
  dimensionLines: DimensionLine[]
  instruments: Instrument[]
  calibrationPlans: CalibrationPlan[]
  calibrationHistory: CalibrationHistory[]
  nonConformanceReports: NonConformanceReport[]
  customerComplaints: CustomerComplaint[]
  loading: boolean

  fetchQualityPlans: (params?: Record<string, string>) => Promise<void>
  fetchIncomingInspections: (params?: Record<string, string>) => Promise<void>
  fetchInprocessInspections: (params?: Record<string, string>) => Promise<void>
  fetchFinalInspections: (params?: Record<string, string>) => Promise<void>
  fetchFaiReports: (params?: Record<string, string>) => Promise<void>
  fetchDimensionReports: (params?: Record<string, string>) => Promise<void>
  fetchInstruments: (params?: Record<string, string>) => Promise<void>
  fetchCalibrationPlans: (params?: Record<string, string>) => Promise<void>
  fetchCalibrationHistory: (instrumentId: string) => Promise<void>
  addCalibrationRecord: (instrumentId: string, data: { calibrationDate: string; certNo?: string | null; remarks?: string | null; certificateUrl?: string | null; certificateFileName?: string | null }) => Promise<CalibrationHistory>

  addQualityPlan: (data: { header: Omit<QualityPlan, 'id' | 'createdAt' | 'updatedAt' | 'lines' | 'lineCount'>; lines: Omit<QualityPlanLine, 'id' | 'qualityPlanId' | 'createdAt' | 'updatedAt'>[] }) => Promise<QualityPlan>
  updateQualityPlan: (id: string, data: { header: Partial<QualityPlan>; lines: Omit<QualityPlanLine, 'id' | 'qualityPlanId' | 'createdAt' | 'updatedAt'>[] }) => Promise<void>
  deleteQualityPlan: (id: string) => Promise<void>
  fetchNextQualityPlanId: () => Promise<string>

  addIncomingInspection: (data: Omit<IncomingInspection, 'id' | 'createdAt' | 'updatedAt'>) => Promise<IncomingInspection>
  updateIncomingInspection: (id: string, data: Partial<IncomingInspection>) => Promise<void>
  deleteIncomingInspection: (id: string) => Promise<void>

  addInprocessInspection: (data: Partial<Omit<InprocessInspection, 'id' | 'createdAt' | 'updatedAt'>>) => Promise<InprocessInspection>
  updateInprocessInspection: (id: string, data: Partial<InprocessInspection>) => Promise<void>
  deleteInprocessInspection: (id: string) => Promise<void>

  addFinalInspection: (data: Partial<Omit<FinalInspection, 'id' | 'createdAt' | 'updatedAt'>>) => Promise<FinalInspection>
  updateFinalInspection: (id: string, data: Partial<FinalInspection>) => Promise<void>
  deleteFinalInspection: (id: string) => Promise<void>

  addFAIReport: (data: { header: Omit<FAIReport, 'id' | 'createdAt' | 'updatedAt'>; lines: Omit<FAILine, 'id' | 'faiReportId'>[] }) => Promise<FAIReport>
  updateFAIReport: (id: string, data: { header: Partial<FAIReport>; lines: Omit<FAILine, 'id' | 'faiReportId'>[] }) => Promise<void>
  deleteFAIReport: (id: string) => Promise<void>

  addDimensionReport: (data: { header: Omit<DimensionReport, 'id' | 'createdAt' | 'updatedAt'>; lines: Omit<DimensionLine, 'id' | 'dimensionReportId'>[] }) => Promise<DimensionReport>
  updateDimensionReport: (id: string, data: { header: Partial<DimensionReport>; lines: Omit<DimensionLine, 'id' | 'dimensionReportId'>[] }) => Promise<void>
  deleteDimensionReport: (id: string) => Promise<void>

  addInstrument: (data: Omit<Instrument, 'id' | 'createdAt' | 'updatedAt'>) => Promise<Instrument>
  updateInstrument: (id: string, data: Partial<Instrument>) => Promise<void>
  deleteInstrument: (id: string) => Promise<void>

  addCalibrationPlan: (data: Omit<CalibrationPlan, 'id' | 'createdAt' | 'updatedAt'>) => Promise<CalibrationPlan>
  updateCalibrationPlan: (id: string, data: Partial<CalibrationPlan>) => Promise<void>
  deleteCalibrationPlan: (id: string) => Promise<void>

  fetchNonConformanceReports: (params?: Record<string, string>) => Promise<void>
  fetchCustomerComplaints: (params?: Record<string, string>) => Promise<void>

  addNonConformanceReport: (data: Partial<NonConformanceReport>) => Promise<NonConformanceReport>
  updateNonConformanceReport: (id: string, data: Partial<NonConformanceReport>) => Promise<void>
  deleteNonConformanceReport: (id: string) => Promise<void>

  addCustomerComplaint: (data: Partial<CustomerComplaint>) => Promise<CustomerComplaint>
  updateCustomerComplaint: (id: string, data: Partial<CustomerComplaint>) => Promise<void>
  deleteCustomerComplaint: (id: string) => Promise<void>
  escalateComplaintToNCR: (id: string) => Promise<void>
}

export const useQualityStore = create<QualityStore>((set) => ({
  qualityPlans: [],
  incomingInspections: [],
  inprocessInspections: [],
  finalInspections: [],
  faiReports: [],
  faiLines: [],
  dimensionReports: [],
  dimensionLines: [],
  instruments: [],
  calibrationPlans: [],
  calibrationHistory: [],
  nonConformanceReports: [],
  customerComplaints: [],
  loading: false,

  fetchQualityPlans: async (params) => {
    const res = await api.getQualityPlans(params)
    set({ qualityPlans: res.data as QualityPlan[] })
  },
  fetchIncomingInspections: async (params) => {
    const res = await api.getIncomingInspections(params)
    set({ incomingInspections: res.data as IncomingInspection[] })
  },
  fetchInprocessInspections: async (params) => {
    const res = await api.getInprocessInspections(params)
    set({ inprocessInspections: res.data as InprocessInspection[] })
  },
  fetchFinalInspections: async (params) => {
    const res = await api.getFinalInspections(params)
    set({ finalInspections: res.data as FinalInspection[] })
  },
  fetchFaiReports: async (params) => {
    const res = await api.getFaiReports(params)
    set({ faiReports: res.data as FAIReport[], faiLines: [] })
  },
  fetchDimensionReports: async (params) => {
    const res = await api.getDimensionReports(params)
    set({ dimensionReports: res.data as DimensionReport[], dimensionLines: [] })
  },
  fetchInstruments: async (params) => {
    const res = await api.getInstruments(params)
    set({ instruments: res.data as Instrument[] })
  },
  fetchCalibrationPlans: async (params) => {
    const res = await api.getCalibrationPlans(params)
    set({ calibrationPlans: res.data as CalibrationPlan[] })
  },

  addQualityPlan: async (data) => {
    const record = await api.createQualityPlan(data)
    set((s) => ({ qualityPlans: [record, ...s.qualityPlans] }))
    return record
  },
  updateQualityPlan: async (id, data) => {
    const record = await api.updateQualityPlan(id, data)
    set((s) => ({ qualityPlans: s.qualityPlans.map((p) => (p.id === id ? record : p)) }))
  },
  deleteQualityPlan: async (id) => {
    await api.deleteQualityPlan(id)
    set((s) => ({ qualityPlans: s.qualityPlans.filter((p) => p.id !== id) }))
  },
  fetchNextQualityPlanId: async () => {
    const { planId } = await api.getNextQualityPlanId()
    return planId
  },

  addIncomingInspection: async (data) => {
    const record = await api.createIncomingInspection(data as Partial<IncomingInspection>)
    set((s) => ({ incomingInspections: [...s.incomingInspections, record] }))
    return record
  },
  updateIncomingInspection: async (id, data) => {
    const record = await api.updateIncomingInspection(id, data)
    set((s) => ({ incomingInspections: s.incomingInspections.map((i) => (i.id === id ? record : i)) }))
  },
  deleteIncomingInspection: async (id) => {
    await api.deleteIncomingInspection(id)
    set((s) => ({ incomingInspections: s.incomingInspections.filter((i) => i.id !== id) }))
  },

  addInprocessInspection: async (data) => {
    const record = await api.createInprocessInspection(data as Partial<InprocessInspection>)
    set((s) => ({ inprocessInspections: [...s.inprocessInspections, record] }))
    return record
  },
  updateInprocessInspection: async (id, data) => {
    const record = await api.updateInprocessInspection(id, data)
    set((s) => ({ inprocessInspections: s.inprocessInspections.map((i) => (i.id === id ? record : i)) }))
  },
  deleteInprocessInspection: async (id) => {
    await api.deleteInprocessInspection(id)
    set((s) => ({ inprocessInspections: s.inprocessInspections.filter((i) => i.id !== id) }))
  },

  addFinalInspection: async (data) => {
    const record = await api.createFinalInspection(data as Partial<FinalInspection>)
    set((s) => ({ finalInspections: [...s.finalInspections, record] }))
    return record
  },
  updateFinalInspection: async (id, data) => {
    const record = await api.updateFinalInspection(id, data)
    set((s) => ({ finalInspections: s.finalInspections.map((i) => (i.id === id ? record : i)) }))
  },
  deleteFinalInspection: async (id) => {
    await api.deleteFinalInspection(id)
    set((s) => ({ finalInspections: s.finalInspections.filter((i) => i.id !== id) }))
  },

  addFAIReport: async (data) => {
    const record = await api.createFaiReport(data as any)
    set((s) => ({ faiReports: [...s.faiReports, record], faiLines: [...s.faiLines, ...((record as any).lines || [])] }))
    return record
  },
  updateFAIReport: async (id, data) => {
    const record = await api.updateFaiReport(id, data as any)
    set((s) => ({ faiReports: s.faiReports.map((r) => (r.id === id ? record : r)) }))
  },
  deleteFAIReport: async (id) => {
    await api.deleteFaiReport(id)
    set((s) => ({ faiReports: s.faiReports.filter((r) => r.id !== id), faiLines: s.faiLines.filter((l) => l.faiReportId !== id) }))
  },

  addDimensionReport: async (data) => {
    const record = await api.createDimensionReport(data as any)
    set((s) => ({ dimensionReports: [...s.dimensionReports, record], dimensionLines: [...s.dimensionLines, ...((record as any).lines || [])] }))
    return record
  },
  updateDimensionReport: async (id, data) => {
    const record = await api.updateDimensionReport(id, data as any)
    set((s) => ({ dimensionReports: s.dimensionReports.map((r) => (r.id === id ? record : r)) }))
  },
  deleteDimensionReport: async (id) => {
    await api.deleteDimensionReport(id)
    set((s) => ({ dimensionReports: s.dimensionReports.filter((r) => r.id !== id), dimensionLines: s.dimensionLines.filter((l) => l.dimensionReportId !== id) }))
  },

  addInstrument: async (data) => {
    const record = await api.createInstrument(data as Partial<Instrument>)
    set((s) => ({ instruments: [...s.instruments, record] }))
    return record
  },
  updateInstrument: async (id, data) => {
    const record = await api.updateInstrument(id, data)
    set((s) => ({ instruments: s.instruments.map((i) => (i.id === id ? record : i)) }))
  },
  deleteInstrument: async (id) => {
    await api.deleteInstrument(id)
    set((s) => ({ instruments: s.instruments.filter((i) => i.id !== id) }))
  },

  addCalibrationPlan: async (data) => {
    const record = await api.createCalibrationPlan(data as Partial<CalibrationPlan>)
    set((s) => ({ calibrationPlans: [...s.calibrationPlans, record] }))
    return record
  },
  updateCalibrationPlan: async (id, data) => {
    const record = await api.updateCalibrationPlan(id, data)
    set((s) => ({ calibrationPlans: s.calibrationPlans.map((c) => (c.id === id ? record : c)) }))
  },
  deleteCalibrationPlan: async (id) => {
    await api.deleteCalibrationPlan(id)
    set((s) => ({ calibrationPlans: s.calibrationPlans.filter((c) => c.id !== id) }))
  },
  fetchCalibrationHistory: async (instrumentId) => {
    const res = await api.getCalibrationHistory(instrumentId)
    set({ calibrationHistory: res as CalibrationHistory[] })
  },
  fetchNonConformanceReports: async (params) => {
    const res = await api.getNonConformanceReports(params)
    set({ nonConformanceReports: res.data as NonConformanceReport[] })
  },
  fetchCustomerComplaints: async (params) => {
    const res = await api.getCustomerComplaints(params)
    set({ customerComplaints: res.data as CustomerComplaint[] })
  },
  addCalibrationRecord: async (instrumentId, data) => {
    const record = await api.createCalibrationRecord(instrumentId, data)
    set((s) => ({
      calibrationHistory: [record, ...s.calibrationHistory],
      calibrationPlans: s.calibrationPlans.map((c) =>
        c.instrumentId === instrumentId
          ? { ...c, lastCalibrationDate: record.calibrationDate, certNo: record.certNo, remarks: record.remarks, certificateUrl: record.certificateUrl, certificateFileName: record.certificateFileName, nextDueDate: record.nextDueDate }
          : c
      ),
    }))
    return record
  },

  addNonConformanceReport: async (data) => {
    const record = await api.createNonConformanceReport(data as Partial<NonConformanceReport>)
    set((s) => ({ nonConformanceReports: [record, ...s.nonConformanceReports] }))
    return record
  },
  updateNonConformanceReport: async (id, data) => {
    const record = await api.updateNonConformanceReport(id, data)
    set((s) => ({ nonConformanceReports: s.nonConformanceReports.map((r) => (r.id === id ? record : r)) }))
  },
  deleteNonConformanceReport: async (id) => {
    await api.deleteNonConformanceReport(id)
    set((s) => ({ nonConformanceReports: s.nonConformanceReports.filter((r) => r.id !== id) }))
  },

  addCustomerComplaint: async (data) => {
    const record = await api.createCustomerComplaint(data as Partial<CustomerComplaint>)
    set((s) => ({ customerComplaints: [...s.customerComplaints, record] }))
    return record
  },
  updateCustomerComplaint: async (id, data) => {
    const record = await api.updateCustomerComplaint(id, data)
    set((s) => ({ customerComplaints: s.customerComplaints.map((c) => (c.id === id ? record : c)) }))
  },
  deleteCustomerComplaint: async (id) => {
    await api.deleteCustomerComplaint(id)
    set((s) => ({ customerComplaints: s.customerComplaints.filter((c) => c.id !== id) }))
  },
  escalateComplaintToNCR: async (id) => {
    const result = await api.escalateComplaintToNCR(id)
    set((s) => ({
      customerComplaints: s.customerComplaints.map((c) => (c.id === id ? result.complaint : c)),
      nonConformanceReports: [result.ncr, ...s.nonConformanceReports],
    }))
  },
}))
