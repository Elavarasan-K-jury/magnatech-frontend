export interface Plant {
  id: string
  name: string
  code: string
  address?: string | null
  city?: string | null
  state?: string | null
  country?: string | null
  pincode?: string | null
  phone?: string | null
  email?: string | null
  gstNumber?: string | null
  isActive: boolean
  isHeadquarters?: boolean
  createdAt: string
  updatedAt: string
}

export interface PlantAssignment {
  id: string
  plantId: string
  plant?: Plant
  isPrimary: boolean
  status: 'active' | 'scheduled' | 'ended' | 'cancelled' | string
  validFrom: string
  validTo: string | null
  transferGroupId: string | null
  reason: string | null
  assignedBy: string | null
  createdAt: string
  updatedAt: string
}

export interface User {
  id: string
  email: string
  firstName: string
  lastName: string
  employeeCode: string | null
  level?: string | null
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
  whatsappSupportVisible?: boolean
  plants?: Plant[]
  primaryPlantId?: string | null
  plantAssignments?: PlantAssignment[]
  scheduledPlantAssignments?: PlantAssignment[]
  allPlants?: boolean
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
  feature?: string | null
  scope?: 'headline' | 'feature' | 'hidden' | string
  parentId?: string | null
  description: string | null
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface PermissionHeadline {
  id: string
  slug: string
  name: string
  module: string
  description?: string | null
  isActive: boolean
  scope: 'headline'
}

export interface PermissionFeatureGroup {
  feature: string
  module: string
  permissions: Permission[]
}

export interface PermissionGroup {
  headline: PermissionHeadline | null
  module: string
  features: PermissionFeatureGroup[]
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
    feature?: string | null
    scope?: string
    parentId?: string | null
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
  addressLine1: string | null
  addressLine2: string | null
  addressLine3: string | null
  addressLine4: string | null
  taxId: string | null
  gstDocUrl: string | null
  panDocUrl: string | null
  registrationFormUrl: string | null
  supplierScope: string | null
  isActive: boolean | null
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
  unit: string | null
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
  partNumber?: string
  description: string | null
  revision?: string | null
  quantity: number
  unit?: string | null
  requiredDate?: string | null
  note?: string | null
  unitPrice: number | null
  discount: number
  received?: number
  rejected?: number
  pending?: number
  fullyDelivered?: boolean
}

export interface POTerm {
  id: string
  text: string
  isDefault: boolean
  isActive: boolean
  createdAt?: string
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
  lines?: PurchaseOrderItem[]
  termSelections?: { id: string; termId: string; isChecked: boolean; term?: POTerm }[]
  status: string
  deliveryStatus?: 'open' | 'partial' | 'complete'
  hasAdvancePayment?: boolean
  paidAmount?: number | null
  balanceAmount?: number | null
  paymentStatus?: 'unpaid' | 'partially_paid' | 'paid' | string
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
  country?: string | null
  pincode?: string | null
  state?: string | null
  sameBillingShipping?: boolean | null
  shippingAddressLine1?: string | null
  shippingAddressLine2?: string | null
  shippingAddressLine3?: string | null
  shippingAddressLine4?: string | null
  shippingCountry?: string | null
  shippingPincode?: string | null
  shippingState?: string | null
  shippingGstinNo?: string | null
  gstinNo: string | null
  panNo: string | null
  isCustomerActive: boolean
  customerSegment: string
  createdAt: string
  updatedAt: string
}

export interface QuotationLine {
  id: string
  quotationId: string
  productId: string | null
  productNoName: string
  unit: string | null
  revision: string | null
  quantity: number | null
  price: number | null
  leadTime: string | null
  orderReceived: boolean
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
  lines?: QuotationLine[]
  createdAt: string
  updatedAt: string
}

export interface CustomerOrderAttachment {
  name: string
  url: string
  key?: string | null
  mimetype?: string | null
  size?: number | null
}

export interface CustomerOrderLine {
  id: string
  customerOrderId: string
  productId: string | null
  productNoName: string
  unit: string | null
  revision: string | null
  quantity: number | null
  price: number | null
  orderQuantity: number | null
  agreedQuantity: number | null
  agreedDate: string | null
  deliveryDate: string | null
  requiredDate: string | null
  attachments?: CustomerOrderAttachment[] | null
  createdAt: string
  updatedAt: string
}

export interface CustomerOrder {
  id: string
  orderNumber: string
  date: string | null
  customerName: string
  quotationReference: string | null
  productId: string | null
  partNumberName: string | null
  revision: string | null
  quantity: number | null
  price: number | null
  orderQuantity: number | null
  agreedQuantity: number | null
  agreedDate: string | null
  deliveryDate: string | null
  requiredDate: string | null
  isRepeatOrder?: boolean | null
  lines?: CustomerOrderLine[]
  createdAt: string
  updatedAt: string
}

export interface QuotationLineInput {
  productId?: string
  productNoName: string
  unit?: string | null
  revision?: string | null
  quantity?: number | null
  price?: number | null
  leadTime?: string | null
  orderReceived?: boolean
}

export interface SaveQuotationPayload {
  header: {
    quotationReference: string
    date?: string | null
    customerName: string
  }
  lines?: QuotationLineInput[]
}

export interface CustomerOrderLineInput {
  productId?: string
  productNoName: string
  unit?: string | null
  revision?: string | null
  quantity?: number | null
  price?: number | null
  orderQuantity?: number | null
  agreedQuantity?: number | null
  agreedDate?: string | null
  deliveryDate?: string | null
  requiredDate?: string | null
  attachments?: CustomerOrderAttachment[] | null
}

export interface SaveCustomerOrderPayload {
  header: {
    orderNumber: string
    date?: string | null
    customerName: string
    quotationReference?: string | null
  }
  lines?: CustomerOrderLineInput[]
}

export interface WorkOrder {
  id: string
  customerOrderId: string
  customerOrderNumber: string | null
  productId: string | null
  date: string | null
  workOrderBatchNumber: string
  workOrderDate: string | null
  partNumberName: string | null
  unit: string | null
  revision: string | null
  quantity: number | null
  deliveryDate: string | null
  createdAt: string
  updatedAt: string
}

export interface SaleInvoiceLine {
  id?: string
  saleInvoiceId?: string
  sequenceNo: number
  description: string
  hsnSac?: string | null
  unit?: string | null
  quantity: number
  unitPrice: number
  discountPercent?: number | null
  taxableAmount?: number | null
  taxRate?: number | null
  taxAmount?: number | null
  lineTotal?: number | null
}

export interface SaleInvoice {
  id: string
  invoiceNumber: string
  date: string | null
  poReference?: string | null
  customerName: string
  workOrderBatchNumber: string | null
  partNumberName: string | null
  quantity: number | null
  amount: number | null
  billingName?: string | null
  billingLine1?: string | null
  billingLine2?: string | null
  billingCity?: string | null
  billingState?: string | null
  billingStateCode?: string | null
  billingPincode?: string | null
  billingGstin?: string | null
  shippingName?: string | null
  shippingLine1?: string | null
  shippingLine2?: string | null
  shippingCity?: string | null
  shippingState?: string | null
  shippingStateCode?: string | null
  shippingPincode?: string | null
  shippingGstin?: string | null
  taxMode?: 'intra' | 'inter' | null
  totalTaxable?: number | null
  totalDiscount?: number | null
  cgst?: number | null
  sgst?: number | null
  igst?: number | null
  cess?: number | null
  otherCharges?: number | null
  totalAmount?: number | null
  notes?: string | null
  status?: string | null
  lines?: SaleInvoiceLine[]
  createdAt: string
  updatedAt: string
}

export interface ProductDetail {
  id: string
  productNo: string
  internalPn: string | null
  name: string
  unit: string
  revision: string | null
  drawingNo: string | null
  drawingRevision: string | null
  processSheet: string | null
  processSheetRevision: string | null
  drawingFileUrl: string | null
  drawingFileName: string | null
  processSheetFileUrl: string | null
  processSheetFileName: string | null
  approvalStatus: string
  status: string | null
  sourceOrderNumber: string | null
  sourceCustomer: string | null
  rmWeight: number | null
  finishedGoodsWeight: number | null
  scrapWeight: number | null
  createdAt: string
  updatedAt: string
}

export interface ProjectProduct {
  id: string
  productNo: string
  internalPn: string | null
  name: string
  revision: string | null
  drawingNo: string | null
  drawingRevision: string | null
  processSheet: string | null
  processSheetRevision: string | null
  approvalStatus: string | null
  status: string | null
}

export interface Project {
  id: string
  name: string
  customerId: string
  customerName: string
  products: ProjectProduct[]
  createdAt: string
  updatedAt: string
}

export interface ProjectInput {
  name: string
  customerId: string
  customerName: string
  productIds: string[]
}

export type DesignInputReportSection = 'raw_material' | 'construction' | 'mechanical' | 'electrical' | 'adequacy'

export interface DesignInputReportRow {
  id?: string
  reportId?: string
  section: DesignInputReportSection
  slNo: string | null
  sortOrder: number
  data: Record<string, string>
}

export type DesignInputReportWorkflowAction = 'submitted' | 'resubmitted' | 'reviewed' | 'approved' | 'reopened'

export interface DesignInputReportAction {
  id: string
  reportId: string
  action: DesignInputReportWorkflowAction
  fromStatus: string | null
  toStatus: string | null
  userId: string | null
  userName: string | null
  userRole: string | null
  comments: string | null
  createdAt: string
  updatedAt: string
}

export interface DesignInputReport {
  id: string
  reportNo: string
  reportDate: string | null
  projectId: string | null
  projectName: string | null
  productId: string | null
  productNo: string | null
  productName: string | null
  customerId: string | null
  customerName: string | null
  customerPn: string | null
  mtPn: string | null
  revision: string | null
  revisionDate: string | null
  standard: string | null
  logoUrl: string | null
  summary: string | null
  designStage: string | null
  inputSource: string | null
  requirementTitle: string | null
  requirementDetails: string | null
  acceptanceCriteria: string | null
  status: string
  submittedBy: string | null
  submittedByUserId: string | null
  submittedAt: string | null
  preparedBy: string | null
  preparedByUserId: string | null
  preparedByDesignation: string | null
  reviewedBy: string | null
  reviewedByUserId: string | null
  reviewedByDesignation: string | null
  reviewedByRole: string | null
  reviewedAt: string | null
  reviewComments: string | null
  approvedBy: string | null
  approvedByUserId: string | null
  approvedByDesignation: string | null
  approvedByRole: string | null
  approvedAt: string | null
  approvalComments: string | null
  reviewDate: string | null
  approvedDate: string | null
  reopenedBy: string | null
  reopenedByUserId: string | null
  reopenedAt: string | null
  reopenComments: string | null
  remarks: string | null
  rows: DesignInputReportRow[]
  actions: DesignInputReportAction[]
  createdAt: string
  updatedAt: string
}

export interface DesignInputReportInput {
  reportNo: string
  reportDate?: string | null
  projectId?: string | null
  projectName?: string | null
  productId?: string | null
  productNo?: string | null
  productName?: string | null
  customerId?: string | null
  customerName?: string | null
  customerPn?: string | null
  mtPn?: string | null
  revision?: string | null
  revisionDate?: string | null
  standard?: string | null
  logoUrl?: string | null
  summary?: string | null
  designStage?: string | null
  inputSource?: string | null
  requirementTitle?: string | null
  requirementDetails?: string | null
  acceptanceCriteria?: string | null
  status?: string
  submittedBy?: string | null
  submittedByUserId?: string | null
  submittedAt?: string | null
  preparedBy?: string | null
  preparedByUserId?: string | null
  preparedByDesignation?: string | null
  reviewedBy?: string | null
  reviewedByUserId?: string | null
  reviewedByDesignation?: string | null
  reviewedByRole?: string | null
  reviewedAt?: string | null
  reviewComments?: string | null
  approvedBy?: string | null
  approvedByUserId?: string | null
  approvedByDesignation?: string | null
  approvedByRole?: string | null
  approvedAt?: string | null
  approvalComments?: string | null
  reviewDate?: string | null
  approvedDate?: string | null
  reopenedBy?: string | null
  reopenedByUserId?: string | null
  reopenedAt?: string | null
  reopenComments?: string | null
  remarks?: string | null
  rows?: DesignInputReportRow[]
}

export type DesignPlanReviewSection = 'activity_plan' | 'review_minutes'

export interface DesignPlanReviewRow {
  id?: string
  reviewId?: string
  section: DesignPlanReviewSection
  slNo: string | null
  sortOrder: number
  data: Record<string, string | string[]>
}

export type DesignPlanReviewWorkflowAction = 'submitted' | 'resubmitted' | 'reviewed' | 'approved' | 'reopened'

export interface DesignPlanReviewAction {
  id: string
  reviewId: string
  action: DesignPlanReviewWorkflowAction
  fromStatus: string | null
  toStatus: string | null
  userId: string | null
  userName: string | null
  userRole: string | null
  comments: string | null
  createdAt: string
  updatedAt: string
}

export interface DesignPlanReview {
  id: string
  reviewNo: string
  reviewDate: string | null
  projectId: string | null
  projectName: string | null
  productId: string | null
  productNo: string | null
  productName: string | null
  customerId: string | null
  customerName: string | null
  customerPn: string | null
  mtPn: string | null
  revision: string | null
  revisionDate: string | null
  standard: string | null
  logoUrl: string | null
  designStage: string | null
  status: string
  submittedBy: string | null
  submittedByUserId: string | null
  submittedAt: string | null
  preparedBy: string | null
  preparedByUserId: string | null
  preparedByDesignation: string | null
  reviewedBy: string | null
  reviewedByUserId: string | null
  reviewedByDesignation: string | null
  reviewedByRole: string | null
  reviewedAt: string | null
  reviewComments: string | null
  approvedBy: string | null
  approvedByUserId: string | null
  approvedByDesignation: string | null
  approvedByRole: string | null
  approvedAt: string | null
  approvalComments: string | null
  approvedDate: string | null
  reopenedBy: string | null
  reopenedByUserId: string | null
  reopenedAt: string | null
  reopenComments: string | null
  remarks: string | null
  rows: DesignPlanReviewRow[]
  actions: DesignPlanReviewAction[]
  createdAt: string
  updatedAt: string
}

export interface DesignPlanReviewInput {
  reviewNo: string
  reviewDate?: string | null
  projectId?: string | null
  projectName?: string | null
  productId?: string | null
  productNo?: string | null
  productName?: string | null
  customerId?: string | null
  customerName?: string | null
  customerPn?: string | null
  mtPn?: string | null
  revision?: string | null
  revisionDate?: string | null
  standard?: string | null
  logoUrl?: string | null
  designStage?: string | null
  status?: string
  preparedBy?: string | null
  preparedByUserId?: string | null
  preparedByDesignation?: string | null
  reviewedBy?: string | null
  reviewedByUserId?: string | null
  reviewedByDesignation?: string | null
  reviewedByRole?: string | null
  reviewedAt?: string | null
  reviewComments?: string | null
  approvedBy?: string | null
  approvedByUserId?: string | null
  approvedByDesignation?: string | null
  approvedByRole?: string | null
  approvedAt?: string | null
  approvalComments?: string | null
  approvedDate?: string | null
  reopenedBy?: string | null
  reopenedByUserId?: string | null
  reopenedAt?: string | null
  reopenComments?: string | null
  remarks?: string | null
  rows?: DesignPlanReviewRow[]
}

export interface DesignOutputDocumentRow {
  id?: string
  documentId?: string
  slNo: string | null
  sortOrder: number
  moduleKey: string | null
  documentTitle: string
  documentNo: string | null
  revision: string | null
  documentDate: string | null
  remarks: string | null
}

export type DesignOutputDocumentWorkflowAction = 'submitted' | 'resubmitted' | 'reviewed' | 'approved' | 'reopened'

export interface DesignOutputDocumentAction {
  id: string
  documentId: string
  action: DesignOutputDocumentWorkflowAction
  fromStatus: string | null
  toStatus: string | null
  userId: string | null
  userName: string | null
  userRole: string | null
  comments: string | null
  createdAt: string
  updatedAt: string
}

export interface DesignOutputDocument {
  id: string
  documentNo: string
  documentTitle: string
  documentType: string | null
  projectId: string | null
  projectName: string | null
  productId: string | null
  productNo: string | null
  productName: string | null
  customerId: string | null
  customerName: string | null
  customerPn: string | null
  mtPn: string | null
  revision: string | null
  issueDate: string | null
  standard: string | null
  logoUrl: string | null
  summary: string | null
  status: string
  submittedBy: string | null
  submittedByUserId: string | null
  submittedAt: string | null
  preparedBy: string | null
  preparedByUserId: string | null
  preparedByDesignation: string | null
  checkedBy: string | null
  reviewedBy: string | null
  reviewedByUserId: string | null
  reviewedByDesignation: string | null
  reviewedByRole: string | null
  reviewedAt: string | null
  reviewComments: string | null
  reviewDate: string | null
  approvedBy: string | null
  approvedByUserId: string | null
  approvedByDesignation: string | null
  approvedByRole: string | null
  approvedAt: string | null
  approvalComments: string | null
  approvedDate: string | null
  reopenedBy: string | null
  reopenedByUserId: string | null
  reopenedAt: string | null
  reopenComments: string | null
  fileUrl: string | null
  fileName: string | null
  description: string | null
  remarks: string | null
  rows: DesignOutputDocumentRow[]
  actions: DesignOutputDocumentAction[]
  createdAt: string
  updatedAt: string
}

export interface DesignOutputDocumentInput {
  documentNo: string
  documentTitle: string
  documentType?: string | null
  projectId?: string | null
  projectName?: string | null
  productId?: string | null
  productNo?: string | null
  productName?: string | null
  customerId?: string | null
  customerName?: string | null
  customerPn?: string | null
  mtPn?: string | null
  revision?: string | null
  issueDate?: string | null
  standard?: string | null
  logoUrl?: string | null
  summary?: string | null
  status?: string
  preparedBy?: string | null
  preparedByUserId?: string | null
  preparedByDesignation?: string | null
  reviewedBy?: string | null
  reviewedByUserId?: string | null
  reviewedByDesignation?: string | null
  reviewedByRole?: string | null
  reviewedAt?: string | null
  reviewComments?: string | null
  reviewDate?: string | null
  approvedBy?: string | null
  approvedByUserId?: string | null
  approvedByDesignation?: string | null
  approvedByRole?: string | null
  approvedAt?: string | null
  approvalComments?: string | null
  approvedDate?: string | null
  fileUrl?: string | null
  fileName?: string | null
  description?: string | null
  remarks?: string | null
  rows?: DesignOutputDocumentRow[]
}

export interface PartDetail {
  id: string
  partNo: string
  name: string
  revision: string | null
  drawingNo: string | null
  drawingRevision: string | null
  make: string[] | null
  manufacturingNo: string[] | null
  unit: string
  createdAt: string
  updatedAt: string
}

export interface SubAssemblyMaterial {
  id: string
  subAssemblyId: string
  partId: string
  partNo: string
  partName: string
  revision?: string | null
  make?: unknown
  manufacturingNo?: string[] | null
  quantityRequired: number
  unit: string
  sequenceNo: number
  createdAt?: string
  updatedAt?: string
}

export interface SubAssemblyProduct {
  id: string
  productNo: string
  name: string
  revision: string | null
  drawingNo: string | null
  drawingRevision: string | null
  approvalStatus: string
  status: string | null
}

export interface SubAssembly {
  id: string
  productId: string
  code: string
  name: string
  revision: string | null
  status: string | null
  product?: SubAssemblyProduct | null
  materials: SubAssemblyMaterial[]
  createdAt: string
  updatedAt: string
}

export interface SubAssemblyMaterialInput {
  partId: string
  partNo?: string | null
  partName?: string | null
  quantityRequired: number
  unit: string
  sequenceNo?: number | null
}

export interface SubAssemblyInput {
  productId: string
  code: string
  name: string
  revision?: string | null
  materials: SubAssemblyMaterialInput[]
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
  componentRevision: string | null
  subAssemblyId: string | null
  subAssemblyCode: string | null
  subAssemblyName: string | null
  subAssemblyQty: number | null
  sequenceNo: number | null
  status: string | null
  createdAt: string
  updatedAt: string
}

export interface EngineeringChangeAction {
  id: string
  ecnId: string
  action: string
  employeeId: string
  employeeName: string | null
  employeeDepartment: string | null
  employeeRole: string | null
  targetDate: string | null
  sequenceNo: number
  status: string
  completedAt: string | null
  completedBy: string | null
  createdAt: string
  updatedAt: string
}

export interface EngineeringChangeActionInput {
  action: string
  employeeId: string
  employeeName: string | null
  employeeDepartment: string | null
  employeeRole: string | null
  targetDate: string | null
  status: string
}

export interface EngineeringChangeNoteInput {
  ecnNo: string
  date: string | null
  productId: string
  productNo: string
  name: string | null
  revision: string | null
  ecnDetails: string | null
  approvalStatus?: string
  actions: EngineeringChangeActionInput[]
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
  approvalStatus: string | null
  approvedBy: string | null
  approvedAt: string | null
  actions: EngineeringChangeAction[]
  createdAt: string
  updatedAt: string
}

export interface ProcessDetail {
  id: string
  productId: string
  productNumber: string | null
  sequenceNo?: number | null
  operationDetail: string
  description: string | null
  revision: string | null
  ncProgram: string | null
  ncProgramRevision: string | null
  fixtureUsed: string | null
  fixtureIds: string[] | null
  toolList: string | null
  machine: string | null
  alternateMachines: string[] | null
  toolIds: string[] | null
  notes: string | null
  operationImages: string[] | null
  setupTime: string | null
  machineTime: string | null
  isFinalInspection?: boolean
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
  alternativeMachines: { name: string; id?: string }[] | null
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
  registrationFormUrl: string | null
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
  unit: string | null
  requiredDate: string | null
  note: string | null
  unitPrice: number | null
  discount: number | null
  taxableAmount: number | null
  make: string | null
  manufacturer: string | null
  received?: number
  rejected?: number
  pending?: number
  fullyDelivered?: boolean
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
  status?: string
  deliveryStatus?: 'open' | 'partial' | 'complete'
  selectedTermIds: string[]
  cgst: number | null
  sgst: number | null
  igst: number | null
  totalPayableAmount: number | null
  hasAdvancePayment?: boolean
  paidAmount?: number | null
  balanceAmount?: number | null
  paymentStatus?: 'unpaid' | 'partially_paid' | 'paid' | string
  sameBillingShipping?: boolean | null
  shippingAddressLine1?: string | null
  shippingAddressLine2?: string | null
  shippingAddressLine3?: string | null
  shippingAddressLine4?: string | null
  shippingState?: string | null
  shippingStateCode?: string | null
  shippingGstin?: string | null
  deliveryNote?: string | null
  transportMode?: string | null
  paymentTerms?: string | null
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
  unit: string | null
  quantityOrdered: number | null
  quantityReceived: number | null
  dcReference: string | null
  dcDate: string | null
  createdAt: string
  updatedAt: string
}

export interface PurchaseInwardLine {
  id: string
  purchaseInwardId: string
  purchaseOrderLineId: string | null
  partNumber: string | null
  description: string | null
  revision: string | null
  quantityOrdered: number | null
  quantityReceived: number | null
  unit: string | null
  requiredDate: string | null
  inspectionStatus?: string
  quantityAccepted?: number | null
  quantityRejected?: number | null
  rejectionReason?: string | null
  inspectedBy?: string | null
  inspectedAt?: string | null
  quantityReturned?: number | null
  returnDenote?: string | null
  returnedAt?: string | null
  heatCode?: string | null
  createdAt?: string
  updatedAt?: string
}

export interface PurchaseInward {
  id: string
  purchaseOrderId: string
  supplierId: string | null
  supplierName: string
  orderNumber: string
  dcReference: string | null
  dcDate: string | null
  status: string
  notes: string | null
  lines: PurchaseInwardLine[]
  createdAt: string
  updatedAt: string
}

export interface OutsourcingOrderLineMaterial {
  id?: string
  outsourcingOrderLineId?: string
  partId?: string | null
  partNo: string
  partName?: string | null
  revision?: string | null
  make?: unknown
  manufacturingNo?: string[] | null
  quantityRequired: number
  quantityTotal?: number
  unit: string
  sequenceNo: number
  createdAt?: string
  updatedAt?: string
}

export interface OutsourcingWorkOrderRef {
  id: string
  productId: string | null
  workOrderBatchNumber: string
  workOrderDate: string | null
  partNumberName: string | null
  revision: string | null
  quantity: number | null
  deliveryDate: string | null
}

export interface OutsourcingOrderItem {
  id?: string
  outsourcingOrderId?: string
  productId: string
  productNo?: string | null
  productName?: string | null
  subAssemblyId: string
  subAssemblyCode?: string | null
  subAssemblyName?: string | null
  description?: string | null
  revision?: string | null
  quantity: number
  unit?: string | null
  requiredDate?: string | null
  note?: string | null
  unitPrice?: number | null
  discount?: number | null
  taxableAmount?: number | null
  materials?: OutsourcingOrderLineMaterial[]
  rmLineCount?: number
  rmTotalQty?: number
  workOrders?: OutsourcingWorkOrderRef[]
  received?: number
  rejected?: number
  pending?: number
  fullyDelivered?: boolean
}

export interface OutsourcingOrder {
  id: string
  outsourcingPoNumber: string
  rmPicklistNumber: string | null
  supplierId: string
  supplier?: { id: string; name: string; code: string }
  poDate: string | null
  supplierReference: string | null
  supplierReferenceDate: string | null
  currency: string | null
  notes: string | null
  requiredDate: string | null
  notLaterDate: string | null
  status: string
  deliveryStatus?: 'open' | 'partial' | 'complete'
  revision: number
  cgst?: number | null
  sgst?: number | null
  igst?: number | null
  totalPayableAmount?: number | null
  sameBillingShipping?: boolean | null
  shippingAddressLine1?: string | null
  shippingAddressLine2?: string | null
  shippingAddressLine3?: string | null
  shippingAddressLine4?: string | null
  shippingState?: string | null
  shippingStateCode?: string | null
  shippingGstin?: string | null
  deliveryNote?: string | null
  transportMode?: string | null
  paymentTerms?: string | null
  items?: OutsourcingOrderItem[]
  lines?: OutsourcingOrderItem[]
  termSelections?: { id: string; termId: string; isChecked: boolean; term?: POTerm }[]
  createdAt: string
  updatedAt: string
}

export interface LastOutsourcingPurchase {
  subAssemblyId: string
  subAssemblyCode: string | null
  subAssemblyName: string | null
  outsourcingOrderId: string
  outsourcingPoNumber: string
  poDate: string | null
  unitPrice: number | null
  unit: string | null
  discount: number | null
}

export interface OutsourcingInwardLine {
  id: string
  outsourcingInwardId: string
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
  inspectionStatus?: string
  quantityAccepted?: number | null
  quantityRejected?: number | null
  rejectionReason?: string | null
  inspectedBy?: string | null
  inspectedAt?: string | null
  createdAt?: string
  updatedAt?: string
}

export interface OutsourcingInward {
  id: string
  outsourcingOrderId: string
  supplierId: string | null
  supplierName: string
  orderNumber: string
  dcReference: string | null
  dcDate: string | null
  status: string
  notes: string | null
  lines: OutsourcingInwardLine[]
  outsourcingOrder?: OutsourcingOrder
  createdAt: string
  updatedAt: string
}

export interface VendorStockLine {
  id: string
  partNumber: string
  description: string | null
  revision: string | null
  make: string | null
  manufacturer: string | null
  heatCode: string | null
  unit: string | null
  quantityIssued: number
  quantityReceived: number
  quantityPending: number
  unitPrice: number | null
  issuedValue: number
  receivedValue: number
  pendingValue: number
  totalValue: number
  pricePoNumber: string | null
  pricePoDate: string | null
  issueNos: string[]
}

export interface VendorStockGroup {
  id: string
  vendor: { id: string; name: string; code: string } | null
  rmPicklistNumber: string | null
  outsourcingPoNumber: string | null
  poDate: string | null
  productNo: string | null
  productName: string | null
  subAssemblyCode: string | null
  subAssemblyName: string | null
  subAssemblyOrdered: number
  subAssemblyReceived: number
  subAssemblyPending: number
  lines: VendorStockLine[]
  issuedQuantity: number
  receivedQuantity: number
  pendingQuantity: number
  issuedValue: number
  receivedValue: number
  pendingValue: number
  totalQuantity: number
  totalValue: number
  missingPriceCount: number
}

export interface VendorStockSummary {
  vendors: number
  picklists: number
  rmLines: number
  issuedQuantity: number
  receivedQuantity: number
  pendingQuantity: number
  issuedValue: number
  receivedValue: number
  pendingValue: number
  totalQuantity: number
  totalValue: number
  missingPrices: number
}

export interface VendorStockVendor {
  id: string
  name: string
  code: string
}

export interface StockRegister {
  id: string
  partNumber: string
  description: string | null
  unit: string | null
  locationBin: string | null
  currentStock: number
  reorderLevel: number | null
  lastUpdated: string | null
  make: string | null
  manufacturer: string | null
  createdAt: string
  updatedAt: string
}

export interface Location {
  id: string
  name: string
  code: string | null
  description: string | null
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
  quantityReturned?: number | null
  issuedTo?: string | null
  mrNumber?: string | null
  mrRequirementId?: string | null
  issueType?: 'direct' | 'rm_picklist' | null
  rmPicklistNumber?: string | null
  outsourcingOrderId?: string | null
  outsourcingPoNumber?: string | null
  outsourcingOrderLineId?: string | null
  outsourcingOrderLineMaterialId?: string | null
  subAssemblyId?: string | null
  subAssemblyCode?: string | null
  subAssemblyName?: string | null
  requiredQty?: number | null
  unit?: string | null
  remarks: string | null
  make: string | null
  manufacturer: string | null
  heatCode?: string | null
  createdAt: string
  updatedAt: string
}

export interface RmPicklistIssueMaterial {
  id: string
  outsourcingOrderLineId: string
  partId?: string | null
  partNo: string
  partName?: string | null
  revision?: string | null
  make?: unknown
  manufacturingNo?: string[] | null
  unit?: string | null
  quantityRequired: number
  totalRequired: number
  issuedQty: number
  balanceQty: number
  unitPrice?: number | null
  pricePoNumber?: string | null
  pricePoDate?: string | null
}

export interface RmPicklistIssueLine {
  id: string
  productId: string
  productNo?: string | null
  productName?: string | null
  revision?: string | null
  subAssemblyId: string
  subAssemblyCode?: string | null
  subAssemblyName?: string | null
  quantity: number
  unit?: string | null
  materials: RmPicklistIssueMaterial[]
}

export interface RmPicklistIssueSupplier {
  id: string
  name: string
  code: string
  address?: string | null
  addressLine1?: string | null
  addressLine2?: string | null
  addressLine3?: string | null
  addressLine4?: string | null
  taxId?: string | null
}

export interface RmPicklistIssueDetails {
  id: string
  rmPicklistNumber: string | null
  outsourcingPoNumber: string
  poDate: string | null
  status: string
  supplier?: RmPicklistIssueSupplier | null
  lines: RmPicklistIssueLine[]
}

export interface RmPicklistDeliveryChallan {
  id: string
  outsourcingOrderId: string
  issueNo: string
  challanNo: string | null
  challanDate: string | null
  natureOfJobWork: string | null
  modeOfTransport: string | null
  issueAt: string | null
  expectedDuration: string | null
  createdAt: string
  updatedAt: string
}

export interface RmPicklistDeliveryChallanInput {
  issueNo: string
  challanNo?: string | null
  challanDate?: string | null
  natureOfJobWork?: string | null
  modeOfTransport?: string | null
  issueAt?: string | null
  expectedDuration?: string | null
}

export interface RmPicklistIssueRowInput {
  outsourcingOrderLineMaterialId: string
  quantityIssued: number
  make?: string | null
  manufacturer?: string | null
  heatCode?: string | null
}

export interface MaterialReturn {
  id: string
  returnNo: string
  returnNoteNo?: string | null
  returnedNoteId?: string | null
  verifiedAt?: string | null
  date: string | null
  issueNo?: string | null
  msIssueId?: string | null
  mrNumber?: string | null
  partNumber: string
  description: string | null
  unit?: string | null
  quantityIssued?: number | null
  quantityReturned: number
  reason?: string | null
  remarks: string | null
  make: string | null
  manufacturer: string | null
  createdAt?: string
  updatedAt?: string
}

export interface MaterialReturnedNote {
  id: string
  returnNoteNo: string
  date: string | null
  mrNumber?: string | null
  mrRequirementId?: string | null
  workOrderBatchNumber?: string | null
  productPartNo?: string | null
  componentPartNo: string
  componentPartName?: string | null
  unit?: string | null
  quantityRequired?: number | null
  quantityIssued?: number | null
  quantityReturned: number
  reason?: string | null
  remarks: string | null
  createdAt?: string
  updatedAt?: string
}

export interface SubAssemblyBreakdownEntry {
  subAssemblyId?: string | null
  code?: string | null
  name?: string | null
  qtyPerProduct?: number | null
  qtyTotal?: number | null
  subAssemblyQtyPerProduct?: number | null
  subAssemblyQtyTotal?: number | null
}

export interface ShortageSubAssemblySummary {
  key: string
  subAssemblyId: string | null
  code: string | null
  name: string | null
  qtyPerProduct: number
  qtyTotal: number
  shortageQty: number
}

export interface MaterialRequirement {
  id: string
  mrNumber: string | null
  workOrderId: string | null
  workOrderBatchNumber: string | null
  batchNumber: string | null
  workOrderDate: string | null
  productPartNo: string | null
  productPartName: string | null
  componentPartNo: string
  componentPartName: string | null
  unit: string | null
  subAssemblyId?: string | null
  subAssemblyCode?: string | null
  subAssemblyName?: string | null
  subAssemblyBreakdown?: SubAssemblyBreakdownEntry[] | null
  quantityRequired: number
  quantityTotal: number
  issuedQuantity: number
  status: string
  createdAt: string
  updatedAt: string
}

export interface RejectionReturn {
  id: string
  rejectionNo: string
  date: string | null
  supplierName: string
  orderNumber?: string | null
  dcReference?: string | null
  partNumber: string
  description?: string | null
  unit?: string | null
  quantityRejected: number
  reason: string | null
  purchaseInwardLineId?: string | null
  returnStatus: string
  createdAt: string
  updatedAt: string
}

export interface RouteCardLine {
  id: string
  routeCardId: string
  sequenceNo: number
  operationDetail: string
  description: string | null
  fixtureUsed: string | null
  fixtureIds: string[] | null
  toolList: string | null
  machineAssigned: string | null
  alternateMachines: string[] | null
  toolIds: string[] | null
  setupTime: string | null
  machineTime: string | null
  ncProgram: string | null
  operationImages: string[] | null
  status: string
  acceptedQty: string | null
  rejectedQty: string | null
  rejectionRemarks: string | null
  nonConformingQty: string | null
  nonConformingRemarks: string | null
  isFinalInspection?: boolean
}

export interface RouteCard {
  id: string
  routeCardNo: string
  workOrderId: string
  batchId: string | null
  productId: string | null
  workOrderBatchNumber: string | null
  partNumberName: string | null
  unit: string | null
  revision: string | null
  dateCreated: string | null
  totalOperations: number
  status: string
  lines?: RouteCardLine[]
  createdAt: string
  updatedAt: string
}

export interface MachineSchedule {
  id: string
  scheduleId: string
  machineName: string
  workOrderBatchNumber: string | null
  operationDetail: string | null
  assignedUserId: string | null
  assignedUserName: string | null
  scheduledDate: string | null
  shift: string | null
  setupTime: string | null
  machineTime: string | null
  quantity: number | null
  status: string
  createdAt: string
  updatedAt: string
}

export interface ProductionBatch {
  id: string
  workOrderId: string | null
  productId: string
  productNo: string | null
  productName: string | null
  unit: string | null
  batchNumber: string
  seriesPrefix: string | null
  seriesStart: string | null
  seriesEnd: string | null
  challanNumber: string | null
  challanQuantity: string | null
  batchQuantity: string | null
  heatCode: string | null
  committedDate: string | null
  processId: string | null
  processName: string | null
  revision: string | null
  createdAt: string
  updatedAt: string
}

export interface ProductionBatchInput {
  workOrderId: string | null
  productId: string
  productNo: string | null
  productName: string | null
  unit: string | null
  batchNumber: string
  seriesPrefix: string | null
  seriesStart: string | null
  seriesEnd: string | null
  challanNumber: string | null
  challanQuantity: string | null
  batchQuantity: string | null
  heatCode: string | null
  committedDate: string | null
  processId: string | null
  processName: string | null
  revision: string | null
}

export interface LogEntry {
  id: string
  logNo: string
  date: string | null
  endDate: string | null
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
  acceptedQty: number | null
  qaBy: string | null
  qaAt: string | null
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

export interface Tool {
  id: string
  partNumber: string
  description: string | null
  preferredHolder: string | null
  operation: string | null
  overhang: string | null
  cuttingMinutes: string | null
  toolLife: string | null
  images: string[] | null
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
  lastMaintenanceDate: string | null
  maintenanceTypes: string[]
  specification: string | null
  remarks: string | null
  createdAt: string
  updatedAt: string
}

export interface Checkpoint {
  id: string
  text: string
}

export interface ChecklistItem {
  id: string
  text: string
  isChecked: boolean
}

export interface PlannedMaintenance {
  id: string
  pmId: string
  machineId: string
  machineName: string
  maintenanceType: string | null
  frequency: string
  frequencyValue: number | null
  checkpoints: Checkpoint[] | null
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
  plannedMaintenanceId: string | null
  maintenanceType: string
  checklist: ChecklistItem[] | null
  problemDescription: string
  actionTaken: string | null
  sparesUsed: string | null
  downtimeStart: string | null
  downtimeEnd: string | null
  downtimeDuration: string | null
  technicianName: string
  status: string
  completedAt: string | null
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

export interface QualityPlanLine {
  id: string
  qualityPlanId: string
  sequenceNo?: number
  balloonNo: string
  zone: string
  dimnDesc: string
  characteristic: string
  basicDimn: string
  unit: string
  tolLower: string
  tolUpper: string
  instrumentRequired: string
  createdAt: string
  updatedAt: string
}

export interface QualityPlan {
  id: string
  planId: string
  productPartNo: string
  productName: string | null
  revision: string | null
  processId: string | null
  processName: string | null
  samplesRequired: number | null
  finalInspection: boolean
  lines?: QualityPlanLine[]
  lineCount?: number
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
  unit?: string | null
  sourceType?: 'purchase' | 'outsourcing' | null
  purchaseInwardId?: string | null
  purchaseInwardLineId?: string | null
  outsourcingInwardId?: string | null
  outsourcingInwardLineId?: string | null
  quantityInspected: number
  quantityAccepted: number | null
  quantityRejected: number | null
  rejectionReason: string | null
  inspectedBy: string | null
  result: string
  readings?: InspectionReading[]
  lines?: InspectionReadingInput[]
  createdAt: string
  updatedAt: string
}

export interface IncomingInspectionHeader {
  inspectionNo: string; date: string; supplierName: string; orderNumber: string
  partNumber: string; qpRef: string; unit: string; quantityInspected: string; quantityAccepted: string
  quantityRejected: string; rejectionReason: string; inspectedBy: string; result: string
}

export interface InspectionReadingInput {
  qualityPlanId: string
  qualityPlanLineId: string
  serialNumber: string
  actualValue: string
  remarks?: string
}

export interface InspectionReading {
  id: string
  inspectionNo: string
  inspectionType: string
  qualityPlanId: string
  qualityPlanLineId: string
  serialNumber: string
  actualValue: string
  remarks: string | null
  result: string
  createdAt: string
  updatedAt: string
}

export interface InprocessInspection {
  id: string
  inspectionNo: string
  date: string | null
  routeCardNo: string | null
  operationDetail: string | null
  partNumber: string | null
  qpRef: string | null
  batchId: string | null
  batchNumber: string | null
  quantityChecked: number
  quantityAccepted: number | null
  quantityRejected: number | null
  rejectionReason: string | null
  inspectedBy: string | null
  result: string
  revision: string | null
  status: string
  readings?: InspectionReading[]
  lines?: InspectionReadingInput[]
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
  revision: string | null
  status: string
  readings?: InspectionReading[]
  lines?: InspectionReadingInput[]
  createdAt: string
  updatedAt: string
}

export interface FGCredit {
  id: string
  fgCreditNo: string
  date: string | null
  finalInspectionId: string | null
  inspectionNo: string | null
  workOrderBatchNumber: string | null
  workOrderId: string | null
  partNumber: string | null
  partNumberName: string | null
  revision: string | null
  customerName: string | null
  orderNumber: string | null
  quantityInspected: number | null
  quantityAccepted: number | null
  quantityRejected: number | null
  quantityCredited: number
  unit: string | null
  result: string | null
  inspectedBy: string | null
  status: string
  invoiceId: string | null
  remarks: string | null
  createdAt: string
  updatedAt: string
}

export interface TraceabilityIdentification {
  productCode: string
  productName: string
  batchNumber: string
  batchQuantity: string
  workOrderNumber: string
  customerOrderNumber: string
  revision: string
  workOrderDate: string
}

export interface TraceabilityRawMaterial {
  componentPartNo: string
  componentPartName: string
  supplierName: string
  poNumber: string
  inwardNumber: string
  supplierLot: string
  qtyConsumed: number
  unit: string
}

export interface TraceabilityProcess {
  routeCardNo: string
  sequenceNo: number
  operation: string
  machine: string
  tooling: string
  operator: string
  operatorEmpId: string
  startTime: string
  endTime: string
  approvedQty: number
  rejectedQty: number
  inspectedBy: string
  status: string
}

export interface TraceabilityLogEntry {
  productionDate: string
  shift: string
  workOrderNumber: string
  batchNumber: string
  productCode: string
  sequenceNo: number | string
  operation: string
  machine: string
  tooling: string
  operator: string
  operatorEmpId: string
  specs: string
  qtyProcessed: number
  scrap: number
}

export interface TraceabilitySalesInvoiceLine {
  saleInvoiceId: string
  sequenceNo: number
  description: string
  hsnSac: string | null
  unit: string | null
  quantity: string | number
  unitPrice: string | number
  discountPercent: string | number
  taxableAmount: string | number
  taxRate: string | number
  taxAmount: string | number
  lineTotal: string | number
}

export interface TraceabilitySalesInvoice {
  id: string
  invoiceNumber: string
  date: string | null
  poReference: string | null
  customerName: string
  workOrderBatchNumber: string | null
  partNumberName: string | null
  quantity: number | null
  amount: string | number | null
  taxMode: string | null
  totalTaxable: string | number
  totalDiscount: string | number
  cgst: string | number
  sgst: string | number
  igst: string | number
  cess: string | number
  otherCharges: string | number
  totalAmount: string | number
  notes: string | null
  status: string
  lines: TraceabilitySalesInvoiceLine[]
}

export interface TraceabilityReport {
  searchedBatch: string
  identification: TraceabilityIdentification
  rawMaterials: TraceabilityRawMaterial[]
  processes: TraceabilityProcess[]
  productionLog: TraceabilityLogEntry[]
  salesInvoices: TraceabilitySalesInvoice[]
  counts: {
    rawMaterials: number
    processes: number
    productionLog: number
    salesInvoices: number
    routeCards: number
  }
  generatedAt: string
}

export interface FAIIndexPart {
  id?: string
  indexNo: number | null
  partNumber: string | null
  partName: string | null
  serialNumber: string | null
  fairIdentifier: string | null
  comments: string | null
}

export interface FAIMaterialProcess {
  id?: string
  lineNo: number | null
  materialProcessName: string | null
  specRevNumber: string | null
  supplierName: string | null
  supplierCode: string | null
  certOfConformanceNo: string | null
  functionalTestReq: boolean | null
}

export interface FAILine {
  id?: string
  charNo: string | number | null
  serialNumber?: string | null
  referenceLocation: string | null
  characteristicDesignator: string | null
  engineeringRequirement: string | null
  upperTol: string | null
  lowerTol: string | null
  actualData: string | null
  result: string | null
  inspectionMethod: string | null
}

export interface FAIReport {
  id: string
  faiNo: string
  status: string | null
  productNumber: string | null
  productName: string | null
  batchNumber: string | null
  serialNumber: string | null
  fairIdentifier: string | null
  productRevision: string | null
  drawingNumber: string | null
  drawingRev: string | null
  crossRefEco: string | null
  manufacturingOrg: string | null
  poNumber: string | null
  detailAssyFai: string | null
  materialType: string | null
  customerName: string | null
  reasonForFai: string | null
  programProject: string | null
  preparedByName: string | null
  preparedByDate: string | null
  reviewedByName: string | null
  reviewedByDate: string | null
  customerApprovedName: string | null
  customerApprovedDate: string | null
  indexParts: FAIIndexPart[]
  materialProcesses: FAIMaterialProcess[]
  characteristics: FAILine[]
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
  makeModel: string | null
  range: string | null
  leastCount: string | null
  calibrationFrequency: string | null
  acceptableError: string | null
  dateOfPurchase: string | null
  location: string | null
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
  certificateUrl: string | null
  certificateFileName: string | null
  lastCalibratedBy: string | null
  status: string
  remarks: string | null
  createdAt: string
  updatedAt: string
}

export interface CalibrationHistory {
  id: string
  instrumentId: string
  calibrationDate: string
  certNo: string | null
  remarks: string | null
  certificateUrl: string | null
  certificateFileName: string | null
  enteredBy: string | null
  nextDueDate: string | null
  createdAt: string
  updatedAt: string
}

export interface SupplierScope {
  id: string
  name: string
  description: string | null
  isActive: boolean
  locked?: boolean
  createdAt: string
  updatedAt: string
}

export interface CustomerSegment {
  id: string
  name: string
  description: string | null
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface MachineType {
  id: string
  name: string
  description: string | null
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface Unit {
  id: string
  code: string
  name: string
  symbol: string | null
  category: string
  sortOrder: number
  isActive: boolean
  isSystem: boolean
  createdAt: string
  updatedAt: string
}

export interface NameConfiguration {
  id: string
  section: string
  key: string
  defaultName: string
  displayName: string
  createdAt: string
  updatedAt: string
}

export interface DocumentSeries {
  id: string
  moduleKey: string
  moduleName: string
  section: string
  prefix: string | null
  number: string
  suffix: string | null
  series: string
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
    summary?: VendorStockSummary
  }
}

export interface LoginResponse {
  accessToken: string
  refreshToken: string
  user: User
}

export interface ForcedPasswordChangeResponse {
  mustChangePassword: true
  changeToken: string
  changeTokenExpiresIn: number
  user: User
}

export type LoginResult = LoginResponse | ForcedPasswordChangeResponse

export interface TemporaryCredential {
  email: string
  temporaryPassword: string
}

export interface AuthState {
  user: User | null
  accessToken: string | null
  refreshToken: string | null
  isAuthenticated: boolean
  activePlantId: string | null
  setAuth: (data: LoginResponse) => void
  setTokens: (accessToken: string, refreshToken: string) => void
  setActivePlant: (plantId: string | null) => void
  logout: () => Promise<void>
  can: (permission: string) => boolean
  canManageRBAC: () => boolean
  isSuperAdmin: () => boolean
  hasModuleAccess: (modulePrefix: string) => boolean
}

export interface MonthCount {
  month: string | null
  count: number
}

export interface StatusCount {
  status: string
  count: number
}

export interface MaterialStats {
  purchaseOrders: {
    total: number
    byStatus: StatusCount[]
    byMonth: MonthCount[]
  }
  purchaseInwards: {
    total: number
    byMonth: MonthCount[]
  }
  inspection: {
    total: number
    byStatus: StatusCount[]
    rejectedQtyByPart: { partNumber: string; rejectedQty: number }[]
    qtyByPart: { partNumber: string; acceptedQty: number; rejectedQty: number }[]
  }
  stock: { totalParts: number; totalQuantity: number }
  materialRequirements: {
    total: number
    open: number
    byStatus: StatusCount[]
    byMonth: MonthCount[]
  }
  materialIssues: { total: number }
  rejectionReturns: { total: number }
  vendors: { total: number }
  quarantine: { total: number; totalQuantity: number; byStatus: StatusCount[] }
}

export interface SalesStats {
  customers: { total: number }
  quotations: { total: number; byMonth: MonthCount[]; totalQuantity: number; totalAmount: number }
  customerOrders: { total: number; byMonth: MonthCount[]; totalQuantity: number; totalAmount: number; invoicedAmount?: number }
  workOrders: { total: number; byMonth: MonthCount[]; totalQuantity: number }
  saleInvoices: { total: number; byMonth: MonthCount[]; totalAmount: number }
}

export interface EngineeringStats {
  products: { total: number }
  parts: { total: number }
  boms: { total: number; totalComponentQuantity: number }
  engineeringChangeNotes: { total: number; byMonth: MonthCount[] }
  processDetails: { total: number }
  processMachineMappings: { total: number }
}

export interface ProductionStats {
  routeCards: { total: number; byStatus: StatusCount[]; byMonth: MonthCount[] }
  machineSchedules: { total: number; byStatus: StatusCount[] }
  logEntries: { total: number; byMonth: MonthCount[] }
}

export interface QualityStats {
  qualityPlans: { total: number }
  faiReports: { total: number; byStatus: StatusCount[]; byMonth: MonthCount[] }
  inspections: { incoming: number; inprocess: number; final: number }
  dimensionReports: { total: number }
  instruments: { total: number }
  calibrationPlans: { total: number; overdue: number }
  nonConformanceReports: { total: number; bySource: StatusCount[]; byStatus: StatusCount[]; bySeverity: StatusCount[] }
  customerComplaints: { total: number; byStatus: StatusCount[]; bySeverity: StatusCount[] }
}

export interface NonConformanceReport {
  id: string
  ncNumber: string
  source: 'incoming_inspection' | 'inprocess_inspection' | 'final_inspection' | 'customer_complaint'
  sourceReferenceId: string | null
  sourceReferenceNo: string | null
  partNumber: string | null
  partName: string | null
  batchNumber: string | null
  workOrderId: string | null
  description: string
  severity: 'minor' | 'major' | 'critical'
  disposition: 'pending' | 'use_as_is' | 'rework' | 'scrap' | 'return_to_vendor'
  dispositionApprovedBy: string | null
  dispositionDate: string | null
  dispositionRemarks: string | null
  rootCause: string | null
  rootCausePdf: string | null
  rootCausePdfName: string | null
  status: 'open' | 'disposition_pending' | 'capa_pending' | 'closed' | 'cancelled'
  raisedBy: string | null
  raisedDate: string | null
  createdAt: string
  updatedAt: string
  deletedAt: string | null
  capaRecords?: CAPARecord[]
  preventiveActions?: PreventiveAction[]
}

export interface CAPARecord {
  id: string
  ncrId: string
  correctiveAction: string | null
  preventiveAction: string | null
  owner: string | null
  dueDate: string | null
  status: 'open' | 'in_progress' | 'verified' | 'closed'
  effectivenessVerifiedBy: string | null
  effectivenessVerifiedDate: string | null
  effectivenessRemarks: string | null
  createdAt: string
  updatedAt: string
  deletedAt: string | null
}

export interface PreventiveAction {
  id: string
  ncrId: string | null
  complaintId: string | null
  teamMember: string | null
  whatToChange: string | null
  targetDate: string | null
  remarks: string | null
  status: 'pending' | 'done'
  doneDate: string | null
  createdAt: string
  updatedAt: string
  deletedAt: string | null
}

export interface CustomerComplaint {
  id: string
  complaintNumber: string
  customerId: string
  customerName: string | null
  saleInvoiceId: string | null
  workOrderId: string | null
  batchNumber: string | null
  partNumber: string
  partName: string | null
  complaintDate: string
  complaintMode: 'email' | 'call' | 'portal' | 'other'
  description: string
  severity: 'minor' | 'major' | 'critical'
  rmaRequired: boolean
  rmaNumber: string | null
  status: 'open' | 'under_investigation' | 'ncr_raised' | 'resolved' | 'closed'
  approvedRemarks: string | null
  approvedBy: string | null
  approvedDate: string | null
  ncrId: string | null
  createdAt: string
  updatedAt: string
  deletedAt: string | null
  preventiveActions?: PreventiveAction[]
}

/* ─────────── 8D REPORT ─────────── */

export interface EightDTeamMember {
  id?: string
  reportId?: string
  employeeId: string | null
  employeeName: string | null
  role: string | null
  department: string | null
}

export interface EightDIcaAction {
  id?: string
  reportId?: string
  actionText: string | null
}

export interface EightDWhyRow {
  id?: string
  reportId?: string
  whyText: string | null
  rootCause: string | null
}

export interface EightDCorrectiveAction {
  id?: string
  reportId?: string
  responsible: string | null
  action: string | null
  targetDate: string | null
  remarks: string | null
}

export interface EightDSimilarProcess {
  id?: string
  reportId?: string
  productId: string | null
  productNumber: string | null
  productName: string | null
  processName: string | null
}

export interface EightDReport {
  id: string
  reportNo: string
  productId: string | null
  productNumber: string | null
  productName: string | null
  customerName: string | null
  customerPoNumber: string | null
  productRevision: string | null
  drawingNumber: string | null
  drawingRev: string | null
  dateOfComplaint: string | null
  targetClosureDate: string | null
  quantityAffected: number | null
  defectDescription: string | null
  problemWhere: string | null
  problemWhen: string | null
  defectCategory: 'dimensional' | 'visual' | 'functional' | null
  icaVerifiedBy: string | null
  icaVerifiedDate: string | null
  icaEffective: boolean | null
  occurrenceRootCause: string | null
  escapeRootCause: string | null
  actionImplemented: boolean | null
  actionImplementedDate: string | null
  effectivenessVerified: boolean | null
  effectivenessVerifiedDate: string | null
  controlPlanUpdated: boolean | null
  controlPlanRevNo: string | null
  pfmeaUpdated: boolean | null
  pfmeaRevNo: string | null
  verifiedBySqe: string | null
  sqeVerifiedDate: string | null
  documentsUpdated: string[] | null
  allSectionsCompleted: boolean | null
  approvedBy: string | null
  dateOfClosure: string | null
  status: 'draft' | 'in_progress' | 'pending_verification' | 'closed'
  teamMembers?: EightDTeamMember[]
  icaActions?: EightDIcaAction[]
  whyRows?: EightDWhyRow[]
  correctiveActions?: EightDCorrectiveAction[]
  similarProcesses?: EightDSimilarProcess[]
  createdAt: string
  updatedAt: string
  deletedAt: string | null
}

/* ─────────── TRAINING ─────────── */

export interface TrainingCategory {
  id: string
  name: string
  description: string | null
  color: string | null
  sortOrder: number
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface TrainingItem {
  id: string
  itemId: string
  name: string
  description: string | null
  categoryId: string | null
  category: TrainingCategory | null
  durationMinutes: number | null
  documentUrl: string | null
  documentName: string | null
  videoUrl: string | null
  videoTitle: string | null
  thumbnailUrl: string | null
  tags: string[]
  status: string
  createdBy: string | null
  updatedBy: string | null
  createdAt: string
  updatedAt: string
}

export interface TrainingPlanItem {
  id: string
  planId: string
  trainingItemId: string
  sortOrder: number
  isRequired: boolean
  trainingItem: TrainingItem
}

export interface TrainingPlan {
  id: string
  planId: string
  name: string
  description: string | null
  categoryId: string | null
  category: TrainingCategory | null
  targetAudience: string | null
  validityDays: number | null
  status: string
  planItems: TrainingPlanItem[]
  createdBy: string | null
  updatedBy: string | null
  createdAt: string
  updatedAt: string
}

export interface TrainingRecord {
  id: string
  assignmentId: string
  trainingItemId: string
  trainingItem: TrainingItem
  userId: string
  status: string
  startedAt: string | null
  completedAt: string | null
  score: number | null
  timeSpentMinutes: number | null
  notes: string | null
  documentViewed: boolean
  videoWatched: boolean
  videoWatchPercent: number
}

export interface TrainingAssignment {
  id: string
  assignmentId: string
  trainingPlanId: string | null
  trainingPlan: TrainingPlan | null
  trainingItemId: string | null
  trainingItem: TrainingItem | null
  userId: string
  userName: string | null
  assignedBy: string | null
  assignedByName: string | null
  dueDate: string | null
  startedAt: string | null
  completedAt: string | null
  status: string
  progressPercent: number
  score: number | null
  notes: string | null
  certificateUrl: string | null
  completedByTrainer: boolean
  trainerName: string | null
  records: TrainingRecord[]
  createdAt: string
  updatedAt: string
}

export interface TrainingStats {
  categories: number
  items: number
  plans: number
  assignments: number
  completed: number
  inProgress: number
  pending: number
  overdue: number
  completionRate: number
}

export interface ExternalTrainingFaculty {
  userId?: string | null
  employeeCode?: string | null
  name: string
  organization?: string | null
  designation?: string | null
  email?: string | null
  contact?: string | null
}

export type ExternalTrainingResult = 'pass' | 'fail' | 'absent'

export interface ExternalTrainingAttendee {
  userId?: string | null
  employeeCode?: string | null
  name: string
  department?: string | null
  designation?: string | null
  email?: string | null
  score?: number | null
  result?: ExternalTrainingResult | null
}

export interface ExternalTraining {
  id: string
  topic: string
  trainingDate: string
  durationHours: number | null
  faculties: ExternalTrainingFaculty[] | null
  attendees: ExternalTrainingAttendee[] | null
  evaluationMethod: string | null
  scoringEthos: string | null
  score: number | null
  passingScore: number | null
  effectiveness: 'excellent' | 'good' | 'average' | 'poor' | null
  evaluatedBy: string | null
  remarks: string | null
  certificateIssuedBy: string | null
  certificateUrl: string | null
  certificateFileName: string | null
  status: 'scheduled' | 'completed' | 'cancelled'
  createdBy: string | null
  createdAt: string
  updatedAt: string
  deletedAt: string | null
}

export interface NotificationPreference {
  id: string
  eventKey: string
  label: string
  category: string
  isEnabled: boolean
  recipients: string[]
  ccRecipients: string[]
  subjectTemplate: string | null
  description: string | null
  createdAt: string
  updatedAt: string
}

export interface NotificationLog {
  id: string
  eventKey: string
  subject: string
  recipients: string[]
  ccRecipients: string[]
  status: 'pending' | 'sent' | 'failed'
  error: string | null
  sentAt: string | null
  createdAt: string
}

export interface InAppNotification {
  id: string
  eventKey: string
  title: string
  body: string | null
  link: string | null
  data: Record<string, unknown>
  readAt: string | null
  createdAt: string
}

export interface InAppNotificationFeed {
  enabled: boolean
  unreadCount: number
  notifications: InAppNotification[]
}

export interface DataWipeInfo {
  id: string
  status: 'active'
  wipedAt: string
  purgeAt: string
  daysLeft: number
  tableCount: number
  filesStashed: boolean
}

export interface BackupConfigInfo {
  enabled: boolean
  frequency: 'monthly' | 'quarterly'
  emailEnabled: boolean
  emailTo: string | null
  lastRunAt: string | null
  nextRunAt: string | null
  retainCount?: number
}

export interface BackupInfo {
  id: string
  type: 'manual' | 'scheduled'
  status: 'running' | 'completed' | 'failed' | 'pruned' | 'deleted'
  sizeBytes: number
  emailed: boolean
  emailError: string | null
  error: string | null
  fileName: string
  createdAt: string
}

export interface StockShortage {
  id: string
  source: 'requirement' | 'stock_register'
  requirementId: string | null
  mrNumber: string | null
  workOrderId: string | null
  workOrderBatchNumber: string | null
  workOrderNumber: string | null
  partNumber: string
  partName: string | null
  unit: string | null
  productPartNo?: string | null
  productPartName?: string | null
  subAssemblyCode?: string | null
  subAssemblyName?: string | null
  subAssemblyBreakdown?: SubAssemblyBreakdownEntry[] | null
  requiredQty: number
  pendingQty: number
  status: 'open' | 'po_created' | 'inward_created' | 'closed'
  poId: string | null
  poNumber: string | null
  inwardId: string | null
  acceptedQty: number
  rejectedQty: number
  lastInspectedAt: string | null
  availableStock: number
  lastPoNumber: string | null
  lastPurchasePrice: number | null
  lastPurchaseUnit: string | null
  lastPoDate: string | null
  createdAt: string
  updatedAt: string
}

export interface ShortageMaterialSummary {
  key: string
  partNumber: string
  partName: string | null
  unit: string | null
  qtyPerProduct: number
  qtyTotal: number
  shortageQty: number
  availableQty: number
  status: 'open' | 'po_created' | 'inward_created' | 'closed' | 'covered'
  poId: string | null
  poNumber: string | null
  inwardId: string | null
  acceptedQty: number
  rejectedQty: number
  lastInspectedAt: string | null
  mrNumbers: string[]
  subAssemblyLabels: string[]
  lastPoNumber: string | null
  lastPurchasePrice: number | null
  lastPurchaseUnit: string | null
  lastPoDate: string | null
}

export interface StockShortageGroup {
  key: string
  workOrderId: string | null
  workOrderBatchNumber: string | null
  productPartNo: string | null
  productPartName: string | null
  workOrderQty: number
  mrNumbers: string[]
  subAssemblies: ShortageSubAssemblySummary[]
  directMaterials: ShortageMaterialSummary[]
  subAssemblyMaterials: ShortageMaterialSummary[]
  status: 'open' | 'po_created' | 'inward_created' | 'covered'
  rmShortageTotal: number
  subAssemblyRequiredTotal: number
}

export interface StockShortageGroups {
  groups: StockShortageGroup[]
  reorderRows: StockShortage[]
}

export interface LastPurchase {
  partNumber: string
  poId: string
  poNumber: string
  poDate: string | null
  unitPrice: number | null
  unit: string | null
  discount: number | null
}

export interface Company {
  id: string
  name: string | null
  address: string | null
  pincode: string | null
  state: string | null
  country: string | null
  logoUrl: string | null
  logoUrlDark: string | null
  gstNumber: string | null
  email: string | null
  phone: string | null
  facilityLabelSingular: string
  facilityLabelPlural: string
  createdAt: string
  updatedAt: string
}

export interface CompanyBranding {
  name: string | null
  logoUrl: string | null
  logoUrlDark: string | null
}

export interface SkillMatrixField {
  id: string
  name: string
  fieldType: 'number' | 'text'
  sortOrder: number
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface SkillMatrix {
  id: string
  employeeId: string
  employeeCode: string | null
  employeeName: string
  department: string | null
  level: string | null
  role: string | null
  data: Record<string, string | number>
  remarks: string | null
  createdAt: string
  updatedAt: string
}

export interface Competency {
  id: string
  name: string | null
  description: string | null
  category: string | null
  roleId: string | null
  eligibility: string | null
  basicSkill: string | null
  sortOrder: number
  isActive: boolean
  createdAt: string
  updatedAt: string
}

/* Support tickets (vendor helpdesk — MC-hosted, proxied through the gateway) */
export interface SupportAttachment {
  name: string
  url?: string | null
  dataUrl?: string | null
  size?: number
}

export interface SupportMessage {
  id: number
  ticketId: number
  authorType: 'customer' | 'agent' | 'system'
  authorName: string | null
  authorRef: number | null
  body: string
  attachments: SupportAttachment[]
  createdAt: string
  updatedAt: string
}

export interface SupportTicket {
  id: number
  ticketNo: string
  customerId: number
  installationId: number | null
  channel: 'portal' | 'whatsapp'
  subject: string
  module: string | null
  status: 'open' | 'in_progress' | 'waiting' | 'resolved' | 'closed'
  priority: 'low' | 'normal' | 'high' | 'urgent'
  requesterName: string | null
  requesterEmail: string | null
  requesterUserId: number | null
  /** Last time this customer opened the thread (drives unread tracking). */
  requesterSeenAt?: string | null
  /** Agent messages newer than requesterSeenAt — set on device-list rows. */
  unreadCount?: number
  contactPhone: string | null
  assignedTo: number | null
  resolvedAt: string | null
  closedAt: string | null
  lastActivityAt: string
  createdAt: string
  updatedAt: string
  customer?: { id: number; code: string; name: string } | null
  assignee?: { id: number; name: string; email: string } | null
  installation?: { id: number; hostname: string | null } | null
  messages?: SupportMessage[]
}

/** GET /support/status — whether the MC-backed ticket channel is wired up. */
export interface SupportStatus {
  available: boolean
  /** WhatsApp fallback line (SUPPORT_WHATSAPP_NUMBER) shown when unavailable. */
  whatsappNumber: string | null
}
