import { create } from 'zustand'
import type { TrainingCategory, TrainingItem, TrainingPlan, TrainingAssignment, TrainingStats, ExternalTraining } from '@/types'
import * as api from '@/lib/api'

interface TrainingStore {
  categories: TrainingCategory[]
  items: TrainingItem[]
  plans: TrainingPlan[]
  assignments: TrainingAssignment[]
  externalTrainings: ExternalTraining[]
  stats: TrainingStats | null
  loading: boolean

  fetchCategories: (params?: Record<string, string>) => Promise<void>
  fetchItems: (params?: Record<string, string>) => Promise<void>
  fetchPlans: (params?: Record<string, string>) => Promise<void>
  fetchAssignments: (params?: Record<string, string>) => Promise<void>
  fetchExternalTrainings: (params?: Record<string, string>) => Promise<void>
  fetchStats: (params?: Record<string, string>) => Promise<void>

  addCategory: (data: Partial<TrainingCategory>) => Promise<TrainingCategory>
  updateCategory: (id: string, data: Partial<TrainingCategory>) => Promise<void>
  deleteCategory: (id: string) => Promise<void>

  addItem: (data: Partial<TrainingItem>) => Promise<TrainingItem>
  updateItem: (id: string, data: Partial<TrainingItem>) => Promise<void>
  deleteItem: (id: string) => Promise<void>

  addPlan: (data: Partial<TrainingPlan> & { items?: { trainingItemId: string; sortOrder?: number; isRequired?: boolean }[] }) => Promise<TrainingPlan>
  updatePlan: (id: string, data: Partial<TrainingPlan> & { items?: { trainingItemId: string; sortOrder?: number; isRequired?: boolean }[] }) => Promise<void>
  deletePlan: (id: string) => Promise<void>

  addAssignment: (data: { trainingPlanId?: string; trainingItemId?: string; userId: string; userName?: string; dueDate?: string }) => Promise<TrainingAssignment>
  updateAssignment: (id: string, data: Partial<TrainingAssignment>) => Promise<void>
  deleteAssignment: (id: string) => Promise<void>

  addExternalTraining: (data: Partial<ExternalTraining>) => Promise<ExternalTraining>
  updateExternalTraining: (id: string, data: Partial<ExternalTraining>) => Promise<void>
  deleteExternalTraining: (id: string) => Promise<void>
}

export const useTrainingStore = create<TrainingStore>((set) => ({
  categories: [],
  items: [],
  plans: [],
  assignments: [],
  externalTrainings: [],
  stats: null,
  loading: false,

  fetchCategories: async (params) => {
    const res = await api.getTrainingCategories(params)
    set({ categories: res.data as TrainingCategory[] })
  },
  fetchItems: async (params) => {
    const res = await api.getTrainingItems(params)
    set({ items: res.data as TrainingItem[] })
  },
  fetchPlans: async (params) => {
    const res = await api.getTrainingPlans(params)
    set({ plans: res.data as TrainingPlan[] })
  },
  fetchAssignments: async (params) => {
    const res = await api.getTrainingAssignments(params)
    set({ assignments: res.data as TrainingAssignment[] })
  },
  fetchExternalTrainings: async (params) => {
    const res = await api.getExternalTrainings(params)
    set({ externalTrainings: (res.data || []) as ExternalTraining[] })
  },
  fetchStats: async (params) => {
    const res = await api.getTrainingStats(params)
    set({ stats: res as TrainingStats })
  },

  addCategory: async (data) => {
    const record = await api.createTrainingCategory(data)
    set((s) => ({ categories: [...s.categories, record] }))
    return record
  },
  updateCategory: async (id, data) => {
    const record = await api.updateTrainingCategory(id, data)
    set((s) => ({ categories: s.categories.map((c) => (c.id === id ? record : c)) }))
  },
  deleteCategory: async (id) => {
    await api.deleteTrainingCategory(id)
    set((s) => ({ categories: s.categories.filter((c) => c.id !== id) }))
  },

  addItem: async (data) => {
    const record = await api.createTrainingItem(data)
    set((s) => ({ items: [...s.items, record] }))
    return record
  },
  updateItem: async (id, data) => {
    const record = await api.updateTrainingItem(id, data)
    set((s) => ({ items: s.items.map((i) => (i.id === id ? record : i)) }))
  },
  deleteItem: async (id) => {
    await api.deleteTrainingItem(id)
    set((s) => ({ items: s.items.filter((i) => i.id !== id) }))
  },

  addPlan: async (data) => {
    const record = await api.createTrainingPlan(data)
    set((s) => ({ plans: [...s.plans, record] }))
    return record
  },
  updatePlan: async (id, data) => {
    const record = await api.updateTrainingPlan(id, data as any)
    set((s) => ({ plans: s.plans.map((p) => (p.id === id ? record : p)) }))
  },
  deletePlan: async (id) => {
    await api.deleteTrainingPlan(id)
    set((s) => ({ plans: s.plans.filter((p) => p.id !== id) }))
  },

  addAssignment: async (data) => {
    const record = await api.createTrainingAssignment(data)
    set((s) => ({ assignments: [...s.assignments, record] }))
    return record
  },
  updateAssignment: async (id, data) => {
    const record = await api.updateTrainingAssignment(id, data)
    set((s) => ({ assignments: s.assignments.map((a) => (a.id === id ? record : a)) }))
  },
  deleteAssignment: async (id) => {
    await api.deleteTrainingAssignment(id)
    set((s) => ({ assignments: s.assignments.filter((a) => a.id !== id) }))
  },

  addExternalTraining: async (data) => {
    const record = await api.createExternalTraining(data)
    set((s) => ({ externalTrainings: [record, ...s.externalTrainings] }))
    return record
  },
  updateExternalTraining: async (id, data) => {
    const record = await api.updateExternalTraining(id, data)
    set((s) => ({ externalTrainings: s.externalTrainings.map((e) => (e.id === id ? record : e)) }))
  },
  deleteExternalTraining: async (id) => {
    await api.deleteExternalTraining(id)
    set((s) => ({ externalTrainings: s.externalTrainings.filter((e) => e.id !== id) }))
  },
}))