import axios, { AxiosError, AxiosResponse, InternalAxiosRequestConfig } from 'axios'
import type { Vendor, OrderRegister, PurchaseOrder, MaterialInward, QuarantineReview, Batch, BatchTraceability, DeliveryChallan, Customer, DispatchDetail, ClosedChallanDetail, ProcessInventoryItem, POTerm, InventoryAllocation, ApiResponse, SalesCustomer, PurchaseInward, Quotation, CustomerOrder, WorkOrder, SaleInvoice, SaleInvoiceLine, ProductDetail, Project, ProjectInput, PartDetail, BOM, SubAssembly, SubAssemblyInput, EngineeringChangeNote, EngineeringChangeNoteInput, ProcessDetail, ProcessMachineMapping, RouteCard, RouteCardLine, MachineSchedule, LogEntry, FixtureDetail, ProductionBatch, Tool, MachineDetail, PlannedMaintenance, MaintenanceDetail, SparesManagement, QualityPlan, QualityPlanLine, IncomingInspection, InprocessInspection, FinalInspection, FGCredit, TraceabilityReport, FAIReport, FAIIndexPart, FAIMaterialProcess, FAILine, DimensionReport, DimensionLine, Instrument, CalibrationPlan, CalibrationHistory, NonConformanceReport, CustomerComplaint, PreventiveAction, EightDReport, StockRegister, Location, MaterialIssue, MaterialReturn, MaterialReturnedNote, MaterialRequirement, RejectionReturn, RmPicklistIssueDetails, RmPicklistIssueRowInput, RmPicklistDeliveryChallan, RmPicklistDeliveryChallanInput, SupplierScope, CustomerSegment, NameConfiguration, DocumentSeries, MachineType, Unit, MaterialStats, SalesStats, EngineeringStats, ProductionStats, QualityStats, TrainingCategory, TrainingItem, TrainingPlan, TrainingAssignment, TrainingRecord, TrainingStats, ExternalTraining, SaveQuotationPayload, SaveCustomerOrderPayload, NotificationPreference, InAppNotificationFeed, DataWipeInfo, BackupConfigInfo, BackupInfo, StockShortage, LastPurchase, Company, CompanyBranding, SkillMatrixField, SkillMatrix, Competency, StockShortageGroups, OutsourcingOrder, OutsourcingInward, LastOutsourcingPurchase, VendorStockGroup, VendorStockVendor, DesignInputReport, DesignInputReportInput, DesignPlanReview, DesignPlanReviewInput, DesignOutputDocument, DesignOutputDocumentInput } from '@/types'

export interface UserOption {
  id: string
  firstName: string
  lastName: string
  email: string
  employeeCode: string | null
  level?: string | null
  role?: { name: string } | null
  department?: { name: string } | null
}

export const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1',
  headers: { 'Content-Type': 'application/json' },
})

api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  if (typeof window !== 'undefined') {
    const token = localStorage.getItem('accessToken')
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
    const plantId = localStorage.getItem('activePlantId')
    if (plantId && plantId !== 'all') {
      config.headers['X-Plant-Id'] = plantId
    }
  }
  return config
})

let refreshPromise: Promise<string> | null = null
let redirectingToLogin = false

function clearAuthAndRedirect() {
  if (typeof window === 'undefined') return
  localStorage.removeItem('accessToken')
  localStorage.removeItem('refreshToken')
  localStorage.removeItem('user')
  localStorage.removeItem('activePlantId')
  window.dispatchEvent(new CustomEvent('auth:logout'))
  if (!redirectingToLogin && !window.location.pathname.startsWith('/login')) {
    redirectingToLogin = true
    window.location.href = '/login'
  }
}

function syncUserAfterRefresh(accessToken: string) {
  void axios.get(`${api.defaults.baseURL}/auth/me`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  }).then((res: AxiosResponse) => {
    const fresh = res.data?.data
    if (!fresh?.permissions || typeof window === 'undefined') return
    const prev = JSON.parse(localStorage.getItem('user') || 'null') || {}
    const merged = { ...prev, ...fresh }
    localStorage.setItem('user', JSON.stringify(merged))
    window.dispatchEvent(new CustomEvent('auth:user-updated', { detail: merged }))
  }).catch(() => {})
}

function refreshAccessToken(): Promise<string> {
  if (refreshPromise) return refreshPromise
  const refreshToken = localStorage.getItem('refreshToken')
  if (!refreshToken) return Promise.reject(new Error('No refresh token'))
  const promise = axios.post(`${api.defaults.baseURL}/auth/refresh-token`, { refreshToken })
    .then((res: AxiosResponse) => {
      const accessToken = res.data?.data?.accessToken
      if (!accessToken) throw new Error('No access token returned')
      localStorage.setItem('accessToken', accessToken)
      syncUserAfterRefresh(accessToken)
      return accessToken as string
    })
    .finally(() => {
      refreshPromise = null
    })
  refreshPromise = promise
  return promise
}

api.interceptors.response.use(
  (res: AxiosResponse) => res,
  async (error: AxiosError) => {
    const status = error.response?.status
    if (status === 502 || status === 503 || status === 504) {
      const body = error.response?.data as { message?: string } | undefined
      error.message = body?.message || 'Service is temporarily unavailable. Please try again shortly.'
      if (error.response && !error.response.data) {
        error.response.data = { success: false, message: error.message }
      } else if (error.response && typeof error.response.data === 'object' && error.response.data) {
        const data = error.response.data as Record<string, unknown>
        if (!data.message) data.message = error.message
      }
    }
    // Licence enforcement (licence.md #18): 403/503 with a licence code →
    // record the reason + land on /license. Dynamic import keeps the store
    // cycle-free (licenseStore imports this module).
    if ((status === 403 || status === 503) && typeof window !== 'undefined') {
      const errBody = error.response?.data as
        | { code?: string; message?: string; requiredFeature?: string }
        | undefined
      if (errBody?.code) {
        const licenseMod = await import('@/store/licenseStore')
        if (licenseMod.isLicenseCode(errBody.code)) {
          const store = licenseMod.useLicenseStore.getState()
          store.setBlock(errBody.code, errBody.message || null, errBody.requiredFeature || null)
          // Hard redirect only for licence-validity / seat blocks. A feature
          // 403 (module not in plan) must never hijack the SPA — it fires on
          // ambient calls too (dashboard stats, notifications poll, images);
          // the Sidebar already hides un-entitled modules.
          const alreadyThere = window.location.pathname.startsWith('/license')
          if (
            licenseMod.isRedirectCode(errBody.code) &&
            !alreadyThere &&
            store.status?.enforced !== false
          ) {
            window.location.assign('/license')
          }
        }
      }
    }
    const originalRequest = error.config as InternalAxiosRequestConfig & { _retry?: boolean }
    if (error.response?.status === 401 && !originalRequest._retry && typeof window !== 'undefined') {
      originalRequest._retry = true
      if (!localStorage.getItem('refreshToken')) {
        clearAuthAndRedirect()
        return Promise.reject(error)
      }
      try {
        const newAccessToken = await refreshAccessToken()
        originalRequest.headers.Authorization = `Bearer ${newAccessToken}`
        return api(originalRequest)
      } catch {
        clearAuthAndRedirect()
      }
    }
    return Promise.reject(error)
  }
)

export async function login(email: string, password: string) {
  const { data } = await api.post('/auth/login', { email, password })
  return data.data as import('@/types').LoginResult
}

export async function register(payload: {
  email: string; password: string; firstName: string; lastName: string;
  employeeCode?: string; departmentId: string; roleId: string
}) {
  const { data } = await api.post('/auth/register', payload)
  return data.data as { accessToken: string; refreshToken: string; user: import('@/types').User }
}

export async function otpSend(email: string) {
  const { data } = await api.post('/auth/otp-send', { email })
  return data
}

export async function otpLogin(email: string, otp: string) {
  const { data } = await api.post('/auth/otp-login', { email, otp })
  return data.data as import('@/types').LoginResult
}

export async function changePassword(changeToken: string, newPassword: string) {
  const { data } = await api.post('/auth/change-password', { changeToken, newPassword })
  return data.data as { success: boolean }
}

export async function getMe() {
  const { data } = await api.get('/auth/me')
  return data.data as import('@/types').User & { permissions: string[] }
}

export async function updateTheme(themeMode: string, themeColor: string) {
  const me = await getMe()
  const { data } = await api.patch(`/auth/users/${me.id}/theme`, { themeMode, themeColor })
  return data.data
}

export async function updateMe(payload: {
  firstName?: string
  lastName?: string
  employeeCode?: string
  dateOfBirth?: string
  avatarUrl?: string
  aboutMe?: string
}) {
  const { data } = await api.put('/auth/me', payload)
  return data.data as import('@/types').User
}

export async function uploadAvatar(blob: Blob, fileName = 'avatar.jpg') {
  const formData = new FormData()
  formData.append('file', blob, fileName)
  const { data } = await api.post('/files/upload', formData, {
    headers: { 'Content-Type': undefined },
  })
  return data.data as { url: string; key: string }
}

export async function uploadFile(file: File) {
  const formData = new FormData()
  formData.append('file', file)
  const { data } = await api.post('/files/upload', formData, {
    headers: { 'Content-Type': undefined },
  })
  const uploaded = data.data as { id: string; originalName: string; key: string; mimetype: string; size: number | string; url: string }
  return { ...uploaded, size: Number(uploaded.size) }
}

export async function getUsers(params?: Record<string, string>) {
  const { data } = await api.get('/auth/users', { params })
  return data as import('@/types').ApiResponse<import('@/types').User[]>
}

export async function getUser(id: string) {
  const { data } = await api.get(`/auth/users/${id}`)
  return data.data as import('@/types').User
}

export async function createUser(payload: Partial<import('@/types').User> & { email: string; firstName: string; lastName: string; departmentId: string; roleId: string; password?: string; permissionIds?: string[]; permissionActions?: import('@/types').PermissionAction[]; plantIds?: string[]; primaryPlantId?: string | null }) {
  const { data } = await api.post('/auth/users', payload)
  return data.data as import('@/types').User & { temporaryPassword?: string; mustChangePassword?: boolean }
}

export async function updateUser(id: string, payload: Partial<import('@/types').User>) {
  const { data } = await api.put(`/auth/users/${id}`, payload)
  return data.data as import('@/types').User
}

export async function deleteUser(id: string) {
  await api.delete(`/auth/users/${id}`)
}

export async function toggleUserStatus(id: string) {
  const { data } = await api.patch(`/auth/users/${id}/status`)
  return data.data as import('@/types').User
}

export async function getDepartments() {
  const { data } = await api.get('/auth/departments')
  return (data?.data ?? []) as import('@/types').Department[]
}

export async function getDepartment(id: string) {
  const { data } = await api.get(`/auth/departments/${id}`)
  return data.data as import('@/types').Department
}

export async function createDepartment(payload: { name: string; slug: string; description?: string | null }) {
  const { data } = await api.post('/auth/departments', payload)
  return data.data as import('@/types').Department
}

export async function updateDepartment(id: string, payload: Partial<import('@/types').Department>) {
  const { data } = await api.put(`/auth/departments/${id}`, payload)
  return data.data as import('@/types').Department
}

export async function deleteDepartment(id: string) {
  await api.delete(`/auth/departments/${id}`)
}

export async function toggleDepartmentStatus(id: string) {
  const { data } = await api.patch(`/auth/departments/${id}/status`)
  return data.data as import('@/types').Department
}

export async function getRoles() {
  const { data } = await api.get('/auth/roles')
  return (data?.data ?? []) as import('@/types').Role[]
}

/* Lightweight permission-free pickers (any authenticated user) */
export async function getRoleOptions() {
  const { data } = await api.get('/auth/roles/options')
  return data.data as { id: string; name: string; slug: string }[]
}

export async function getUserOptions() {
  const { data } = await api.get('/auth/users/options')
  return data.data as UserOption[]
}

export async function getUserOptionsByPermission(permission: string) {
  const { data } = await api.get('/auth/users/options', { params: { permission } })
  return data.data as UserOption[]
}

export async function getDepartmentOptions() {
  const { data } = await api.get('/auth/departments/options')
  return data.data as { id: string; name: string; slug: string }[]
}

export async function getPlants(params?: Record<string, string>) {
  const { data } = await api.get('/auth/plants', { params })
  return data as import('@/types').ApiResponse<import('@/types').Plant[]>
}

export async function getPlantOptions() {
  const { data } = await api.get('/auth/plants/options')
  return data.data as import('@/types').Plant[]
}

export async function getPlant(id: string) {
  const { data } = await api.get(`/auth/plants/${id}`)
  return data.data as import('@/types').Plant
}

export async function createPlant(payload: Partial<import('@/types').Plant>) {
  const { data } = await api.post('/auth/plants', payload)
  return data.data as import('@/types').Plant
}

export async function updatePlant(id: string, payload: Partial<import('@/types').Plant>) {
  const { data } = await api.put(`/auth/plants/${id}`, payload)
  return data.data as import('@/types').Plant
}

export async function deletePlant(id: string) {
  await api.delete(`/auth/plants/${id}`)
}

export async function togglePlantStatus(id: string) {
  const { data } = await api.patch(`/auth/plants/${id}/status`)
  return data.data as import('@/types').Plant
}

export async function getUserPlantAccess(id: string) {
  const { data } = await api.get(`/auth/users/${id}/plants`)
  return data.data as { plants: import('@/types').Plant[]; plantIds: string[]; primaryPlantId: string | null; assignments: import('@/types').PlantAssignment[]; scheduledAssignments: import('@/types').PlantAssignment[] }
}

export async function updateUserPlants(id: string, payload: { plantIds: string[]; primaryPlantId?: string | null; effectiveAt?: string | null; reason?: string | null }) {
  const { data } = await api.put(`/auth/users/${id}/plants`, payload)
  return data.data as { plants: import('@/types').Plant[]; plantIds: string[]; primaryPlantId: string | null; assignments: import('@/types').PlantAssignment[]; scheduledAssignments: import('@/types').PlantAssignment[] }
}

export async function cancelScheduledUserPlants(id: string) {
  const { data } = await api.delete(`/auth/users/${id}/plants/scheduled`)
  return data.data as { plants: import('@/types').Plant[]; plantIds: string[]; primaryPlantId: string | null; assignments: import('@/types').PlantAssignment[]; scheduledAssignments: import('@/types').PlantAssignment[] }
}

export async function getRole(id: string) {
  const { data } = await api.get(`/auth/roles/${id}`)
  return data.data as import('@/types').Role
}

