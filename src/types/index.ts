export interface User {
  id: string
  email: string
  firstName: string
  lastName: string
  employeeCode: string | null
  departmentId: string
  department?: { id: string; name: string; slug: string }
  roleId: string
  role?: { id: string; name: string; slug: string }
  roleSlug?: string
  permissions?: string[]
  isActive: boolean
  isVerified: boolean
  dateOfBirth?: string | null
  avatarUrl?: string | null
  aboutMe?: string | null
  daysUntilBirthday?: number
  lastLoginAt: string | null
  createdAt: string
  updatedAt: string
}

export interface Department {
  id: string
  name: string
  slug: string
  description: string | null
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface Role {
  id: string
  name: string
  slug: string
  description: string | null
  departmentId: string
  department?: { id: string; name: string; slug: string }
  permissions?: Permission[]
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface Permission {
  id: string
  name: string
  slug: string
  module: string
  description: string | null
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface PermissionAction {
  permissionId: string
  canCreate: boolean
  canView: boolean
  canEdit: boolean
  canDelete: boolean
}

export interface UserPermissionActions {
  allAccess: boolean
  permissions: {
    permissionId: string
    slug: string
    name: string
    module: string
    actions: { canCreate: boolean; canView: boolean; canEdit: boolean; canDelete: boolean }
  }[]
}

export type ThemeMode = 'dark' | 'light' | 'system'

export interface Vendor {
  id: string
  name: string
  code: string
  contactPerson: string | null
  email: string | null
  phone: string | null
  address: string | null
  taxId: string | null
  gstDocUrl: string | null
  panDocUrl: string | null
  status: string
  createdAt: string
  updatedAt: string
}

export interface OrderRegister {
  id: string
  orderNumber: string
  customerId: string | null
  customer?: { id: string; name: string; code: string }
  contractRef: string | null
  description: string | null
  quantity: number
  unit: string | null
  expectedDate: string | null
  status: string
  notes: string | null
  createdAt: string
  updatedAt: string
}

export interface MaterialInwardLine {
  id: string
  materialInwardId: string
  partId: string | null
  materialCode: string | null
  quantity: number
  storageRackNo: string | null
  rmPricePerPiece: number | null
  heatCode: string | null
  qtyAlreadyDispatched: number
  isChallanBillable: boolean
}

export interface MaterialInward {
  id: string
  challanNo: string
  challanDate: string | null
  customerId: string | null
  customer?: { id: string; name: string; code: string }
  materialType: string | null
  exciseChallanNo: string | null
  exciseChallanDate: string | null
  lines: MaterialInwardLine[]
  status: string
  notes: string | null
  createdAt: string
  updatedAt: string
}

export interface PurchaseOrderItem {
  id?: string
  description: string | null
  quantity: number
  unitPrice: number | null
  discount: number
}

export interface POTerm {
  id: string
  text: string
  isDefault: boolean
  isActive: boolean
}

export interface PurchaseOrder {
  id: string
  poNumber: string
  supplierId: string
  supplier?: { id: string; name: string; code: string }
  poDate: string | null
  supplierReference: string | null
  supplierReferenceDate: string | null
  currency: string
  notes: string | null
  requiredDate: string | null
  notLaterDate: string | null
  items: PurchaseOrderItem[]
  termSelections?: { id: string; termId: string; isChecked: boolean; term?: POTerm }[]
  status: string
  revision: number
  createdAt: string
  updatedAt: string
}

export interface QuarantineReview {
  id: string
  batchId: string
  batchNumber?: string
  materialDescription: string
  quantity: number
  reason: string | null
  status: string
  reviewedBy: string | null
  reviewedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface Batch {
  id: string
  batchNumber: string
  materialInwardLineId: string | null
  materialInwardLine?: MaterialInwardLine
  parentBatchId: string | null
  parentBatch?: Batch
  childBatches?: Batch[]
  description: string | null
  remarks: string | null
  quantity: number
  unit: string | null
  alloyType: string | null
  heatNumber: string | null
  status: string
  createdAt: string
  updatedAt: string
}

export interface BatchEvent {
  id: string
  batchId: string
  eventType: string
  description: string | null
  userId: string | null
  metadata: Record<string, unknown> | null
  createdAt: string
}

export interface BatchTraceability {
  id: string
  batchNumber: string
  heatNumber: string | null
  alloyType: string | null
  description: string | null
  quantity: number
  unit: string | null
  status: string
  events: BatchEvent[]
  materialInwardLine?: MaterialInwardLine
  parentBatch?: Batch
  childBatches?: Batch[]
  createdAt: string
  updatedAt: string
}

export interface DeliveryChallanLine {
  id: string
  deliveryChallanId: string
  sourceChallanLineId: string | null
  description: string | null
  quantity: number
  remarks: string | null
}

export interface DeliveryChallan {
  id: string
  dcNumber: string
  direction: 'to-customer' | 'to-supplier'
  customerId: string | null
  customer?: { id: string; name: string; code: string }
  supplierId: string | null
  supplier?: { id: string; name: string; code: string }
  dcDate: string | null
  dcType: string | null
  modeOfDispatch: string | null
  customerReference: string | null
  referenceDate: string | null
  generalComment: string | null
  lines: DeliveryChallanLine[]
  status: string
  createdAt: string
  updatedAt: string
}

export interface Customer {
  id: string
  name: string
  code: string
  contactPerson: string | null
  email: string | null
  phone: string | null
  address: string | null
  taxId: string | null
  isActive: boolean
}

export interface SalesCustomer {
  id: string
  customerName: string
  customerId: string
  contactPerson1: string
  contactPerson2: string | null
  phone1: string
  phone2: string | null
  email1: string | null
  email2: string | null
  addressLine1: string | null
  addressLine2: string | null
  addressLine3: string | null
  addressLine4: string | null
  gstinNo: string | null
  panNo: string | null
  isCustomerActive: boolean
  customerSegment: string
  createdAt: string
  updatedAt: string
}

export interface Quotation {
  id: string
  quotationReference: string
  date: string | null
  customerName: string
  partNumberName: string | null
  revision: string | null
  quantity: number | null
  price: number | null
  leadTime: string | null
  orderReceived: boolean
  createdAt: string
  updatedAt: string
}

export interface CustomerOrder {
  id: string
  orderNumber: string
  date: string | null
  customerName: string
  partNumberName: string | null
  revision: string | null
  quantity: number | null
  deliveryDate: string | null
  invoiceNo: string | null
  dispatchedQuantity: number | null
  dispatchDate: string | null
  createdAt: string
  updatedAt: string
}

export interface WorkOrder {
  id: string
  customerOrderId: string
  customerOrderNumber: string | null
  date: string | null
  workOrderBatchNumber: string
  workOrderDate: string | null
  partNumberName: string | null
  revision: string | null
  quantity: number | null
  deliveryDate: string | null
  createdAt: string
  updatedAt: string
}

export interface SaleInvoice {
  id: string
  invoiceNumber: string
  date: string | null
  customerName: string
  workOrderBatchNumber: string | null
  partNumberName: string | null
  quantity: number | null
  amount: number | null
  createdAt: string
  updatedAt: string
}

export interface ProductDetail {
  id: string
  productNo: string
  name: string
  revision: string | null
  drawingNo: string | null
  drawingRevision: string | null
  processSheet: string | null
  processSheetRevision: string | null
  createdAt: string
  updatedAt: string
}

export interface PartDetail {
  id: string
  partNo: string
  name: string
  revision: string | null
  drawingNo: string | null
  drawingRevision: string | null
  createdAt: string
  updatedAt: string
}

export interface BOM {
  id: string
  productPartId: string
  productPartNo: string | null
  productPartType: string | null
  componentPartId: string
  componentPartNo: string | null
  componentPartName: string | null
  quantityRequired: number
  unit: string | null
  revision: string | null
  createdAt: string
  updatedAt: string
}

export interface EngineeringChangeNote {
  id: string
  ecnNo: string
  date: string | null
  productId: string
  productNo: string | null
  name: string | null
  revision: string | null
  ecnDetails: string | null
  partNumber: string | null
  createdAt: string
  updatedAt: string
}

export interface ProcessDetail {
  id: string
  productId: string
  productNumber: string | null
  operationDetail: string
  revision: string | null
  programNumber: string | null
  setupTime: string | null
  machineTime: string | null
  createdAt: string
  updatedAt: string
}

export interface ProcessMachineMapping {
  id: string
  productId: string
  productNumber: string | null
  operationDetail: string
  processDetailId: string | null
  machineName: string
  machineId: string | null
  revision: string | null
  createdAt: string
  updatedAt: string
}

export interface SupplierDetail {
  id: string
  supplierName: string
  supplierId: string
  contactPerson1: string
  contactPerson2: string | null
  phone1: string
  phone2: string | null
  addressLine1: string | null
  addressLine2: string | null
  addressLine3: string | null
  addressLine4: string | null
  gstinNo: string | null
  panNo: string | null
  gstDocUrl: string | null
  panDocUrl: string | null
  isSupplierActive: boolean
  supplierScope: string
  createdAt: string
  updatedAt: string
}

export interface MaterialPurchaseOrderLine {
  id: string
  purchaseOrderId: string
  partNumber: string
  description: string | null
  revision: string | null
  quantity: number
  requiredDate: string | null
}

export interface MaterialPurchaseOrder {
  id: string
  poNumber: string
  date: string | null
  supplierId: string
  supplierName: string
  supplierReference: string | null
  supplierReferenceDate: string | null
  currency: string | null
  notes: string | null
  termsConditions: string | null
  createdAt: string
  updatedAt: string
}

export interface MaterialInwardRecord {
  id: string
  supplierName: string
  orderNumber: string
  partNumber: string | null
  description: string | null
  revision: string | null
  quantityOrdered: number | null
  quantityReceived: number | null
  dcReference: string | null
  dcDate: string | null
  createdAt: string
  updatedAt: string
}

export interface StockRegister {
  id: string
  partNumber: string
  description: string | null
  revision: string | null
  quantityIn: number | null
  quantityOut: number | null
  locationBin: string | null
  createdAt: string
  updatedAt: string
}

export interface MaterialIssue {
  id: string
  issueNo: string
  date: string | null
  partNumber: string
  description: string | null
  quantityIssued: number
  issuedTo: string | null
  remarks: string | null
  createdAt: string
  updatedAt: string
}

export interface RejectionReturn {
  id: string
  rejectionNo: string
  date: string | null
  supplierName: string
  partNumber: string
  quantityRejected: number
  reason: string | null
  returnStatus: string
  createdAt: string
  updatedAt: string
}

export interface RouteCardLine {
  id: string
  routeCardId: string
  sequenceNo: number
  operationDetail: string
  machineAssigned: string | null
  setupTime: string | null
  machineTime: string | null
  status: string
}

export interface RouteCard {
  id: string
  routeCardNo: string
  workOrderId: string
  workOrderBatchNumber: string | null
  partNumberName: string | null
  revision: string | null
  dateCreated: string | null
  totalOperations: number
  status: string
  createdAt: string
  updatedAt: string
}

export interface MachineSchedule {
  id: string
  scheduleId: string
  machineName: string
  workOrderBatchNumber: string | null
  operationDetail: string | null
  scheduledDate: string | null
  shift: string | null
  setupTime: string | null
  machineTime: string | null
  status: string
  createdAt: string
  updatedAt: string
}

export interface LogEntry {
  id: string
  logNo: string
  date: string | null
  routeCardNo: string
  operationDetail: string | null
  machine: string | null
  operatorName: string
  startTime: string | null
  endTime: string | null
  quantityProduced: number
  quantityRejected: number | null
  rejectionReason: string | null
  remarks: string | null
  createdAt: string
  updatedAt: string
}

export interface FixtureDetail {
  id: string
  fixtureId: string
  fixtureName: string
  linkedPartNumber: string | null
  linkedMachine: string | null
  condition: string
  location: string | null
  lastMaintenanceDate: string | null
  remarks: string | null
  createdAt: string
  updatedAt: string
}

export interface DispatchDetail {
  dcId: string
  dcNumber: string
  dcDate: string | null
  direction: string
  status: string
  customerName: string | null
  supplierName: string | null
  description: string | null
  quantity: number
  remarks: string | null
}

export interface ClosedChallanDetail {
  challanNo: string
  challanDate: string | null
  customer: { id: string; name: string; code: string } | null
  dcDetails: { dcNumber: string; dcDate: string | null; quantity: number }[]
  totalDispatched: number
}

export interface ProcessInventoryItem {
  batchId: string
  batchNumber: string
  heatCode: string | null
  batchRemarks: string | null
  quantity: number
  status: string
  challanNo: string | null
  purchaseRefDate: string | null
  qtyReceived: number | null
  drawingNo: string | null
  drawingName: string | null
}

export interface InventoryAllocation {
  id: string
  batchId: string
  workOrderId: string | null
  allocatedQuantity: number
  allocatedTo: string | null
  notes: string | null
  createdAt: string
  updatedAt: string
}

export interface MachineDetail {
  id: string
  machineId: string
  machineName: string
  machineType: string
  makeModel: string | null
  location: string | null
  status: string
  installationDate: string | null
  remarks: string | null
  createdAt: string
  updatedAt: string
}

export interface PlannedMaintenance {
  id: string
  pmId: string
  machineId: string
  machineName: string
  maintenanceType: string
  frequency: string
  frequencyValue: number | null
  lastDoneDate: string | null
  nextDueDate: string | null
  responsiblePerson: string | null
  status: string
  createdAt: string
  updatedAt: string
}

export interface MaintenanceDetail {
  id: string
  maintenanceNo: string
  date: string | null
  machineId: string
  machineName: string
  relatedPmId: string | null
  maintenanceType: string
  problemDescription: string
  actionTaken: string | null
  sparesUsed: string | null
  downtimeStart: string | null
  downtimeEnd: string | null
  downtimeDuration: string | null
  technicianName: string
  status: string
  createdAt: string
  updatedAt: string
}

export interface SparesManagement {
  id: string
  sparePartId: string
  sparePartName: string
  linkedMachineId: string | null
  linkedMachineName: string | null
  quantityInStock: number | null
  unit: string
  reorderLevel: number | null
  supplierName: string | null
  lastPurchaseDate: string | null
  storageLocation: string | null
  remarks: string | null
  createdAt: string
  updatedAt: string
}

export interface QualityPlan {
  id: string
  planId: string
  productPartNo: string
  revision: string | null
  characteristic: string
  specification: string | null
  tolerance: string | null
  inspectionStage: string
  instrumentRequired: string | null
  samplingPlan: string | null
  remarks: string | null
  createdAt: string
  updatedAt: string
}

export interface IncomingInspection {
  id: string
  inspectionNo: string
  date: string | null
  supplierName: string
  orderNumber: string | null
  partNumber: string
  qpRef: string | null
  quantityInspected: number
  quantityAccepted: number | null
  quantityRejected: number | null
  rejectionReason: string | null
  inspectedBy: string | null
  result: string
  createdAt: string
  updatedAt: string
}

export interface InprocessInspection {
  id: string
  inspectionNo: string
  date: string | null
  routeCardNo: string
  operationDetail: string | null
  partNumber: string | null
  qpRef: string | null
  quantityChecked: number
  quantityAccepted: number | null
  quantityRejected: number | null
  rejectionReason: string | null
  inspectedBy: string | null
  result: string
  createdAt: string
  updatedAt: string
}

export interface FinalInspection {
  id: string
  inspectionNo: string
  date: string | null
  workOrderBatchNumber: string
  partNumber: string | null
  qpRef: string | null
  quantityInspected: number
  quantityAccepted: number | null
  quantityRejected: number | null
  rejectionReason: string | null
  inspectedBy: string | null
  result: string
  createdAt: string
  updatedAt: string
}

export interface FAILine {
  id: string
  faiReportId: string
  characteristicNo: string
  characteristicDesc: string
  specification: string | null
  tolerance: string | null
  actualValue: string | null
  instrumentUsed: string | null
  result: string
}

export interface FAIReport {
  id: string
  faiNo: string
  date: string | null
  partNumber: string
  revision: string | null
  workOrderBatchNumber: string | null
  preparedBy: string | null
  overallStatus: string
  remarks: string | null
  createdAt: string
  updatedAt: string
}

export interface DimensionLine {
  id: string
  dimensionReportId: string
  featureName: string
  nominalValue: string | null
  tolerance: string | null
  actualValue: string | null
  instrumentUsed: string | null
  result: string
}

export interface DimensionReport {
  id: string
  reportNo: string
  date: string | null
  partNumber: string
  linkedInspectionType: string
  linkedInspectionNo: string | null
  measuredBy: string | null
  overallResult: string
  remarks: string | null
  createdAt: string
  updatedAt: string
}

export interface Instrument {
  id: string
  instrumentId: string
  instrumentName: string
  type: string
  range: string | null
  leastCount: string | null
  makeModel: string | null
  location: string | null
  calibrationStatus: string
  remarks: string | null
  createdAt: string
  updatedAt: string
}

export interface CalibrationPlan {
  id: string
  calibrationId: string
  instrumentId: string
  instrumentName: string
  agency: string | null
  frequency: string
  lastCalibrationDate: string | null
  nextDueDate: string | null
  certNo: string | null
  status: string
  remarks: string | null
  createdAt: string
  updatedAt: string
}

export interface ApiResponse<T = unknown> {
  success: boolean
  message: string
  data: T
  meta?: {
    total: number
    page: number
    limit: number
  }
}

export interface LoginResponse {
  accessToken: string
  refreshToken: string
  user: User
}

export interface AuthState {
  user: User | null
  accessToken: string | null
  refreshToken: string | null
  isAuthenticated: boolean
  setAuth: (data: LoginResponse) => void
  setTokens: (accessToken: string, refreshToken: string) => void
  logout: () => Promise<void>
  can: (permission: string) => boolean
  canManageRBAC: () => boolean
  isSuperAdmin: () => boolean
  hasModuleAccess: (modulePrefix: string) => boolean
}