export async function createRole(payload: { name: string; slug: string; description?: string | null; departmentId: string; permissionIds?: string[] }) {
  const { data } = await api.post('/auth/roles', payload)
  return data.data as import('@/types').Role
}

export async function updateRole(id: string, payload: Partial<import('@/types').Role> & { permissionIds?: string[] }) {
  const { data } = await api.put(`/auth/roles/${id}`, payload)
  return data.data as import('@/types').Role
}

export async function deleteRole(id: string) {
  await api.delete(`/auth/roles/${id}`)
}

export async function toggleRoleStatus(id: string) {
  const { data } = await api.patch(`/auth/roles/${id}/status`)
  return data.data as import('@/types').Role
}

export async function getPermissions() {
  const { data } = await api.get('/auth/permissions')
  return data.data as import('@/types').Permission[]
}

export async function getPermissionModules() {
  const { data } = await api.get('/auth/permissions/modules')
  return data.data as string[]
}

export async function getModulesWithActions() {
  const { data } = await api.get('/auth/permissions/modules-with-actions')
  return data.data as import('@/types').PermissionGroup[]
}

export async function createPermissionModule(payload: { module: string; headline?: string | null; actions: string[]; description?: string | null }) {
  const { data } = await api.post('/auth/permissions/module', payload)
  return data.data as import('@/types').Permission[]
}

export async function getPermission(id: string) {
  const { data } = await api.get(`/auth/permissions/${id}`)
  return data.data as import('@/types').Permission
}

export async function createPermission(payload: { name: string; slug: string; module: string; feature?: string | null; headline?: string | null; description?: string | null }) {
  const { data } = await api.post('/auth/permissions', payload)
  return data.data as import('@/types').Permission
}

export async function updatePermission(id: string, payload: Partial<import('@/types').Permission>) {
  const { data } = await api.put(`/auth/permissions/${id}`, payload)
  return data.data as import('@/types').Permission
}

export async function deletePermission(id: string) {
  await api.delete(`/auth/permissions/${id}`)
}

export async function updateUserPermissions(id: string, payload: { permissionActions: import('@/types').PermissionAction[] } | string[]) {
  const body = Array.isArray(payload) ? { permissionActions: payload.map(p => typeof p === 'string' ? { permissionId: p, canView: true, canCreate: true, canEdit: true, canDelete: true } : p) } : payload
  const { data } = await api.put(`/auth/users/${id}/permissions`, body)
  return data.data as import('@/types').User
}

export async function getUserPermissionActions(id: string) {
  const { data } = await api.get(`/auth/users/${id}/permission-actions`)
  return data.data as import('@/types').UserPermissionActions
}

export async function getUpcomingBirthdays() {
  const { data } = await api.get('/auth/users/birthdays/upcoming')
  return (data?.data ?? []) as (import('@/types').User & { daysUntilBirthday: number })[]
}

export async function getTodayBirthdays() {
  const { data } = await api.get('/auth/today-birthdays')
  return (data?.data ?? []) as import('@/types').User[]
}

export async function getAbsentToday() {
  const { data } = await api.get('/auth/absent-today')
  return (data?.data ?? []) as import('@/types').User[]
}

export async function getLoggedInToday() {
  const { data } = await api.get('/auth/logged-in-today')
  return (data?.data ?? []) as import('@/types').User[]
}

export async function logout() {
  const { data } = await api.post('/auth/logout')
  return data
}

export async function getLoginLogs(params?: { date?: string; departmentId?: string; search?: string; limit?: number }) {
  const { data } = await api.get('/auth/login-logs', { params })
  return data.data as {
    id: string; userId: string; email: string; ipAddress: string | null;
    userAgent: string | null; loginMethod: string; createdAt: string; logoutAt: string | null;
    user: { firstName: string; lastName: string; email: string; employeeCode: string | null; department: { id: string; name: string; slug: string } | null } | null
  }[]
}

export interface ActivityLogUser {
  id: string
  firstName: string
  lastName: string
  email: string
  employeeCode: string | null
  isActive: boolean
  department: { id: string; name: string; slug: string } | null
  role: { id: string; name: string; slug: string } | null
}

export interface ActivityLogRow {
  id: string
  userId: string | null
  roleSlug: string | null
  departmentId: string | null
  plantId: string | null
  service: string
  module: string
  action: string
  method: string
  path: string
  statusCode: number | null
  success: boolean
  durationMs: number | null
  ipAddress: string | null
  userAgent: string | null
  sessionId: string | null
  requestId: string | null
  details: { query?: Record<string, string> } | null
  occurredAt: string
  user: { id: string; firstName: string; lastName: string; email: string; employeeCode: string | null; department: { id: string; name: string; slug: string } | null; role: { id: string; name: string; slug: string } | null } | null
}

export async function getActivityLogs(params?: {
  userId?: string; dateFrom?: string; dateTo?: string; module?: string;
  action?: string; result?: string; search?: string; page?: number; limit?: number
}) {
  const { data } = await api.get('/auth/activity-logs', { params })
  return {
    logs: (data.data ?? []) as ActivityLogRow[],
    total: Number(data.meta?.total ?? 0),
    page: Number(data.meta?.page ?? params?.page ?? 1),
    limit: Number(data.meta?.limit ?? params?.limit ?? 25),
  }
}

export async function getActivityLogUsers() {
  const { data } = await api.get('/auth/activity-logs/users')
  return (data.data ?? []) as ActivityLogUser[]
}

export async function resetUserPassword(id: string, password?: string) {
  const { data } = await api.patch(`/auth/users/${id}/reset-password`, password ? { password } : {})
  return data.data as import('@/types').User & { temporaryPassword?: string; mustChangePassword?: boolean }
}

export async function togglePermissionStatus(id: string) {
  const { data } = await api.patch(`/auth/permissions/${id}/status`)
  return data.data as import('@/types').Permission
}

export async function getStorageConfigs() {
  const { data } = await api.get('/auth/admin/storage-config')
  return data.data as StorageConfigItem[]
}

export async function createStorageConfig(payload: { provider: string; config: Record<string, string>; isActive?: boolean }) {
  const { data } = await api.post('/auth/admin/storage-config', payload)
  return data.data as StorageConfigItem
}

export async function toggleStorageConfig(id: string) {
  const { data } = await api.patch(`/auth/admin/storage-config/${id}/toggle`)
  return data.data as StorageConfigItem
}

export async function deleteStorageConfig(id: string) {
  await api.delete(`/auth/admin/storage-config/${id}`)
}

export async function testStorageConfig(payload: { provider: string; config: Record<string, string> }) {
  const { data } = await api.post('/auth/admin/storage-config/test', payload)
  return data
}

interface StorageConfigItem {
  id: string
  provider: string
  config: Record<string, string>
  isActive: boolean
  createdAt: string
}

export async function getVendors(params?: Record<string, string>) {
  const { data } = await api.get('/materials/vendors', { params })
  return data as ApiResponse<Vendor[]>
}

export async function getVendor(id: string) {
  const { data } = await api.get(`/materials/vendors/${id}`)
  return data.data as Vendor
}

export async function createVendor(payload: Partial<Vendor>) {
  const { data } = await api.post('/materials/vendors', payload)
  return data.data as Vendor
}

export async function updateVendor(id: string, payload: Partial<Vendor>) {
  const { data } = await api.put(`/materials/vendors/${id}`, payload)
  return data.data as Vendor
}

export async function deleteVendor(id: string) {
  await api.delete(`/materials/vendors/${id}`)
}

export async function getOrderRegisters(params?: Record<string, string>) {
  const { data } = await api.get('/materials/order-register', { params })
  return data as ApiResponse<OrderRegister[]>
}

export async function getOrderRegister(id: string) {
  const { data } = await api.get(`/materials/order-register/${id}`)
  return data.data as OrderRegister
}

export async function createOrderRegister(payload: Partial<OrderRegister>) {
  const { data } = await api.post('/materials/order-register', payload)
  return data.data as OrderRegister
}

export async function updateOrderRegister(id: string, payload: Partial<OrderRegister>) {
  const { data } = await api.put(`/materials/order-register/${id}`, payload)
  return data.data as OrderRegister
}

export async function cancelOrderRegister(id: string) {
  const { data } = await api.patch(`/materials/order-register/${id}/cancel`)
  return data.data as OrderRegister
}

export async function closeOrderRegister(id: string) {
  const { data } = await api.patch(`/materials/order-register/${id}/close`)
  return data.data as OrderRegister
}

export async function deleteOrderRegister(id: string) {
  await api.delete(`/materials/order-register/${id}`)
}

export async function getPurchaseOrders(params?: Record<string, string>) {
  const { data } = await api.get('/materials/purchase-orders', { params })
  return data as ApiResponse<PurchaseOrder[]>
}

export async function getPurchaseOrder(id: string) {
  const { data } = await api.get(`/materials/purchase-orders/${id}`)
  return data.data as PurchaseOrder
}

export async function getLastPurchases(partNumbers: string[], excludePoId?: string | null) {
  const { data } = await api.get('/materials/purchase-orders/last-purchase', {
    params: { partNumbers: partNumbers.join(','), ...(excludePoId ? { excludePoId } : {}) },
  })
  return data.data as LastPurchase[]
}

export async function createPurchaseOrder(payload: Partial<PurchaseOrder>) {
  const { data } = await api.post('/materials/purchase-orders', payload)
  return data.data as PurchaseOrder
}

export async function updatePurchaseOrder(id: string, payload: Partial<PurchaseOrder>) {
  const { data } = await api.put(`/materials/purchase-orders/${id}`, payload)
  return data.data as PurchaseOrder
}

export async function approvePurchaseOrder(id: string) {
  const { data } = await api.patch(`/materials/purchase-orders/${id}/approve`)
  return data.data as PurchaseOrder
}

export interface PurchaseOrderPaymentInput {
  paymentType: 'advance' | 'full' | 'balance'
  amount: number
  paymentDate?: string | null
  reference?: string | null
  notes?: string | null
}

export async function recordPurchaseOrderPayment(id: string, payload: PurchaseOrderPaymentInput) {
  const { data } = await api.post(`/materials/purchase-orders/${id}/payments`, payload)
  return data.data as PurchaseOrder
}

export async function getPurchaseOrderPayments(id: string) {
  const { data } = await api.get(`/materials/purchase-orders/${id}/payments`)
  return data.data as Array<Record<string, unknown>>
}

export async function amendPurchaseOrder(id: string, payload: Partial<PurchaseOrder>) {
  const { data } = await api.patch(`/materials/purchase-orders/${id}/amend`, payload)
  return data.data as PurchaseOrder
}

export async function trackPurchaseOrder(id: string) {
  const { data } = await api.patch(`/materials/purchase-orders/${id}/track`)
  return data.data as { id: string; status: string }
}

export async function deletePurchaseOrder(id: string) {
  await api.delete(`/materials/purchase-orders/${id}`)
}

export async function getMaterialInward(params?: Record<string, string>) {
  const { data } = await api.get('/materials/material-inward', { params })
  return data as ApiResponse<MaterialInward[]>
}

export async function getMaterialInwardRecord(id: string) {
  const { data } = await api.get(`/materials/material-inward/${id}`)
  return data.data as MaterialInward
}

export async function createMaterialInward(payload: Partial<MaterialInward>) {
  const { data } = await api.post('/materials/material-inward', payload)
  return data.data as MaterialInward
}

export async function updateMaterialInward(id: string, payload: Partial<MaterialInward>) {
  const { data } = await api.put(`/materials/material-inward/${id}`, payload)
  return data.data as MaterialInward
}

export async function closeMaterialInward(id: string) {
  const { data } = await api.patch(`/materials/material-inward/${id}/close`)
  return data.data as MaterialInward
}

export async function deleteMaterialInward(id: string) {
  await api.delete(`/materials/material-inward/${id}`)
}

export async function getPurchaseInwardList(params?: Record<string, string>) {
  const { data } = await api.get('/materials/purchase-inward', { params })
  return data as ApiResponse<PurchaseInward[]>
}

export async function createPurchaseInward(payload: {
  purchaseOrderId: string
  supplierId?: string | null
  supplierName: string
  orderNumber: string
  dcReference?: string | null
  dcDate?: string | null
  notes?: string | null
  lines: { purchaseOrderLineId?: string | null; partNumber?: string | null; description?: string | null; revision?: string | null; quantityOrdered?: number | null; quantityReceived: number; unit?: string | null; requiredDate?: string | null }[]
}) {
  const { data } = await api.post('/materials/purchase-inward', payload)
  return data.data as PurchaseInward
}

export async function updatePurchaseInward(id: string, payload: Partial<Parameters<typeof createPurchaseInward>[0]>) {
  const { data } = await api.put(`/materials/purchase-inward/${id}`, payload)
  return data.data as PurchaseInward
}

export async function deletePurchaseInward(id: string) {
  await api.delete(`/materials/purchase-inward/${id}`)
}

export async function getOutsourcingOrders(params?: Record<string, string>) {
  const { data } = await api.get('/materials/outsourcing-orders', { params })
  return data as ApiResponse<OutsourcingOrder[]>
}

export async function getOutsourcingRmPicklist(params?: Record<string, string>) {
  const { data } = await api.get('/materials/outsourcing-orders/rm-picklist', { params })
  return data as ApiResponse<OutsourcingOrder[]>
}

export async function getOutsourcingOrder(id: string) {
  const { data } = await api.get(`/materials/outsourcing-orders/${id}`)
  return data.data as OutsourcingOrder
}

export async function createOutsourcingOrder(payload: Record<string, unknown>) {
  const { data } = await api.post('/materials/outsourcing-orders', payload)
  return data.data as OutsourcingOrder
}

export async function updateOutsourcingOrder(id: string, payload: Record<string, unknown>) {
  const { data } = await api.put(`/materials/outsourcing-orders/${id}`, payload)
  return data.data as OutsourcingOrder
}

export async function approveOutsourcingOrder(id: string) {
  const { data } = await api.patch(`/materials/outsourcing-orders/${id}/approve`)
  return data.data as OutsourcingOrder
}

export async function deleteOutsourcingOrder(id: string) {
  await api.delete(`/materials/outsourcing-orders/${id}`)
}

export async function getLastOutsourcingPurchases(subAssemblyIds: string[], excludeOrderId?: string | null) {
  const { data } = await api.get('/materials/outsourcing-orders/last-purchase', {
    params: { subAssemblyIds: subAssemblyIds.join(','), ...(excludeOrderId ? { excludeOrderId } : {}) },
  })
  return data.data as LastOutsourcingPurchase[]
}

export async function getOutsourcingInwards(params?: Record<string, string>) {
  const { data } = await api.get('/materials/outsourcing-inwards', { params })
  return data as ApiResponse<OutsourcingInward[]>
}

export async function getOutsourcingInward(id: string) {
  const { data } = await api.get(`/materials/outsourcing-inwards/${id}`)
  return data.data as OutsourcingInward
}

export async function createOutsourcingInward(payload: {
  outsourcingOrderId: string
  supplierId?: string | null
  supplierName: string
  orderNumber: string
  dcReference?: string | null
  dcDate?: string | null
  status?: string | null
  notes?: string | null
  lines: {
    outsourcingOrderLineId: string
    productId?: string | null
    productNo?: string | null
    productName?: string | null
    subAssemblyId?: string | null
    subAssemblyCode?: string | null
    subAssemblyName?: string | null
    description?: string | null
    revision?: string | null
    quantityOrdered?: number | null
    quantityReceived: number
    unit?: string | null
    requiredDate?: string | null
  }[]
}) {
  const { data } = await api.post('/materials/outsourcing-inwards', payload)
  return data.data as OutsourcingInward
}

export async function updateOutsourcingInward(id: string, payload: Partial<Parameters<typeof createOutsourcingInward>[0]>) {
  const { data } = await api.put(`/materials/outsourcing-inwards/${id}`, payload)
  return data.data as OutsourcingInward
}

export async function deleteOutsourcingInward(id: string) {
  await api.delete(`/materials/outsourcing-inwards/${id}`)
}

export interface InspectionLinePayload {
  purchaseInwardLineId: string
  quantityAccepted: number
  quantityRejected: number
  rejectionReason?: string | null
}

export async function inspectPurchaseInward(id: string, payload: { inspectedBy: string; lines: InspectionLinePayload[] }) {
  const { data } = await api.patch(`/materials/purchase-inward/${id}/inspection`, payload)
  return data.data as PurchaseInward
}

export interface OutsourcingInspectionLinePayload {
  outsourcingInwardLineId: string
  quantityAccepted: number
  quantityRejected: number
  rejectionReason?: string | null
}

export async function inspectOutsourcingInward(id: string, payload: { inspectedBy: string; lines: OutsourcingInspectionLinePayload[] }) {
  const { data } = await api.patch(`/materials/outsourcing-inwards/${id}/inspection`, payload)
  return data.data as OutsourcingInward
}

export async function returnPurchaseInwardLines(id: string, payload: { returnedBy: string; lines: { purchaseInwardLineId: string; denote: string; quantityReturned: number; reason?: string | null }[] }) {
  const { data } = await api.post(`/materials/purchase-inward/${id}/return`, payload)
  return data.data as PurchaseInward
}

export async function getQuarantineReviews(params?: Record<string, string>) {
  const { data } = await api.get('/materials/quarantine-review', { params })
  return data as ApiResponse<QuarantineReview[]>
}

export async function getQuarantineReview(id: string) {
  const { data } = await api.get(`/materials/quarantine-review/${id}`)
  return data.data as QuarantineReview
}

export async function releaseQuarantine(id: string) {
  const { data } = await api.patch(`/materials/quarantine-review/${id}/release`)
  return data.data as QuarantineReview
}

export async function rejectQuarantine(id: string) {
  const { data } = await api.patch(`/materials/quarantine-review/${id}/reject`)
  return data.data as QuarantineReview
}

export async function getBatches(params?: Record<string, string>) {
  const { data } = await api.get('/materials/batch-management', { params })
  return data as ApiResponse<Batch[]>
}

export async function getBatch(id: string) {
  const { data } = await api.get(`/materials/batch-management/${id}`)
  return data.data as Batch
}

export async function createBatch(payload: Partial<Batch>) {
  const { data } = await api.post('/materials/batch-management', payload)
  return data.data as Batch
}

export async function updateBatch(id: string, payload: Partial<Batch>) {
  const { data } = await api.put(`/materials/batch-management/${id}`, payload)
  return data.data as Batch
}

export async function splitBatch(id: string, payload: { childQuantity: number; childBatchNumber: string; description?: string; remarks?: string }) {
  const { data } = await api.post(`/materials/batch-management/${id}/split`, payload)
  return data.data as { parentId: string; childBatch: Batch }
}

export async function closeBatch(id: string) {
  const { data } = await api.patch(`/materials/batch-management/${id}/close`)
  return data.data as Batch
}

export async function deleteBatch(id: string) {
  await api.delete(`/materials/batch-management/${id}`)
}

export async function searchBatchTraceability(params?: Record<string, string>) {
  const { data } = await api.get('/materials/batch-traceability', { params })
  return data as ApiResponse<BatchTraceability[]>
}

export async function getBatchTraceability(id: string) {
  const { data } = await api.get(`/materials/batch-traceability/${id}`)
  return data.data as BatchTraceability
}

export async function getDeliveryChallans(params?: Record<string, string>) {
  const { data } = await api.get('/materials/delivery-challans', { params })
  return data as ApiResponse<DeliveryChallan[]>
}

export async function getDeliveryChallan(id: string) {
  const { data } = await api.get(`/materials/delivery-challans/${id}`)
  return data.data as DeliveryChallan
}

export async function createDeliveryChallan(payload: Partial<DeliveryChallan>) {
  const { data } = await api.post('/materials/delivery-challans', payload)
  return data.data as DeliveryChallan
}

export async function updateDeliveryChallan(id: string, payload: Partial<DeliveryChallan>) {
  const { data } = await api.put(`/materials/delivery-challans/${id}`, payload)
  return data.data as DeliveryChallan
}

export async function closeDeliveryChallan(id: string) {
  const { data } = await api.patch(`/materials/delivery-challans/${id}/close`)
  return data.data as DeliveryChallan
}

export async function matchDeliveryChallanToPO(id: string, payload: { purchaseOrderId: string }) {
  const { data } = await api.patch(`/materials/delivery-challans/${id}/match-po`, payload)
  return data.data as DeliveryChallan
}

export async function deleteDeliveryChallan(id: string) {
  await api.delete(`/materials/delivery-challans/${id}`)
}

export async function getInventoryAllocations(params?: Record<string, string>) {
  const { data } = await api.get('/materials/inventory-allocation', { params })
  return data as ApiResponse<InventoryAllocation[]>
}

export async function getInventoryAllocation(id: string) {
  const { data } = await api.get(`/materials/inventory-allocation/${id}`)
  return data.data as InventoryAllocation
}

export async function createInventoryAllocation(payload: Partial<InventoryAllocation>) {
  const { data } = await api.post('/materials/inventory-allocation', payload)
  return data.data as InventoryAllocation
}

export async function updateInventoryAllocation(id: string, payload: Partial<InventoryAllocation>) {
  const { data } = await api.put(`/materials/inventory-allocation/${id}`, payload)
  return data.data as InventoryAllocation
}

export async function deleteInventoryAllocation(id: string) {
  await api.delete(`/materials/inventory-allocation/${id}`)
}

/* ─────────── CUSTOMERS ─────────── */

export async function getCustomers(params?: Record<string, string>) {
  const { data } = await api.get('/materials/customers', { params })
  return data as ApiResponse<Customer[]>
}

export async function getCustomer(id: string) {
  const { data } = await api.get(`/materials/customers/${id}`)
  return data.data as Customer
}

/* ─────────── DISPATCH DETAILS ─────────── */

export async function getDispatchDetails(params?: Record<string, string>) {
  const { data } = await api.get('/materials/dispatch-details', { params })
  return data as ApiResponse<DispatchDetail[]>
}

/* ─────────── CLOSED CHALLAN DETAILS ─────────── */

export async function getClosedChallanDetails(params?: Record<string, string>) {
  const { data } = await api.get('/materials/closed-challan-details', { params })
  return data as ApiResponse<ClosedChallanDetail[]>
}

/* ─────────── PROCESS INVENTORY ─────────── */

export async function getProcessInventory(params?: Record<string, string>) {
  const { data } = await api.get('/materials/process-inventory', { params })
  return data as ApiResponse<ProcessInventoryItem[]>
}

/* ─────────── PO TERMS ─────────── */

export async function getPOTerms() {
  const { data } = await api.get('/materials/po-terms')
  return data as ApiResponse<POTerm[]>
}

export async function createPOTerm(payload: { text: string; isDefault?: boolean }) {
  const { data } = await api.post('/materials/po-terms', payload)
  return data.data as POTerm
}

export async function updatePOTerm(id: string, payload: Partial<POTerm>) {
  const { data } = await api.put(`/materials/po-terms/${id}`, payload)
  return data.data as POTerm
}

/* ─────────── SALES ─────────── */

export async function getSalesCustomers(params?: Record<string, string>) {
  const { data } = await api.get('/sales/customers', { params })
  return data as ApiResponse<SalesCustomer[]>
}

export async function getSalesCustomer(id: string) {
  const { data } = await api.get(`/sales/customers/${id}`)
  return data.data as SalesCustomer
}

export async function createSalesCustomer(payload: Partial<SalesCustomer>) {
  const { data } = await api.post('/sales/customers', payload)
  return data.data as SalesCustomer
}

export async function updateSalesCustomer(id: string, payload: Partial<SalesCustomer>) {
  const { data } = await api.put(`/sales/customers/${id}`, payload)
  return data.data as SalesCustomer
}

export async function deleteSalesCustomer(id: string) {
  await api.delete(`/sales/customers/${id}`)
}

export async function getQuotations(params?: Record<string, string>) {
  const { data } = await api.get('/sales/quotations', { params })
  return data as ApiResponse<Quotation[]>
}

export async function getQuotation(id: string) {
  const { data } = await api.get(`/sales/quotations/${id}`)
  return data.data as Quotation
}

export async function createQuotation(payload: SaveQuotationPayload) {
  const { data } = await api.post('/sales/quotations', payload)
  return data.data as Quotation
}

export async function updateQuotation(id: string, payload: Partial<SaveQuotationPayload>) {
  const { data } = await api.put(`/sales/quotations/${id}`, payload)
  return data.data as Quotation
}

export async function deleteQuotation(id: string) {
  await api.delete(`/sales/quotations/${id}`)
}

export async function getCustomerOrders(params?: Record<string, string>) {
  const { data } = await api.get('/sales/customer-orders', { params })
  return data as ApiResponse<CustomerOrder[]>
}

export async function getCustomerOrder(id: string) {
  const { data } = await api.get(`/sales/customer-orders/${id}`)
  return data.data as CustomerOrder
}

export async function createCustomerOrder(payload: SaveCustomerOrderPayload) {
  const { data } = await api.post('/sales/customer-orders', payload)
  return data.data as CustomerOrder
}

export async function updateCustomerOrder(id: string, payload: Partial<SaveCustomerOrderPayload>) {
  const { data } = await api.put(`/sales/customer-orders/${id}`, payload)
  return data.data as CustomerOrder
}

export async function deleteCustomerOrder(id: string) {
  await api.delete(`/sales/customer-orders/${id}`)
}

export async function getWorkOrders(params?: Record<string, string>) {
  const { data } = await api.get('/sales/work-orders', { params })
  return data as ApiResponse<WorkOrder[]>
}

export async function getWorkOrder(id: string) {
  const { data } = await api.get(`/sales/work-orders/${id}`)
  return data.data as WorkOrder
}

export async function createWorkOrder(payload: Partial<WorkOrder>) {
  const { data } = await api.post('/sales/work-orders', payload)
  return data.data as WorkOrder
}

export async function updateWorkOrder(id: string, payload: Partial<WorkOrder>) {
  const { data } = await api.put(`/sales/work-orders/${id}`, payload)
  return data.data as WorkOrder
}

export async function deleteWorkOrder(id: string) {
  await api.delete(`/sales/work-orders/${id}`)
}

export async function getSaleInvoices(params?: Record<string, string>) {
  const { data } = await api.get('/sales/sale-invoices', { params })
  return data as ApiResponse<SaleInvoice[]>
}

export async function getSaleInvoice(id: string) {
  const { data } = await api.get(`/sales/sale-invoices/${id}`)
  return data.data as SaleInvoice
}

export async function createSaleInvoice(payload: Partial<SaleInvoice> & { lines?: SaleInvoiceLine[] }) {
  const { data } = await api.post('/sales/sale-invoices', payload)
  return data.data as SaleInvoice
}

export async function updateSaleInvoice(id: string, payload: Partial<SaleInvoice> & { lines?: SaleInvoiceLine[] }) {
  const { data } = await api.put(`/sales/sale-invoices/${id}`, payload)
  return data.data as SaleInvoice
}

export async function deleteSaleInvoice(id: string) {
  await api.delete(`/sales/sale-invoices/${id}`)
}

/* ─────────── STOCK REGISTER ─────────── */

export async function getStockRegister(params?: Record<string, string>) {
  const { data } = await api.get('/materials/stock-register', { params })
  return data as ApiResponse<StockRegister[]>
}

export async function getStockRegisterItem(id: string) {
  const { data } = await api.get(`/materials/stock-register/${id}`)
  return data.data as StockRegister
}

export async function createStockRegister(payload: Partial<StockRegister>) {
  const { data } = await api.post('/materials/stock-register', payload)
  return data.data as StockRegister
}

export async function updateStockRegister(id: string, payload: Partial<StockRegister>) {
  const { data } = await api.put(`/materials/stock-register/${id}`, payload)
  return data.data as StockRegister
}

export async function deleteStockRegister(id: string) {
  await api.delete(`/materials/stock-register/${id}`)
}

/* ─────────── LOCATIONS ─────────── */

export async function getLocations(params?: Record<string, string>) {
  const { data } = await api.get('/materials/locations', { params })
  return data as ApiResponse<Location[]>
}

export async function createLocation(payload: Partial<Location>) {
  const { data } = await api.post('/materials/locations', payload)
  return data.data as Location
}

export async function updateLocation(id: string, payload: Partial<Location>) {
  const { data } = await api.put(`/materials/locations/${id}`, payload)
  return data.data as Location
}

export async function deleteLocation(id: string) {
  await api.delete(`/materials/locations/${id}`)
}

/* ─────────── MATERIAL ISSUES ─────────── */

export async function getMaterialIssues(params?: Record<string, string>) {
  const { data } = await api.get('/materials/material-issues', { params })
  return data as ApiResponse<MaterialIssue[]>
}

export async function getVendorStock(params?: Record<string, string>) {
  const { data } = await api.get('/materials/vendor-stock', { params })
  return data as ApiResponse<VendorStockGroup[]>
}

export async function getVendorStockVendors() {
  const { data } = await api.get('/materials/vendor-stock/vendors')
  return data.data as VendorStockVendor[]
}

export async function getMaterialRequirements(params?: Record<string, string>) {
  const { data } = await api.get('/materials/material-requirements', { params })
  return data as ApiResponse<MaterialRequirement[]>
}

export async function getNextMrId() {
  const { data } = await api.get('/materials/material-requirements/next-mr-id')
  return data.data as { mrNumber: string }
}

export async function createMaterialRequirement(payload: Partial<MaterialRequirement>) {
  const { data } = await api.post('/materials/material-requirements', payload)
  return data.data as MaterialRequirement
}

export async function createMaterialRequirements(payload: Partial<MaterialRequirement>[]) {
  const { data } = await api.post('/materials/material-requirements/bulk', payload)
  return data.data as MaterialRequirement[]
}

export async function updateMaterialRequirement(id: string, payload: Partial<MaterialRequirement>) {
  const { data } = await api.put(`/materials/material-requirements/${id}`, payload)
  return data.data as MaterialRequirement
}

export async function deleteMaterialRequirement(id: string) {
  await api.delete(`/materials/material-requirements/${id}`)
}

export async function getMaterialIssue(id: string) {
  const { data } = await api.get(`/materials/material-issues/${id}`)
  return data.data as MaterialIssue
}

export async function createMaterialIssue(payload: Partial<MaterialIssue>) {
  const { data } = await api.post('/materials/material-issues', payload)
  return data.data as MaterialIssue
}

export async function getRmPicklistIssueDetails(orderId: string) {
  const { data } = await api.get(`/materials/material-issues/rm-picklist/${orderId}`)
  return data.data as RmPicklistIssueDetails
}

export async function createRmPicklistIssue(payload: {
  issueNo: string
  date?: string | null
  outsourcingOrderId: string
  remarks?: string | null
  rows: RmPicklistIssueRowInput[]
}) {
  const { data } = await api.post('/materials/material-issues/rm-picklist', payload)
  return data.data as MaterialIssue[]
}

export async function getRmPicklistDeliveryChallan(orderId: string, issueNo: string) {
  const { data } = await api.get(`/materials/material-issues/rm-picklist/${orderId}/delivery-challan`, {
    params: { issueNo },
  })
  return data.data as RmPicklistDeliveryChallan | null
}

export async function saveRmPicklistDeliveryChallan(orderId: string, payload: RmPicklistDeliveryChallanInput) {
  const { data } = await api.post(`/materials/material-issues/rm-picklist/${orderId}/delivery-challan`, payload)
  return data.data as RmPicklistDeliveryChallan
}

export async function exportRmPicklistDeliveryChallan(orderId: string, payload: Record<string, unknown>) {
  const { data } = await api.post(`/materials/material-issues/rm-picklist/${orderId}/delivery-challan/export`, payload, {
    responseType: 'blob',
  })
  return data as Blob
}

export async function updateMaterialIssue(id: string, payload: Partial<MaterialIssue>) {
  const { data } = await api.put(`/materials/material-issues/${id}`, payload)
  return data.data as MaterialIssue
}

export async function deleteMaterialIssue(id: string) {
  await api.delete(`/materials/material-issues/${id}`)
}

/* ─────────── MATERIAL RETURNS ─────────── */

export async function getMaterialReturns(params?: Record<string, string>) {
  const { data } = await api.get('/materials/material-returns', { params })
  return data as ApiResponse<MaterialReturn[]>
}

export async function getMaterialReturn(id: string) {
  const { data } = await api.get(`/materials/material-returns/${id}`)
  return data.data as MaterialReturn
}

export async function createMaterialReturn(payload: Partial<MaterialReturn>) {
  const { data } = await api.post('/materials/material-returns', payload)
  return data.data as MaterialReturn
}

export async function updateMaterialReturn(id: string, payload: Partial<MaterialReturn>) {
  const { data } = await api.put(`/materials/material-returns/${id}`, payload)
  return data.data as MaterialReturn
}

export async function submitMaterialReturn(id: string) {
  const { data } = await api.post(`/materials/material-returns/${id}/submit`)
  return data.data as MaterialReturn
}

export async function deleteMaterialReturn(id: string) {
  await api.delete(`/materials/material-returns/${id}`)
}

/* ─────────── MATERIAL RETURNED NOTES ─────────── */

export async function getMaterialReturnedNotes(params?: Record<string, string>) {
  const { data } = await api.get('/materials/material-returned-notes', { params })
  return data as ApiResponse<MaterialReturnedNote[]>
}

export async function getMaterialReturnedNote(id: string) {
  const { data } = await api.get(`/materials/material-returned-notes/${id}`)
  return data.data as MaterialReturnedNote
}

export async function createMaterialReturnedNote(payload: Partial<MaterialReturnedNote>) {
  const { data } = await api.post('/materials/material-returned-notes', payload)
  return data.data as MaterialReturnedNote
}

export async function updateMaterialReturnedNote(id: string, payload: Partial<MaterialReturnedNote>) {
  const { data } = await api.put(`/materials/material-returned-notes/${id}`, payload)
  return data.data as MaterialReturnedNote
}

export async function deleteMaterialReturnedNote(id: string) {
  await api.delete(`/materials/material-returned-notes/${id}`)
}

/* ─────────── REJECTION RETURNS ─────────── */

export async function getRejectionReturns(params?: Record<string, string>) {
  const { data } = await api.get('/materials/rejection-returns', { params })
  return data as ApiResponse<RejectionReturn[]>
}

export async function getRejectionReturn(id: string) {
  const { data } = await api.get(`/materials/rejection-returns/${id}`)
  return data.data as RejectionReturn
}

export async function createRejectionReturn(payload: Partial<RejectionReturn>) {
  const { data } = await api.post('/materials/rejection-returns', payload)
  return data.data as RejectionReturn
}

export async function updateRejectionReturn(id: string, payload: Partial<RejectionReturn>) {
  const { data } = await api.put(`/materials/rejection-returns/${id}`, payload)
  return data.data as RejectionReturn
}

export async function deleteRejectionReturn(id: string) {
  await api.delete(`/materials/rejection-returns/${id}`)
}

/* ─────────── ENGINEERING - PRODUCTS ─────────── */

export async function getProducts(params?: Record<string, string>) {
  const { data } = await api.get('/engineering/products', { params })
  return data as ApiResponse<ProductDetail[]>
}

export async function getProduct(id: string) {
  const { data } = await api.get(`/engineering/products/${id}`)
  return data.data as ProductDetail
}

export async function createProduct(payload: Partial<ProductDetail>) {
  const { data } = await api.post('/engineering/products', payload)
  return data.data as ProductDetail
}

export async function updateProduct(id: string, payload: Partial<ProductDetail>) {
  const { data } = await api.put(`/engineering/products/${id}`, payload)
  return data.data as ProductDetail
}

export async function activateProduct(id: string) {
  const { data } = await api.post(`/engineering/products/${id}/activate`)
  return data.data as ProductDetail
}

export async function deleteProduct(id: string) {
  await api.delete(`/engineering/products/${id}`)
}

/* ─────────── DESIGN & DEVELOPMENT ─────────── */

export async function getDesignInputReports(params?: Record<string, string>) {
  const { data } = await api.get('/design/design-input-reports', { params })
  return { data: data.data.data as DesignInputReport[], total: data.data.total as number }
}
export async function getDesignInputReport(id: string) {
  const { data } = await api.get(`/design/design-input-reports/${id}`)
  return data.data as DesignInputReport
}
export async function createDesignInputReport(payload: DesignInputReportInput) {
  const { data } = await api.post('/design/design-input-reports', payload)
  return data.data as DesignInputReport
}
export async function updateDesignInputReport(id: string, payload: Partial<DesignInputReportInput>) {
  const { data } = await api.put(`/design/design-input-reports/${id}`, payload)
  return data.data as DesignInputReport
}
export async function submitDesignInputReport(id: string) {
  const { data } = await api.post(`/design/design-input-reports/${id}/submit`)
  return data.data as DesignInputReport
}
export async function reviewDesignInputReport(id: string, payload: { comments?: string | null }) {
  const { data } = await api.post(`/design/design-input-reports/${id}/review`, payload)
  return data.data as DesignInputReport
}
export async function approveDesignInputReport(id: string, payload: { comments?: string | null }) {
  const { data } = await api.post(`/design/design-input-reports/${id}/approve`, payload)
  return data.data as DesignInputReport
}
export async function reopenDesignInputReport(id: string, payload: { comments?: string | null }) {
  const { data } = await api.post(`/design/design-input-reports/${id}/reopen`, payload)
  return data.data as DesignInputReport
}
export async function deleteDesignInputReport(id: string) {
  await api.delete(`/design/design-input-reports/${id}`)
}

export async function getDesignPlanReviews(params?: Record<string, string>) {
  const { data } = await api.get('/design/design-plan-reviews', { params })
  return { data: data.data.data as DesignPlanReview[], total: data.data.total as number }
}
export async function getDesignPlanReview(id: string) {
  const { data } = await api.get(`/design/design-plan-reviews/${id}`)
  return data.data as DesignPlanReview
}
export async function createDesignPlanReview(payload: DesignPlanReviewInput) {
  const { data } = await api.post('/design/design-plan-reviews', payload)
  return data.data as DesignPlanReview
}
export async function updateDesignPlanReview(id: string, payload: Partial<DesignPlanReviewInput>) {
  const { data } = await api.put(`/design/design-plan-reviews/${id}`, payload)
  return data.data as DesignPlanReview
}
export async function submitDesignPlanReview(id: string) {
  const { data } = await api.post(`/design/design-plan-reviews/${id}/submit`)
  return data.data as DesignPlanReview
}
export async function reviewDesignPlanReview(id: string, payload: { comments?: string | null; reviewDate?: string | null }) {
  const { data } = await api.post(`/design/design-plan-reviews/${id}/review`, payload)
  return data.data as DesignPlanReview
}
export async function approveDesignPlanReview(id: string, payload: { comments?: string | null; approvedDate?: string | null }) {
  const { data } = await api.post(`/design/design-plan-reviews/${id}/approve`, payload)
  return data.data as DesignPlanReview
}
export async function reopenDesignPlanReview(id: string, payload: { comments?: string | null }) {
  const { data } = await api.post(`/design/design-plan-reviews/${id}/reopen`, payload)
  return data.data as DesignPlanReview
}
export async function deleteDesignPlanReview(id: string) {
  await api.delete(`/design/design-plan-reviews/${id}`)
}

export async function getDesignOutputDocuments(params?: Record<string, string>) {
  const { data } = await api.get('/design/design-output-documents', { params })
  return { data: data.data.data as DesignOutputDocument[], total: data.data.total as number }
}
export async function getDesignOutputDocument(id: string) {
  const { data } = await api.get(`/design/design-output-documents/${id}`)
  return data.data as DesignOutputDocument
}
export async function createDesignOutputDocument(payload: DesignOutputDocumentInput) {
  const { data } = await api.post('/design/design-output-documents', payload)
  return data.data as DesignOutputDocument
}
export async function updateDesignOutputDocument(id: string, payload: Partial<DesignOutputDocumentInput>) {
  const { data } = await api.put(`/design/design-output-documents/${id}`, payload)
  return data.data as DesignOutputDocument
}
export async function submitDesignOutputDocument(id: string) {
  const { data } = await api.post(`/design/design-output-documents/${id}/submit`)
  return data.data as DesignOutputDocument
}
export async function reviewDesignOutputDocument(id: string, payload: { comments?: string | null }) {
  const { data } = await api.post(`/design/design-output-documents/${id}/review`, payload)
  return data.data as DesignOutputDocument
}
export async function approveDesignOutputDocument(id: string, payload: { comments?: string | null }) {
  const { data } = await api.post(`/design/design-output-documents/${id}/approve`, payload)
  return data.data as DesignOutputDocument
}
export async function reopenDesignOutputDocument(id: string, payload: { comments?: string | null }) {
  const { data } = await api.post(`/design/design-output-documents/${id}/reopen`, payload)
  return data.data as DesignOutputDocument
}
export async function deleteDesignOutputDocument(id: string) {
  await api.delete(`/design/design-output-documents/${id}`)
}

/* ─────────── ENGINEERING - PROJECTS ─────────── */

export async function getProjects(params?: Record<string, string>) {
  const { data } = await api.get('/engineering/projects', { params })
  return data as ApiResponse<Project[]>
}

export async function getProject(id: string) {
  const { data } = await api.get(`/engineering/projects/${id}`)
  return data.data as Project
}

export async function createProject(payload: ProjectInput) {
  const { data } = await api.post('/engineering/projects', payload)
  return data.data as Project
}

export async function updateProject(id: string, payload: Partial<ProjectInput>) {
  const { data } = await api.put(`/engineering/projects/${id}`, payload)
  return data.data as Project
}

export async function deleteProject(id: string) {
  await api.delete(`/engineering/projects/${id}`)
}

/* ─────────── ENGINEERING - PARTS ─────────── */

export async function getParts(params?: Record<string, string>) {
  const { data } = await api.get('/engineering/parts', { params })
  return data as ApiResponse<PartDetail[]>
}

export async function getPart(id: string) {
  const { data } = await api.get(`/engineering/parts/${id}`)
  return data.data as PartDetail
}

export async function createPart(payload: Partial<PartDetail>) {
  const { data } = await api.post('/engineering/parts', payload)
  return data.data as PartDetail
}

export async function updatePart(id: string, payload: Partial<PartDetail>) {
  const { data } = await api.put(`/engineering/parts/${id}`, payload)
  return data.data as PartDetail
}

export async function deletePart(id: string) {
  await api.delete(`/engineering/parts/${id}`)
}

/* ─────────── ENGINEERING - BOMS ─────────── */

export async function getBoms(params?: Record<string, string>) {
  const { data } = await api.get('/engineering/boms', { params })
  return data as ApiResponse<BOM[]>
}

export async function getBom(id: string) {
  const { data } = await api.get(`/engineering/boms/${id}`)
  return data.data as BOM
}

export async function createBom(payload: Partial<BOM>) {
  const { data } = await api.post('/engineering/boms', payload)
  return data.data as BOM
}

export async function updateBom(id: string, payload: Partial<BOM>) {
  const { data } = await api.put(`/engineering/boms/${id}`, payload)
  return data.data as BOM
}

export async function activateBomRevision(id: string) {
  const { data } = await api.post(`/engineering/boms/${id}/activate`)
  return data.data as BOM
}

export async function deleteBom(id: string) {
  await api.delete(`/engineering/boms/${id}`)
}

/* ─────────── ENGINEERING - SUB ASSEMBLIES ─────────── */

export async function getSubAssemblies(params?: Record<string, string>) {
  const { data } = await api.get('/engineering/sub-assemblies', { params })
  return data as ApiResponse<SubAssembly[]>
}

export async function getSubAssembly(id: string) {
  const { data } = await api.get(`/engineering/sub-assemblies/${id}`)
  return data.data as SubAssembly
}

export async function getSubAssemblyOptions(params?: Record<string, string>) {
  const { data } = await api.get('/engineering/sub-assemblies/options', { params })
  return data.data as Pick<SubAssembly, 'id' | 'code' | 'name' | 'productId'>[]
}

export async function createSubAssembly(payload: SubAssemblyInput) {
  const { data } = await api.post('/engineering/sub-assemblies', payload)
  return data.data as SubAssembly
}

export async function updateSubAssembly(id: string, payload: Partial<SubAssemblyInput>) {
  const { data } = await api.put(`/engineering/sub-assemblies/${id}`, payload)
  return data.data as SubAssembly
}

export async function activateSubAssemblyRevision(id: string) {
  const { data } = await api.post(`/engineering/sub-assemblies/${id}/activate`)
  return data.data as SubAssembly
}

export async function deleteSubAssembly(id: string) {
  await api.delete(`/engineering/sub-assemblies/${id}`)
}

/* ─────────── ENGINEERING - ECN ─────────── */

export async function getEcns(params?: Record<string, string>) {
  const { data } = await api.get('/engineering/ecns', { params })
  return data as ApiResponse<EngineeringChangeNote[]>
}

export async function getEcn(id: string) {
  const { data } = await api.get(`/engineering/ecns/${id}`)
  return data.data as EngineeringChangeNote
}

export async function createEcn(payload: EngineeringChangeNoteInput) {
  const { data } = await api.post('/engineering/ecns', payload)
  return data.data as EngineeringChangeNote
}

export async function updateEcn(id: string, payload: Partial<EngineeringChangeNoteInput>) {
  const { data } = await api.put(`/engineering/ecns/${id}`, payload)
  return data.data as EngineeringChangeNote
}

export async function deleteEcn(id: string) {
  await api.delete(`/engineering/ecns/${id}`)
}

export async function approveEcn(id: string) {
  const { data } = await api.post(`/engineering/ecns/${id}/approve`)
  return data.data as EngineeringChangeNote
}

export async function updateEcnActionStatus(ecnId: string, actionId: string, status: string) {
  const { data } = await api.put(`/engineering/ecns/${ecnId}/actions/${actionId}/status`, { status })
  return data.data as EngineeringChangeNote
}

/* ─────────── ENGINEERING - PROCESS DETAILS ─────────── */

export async function getProcessDetails(params?: Record<string, string>) {
  const { data } = await api.get('/engineering/process-details', { params })
  return data as ApiResponse<ProcessDetail[]>
}

export async function getProcessDetail(id: string) {
  const { data } = await api.get(`/engineering/process-details/${id}`)
  return data.data as ProcessDetail
}

export async function createProcessDetail(payload: Partial<ProcessDetail>) {
  const { data } = await api.post('/engineering/process-details', payload)
  return data.data as ProcessDetail
}

export async function updateProcessDetail(id: string, payload: Partial<ProcessDetail>) {
  const { data } = await api.put(`/engineering/process-details/${id}`, payload)
  return data.data as ProcessDetail
}

export async function deleteProcessDetail(id: string) {
  await api.delete(`/engineering/process-details/${id}`)
}

/* ─────────── ENGINEERING - PROCESS MACHINE MAPPINGS ─────────── */

export async function getProcessMachineMappings(params?: Record<string, string>) {
  const { data } = await api.get('/engineering/process-machine-mappings', { params })
  return data as ApiResponse<ProcessMachineMapping[]>
}

export async function getProcessMachineMapping(id: string) {
  const { data } = await api.get(`/engineering/process-machine-mappings/${id}`)
  return data.data as ProcessMachineMapping
}

export async function createProcessMachineMapping(payload: Partial<ProcessMachineMapping>) {
  const { data } = await api.post('/engineering/process-machine-mappings', payload)
  return data.data as ProcessMachineMapping
}

export async function updateProcessMachineMapping(id: string, payload: Partial<ProcessMachineMapping>) {
  const { data } = await api.put(`/engineering/process-machine-mappings/${id}`, payload)
  return data.data as ProcessMachineMapping
}

export async function deleteProcessMachineMapping(id: string) {
  await api.delete(`/engineering/process-machine-mappings/${id}`)
}

/* ─────────── PRODUCTION - ROUTE CARDS ─────────── */

export async function getRouteCards(params?: Record<string, string>) {
  const { data } = await api.get('/production/route-cards', { params })
  return data as ApiResponse<RouteCard[]>
}

export async function getRouteCard(id: string) {
  const { data } = await api.get(`/production/route-cards/${id}`)
  return data.data as RouteCard
}

export async function createRouteCard(payload: { header: Partial<RouteCard>; lines: Partial<RouteCardLine>[] }) {
  const { data } = await api.post('/production/route-cards', payload)
  return data.data as RouteCard
}

export async function updateRouteCard(id: string, payload: { header: Partial<RouteCard>; lines: Partial<RouteCardLine>[] }) {
  const { data } = await api.put(`/production/route-cards/${id}`, payload)
  return data.data as RouteCard
}

export async function updateRouteCardLine(routeCardId: string, lineId: string, payload: Partial<RouteCardLine>) {
  const { data } = await api.put(`/production/route-cards/${routeCardId}/lines/${lineId}`, payload)
  return data.data as RouteCardLine
}

export async function deleteRouteCard(id: string) {
  await api.delete(`/production/route-cards/${id}`)
}

/* ─────────── PRODUCTION - MACHINE SCHEDULES ─────────── */

export async function getMachineSchedules(params?: Record<string, string>) {
  const { data } = await api.get('/production/machine-schedules', { params })
  return data as ApiResponse<MachineSchedule[]>
}

export async function getMachineSchedule(id: string) {
  const { data } = await api.get(`/production/machine-schedules/${id}`)
  return data.data as MachineSchedule
}

export async function createMachineSchedule(payload: Partial<MachineSchedule>) {
  const { data } = await api.post('/production/machine-schedules', payload)
  return data.data as MachineSchedule
}

export async function updateMachineSchedule(id: string, payload: Partial<MachineSchedule>) {
  const { data } = await api.put(`/production/machine-schedules/${id}`, payload)
  return data.data as MachineSchedule
}

export async function deleteMachineSchedule(id: string) {
  await api.delete(`/production/machine-schedules/${id}`)
}

/* ─────────── PRODUCTION - LOG ENTRIES ─────────── */

export async function getLogEntries(params?: Record<string, string>) {
  const { data } = await api.get('/production/log-entries', { params })
  return data as ApiResponse<LogEntry[]>
}

export async function getLogEntry(id: string) {
  const { data } = await api.get(`/production/log-entries/${id}`)
  return data.data as LogEntry
}

export async function createLogEntry(payload: Partial<LogEntry>) {
  const { data } = await api.post('/production/log-entries', payload)
  return data.data as LogEntry
}

export async function updateLogEntry(id: string, payload: Partial<LogEntry>) {
  const { data } = await api.put(`/production/log-entries/${id}`, payload)
  return data.data as LogEntry
}

export async function deleteLogEntry(id: string) {
  await api.delete(`/production/log-entries/${id}`)
}

/* ─────────── PRODUCTION - FIXTURE DETAILS ─────────── */

export async function getFixtureDetails(params?: Record<string, string>) {
  const { data } = await api.get('/production/fixture-details', { params })
  return data as ApiResponse<FixtureDetail[]>
}

export async function getFixtureDetail(id: string) {
  const { data } = await api.get(`/production/fixture-details/${id}`)
  return data.data as FixtureDetail
}

export async function createFixtureDetail(payload: Partial<FixtureDetail>) {
  const { data } = await api.post('/production/fixture-details', payload)
  return data.data as FixtureDetail
}

export async function updateFixtureDetail(id: string, payload: Partial<FixtureDetail>) {
  const { data } = await api.put(`/production/fixture-details/${id}`, payload)
  return data.data as FixtureDetail
}

export async function deleteFixtureDetail(id: string) {
  await api.delete(`/production/fixture-details/${id}`)
}

/* ─────────── PRODUCTION - BATCHES ─────────── */

export async function getProductionBatches(params?: Record<string, string>) {
  const { data } = await api.get('/production/batches', { params })
  return data as ApiResponse<ProductionBatch[]>
}

export async function getProductionBatch(id: string) {
  const { data } = await api.get(`/production/batches/${id}`)
  return data.data as ProductionBatch
}

export async function createProductionBatch(payload: Partial<ProductionBatch>) {
  const { data } = await api.post('/production/batches', payload)
  return data.data as ProductionBatch
}

export async function updateProductionBatch(id: string, payload: Partial<ProductionBatch>) {
  const { data } = await api.put(`/production/batches/${id}`, payload)
  return data.data as ProductionBatch
}

export async function deleteProductionBatch(id: string) {
  await api.delete(`/production/batches/${id}`)
}

export async function getTools(params?: Record<string, string>) {
  const { data } = await api.get('/production/tools', { params })
  return data as ApiResponse<Tool[]>
}

export async function createTool(payload: Partial<Tool>) {
  const { data } = await api.post('/production/tools', payload)
  return data.data as Tool
}

export async function updateTool(id: string, payload: Partial<Tool>) {
  const { data } = await api.put(`/production/tools/${id}`, payload)
  return data.data as Tool
}

export async function deleteTool(id: string) {
  await api.delete(`/production/tools/${id}`)
}

/* ─────────── MAINTENANCE - MACHINES ─────────── */

export async function getMachines(params?: Record<string, string>) {
  const { data } = await api.get('/maintenance/machines', { params })
  return data as ApiResponse<MachineDetail[]>
}

export async function getMachine(id: string) {
  const { data } = await api.get(`/maintenance/machines/${id}`)
  return data.data as MachineDetail
}

export async function createMachine(payload: Partial<MachineDetail>) {
  const { data } = await api.post('/maintenance/machines', payload)
  return data.data as MachineDetail
}

export async function updateMachine(id: string, payload: Partial<MachineDetail>) {
  const { data } = await api.put(`/maintenance/machines/${id}`, payload)
  return data.data as MachineDetail
}

export async function deleteMachine(id: string) {
  await api.delete(`/maintenance/machines/${id}`)
}

/* ─────────── MAINTENANCE - PLANNED MAINTENANCE ─────────── */

export async function getPlannedMaintenances(params?: Record<string, string>) {
  const { data } = await api.get('/maintenance/planned-maintenances', { params })
  return data as ApiResponse<PlannedMaintenance[]>
}

export async function getPlannedMaintenance(id: string) {
  const { data } = await api.get(`/maintenance/planned-maintenances/${id}`)
  return data.data as PlannedMaintenance
}

export async function createPlannedMaintenance(payload: Partial<PlannedMaintenance>) {
  const { data } = await api.post('/maintenance/planned-maintenances', payload)
  return data.data as PlannedMaintenance
}

export async function updatePlannedMaintenance(id: string, payload: Partial<PlannedMaintenance>) {
  const { data } = await api.put(`/maintenance/planned-maintenances/${id}`, payload)
  return data.data as PlannedMaintenance
}

export async function deletePlannedMaintenance(id: string) {
  await api.delete(`/maintenance/planned-maintenances/${id}`)
}

/* ─────────── MAINTENANCE - MAINTENANCE DETAILS ─────────── */

export async function getMaintenanceDetails(params?: Record<string, string>) {
  const { data } = await api.get('/maintenance/maintenance-details', { params })
  return data as ApiResponse<MaintenanceDetail[]>
}

export async function getMaintenanceDetail(id: string) {
  const { data } = await api.get(`/maintenance/maintenance-details/${id}`)
  return data.data as MaintenanceDetail
}

export async function createMaintenanceDetail(payload: Partial<MaintenanceDetail>) {
  const { data } = await api.post('/maintenance/maintenance-details', payload)
  return data.data as MaintenanceDetail
}

export async function updateMaintenanceDetail(id: string, payload: Partial<MaintenanceDetail>) {
  const { data } = await api.put(`/maintenance/maintenance-details/${id}`, payload)
  return data.data as MaintenanceDetail
}

export async function deleteMaintenanceDetail(id: string) {
  await api.delete(`/maintenance/maintenance-details/${id}`)
}

/* ─────────── MAINTENANCE - SPARES ─────────── */

export async function getSpares(params?: Record<string, string>) {
  const { data } = await api.get('/maintenance/spares', { params })
  return data as ApiResponse<SparesManagement[]>
}

export async function getSpare(id: string) {
  const { data } = await api.get(`/maintenance/spares/${id}`)
  return data.data as SparesManagement
}

export async function createSpare(payload: Partial<SparesManagement>) {
  const { data } = await api.post('/maintenance/spares', payload)
  return data.data as SparesManagement
}

export async function updateSpare(id: string, payload: Partial<SparesManagement>) {
  const { data } = await api.put(`/maintenance/spares/${id}`, payload)
  return data.data as SparesManagement
}

export async function deleteSpare(id: string) {
  await api.delete(`/maintenance/spares/${id}`)
}

/* ─────────── QUALITY - QUALITY PLANS ─────────── */

export async function getQualityPlans(params?: Record<string, string>) {
  const { data } = await api.get('/quality/quality-plans', { params })
  return data as ApiResponse<QualityPlan[]>
}

export async function getQualityPlan(id: string) {
  const { data } = await api.get(`/quality/quality-plans/${id}`)
  return data.data as QualityPlan
}

export async function getNextQualityPlanId() {
  const { data } = await api.get('/quality/quality-plans/next-id')
  return data.data as { planId: string }
}

export async function createQualityPlan(payload: { header: Omit<QualityPlan, 'id' | 'createdAt' | 'updatedAt' | 'lines' | 'lineCount'>; lines: Omit<QualityPlanLine, 'id' | 'qualityPlanId' | 'createdAt' | 'updatedAt'>[] }) {
  const { data } = await api.post('/quality/quality-plans', { ...payload.header, lines: payload.lines })
  return data.data as QualityPlan
}

export async function updateQualityPlan(id: string, payload: { header: Partial<QualityPlan>; lines: Omit<QualityPlanLine, 'id' | 'qualityPlanId' | 'createdAt' | 'updatedAt'>[] }) {
  const { data } = await api.put(`/quality/quality-plans/${id}`, { ...payload.header, lines: payload.lines })
  return data.data as QualityPlan
}

export async function deleteQualityPlan(id: string) {
  await api.delete(`/quality/quality-plans/${id}`)
}

/* ─────────── QUALITY - INCOMING INSPECTIONS ─────────── */

export async function getIncomingInspections(params?: Record<string, string>) {
  const { data } = await api.get('/quality/incoming-inspections', { params })
  return data as ApiResponse<IncomingInspection[]>
}

export async function getIncomingInspection(id: string) {
  const { data } = await api.get(`/quality/incoming-inspections/${id}`)
  return data.data as IncomingInspection
}

export async function createIncomingInspection(payload: Partial<IncomingInspection>) {
  const { data } = await api.post('/quality/incoming-inspections', payload)
  return data.data as IncomingInspection
}

export async function updateIncomingInspection(id: string, payload: Partial<IncomingInspection>) {
  const { data } = await api.put(`/quality/incoming-inspections/${id}`, payload)
  return data.data as IncomingInspection
}

export async function deleteIncomingInspection(id: string) {
  await api.delete(`/quality/incoming-inspections/${id}`)
}

/* ─────────── QUALITY - INPROCESS INSPECTIONS ─────────── */

export async function getInprocessInspections(params?: Record<string, string>) {
  const { data } = await api.get('/quality/inprocess-inspections', { params })
  return data as ApiResponse<InprocessInspection[]>
}

export async function getInprocessInspection(id: string) {
  const { data } = await api.get(`/quality/inprocess-inspections/${id}`)
  return data.data as InprocessInspection
}

export async function createInprocessInspection(payload: Partial<InprocessInspection>) {
  const { data } = await api.post('/quality/inprocess-inspections', payload)
  return data.data as InprocessInspection
}

export async function updateInprocessInspection(id: string, payload: Partial<InprocessInspection>) {
  const { data } = await api.put(`/quality/inprocess-inspections/${id}`, payload)
  return data.data as InprocessInspection
}

export async function deleteInprocessInspection(id: string) {
  await api.delete(`/quality/inprocess-inspections/${id}`)
}

/* ─────────── QUALITY - FINAL INSPECTIONS ─────────── */

export async function getFinalInspections(params?: Record<string, string>) {
  const { data } = await api.get('/quality/final-inspections', { params })
  return data as ApiResponse<FinalInspection[]>
}

export async function getFinalInspection(id: string) {
  const { data } = await api.get(`/quality/final-inspections/${id}`)
  return data.data as FinalInspection
}

export async function createFinalInspection(payload: Partial<FinalInspection>) {
  const { data } = await api.post('/quality/final-inspections', payload)
  return data.data as FinalInspection
}

export async function updateFinalInspection(id: string, payload: Partial<FinalInspection>) {
  const { data } = await api.put(`/quality/final-inspections/${id}`, payload)
  return data.data as FinalInspection
}

export async function deleteFinalInspection(id: string) {
  await api.delete(`/quality/final-inspections/${id}`)
}

/* ─────────── QUALITY - FG CREDIT ─────────── */

export async function getFGCredits(params?: Record<string, string>) {
  const { data } = await api.get('/quality/fg-credits', { params })
  return data as ApiResponse<FGCredit[]>
}

export async function getFGCredit(id: string) {
  const { data } = await api.get(`/quality/fg-credits/${id}`)
  return data.data as FGCredit
}

export async function createFGCredit(payload: Partial<FGCredit>) {
  const { data } = await api.post('/quality/fg-credits', payload)
  return data.data as FGCredit
}

export async function updateFGCredit(id: string, payload: Partial<FGCredit>) {
  const { data } = await api.put(`/quality/fg-credits/${id}`, payload)
  return data.data as FGCredit
}

export async function deleteFGCredit(id: string) {
  await api.delete(`/quality/fg-credits/${id}`)
}

export async function creditFromFinalInspection(inspectionId: string) {
  const { data } = await api.post(`/quality/fg-credits/credit-from-inspection/${inspectionId}`)
  return data.data as FGCredit
}

export async function getNextFgCreditNo() {
  const { data } = await api.get('/quality/fg-credits/next-no')
  return data.data as { fgCreditNo: string }
}

/* ─────────── QUALITY - TRACEABILITY ─────────── */

export async function getBatchTraceabilityReport(batch: string) {
  const { data } = await api.get('/quality/traceability', { params: { batch } })
  return data.data as TraceabilityReport
}

export async function searchTraceabilityBatches(search: string) {
  const { data } = await api.get('/quality/traceability/batches', { params: { search } })
  return data.data as string[]
}

/* ─────────── QUALITY - FAI REPORTS (AS9102 Rev C) ─────────── */

export async function getFaiReports(params?: Record<string, string>) {
  const { data } = await api.get('/quality/fai-reports', { params })
  return data as ApiResponse<FAIReport[]>
}

export async function getNextFaiNo() {
  const { data } = await api.get('/quality/fai-reports/next-fai-no')
  return data.data as { faiNo: string }
}

export async function getBomIndexParts(productId: string) {
  const { data } = await api.get('/quality/fai-reports/bom-index-parts', { params: { productId } })
  return data.data as { indexNo: number; partNumber: string; partName: string; serialNumber: string; fairIdentifier: string; comments: string }[]
}

export interface FaiTestedSerial {
  serialNumber: string
  sources: string[]
  readings: {
    balloonNo: string | null
    zone: string | null
    dimnDesc: string | null
    characteristic: string | null
    basicDimn: string | null
    tolUpper: string | null
    tolLower: string | null
    instrumentRequired: string | null
    actualValue: string
    result: string
    inspectionType: string
  }[]
}

export async function getFaiTestedSerials(productNumber: string, batchNumber?: string) {
  const { data } = await api.get('/quality/fai-reports/tested-serials', { params: { productNumber, ...(batchNumber ? { batchNumber } : {}) } })
  return data.data as FaiTestedSerial[]
}

export async function getFaiReport(id: string) {
  const { data } = await api.get(`/quality/fai-reports/${id}`)
  return data.data as FAIReport
}

export async function createFaiReport(payload: Partial<FAIReport> & { indexParts?: FAIIndexPart[]; materialProcesses?: FAIMaterialProcess[]; characteristics?: FAILine[] }) {
  const { data } = await api.post('/quality/fai-reports', payload)
  return data.data as FAIReport
}

export async function updateFaiReport(id: string, payload: Partial<FAIReport> & { indexParts?: FAIIndexPart[]; materialProcesses?: FAIMaterialProcess[]; characteristics?: FAILine[] }) {
  const { data } = await api.put(`/quality/fai-reports/${id}`, payload)
  return data.data as FAIReport
}

export async function deleteFaiReport(id: string) {
  await api.delete(`/quality/fai-reports/${id}`)
}

export async function exportFaiReportExcel(id: string) {
  const { data } = await api.get(`/quality/fai-reports/${id}/export/excel`, { responseType: 'blob' })
  return data
}

export async function exportFaiReportPdf(id: string) {
  const { data } = await api.get(`/quality/fai-reports/${id}/export/pdf`, { responseType: 'blob' })
  return data
}

/* ─────────── QUALITY - DIMENSION REPORTS ─────────── */

export async function getDimensionReports(params?: Record<string, string>) {
  const { data } = await api.get('/quality/dimension-reports', { params })
  return data as ApiResponse<DimensionReport[]>
}

export async function getDimensionReport(id: string) {
  const { data } = await api.get(`/quality/dimension-reports/${id}`)
  return data.data as DimensionReport
}

export async function createDimensionReport(payload: { header: Partial<DimensionReport>; lines: Partial<DimensionLine>[] }) {
  const { data } = await api.post('/quality/dimension-reports', payload)
  return data.data as DimensionReport
}

export async function updateDimensionReport(id: string, payload: { header: Partial<DimensionReport>; lines: Partial<DimensionLine>[] }) {
  const { data } = await api.put(`/quality/dimension-reports/${id}`, payload)
  return data.data as DimensionReport
}

export async function deleteDimensionReport(id: string) {
  await api.delete(`/quality/dimension-reports/${id}`)
}

/* ─────────── QUALITY - INSTRUMENTS ─────────── */

export async function getInstruments(params?: Record<string, string>) {
  const { data } = await api.get('/quality/instruments', { params })
  return data as ApiResponse<Instrument[]>
}

export async function getInstrument(id: string) {
  const { data } = await api.get(`/quality/instruments/${id}`)
  return data.data as Instrument
}

export async function createInstrument(payload: Partial<Instrument>) {
  const { data } = await api.post('/quality/instruments', payload)
  return data.data as Instrument
}

export async function updateInstrument(id: string, payload: Partial<Instrument>) {
  const { data } = await api.put(`/quality/instruments/${id}`, payload)
  return data.data as Instrument
}

export async function deleteInstrument(id: string) {
  await api.delete(`/quality/instruments/${id}`)
}

/* ─────────── QUALITY - CALIBRATION PLANS ─────────── */

export async function getCalibrationPlans(params?: Record<string, string>) {
  const { data } = await api.get('/quality/calibration-plans', { params })
  return data as ApiResponse<CalibrationPlan[]>
}

export async function getCalibrationPlan(id: string) {
  const { data } = await api.get(`/quality/calibration-plans/${id}`)
  return data.data as CalibrationPlan
}

export async function createCalibrationPlan(payload: Partial<CalibrationPlan>) {
  const { data } = await api.post('/quality/calibration-plans', payload)
  return data.data as CalibrationPlan
}

export async function updateCalibrationPlan(id: string, payload: Partial<CalibrationPlan>) {
  const { data } = await api.put(`/quality/calibration-plans/${id}`, payload)
  return data.data as CalibrationPlan
}

export async function deleteCalibrationPlan(id: string) {
  await api.delete(`/quality/calibration-plans/${id}`)
}

export async function getCalibrationHistory(instrumentId: string) {
  const { data } = await api.get(`/quality/instruments/${instrumentId}/calibrations`)
  return data.data as CalibrationHistory[]
}

export async function createCalibrationRecord(instrumentId: string, payload: { calibrationDate: string; certNo?: string | null; remarks?: string | null; certificateUrl?: string | null; certificateFileName?: string | null }) {
  const { data } = await api.post(`/quality/instruments/${instrumentId}/calibrations`, payload)
  return data.data as CalibrationHistory
}

/* ─────────── SETTINGS - SUPPLIER SCOPES ─────────── */

export async function getSupplierScopes(params?: Record<string, string>) {
  const { data } = await api.get('/settings/supplier-scopes', { params })
  return data as ApiResponse<SupplierScope[]>
}

export async function getSupplierScope(id: string) {
  const { data } = await api.get(`/settings/supplier-scopes/${id}`)
  return data.data as SupplierScope
}

export async function createSupplierScope(payload: Partial<SupplierScope>) {
  const { data } = await api.post('/settings/supplier-scopes', payload)
  return data.data as SupplierScope
}

export async function updateSupplierScope(id: string, payload: Partial<SupplierScope>) {
  const { data } = await api.put(`/settings/supplier-scopes/${id}`, payload)
  return data.data as SupplierScope
}

export async function deleteSupplierScope(id: string) {
  await api.delete(`/settings/supplier-scopes/${id}`)
}

/* ─────────── SETTINGS - CUSTOMER SEGMENTS ─────────── */

export async function getCustomerSegments(params?: Record<string, string>) {
  const { data } = await api.get('/settings/customer-segments', { params })
  return data as ApiResponse<CustomerSegment[]>
}

export async function getCustomerSegment(id: string) {
  const { data } = await api.get(`/settings/customer-segments/${id}`)
  return data.data as CustomerSegment
}

export async function createCustomerSegment(payload: Partial<CustomerSegment>) {
  const { data } = await api.post('/settings/customer-segments', payload)
  return data.data as CustomerSegment
}

export async function updateCustomerSegment(id: string, payload: Partial<CustomerSegment>) {
  const { data } = await api.put(`/settings/customer-segments/${id}`, payload)
  return data.data as CustomerSegment
}

export async function deleteCustomerSegment(id: string) {
  await api.delete(`/settings/customer-segments/${id}`)
}

/* ─────────── SETTINGS - NAME CONFIGURATIONS ─────────── */

export async function getNameConfigurations() {
  const { data } = await api.get('/settings/name-configurations')
  return data as ApiResponse<NameConfiguration[]>
}

export async function updateNameConfigurations(configurations: { key: string; displayName: string }[]) {
  const { data } = await api.put('/settings/name-configurations', { configurations })
  return data.data as NameConfiguration[]
}

export async function resetNameConfigurations() {
  const { data } = await api.post('/settings/name-configurations/reset')
  return data.data as NameConfiguration[]
}

/* ─────────── SETTINGS - DOCUMENT SERIES ─────────── */

export async function getDocumentSeries() {
  const { data } = await api.get('/settings/document-series')
  return data as ApiResponse<DocumentSeries[]>
}

export async function createDocumentSeries(payload: { moduleKey: string; prefix?: string | null; number: string; suffix?: string | null }) {
  const { data } = await api.post('/settings/document-series', payload)
  return data.data as DocumentSeries
}

export async function updateDocumentSeries(moduleKey: string, payload: { prefix?: string | null; number?: string; suffix?: string | null }) {
  const { data } = await api.put(`/settings/document-series/${moduleKey}`, payload)
  return data.data as DocumentSeries
}

export async function resetDocumentSeries(moduleKey: string) {
  const { data } = await api.post(`/settings/document-series/${moduleKey}/reset`)
  return data.data as DocumentSeries
}

export async function getDocumentSeriesValue(moduleKey: string) {
  const { data } = await api.get(`/settings/document-series/resolve/${moduleKey}`)
  return data.data as DocumentSeries
}

/* ─────────── SETTINGS - MACHINE TYPES ─────────── */

export async function getMachineTypes(params?: Record<string, string>) {
  const { data } = await api.get('/settings/machine-types', { params })
  return data as ApiResponse<MachineType[]>
}

export async function getMachineType(id: string) {
  const { data } = await api.get(`/settings/machine-types/${id}`)
  return data.data as MachineType
}

export async function createMachineType(payload: Partial<MachineType>) {
  const { data } = await api.post('/settings/machine-types', payload)
  return data.data as MachineType
}

export async function updateMachineType(id: string, payload: Partial<MachineType>) {
  const { data } = await api.put(`/settings/machine-types/${id}`, payload)
  return data.data as MachineType
}

export async function deleteMachineType(id: string) {
  await api.delete(`/settings/machine-types/${id}`)
}

/* ─────────── SETTINGS - UNITS ─────────── */

export async function getUnits(params?: Record<string, string>) {
  const { data } = await api.get('/settings/units', { params })
  return data as ApiResponse<Unit[]>
}

export async function getUnit(id: string) {
  const { data } = await api.get(`/settings/units/${id}`)
  return data.data as Unit
}

export async function createUnit(payload: Partial<Unit>) {
  const { data } = await api.post('/settings/units', payload)
  return data.data as Unit
}

export async function updateUnit(id: string, payload: Partial<Unit>) {
  const { data } = await api.put(`/settings/units/${id}`, payload)
  return data.data as Unit
}

export async function deleteUnit(id: string) {
  await api.delete(`/settings/units/${id}`)
}

export async function getMaterialStats(params?: Record<string, string>) {
  const { data } = await api.get('/materials/stats', { params })
  return data.data as MaterialStats
}

export async function getSalesStats(params?: Record<string, string>) {
  const { data } = await api.get('/sales/stats', { params })
  return data.data as SalesStats
}

export async function getEngineeringStats(params?: Record<string, string>) {
  const { data } = await api.get('/engineering/stats', { params })
  return data.data as EngineeringStats
}

export async function getProductionStats(params?: Record<string, string>) {
  const { data } = await api.get('/production/stats', { params })
  return data.data as ProductionStats
}

export async function getNonConformanceReports(params?: Record<string, string>) {
  const { data } = await api.get('/quality/non-conformance', { params })
  return data
}

export async function getNonConformanceReport(id: string) {
  const { data } = await api.get(`/quality/non-conformance/${id}`)
  return data.data as NonConformanceReport
}

export async function createNonConformanceReport(payload: Partial<NonConformanceReport>) {
  const { data } = await api.post('/quality/non-conformance', payload)
  return data.data as NonConformanceReport
}

export async function updateNonConformanceReport(id: string, payload: Partial<NonConformanceReport>) {
  const { data } = await api.put(`/quality/non-conformance/${id}`, payload)
  return data.data as NonConformanceReport
}

export async function deleteNonConformanceReport(id: string) {
  await api.delete(`/quality/non-conformance/${id}`)
}

export async function addCAPARecord(ncrId: string, payload: { correctiveAction?: string; preventiveAction?: string; owner?: string; dueDate?: string; status?: string; effectivenessVerifiedBy?: string; effectivenessVerifiedDate?: string; effectivenessRemarks?: string }) {
  const { data } = await api.post(`/quality/non-conformance/${ncrId}/capa`, payload)
  return data.data as NonConformanceReport
}

export async function getCustomerComplaints(params?: Record<string, string>) {
  const { data } = await api.get('/quality/customer-complaint', { params })
  return data
}

export async function getCustomerComplaint(id: string) {
  const { data } = await api.get(`/quality/customer-complaint/${id}`)
  return data.data as CustomerComplaint
}

export async function createCustomerComplaint(payload: Partial<CustomerComplaint>) {
  const { data } = await api.post('/quality/customer-complaint', payload)
  return data.data as CustomerComplaint
}

export async function updateCustomerComplaint(id: string, payload: Partial<CustomerComplaint>) {
  const { data } = await api.put(`/quality/customer-complaint/${id}`, payload)
  return data.data as CustomerComplaint
}

export async function deleteCustomerComplaint(id: string) {
  await api.delete(`/quality/customer-complaint/${id}`)
}

export async function escalateComplaintToNCR(id: string) {
  const { data } = await api.post(`/quality/customer-complaint/${id}/escalate-to-ncr`)
  return data
}

/* ─────────── QUALITY - PREVENTIVE ACTIONS (NCR) ─────────── */

export async function addNcrPreventiveAction(ncrId: string, payload: Partial<PreventiveAction>) {
  const { data } = await api.post(`/quality/non-conformance/${ncrId}/preventive-actions`, payload)
  return data.data as NonConformanceReport
}

export async function updateNcrPreventiveAction(ncrId: string, actionId: string, payload: Partial<PreventiveAction>) {
  const { data } = await api.put(`/quality/non-conformance/${ncrId}/preventive-actions/${actionId}`, payload)
  return data.data as NonConformanceReport
}

export async function deleteNcrPreventiveAction(ncrId: string, actionId: string) {
  const { data } = await api.delete(`/quality/non-conformance/${ncrId}/preventive-actions/${actionId}`)
  return data
}

/* ─────────── QUALITY - PREVENTIVE ACTIONS (COMPLAINT) ─────────── */

export async function addComplaintPreventiveAction(complaintId: string, payload: Partial<PreventiveAction>) {
  const { data } = await api.post(`/quality/customer-complaint/${complaintId}/preventive-actions`, payload)
  return data.data as CustomerComplaint
}

export async function updateComplaintPreventiveAction(complaintId: string, actionId: string, payload: Partial<PreventiveAction>) {
  const { data } = await api.put(`/quality/customer-complaint/${complaintId}/preventive-actions/${actionId}`, payload)
  return data.data as CustomerComplaint
}

export async function deleteComplaintPreventiveAction(complaintId: string, actionId: string) {
  const { data } = await api.delete(`/quality/customer-complaint/${complaintId}/preventive-actions/${actionId}`)
  return data
}

export async function getQualityStats(params?: Record<string, string>) {
  const { data } = await api.get('/quality/stats', { params })
  return data.data as QualityStats
}

/* ─────────── QUALITY - 8D REPORTS ─────────── */

export async function getEightDReports(params?: Record<string, string>) {
  const { data } = await api.get('/quality/8d-reports', { params })
  return data
}

export async function getEightDReport(id: string) {
  const { data } = await api.get(`/quality/8d-reports/${id}`)
  return data.data as EightDReport
}

export async function createEightDReport(payload: Partial<EightDReport>) {
  const { data } = await api.post('/quality/8d-reports', payload)
  return data.data as EightDReport
}

export async function updateEightDReport(id: string, payload: Partial<EightDReport>) {
  const { data } = await api.put(`/quality/8d-reports/${id}`, payload)
  return data.data as EightDReport
}

export async function deleteEightDReport(id: string) {
  await api.delete(`/quality/8d-reports/${id}`)
}

export async function exportEightDReportExcel(id: string) {
  const { data } = await api.get(`/quality/8d-reports/${id}/export/excel`, { responseType: 'blob' })
  return data
}

export async function exportEightDReportPdf(id: string) {
  const { data } = await api.get(`/quality/8d-reports/${id}/export/pdf`, { responseType: 'blob' })
  return data
}

/* ─────────── TRAINING - CATEGORIES ─────────── */

export async function getTrainingCategories(params?: Record<string, string>) {
  const { data } = await api.get('/training/categories', { params })
  return data as ApiResponse<TrainingCategory[]>
}

export async function getTrainingCategoryOptions() {
  const { data } = await api.get('/training/categories/options')
  return data.data as { id: string; name: string }[]
}

export async function createTrainingCategory(payload: Partial<TrainingCategory>) {
  const { data } = await api.post('/training/categories', payload)
  return data.data as TrainingCategory
}

export async function updateTrainingCategory(id: string, payload: Partial<TrainingCategory>) {
  const { data } = await api.put(`/training/categories/${id}`, payload)
  return data.data as TrainingCategory
}

export async function deleteTrainingCategory(id: string) {
  await api.delete(`/training/categories/${id}`)
}

/* ─────────── TRAINING - ITEMS ─────────── */

export async function getTrainingItems(params?: Record<string, string>) {
  const { data } = await api.get('/training/items', { params })
  return data as ApiResponse<TrainingItem[]>
}

export async function getTrainingItemOptions() {
  const { data } = await api.get('/training/items/options')
  return data.data as { id: string; itemId: string; name: string }[]
}

export async function getTrainingPlanOptions() {
  const { data } = await api.get('/training/plans/options')
  return data.data as { id: string; planId: string; name: string }[]
}

export async function getTrainingItem(id: string) {
  const { data } = await api.get(`/training/items/${id}`)
  return data.data as TrainingItem
}

export async function createTrainingItem(payload: Partial<TrainingItem>) {
  const { data } = await api.post('/training/items', payload)
  return data.data as TrainingItem
}

export async function updateTrainingItem(id: string, payload: Partial<TrainingItem>) {
  const { data } = await api.put(`/training/items/${id}`, payload)
  return data.data as TrainingItem
}

export async function deleteTrainingItem(id: string) {
  await api.delete(`/training/items/${id}`)
}

/* ─────────── TRAINING - PLANS ─────────── */

export async function getTrainingPlans(params?: Record<string, string>) {
  const { data } = await api.get('/training/plans', { params })
  return data as ApiResponse<TrainingPlan[]>
}

export async function getTrainingPlan(id: string) {
  const { data } = await api.get(`/training/plans/${id}`)
  return data.data as TrainingPlan
}

export async function createTrainingPlan(payload: Partial<TrainingPlan> & { items?: { trainingItemId: string; sortOrder?: number; isRequired?: boolean }[] }) {
  const { data } = await api.post('/training/plans', payload)
  return data.data as TrainingPlan
}

export async function updateTrainingPlan(id: string, payload: Partial<TrainingPlan> & { items?: { trainingItemId: string; sortOrder?: number; isRequired?: boolean }[] }) {
  const { data } = await api.put(`/training/plans/${id}`, payload)
  return data.data as TrainingPlan
}

export async function deleteTrainingPlan(id: string) {
  await api.delete(`/training/plans/${id}`)
}

/* ─────────── TRAINING - ASSIGNMENTS ─────────── */

export async function getTrainingAssignments(params?: Record<string, string>) {
  const { data } = await api.get('/training/assignments', { params })
  return data as ApiResponse<TrainingAssignment[]>
}

export async function getTrainingAssignment(id: string) {
  const { data } = await api.get(`/training/assignments/${id}`)
  return data.data as TrainingAssignment
}

export async function createTrainingAssignment(payload: { trainingPlanId?: string; trainingItemId?: string; userId: string; userName?: string; dueDate?: string }) {
  const { data } = await api.post('/training/assignments', payload)
  return data.data as TrainingAssignment
}

export async function updateTrainingAssignment(id: string, payload: Partial<TrainingAssignment>) {
  const { data } = await api.put(`/training/assignments/${id}`, payload)
  return data.data as TrainingAssignment
}

export async function deleteTrainingAssignment(id: string) {
  await api.delete(`/training/assignments/${id}`)
}

export async function getTrainingRecords(assignmentId: string) {
  const { data } = await api.get(`/training/assignments/${assignmentId}/records`)
  return data.data as TrainingRecord[]
}

export async function updateTrainingRecord(id: string, payload: Partial<TrainingRecord>) {
  const { data } = await api.put(`/training/assignments/records/${id}`, payload)
  return data.data as TrainingRecord
}

export async function startTrainingAssignment(id: string) {
  const { data } = await api.put(`/training/assignments/${id}/start`)
  return data.data as TrainingAssignment
}

export async function selfUpdateTrainingRecord(id: string, payload: Partial<TrainingRecord>) {
  const { data } = await api.put(`/training/assignments/records/${id}/self`, payload)
  return data.data as TrainingRecord
}

/* ─────────── TRAINING - STATS ─────────── */

export async function getTrainingStats(params?: Record<string, string>) {
  const { data } = await api.get('/training/stats', { params })
  return data.data as TrainingStats
}

/* ─────────── TRAINING - EXTERNAL ─────────── */

export async function getExternalTrainings(params?: Record<string, string>) {
  const { data } = await api.get('/training/external-trainings', { params })
  return data
}

export async function getExternalTraining(id: string) {
  const { data } = await api.get(`/training/external-trainings/${id}`)
  return data.data as ExternalTraining
}

export async function createExternalTraining(payload: Partial<ExternalTraining>) {
  const { data } = await api.post('/training/external-trainings', payload)
  return data.data as ExternalTraining
}

export async function updateExternalTraining(id: string, payload: Partial<ExternalTraining>) {
  const { data } = await api.put(`/training/external-trainings/${id}`, payload)
  return data.data as ExternalTraining
}

export async function deleteExternalTraining(id: string) {
  await api.delete(`/training/external-trainings/${id}`)
}

/* ─────────── TRAINING - SKILL MATRIX ─────────── */

export async function getSkillMatrices(params?: Record<string, string>) {
  const { data } = await api.get('/training/skill-matrices', { params })
  return data as ApiResponse<SkillMatrix[]>
}

export async function createSkillMatrix(payload: Partial<SkillMatrix>) {
  const { data } = await api.post('/training/skill-matrices', payload)
  return data.data as SkillMatrix
}

export async function updateSkillMatrix(id: string, payload: Partial<SkillMatrix>) {
  const { data } = await api.put(`/training/skill-matrices/${id}`, payload)
  return data.data as SkillMatrix
}

export async function deleteSkillMatrix(id: string) {
  await api.delete(`/training/skill-matrices/${id}`)
}

/* ─────────── TRAINING - COMPETENCY ─────────── */

export async function getCompetencies(params?: Record<string, string>) {
  const { data } = await api.get('/training/competencies', { params })
  return data as ApiResponse<Competency[]>
}

export async function createCompetency(payload: Partial<Competency>) {
  const { data } = await api.post('/training/competencies', payload)
  return data.data as Competency
}

export async function updateCompetency(id: string, payload: Partial<Competency>) {
  const { data } = await api.put(`/training/competencies/${id}`, payload)
  return data.data as Competency
}

export async function deleteCompetency(id: string) {
  await api.delete(`/training/competencies/${id}`)
}

/* ─────────── NOTIFICATIONS ─────────── */

export async function getNotificationSmtpConfig() {
  const { data } = await api.get('/notifications/smtp')
  return data.data as { id: string; smtpHost: string; smtpPort: number; smtpUser: string; fromName: string; fromEmail: string; useTls: boolean; isActive: boolean } | null
}

export async function saveNotificationSmtpConfig(payload: { smtpHost: string; smtpPort: number; smtpUser: string; smtpPass: string; fromName: string; fromEmail: string; useTls: boolean }) {
  const { data } = await api.post('/notifications/smtp', payload)
  return data.data
}

export async function testNotificationSmtp(payload: { smtpHost: string; smtpPort: number; smtpUser: string; smtpPass: string; useTls: boolean }) {
  const { data } = await api.post('/notifications/smtp/test', payload)
  return data
}

export async function getNotificationPreferences() {
  const { data } = await api.get('/notifications/preferences')
  return data.data as NotificationPreference[]
}

export async function updateNotificationPreference(eventKey: string, payload: { isEnabled: boolean; recipients: string[]; ccRecipients: string[]; subjectTemplate?: string }) {
  const { data } = await api.put(`/notifications/preferences/${eventKey}`, payload)
  return data.data as NotificationPreference
}

export async function getNotificationLogs(params?: Record<string, string>) {
  const { data } = await api.get('/notifications/logs', { params })
  return data
}

export async function resendNotificationEmail(id: string) {
  const { data } = await api.post(`/notifications/logs/${id}/resend`)
  return data
}

export async function sendTestNotificationEmail(payload: { to: string; subject?: string; body?: string }) {
  const { data } = await api.post(`/notifications/test-email`, payload)
  return data
}

export async function getInAppNotifications() {
  const { data } = await api.get('/notifications')
  return data.data as InAppNotificationFeed
}

export async function markInAppNotificationRead(id: string) {
  const { data } = await api.patch(`/notifications/${id}/read`)
  return data.data
}

export async function markAllInAppNotificationsRead() {
  const { data } = await api.patch('/notifications/read-all')
  return data.data
}

export async function getInAppNotificationSettings() {
  const { data } = await api.get('/notifications/settings')
  return data.data as { inAppEnabled: boolean }
}

export async function updateInAppNotificationSettings(payload: { inAppEnabled: boolean }) {
  const { data } = await api.put('/notifications/settings', payload)
  return data.data as { inAppEnabled: boolean }
}

export async function getDataWipeStatus() {
  const { data } = await api.get('/settings/data-wipe')
  return data.data as DataWipeInfo | null
}

export async function performDataWipe() {
  const { data } = await api.post('/settings/data-wipe')
  return data.data as DataWipeInfo
}

export async function revertDataWipe() {
  const { data } = await api.post('/settings/data-wipe/revert')
  return data.data as DataWipeInfo
}

/* ─────────── SETTINGS - BACKUPS ─────────── */

export async function getBackupConfig() {
  const { data } = await api.get('/settings/backups/config')
  return data.data as BackupConfigInfo
}

export async function updateBackupConfig(payload: { enabled?: boolean; frequency?: 'monthly' | 'quarterly'; emailEnabled?: boolean; emailTo?: string | null }) {
  const { data } = await api.put('/settings/backups/config', payload)
  return data.data as BackupConfigInfo
}

export async function getBackups() {
  const { data } = await api.get('/settings/backups')
  return data.data as BackupInfo[]
}

export async function createBackup() {
  const { data } = await api.post('/settings/backups')
  return data.data as BackupInfo
}

export async function downloadBackup(id: string) {
  const { data } = await api.get(`/settings/backups/${id}/download`, { responseType: 'blob' })
  return data as Blob
}

export async function deleteBackup(id: string) {
  const { data } = await api.delete(`/settings/backups/${id}`)
  return data.data as BackupInfo
}

export async function getStockShortages(includeClosed = false) {
  const { data } = await api.get('/materials/stock-shortages', {
    params: includeClosed ? { includeClosed: '1' } : {},
  })
  return data.data as StockShortage[]
}

export async function getStockShortageGroups(includeClosed = false) {
  const { data } = await api.get('/materials/stock-shortages/grouped', {
    params: includeClosed ? { includeClosed: '1' } : {},
  })
  return data.data as StockShortageGroups
}

export async function getCompany() {
  const { data } = await api.get('/settings/company')
  return data.data as Company
}

export interface DeploymentCapabilities {
  multiLevelOrg: boolean
}

/** Public deployment capabilities (runtime env, not a build-time flag). */
export async function getCapabilities() {
  const { data } = await api.get('/capabilities')
  return data.data as DeploymentCapabilities
}

export async function updateCompany(payload: Partial<Company>) {
  const { data } = await api.put('/settings/company', payload)
  return data.data as Company
}

// Public (no auth) — used by login page, tab title and favicon.
export async function getBranding() {
  const { data } = await api.get('/settings/company/branding')
  return data.data as CompanyBranding
}

let brandingPromise: Promise<CompanyBranding | null> | null = null
export function fetchBranding() {
  if (!brandingPromise) brandingPromise = getBranding().catch(() => null)
  return brandingPromise
}

/* ─────────── SETTINGS - SKILL MATRIX FIELDS ─────────── */

export async function getSkillMatrixFields(params?: Record<string, string>) {
  const { data } = await api.get('/settings/skill-matrix-fields', { params })
  return data as ApiResponse<SkillMatrixField[]>
}

export async function createSkillMatrixField(payload: Partial<SkillMatrixField>) {
  const { data } = await api.post('/settings/skill-matrix-fields', payload)
  return data.data as SkillMatrixField
}

export async function updateSkillMatrixField(id: string, payload: Partial<SkillMatrixField>) {
  const { data } = await api.put(`/settings/skill-matrix-fields/${id}`, payload)
  return data.data as SkillMatrixField
}

export async function deleteSkillMatrixField(id: string) {
  await api.delete(`/settings/skill-matrix-fields/${id}`)
}

export async function checkDependencies(service: string, model: string, id: string) {
  const { data } = await api.get(`/${service}/check-dependencies/${model}/${id}`)
  return data.data as { dependencies: Array<{ model: string; count: number; description: string }> }
}

/* ---------------------------------------------------------------------------
 * Picker fallback helper — store fetchers call the permissioned list endpoint;
 * on 403 (user lacks *_VIEW but may hold only create/edit on the consuming
 * form) they transparently fall back to the authenticate-only /options
 * endpoint so dependent dropdowns still populate. Admin users (full perms)
 * always take the full-data path.
 * ------------------------------------------------------------------------ */
export async function withPickerFallback<T>(
  full: Promise<{ data?: T[] | null }>,
  options: () => Promise<T[]>,
): Promise<T[]> {
  try {
    const res = await full
    return Array.isArray(res?.data) ? (res.data as T[]) : []
  } catch (err) {
    if ((err as { response?: { status?: number } })?.response?.status === 403) {
      return options()
    }
    throw err
  }
}

/* ---------------------------------------------------------------------------
 * Permission-free picker endpoints (any authenticated user; minimal fields).
 * ------------------------------------------------------------------------ */

/* Sales */
export async function getSalesCustomerOptions() {
  const { data } = await api.get('/sales/customers/options')
  return data.data as { id: string; customerId: string; customerName: string }[]
}

export async function getQuotationOptions() {
  const { data } = await api.get('/sales/quotations/options')
  return data.data as {
    id: string; quotationReference: string; customerName: string
    lines?: { id: string; productNoName?: string; revision?: string; orderReceived?: boolean; productId?: string | null }[]
  }[]
}

export async function getCustomerOrderOptions() {
  const { data } = await api.get('/sales/customer-orders/options')
  return data.data as {
    id: string; orderNumber: string; customerName: string; partNumberName?: string
    lines?: { id: string; productNoName?: string; quantity?: number; revision?: string }[]
  }[]
}

export async function getWorkOrderOptions() {
  const { data } = await api.get('/sales/work-orders/options')
  return data.data as {
    id: string; workOrderBatchNumber?: string; customerOrderNumber?: string
    partNumberName?: string; revision?: string; quantity?: number
  }[]
}

export async function getSaleInvoiceOptions() {
  const { data } = await api.get('/sales/sale-invoices/options')
  return data.data as { id: string; invoiceNumber: string; customerName: string; status?: string }[]
}

/* Engineering */
export async function getProductOptions() {
  const { data } = await api.get('/engineering/products/options')
  return data.data as {
    id: string; productNo: string; internalPn?: string | null; name: string; status?: string; approvalStatus?: string; revision?: string
    sourceCustomer?: string | null; sourceOrderNumber?: string | null; drawingNo?: string | null; drawingRevision?: string | null
  }[]
}

export async function getPartOptions() {
  const { data } = await api.get('/engineering/parts/options')
  return data.data as {
    id: string; partNo: string; name: string; revision?: string | null
    make?: string[] | null; manufacturingNo?: string[] | null; unit?: string | null
  }[]
}

export async function getProcessDetailOptions() {
  const { data } = await api.get('/engineering/process-details/options')
  return data.data as {
    id: string; productId?: string; operationDetail?: string; machine?: string; description?: string
  }[]
}

export async function getProcessMachineMappingOptions() {
  const { data } = await api.get('/engineering/process-machine-mappings/options')
  return data.data as {
    id: string; productId?: string; productNumber?: string | null; operationDetail?: string;
    machineId?: string; machineName?: string;
    alternativeMachines?: { name: string; id?: string }[] | null
  }[]
}

export async function getBOMOptions() {
  const { data } = await api.get('/engineering/boms/options')
  return data.data as {
    id: string; productPartNo?: string; componentPartNo?: string; componentPartName?: string
    quantityRequired?: number; unit?: string
  }[]
}

/* Material */
export async function getVendorOptions() {
  const { data } = await api.get('/materials/vendors/options')
  return data.data as { id: string; name: string }[]
}

export async function getPurchaseOrderOptions() {
  const { data } = await api.get('/materials/purchase-orders/options')
  return data.data as {
    id: string; poNumber: string; status?: string; supplierId?: string; supplierReference?: string
    supplier?: { id: string; name: string; code?: string }
    lines?: { id: string; partNumber?: string; description?: string; quantity?: number }[]
  }[]
}

export async function getPOTermOptions() {
  const { data } = await api.get('/materials/po-terms/options')
  return data.data as { id: string; text?: string }[]
}

export async function getStockRegisterOptions() {
  const { data } = await api.get('/materials/stock-register/options')
  return data.data as { id: string; partNumber?: string; locationBin?: string; currentStock?: number }[]
}

export async function getLocationOptions() {
  const { data } = await api.get('/materials/locations/options')
  return data.data as { id: string; name?: string; code?: string }[]
}

export async function getMaterialRequirementOptions() {
  const { data } = await api.get('/materials/material-requirements/options')
  return data.data as {
    id: string; mrNumber?: string; componentPartNo?: string; quantityRequired?: number
  }[]
}

export async function getPurchaseInwardOptions() {
  const { data } = await api.get('/materials/purchase-inward/options')
  return data.data as {
    id: string; orderNumber?: string; status?: string; supplierId?: string; supplierName?: string
    lines?: {
      id: string; partNumber?: string; quantityOrdered?: number; quantityReceived?: number; inspectionStatus?: string
    }[]
  }[]
}

export async function getMaterialBatchOptions() {
  const { data } = await api.get('/materials/batch-management/options')
  return data.data as { id: string; batchNumber?: string }[]
}

/* Production */
export async function getProductionBatchOptions() {
  const { data } = await api.get('/production/batches/options')
  return data.data as {
    id: string; batchNumber?: string; productId?: string; productNo?: string
    productName?: string; batchQuantity?: number
  }[]
}

export async function getRouteCardOptions() {
  const { data } = await api.get('/production/route-cards/options')
  return data.data as {
    id: string; routeCardNo?: string; partNumberName?: string; workOrderBatchNumber?: string
    status?: string; lines?: { id: string }[]
  }[]
}

export async function getToolOptions() {
  const { data } = await api.get('/production/tools/options')
  return data.data as { id: string; partNumber?: string; description?: string }[]
}

export async function getFixtureDetailOptions() {
  const { data } = await api.get('/production/fixture-details/options')
  return data.data as { id: string; fixtureId?: string; fixtureName?: string; linkedMachine?: string }[]
}

/* Maintenance */
export async function getMachineOptions() {
  const { data } = await api.get('/maintenance/machines/options')
  return data.data as {
    id: string; machineId?: string; machineName?: string; machineType?: string; makeModel?: string
  }[]
}

export async function getSpareOptions() {
  const { data } = await api.get('/maintenance/spares/options')
  return data.data as { id: string; sparePartId?: string; sparePartName?: string }[]
}

export async function getPlannedMaintenanceOptions() {
  const { data } = await api.get('/maintenance/planned-maintenances/options')
  return data.data as {
    id: string; pmId?: string; maintenanceType?: string; machineId?: string; machineName?: string
  }[]
}

/* Quality */
export async function getInstrumentOptions() {
  const { data } = await api.get('/quality/instruments/options')
  return data.data as { id: string; instrumentId?: string; instrumentName?: string }[]
}

export async function getQualityPlanOptions() {
  const { data } = await api.get('/quality/quality-plans/options')
  return data.data as {
    id: string; planId?: string; productPartNo?: string; productName?: string
    processId?: string; processName?: string
  }[]
}

export async function getIncomingInspectionOptions() {
  const { data } = await api.get('/quality/incoming-inspections/options')
  return data.data as { id: string; inspectionNo?: string; partNumber?: string; supplierName?: string }[]
}

export async function getInprocessInspectionOptions() {
  const { data } = await api.get('/quality/inprocess-inspections/options')
  return data.data as {
    id: string; inspectionNo?: string; batchNumber?: string; operationDetail?: string; status?: string
  }[]
}

export async function getFinalInspectionOptions() {
  const { data } = await api.get('/quality/final-inspections/options')
  return data.data as { id: string; inspectionNo?: string; workOrderBatchNumber?: string; status?: string }[]
}

export async function getFgCreditOptions() {
  const { data } = await api.get('/quality/fg-credits/options')
  return data.data as { id: string; fgCreditNo?: string; partNumberName?: string; quantityCredited?: number }[]
}

/* Settings */
export async function getSkillMatrixFieldOptions() {
  const { data } = await api.get('/settings/skill-matrix-fields/options')
  return data.data as { id: string; name: string }[]
}

/* Support tickets — gateway /api/v1/support → notification-service → MC (device auth) */
/** Is the ticket channel wired up? `available:false` → widget offers WhatsApp. */
export async function getSupportStatus() {
  const { data } = await api.get('/support/status')
  return data.data as import('@/types').SupportStatus
}

export async function getSupportTickets(params?: Record<string, string | number>) {
  const { data } = await api.get('/support/tickets', { params })
  return {
    items: (data.data as import('@/types').SupportTicket[]) || [],
    meta: (data.meta as { total?: number; page?: number; pageSize?: number; totalPages?: number }) || null,
  }
}

export async function getSupportTicket(id: number | string) {
  const { data } = await api.get(`/support/tickets/${id}`)
  return data.data as import('@/types').SupportTicket
}

export async function createSupportTicket(payload: {
  subject: string
  module?: string
  priority?: string
  body: string
  attachments?: import('@/types').SupportAttachment[]
}) {
  const { data } = await api.post('/support/tickets', payload)
  return data.data as import('@/types').SupportTicket
}

export async function replySupportTicket(
  id: number | string,
  payload: { body: string; attachments?: import('@/types').SupportAttachment[] }
) {
  const { data } = await api.post(`/support/tickets/${id}/messages`, payload)
  return data.data as {
    ticket: import('@/types').SupportTicket
    message: import('@/types').SupportMessage
  }
}

/** The customer opened the thread — clears its unread badge in My tickets. */
export async function markSupportTicketSeen(id: number | string) {
  const { data } = await api.post(`/support/tickets/${id}/seen`, {})
  return data.data as import('@/types').SupportTicket
}

/** The customer closed their own ticket — it was not an issue after all. */
export async function closeSupportTicket(id: number | string) {
  const { data } = await api.post(`/support/tickets/${id}/close`, {})
  return data.data as import('@/types').SupportTicket
}

export default api
