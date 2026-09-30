'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'
import { useState } from 'react'
import {
  LayoutDashboard, Users, Building2, ShieldCheck, LogOut, Shield,
  ChevronDown, ChevronRight, Settings, HardDrive,
  Package, ShoppingCart, ClipboardList, AlertTriangle, Layers,
  Search, Truck, Warehouse, FileText, Box,
  Eye, FileSpreadsheet, Cog, Cpu, Wrench, CheckCircle2,
  PackageSearch, Undo2, MessageSquare, Activity, GraduationCap, Tag, Mail, KeyRound,
} from 'lucide-react'
import { useAuthStore } from '@/store/authStore'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { Logo } from '@/components/ui/Logo'

const adminItems = [
  { href: '/dashboard/users', label: 'Users', icon: Users, modulePrefix: 'USERS', featureKey: '' },
  { href: '/dashboard/departments', label: 'Departments', icon: Building2, modulePrefix: 'DEPARTMENTS', featureKey: '' },
  { href: '/dashboard/roles', label: 'Roles', icon: ShieldCheck, modulePrefix: 'ROLES', featureKey: '' },
  { href: '/dashboard/permissions', label: 'Permissions', icon: KeyRound, modulePrefix: 'PERMISSIONS', featureKey: '' },
  { href: '/dashboard/audit-logs', label: 'Login Logs', icon: Shield, modulePrefix: 'AUDIT_LOGS', featureKey: '' },
]

const salesItems = [
  { href: '/dashboard/sales/customer-detail', label: 'Customer Detail', icon: Users, modulePrefix: 'SALES_CUSTOMER', featureKey: 'customer_detail' },
  { href: '/dashboard/sales/quotation', label: 'Quotation', icon: FileText, modulePrefix: 'SALES_QUOTATION', featureKey: 'quotation' },
  { href: '/dashboard/sales/customer-order', label: 'Customer Order', icon: ShoppingCart, modulePrefix: 'SALES_CUSTOMER_ORDER', featureKey: 'customer_order' },
  { href: '/dashboard/sales/work-order', label: 'Work Order / Sale Order', icon: ClipboardList, modulePrefix: 'SALES_WORK_ORDER', featureKey: 'work_order' },
  { href: '/dashboard/sales/sale-invoice', label: 'Sale Invoice', icon: FileSpreadsheet, modulePrefix: 'SALES_SALE_INVOICE', featureKey: 'sale_invoice' },
]

const engineeringItems = [
  { href: '/dashboard/engineering/product-detail', label: 'Product Detail', icon: Cpu, modulePrefix: 'ENGINEERING_PRODUCT', featureKey: 'product_detail' },
  { href: '/dashboard/engineering/process-detail', label: 'Process Detail', icon: ClipboardList, modulePrefix: 'ENGINEERING_PROCESS_DETAIL', featureKey: 'process_detail' },
  { href: '/dashboard/engineering/part-detail', label: 'Raw Material Details', icon: Cog, modulePrefix: 'ENGINEERING_PART', featureKey: 'raw_material' },
  { href: '/dashboard/engineering/bom', label: 'BOM', icon: Layers, modulePrefix: 'ENGINEERING_BOM', featureKey: 'bom' },
  { href: '/dashboard/engineering/engineering-change-note', label: 'Engineering Change Note', icon: FileText, modulePrefix: 'ENGINEERING_ECN', featureKey: 'ecn' },
  { href: '/dashboard/engineering/engineering-change-note-review', label: 'Engineering Change Note Review', icon: CheckCircle2, modulePrefix: 'ENGINEERING_ECN', featureKey: 'ecn_review' },
  { href: '/dashboard/engineering/process-machine-mapping', label: 'Process & Machine Mapping', icon: Settings, modulePrefix: 'ENGINEERING_PROCESS_MACHINE_MAPPING', featureKey: 'process_machine_mapping' },
]

const materialItems = [
  { href: '/dashboard/material-management/supplier-detail', label: 'Supplier Detail', icon: Building2, modulePrefix: 'VENDORS', featureKey: 'supplier_detail' },
  { href: '/dashboard/material-management/purchase-orders', label: 'Purchase Order', icon: ShoppingCart, modulePrefix: 'PURCHASE_ORDERS', featureKey: 'purchase_order' },
  { href: '/dashboard/material-management/material-inward', label: 'Material Inward', icon: Package, modulePrefix: 'MATERIAL_INWARD', featureKey: 'material_inward' },
  { href: '/dashboard/material-management/stock-register', label: 'Stock Register', icon: ClipboardList, modulePrefix: 'MATERIAL_STOCK_REGISTER', featureKey: 'stock_register' },
  { href: '/dashboard/material-management/shortage-stock', label: 'Shortage Stock', icon: AlertTriangle, modulePrefix: 'MATERIAL_STOCK_REGISTER', featureKey: 'shortage_stock' },
  { href: '/dashboard/material-management/material-issue', label: 'Material Issue', icon: FileText, modulePrefix: 'MATERIAL_ISSUES', featureKey: 'material_issue' },
  { href: '/dashboard/material-management/material-returned', label: 'Material Returned', icon: Undo2, modulePrefix: 'MATERIAL_RETURNS', featureKey: 'material_returned' },
  { href: '/dashboard/material-management/rejection-return', label: 'Rejection Return', icon: AlertTriangle, modulePrefix: 'REJECTION_RETURNS', featureKey: 'rejection_return' },
]

const productionItems = [
  { href: '/dashboard/production/wip', label: 'Work In Progress', icon: PackageSearch, modulePrefix: 'PRODUCTION', featureKey: 'wip' },
  { href: '/dashboard/production/batches', label: 'Batches', icon: Layers, modulePrefix: 'BATCHMANAGEMENT', featureKey: 'batches' },
  { href: '/dashboard/production/route-card', label: 'Route Card', icon: ClipboardList, modulePrefix: 'PRODUCTION_ROUTE_CARD', featureKey: 'route_card' },
  { href: '/dashboard/production/material-requisition', label: 'Material Requisition', icon: PackageSearch, modulePrefix: 'MATERIAL_REQUIREMENTS', featureKey: 'material_requisition' },
  { href: '/dashboard/production/material-returned-note', label: 'Material Returned Note', icon: Undo2, modulePrefix: 'MATERIAL_RETURNED_NOTES', featureKey: 'material_returned_note' },
  { href: '/dashboard/production/machine-schedule', label: 'Machine Schedule', icon: Settings, modulePrefix: 'PRODUCTION_MACHINE_SCHEDULE', featureKey: 'machine_schedule' },
  { href: '/dashboard/production/log-entry', label: 'Log Entry', icon: FileText, modulePrefix: 'PRODUCTION_LOG_ENTRY', featureKey: 'log_entry' },
  { href: '/dashboard/production/fixture-detail', label: 'Fixture Detail', icon: Wrench, modulePrefix: 'PRODUCTION_FIXTURE_DETAIL', featureKey: 'fixture_detail' },
  { href: '/dashboard/production/tool', label: 'Tools', icon: Box, modulePrefix: 'PRODUCTION_TOOL', featureKey: 'tools' },
]

const maintenanceItems = [
  { href: '/dashboard/maintenance/machine-detail', label: 'Machine Detail', icon: Settings, modulePrefix: 'MAINTENANCE_MACHINE', featureKey: 'machine_detail' },
  { href: '/dashboard/maintenance/planned-maintenance', label: 'Planned Maintenance', icon: ClipboardList, modulePrefix: 'MAINTENANCE_PLANNED_MAINTENANCE', featureKey: 'planned_maintenance' },
  { href: '/dashboard/maintenance/maintenance-detail', label: 'Maintenance Detail', icon: FileText, modulePrefix: 'MAINTENANCE_DETAIL', featureKey: 'maintenance_detail' },
  { href: '/dashboard/maintenance/spares-management', label: 'Spares Management', icon: Box, modulePrefix: 'MAINTENANCE_SPARE', featureKey: 'spares_management' },
]

const qualityItems = [
  { href: '/dashboard/quality/quality-plan', label: 'Quality Plan', icon: ClipboardList, modulePrefix: 'QUALITY_PLAN', featureKey: 'quality_plan' },
  { href: '/dashboard/quality/incoming-inspection', label: 'Incoming Inspection', icon: Search, modulePrefix: 'QUALITY_INCOMING_INSPECTION', featureKey: 'incoming_inspection' },
  { href: '/dashboard/quality/inprocess-inspection', label: 'In-process Inspection', icon: FileText, modulePrefix: 'QUALITY_INPROCESS_INSPECTION', featureKey: 'inprocess_inspection' },
  { href: '/dashboard/quality/final-inspection', label: 'Final Inspection', icon: Eye, modulePrefix: 'QUALITY_FINAL', featureKey: 'final_inspection' },
  { href: '/dashboard/quality/fg-credit', label: 'FG Credit', icon: CheckCircle2, modulePrefix: 'QUALITY_FINAL', featureKey: 'fg_credit' },
  { href: '/dashboard/quality/non-conformance', label: 'Non-Conformance', icon: AlertTriangle, modulePrefix: 'QUALITY_NCR', featureKey: 'non_conformance' },
  { href: '/dashboard/quality/eight-d-report', label: '8D Report', icon: FileSpreadsheet, modulePrefix: 'QUALITY_NCR', featureKey: '8d_report' },
  { href: '/dashboard/quality/customer-complaint', label: 'Customer Complaint', icon: MessageSquare, modulePrefix: 'QUALITY_CUSTOMER_COMPLAINT', featureKey: 'customer_complaint' },
  { href: '/dashboard/quality/fai-report', label: 'FAI Report', icon: FileSpreadsheet, modulePrefix: 'QUALITY_FAI_REPORT', featureKey: 'fai_report' },
  { href: '/dashboard/quality/dimension-report', label: 'Dimension Report', icon: FileText, modulePrefix: 'QUALITY_DIMENSION_REPORT', featureKey: 'dimension_report' },
  { href: '/dashboard/quality/instrument', label: 'Instrument', icon: Settings, modulePrefix: 'QUALITY_INSTRUMENT', featureKey: 'instrument' },
  { href: '/dashboard/quality/calibration-plan', label: 'Calibration Plan', icon: ClipboardList, modulePrefix: 'QUALITY_CALIBRATION_PLAN', featureKey: 'calibration_plan' },
  { href: '/dashboard/quality/traceability', label: 'Traceability', icon: PackageSearch, modulePrefix: 'QUALITY_TRACEABILITY', featureKey: 'traceability' },
]

const trainingItems = [
  { href: '/dashboard/training/skill-matrix', label: 'Skill Matrix', icon: Layers, modulePrefix: 'TRAINING_SKILL_MATRIX', featureKey: 'skill_matrix' },
  { href: '/dashboard/training/competency', label: 'Competency', icon: CheckCircle2, modulePrefix: 'TRAINING_COMPETENCY', featureKey: 'competency' },
  { href: '/dashboard/training/categories', label: 'Categories', icon: Tag, modulePrefix: 'TRAINING_CATEGORY', featureKey: 'training_categories' },
  { href: '/dashboard/training/items', label: 'Training Items', icon: FileText, modulePrefix: 'TRAINING_ITEM', featureKey: 'training_items' },
  { href: '/dashboard/training/plans', label: 'Training Plans', icon: ClipboardList, modulePrefix: 'TRAINING_PLAN', featureKey: 'training_plans' },
  { href: '/dashboard/training/assignments', label: 'Assign Training', icon: Users, modulePrefix: 'TRAINING_ASSIGNMENT', featureKey: 'training_assignments' },
  { href: '/dashboard/training/external-training', label: 'External Training', icon: GraduationCap, modulePrefix: 'TRAINING_EXTERNAL', featureKey: 'training_external' },
]

const settingsItems = [
  { href: '/dashboard/settings/company', label: 'Company', icon: Building2, modulePrefix: 'SETTINGS_COMPANY', featureKey: '' },
  { href: '/dashboard/settings/name-configuration', label: 'Name Configuration', icon: Settings, modulePrefix: 'SETTINGS_NAME_CONFIG', featureKey: '' },
  { href: '/dashboard/settings/theme-configuration', label: 'Theme Configuration', icon: Settings, modulePrefix: 'SETTINGS_THEME', featureKey: '' },
  { href: '/dashboard/settings/supplier-scope', label: 'Supplier Scope', icon: Building2, modulePrefix: 'SETTINGS_SUPPLIER_SCOPE', featureKey: '' },
  { href: '/dashboard/settings/customer-segment', label: 'Customer Segment', icon: Users, modulePrefix: 'SETTINGS_CUSTOMER_SEGMENT', featureKey: '' },
  { href: '/dashboard/settings/machine-type', label: 'Machine Types', icon: Settings, modulePrefix: 'SETTINGS_MACHINE_TYPE', featureKey: '' },
  { href: '/dashboard/settings/skill-matrix-field', label: 'Matrix Skills', icon: Layers, modulePrefix: 'SETTINGS_SKILL_MATRIX_FIELD', featureKey: 'skill_matrix_fields' },
  { href: '/dashboard/settings/purchase-order-terms', label: 'Purchase Order Terms', icon: FileText, modulePrefix: 'PURCHASE_ORDERS', featureKey: '' },
  { href: '/dashboard/settings/notification', label: 'Notifications', icon: Mail, modulePrefix: 'SETTINGS_NOTIFICATION', featureKey: '' },
]

export function Sidebar() {
  const pathname = usePathname()
  const logout = useAuthStore((s) => s.logout)
  const canManageRBAC = useAuthStore((s) => s.canManageRBAC)
  const isSuperAdmin = useAuthStore((s) => s.isSuperAdmin)
  const hasModuleAccess = useAuthStore((s) => s.hasModuleAccess)
  const user = useAuthStore((s) => s.user)
  const hasRBAC = isSuperAdmin() || canManageRBAC()
  const { getName } = useFeatureNames()
  const [salesOpen, setSalesOpen] = useState(true)
  const [engineeringOpen, setEngineeringOpen] = useState(true)
  const [adminOpen, setAdminOpen] = useState(true)
  const [sysConfigOpen, setSysConfigOpen] = useState(true)
  const [materialOpen, setMaterialOpen] = useState(true)
  const [productionOpen, setProductionOpen] = useState(true)
  const [maintenanceOpen, setMaintenanceOpen] = useState(true)
  const [qualityOpen, setQualityOpen] = useState(true)
  const [trainingOpen, setTrainingOpen] = useState(true)
  const [settingsOpen, setSettingsOpen] = useState(true)
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false)

  const sa = isSuperAdmin()
  const visibleSales = salesItems.filter((item) =>
    sa || hasModuleAccess(item.modulePrefix)
  )
  const visibleAdmin = adminItems.filter((item) =>
    hasRBAC || hasModuleAccess(item.modulePrefix)
  )
  const visibleEngineering = engineeringItems.filter((item) =>
    sa || hasModuleAccess(item.modulePrefix) ||
    ((item.featureKey === 'ecn' || item.featureKey === 'ecn_review') && (user?.permissions?.includes('ECN_APPROVE') ?? false))
  )
  const visibleMaterial = materialItems.filter((item) =>
    sa || hasModuleAccess(item.modulePrefix)
  )
  const visibleProduction = productionItems.filter((item) =>
    sa || hasModuleAccess(item.modulePrefix)
  )
  const visibleMaintenance = maintenanceItems.filter((item) =>
    sa || hasModuleAccess(item.modulePrefix)
  )
  const visibleQuality = qualityItems.filter((item) =>
    sa || hasModuleAccess(item.modulePrefix)
  )
  const visibleTraining = trainingItems.filter((item) =>
    sa || hasModuleAccess(item.modulePrefix)
  )
  const visibleSettings = settingsItems.filter((item) =>
    sa || hasModuleAccess(item.modulePrefix)
  )
  const inSales = visibleSales.some((item) =>
    pathname === item.href || pathname.startsWith(item.href + '/')
  )
  const inEngineering = visibleEngineering.some((item) =>
    pathname === item.href || pathname.startsWith(item.href + '/')
  )
  const inMaterial = visibleMaterial.some((item) =>
    pathname === item.href || pathname.startsWith(item.href + '/')
  )
  const inProduction = visibleProduction.some((item) =>
    pathname === item.href || pathname.startsWith(item.href + '/')
  )
  const inMaintenance = visibleMaintenance.some((item) =>
    pathname === item.href || pathname.startsWith(item.href + '/')
  )
  const inQuality = visibleQuality.some((item) =>
    pathname === item.href || pathname.startsWith(item.href + '/')
  )
  const inTraining = visibleTraining.some((item) =>
    pathname === item.href || pathname.startsWith(item.href + '/')
  )
  const inSettings = visibleSettings.some((item) =>
    pathname === item.href || pathname.startsWith(item.href + '/')
  )
  const sysConfigItems = [
    { href: '/dashboard/system-configuration/storage', label: 'File Storage', icon: HardDrive, featureKey: '' },
    { href: '/dashboard/system-configuration/performance', label: 'Performance', icon: Activity, featureKey: '' },
    { href: '/dashboard/system-configuration/security', label: 'Security', icon: Shield, featureKey: '' },
  ]

  return (
    <aside className="w-80 bg-sidebar text-text-primary flex flex-col h-screen sticky top-0 border-r border-border">
      <div className="px-4 py-3 border-b border-border">
        <Link href="/dashboard">
          <Logo className="w-50" />
        </Link>
      </div>

      <div className="px-4 py-2.5 border-b border-border">
        <p className="text-xs font-medium text-text-primary truncate">
          {user?.firstName} {user?.lastName}
        </p>
        <p className="text-xs text-text-muted truncate">{user?.role?.name || user?.roleSlug}</p>
      </div>

      <nav className="flex-1 px-3 py-3 space-y-0.5 overflow-y-auto">
        <Link
          href="/dashboard"
          className={cn(
            'flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors',
            pathname === '/dashboard' ? 'text-primary bg-sidebar-active/10' : 'text-text-muted hover:bg-sidebar-hover hover:text-text-primary'
          )}
        >
          <LayoutDashboard className="w-4 h-4" />
          Dashboard
        </Link>

        {visibleSales.length > 0 && (
          <>
            <button
              onClick={() => setSalesOpen(!salesOpen)}
              className={cn(
                'flex items-center justify-between w-full px-3 py-2 rounded-lg text-xs font-medium transition-colors',
                inSales ? 'text-primary bg-sidebar-active/10' : 'text-text-muted hover:bg-sidebar-hover hover:text-text-primary'
              )}
            >
              <div className="flex items-center gap-2.5">
                <FileText className="w-4 h-4" />
                {getName('section_sales')}
              </div>
              {salesOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
            </button>

            {salesOpen && (
              <div className="ml-1 space-y-0.5">
                {visibleSales.map((item) => {
                  const Icon = item.icon
                  const active = pathname === item.href || pathname.startsWith(item.href + '/')
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={cn(
                        'flex items-center gap-2.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors pl-8',
                        active ? 'text-primary bg-sidebar-active/10' : 'text-text-muted hover:bg-sidebar-hover hover:text-text-primary'
                      )}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {item.featureKey ? getName(item.featureKey) : item.label}
                    </Link>
                  )
                })}
              </div>
            )}
          </>
        )}

        {visibleEngineering.length > 0 && (
          <>
            <button
              onClick={() => setEngineeringOpen(!engineeringOpen)}
              className={cn(
                'flex items-center justify-between w-full px-3 py-2 rounded-lg text-xs font-medium transition-colors',
                inEngineering ? 'text-primary bg-sidebar-active/10' : 'text-text-muted hover:bg-sidebar-hover hover:text-text-primary'
              )}
            >
              <div className="flex items-center gap-2.5">
                <Cpu className="w-4 h-4" />
                {getName('section_engineering')}
              </div>
              {engineeringOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
            </button>

            {engineeringOpen && (
              <div className="ml-1 space-y-0.5">
                {visibleEngineering.map((item) => {
                  const Icon = item.icon
                  const active = pathname === item.href || pathname.startsWith(item.href + '/')
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={cn(
                        'flex items-center gap-2.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors pl-8',
                        active ? 'text-primary bg-sidebar-active/10' : 'text-text-muted hover:bg-sidebar-hover hover:text-text-primary'
                      )}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {item.featureKey ? getName(item.featureKey) : item.label}
                    </Link>
                  )
                })}
              </div>
            )}
          </>
        )}

        {visibleMaterial.length > 0 && (
          <>
            <button
              onClick={() => setMaterialOpen(!materialOpen)}
              className={cn(
                'flex items-center justify-between w-full px-3 py-2 rounded-lg text-xs font-medium transition-colors',
                inMaterial ? 'text-primary bg-sidebar-active/10' : 'text-text-muted hover:bg-sidebar-hover hover:text-text-primary'
              )}
            >
              <div className="flex items-center gap-2.5">
                <Box className="w-4 h-4" />
                {getName('section_material')}
              </div>
              {materialOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
            </button>

            {materialOpen && (
              <div className="ml-1 space-y-0.5">
                {visibleMaterial.map((item) => {
                  const Icon = item.icon
                  const active = pathname === item.href || pathname.startsWith(item.href + '/')
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={cn(
                        'flex items-center gap-2.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors pl-8',
                        active ? 'text-primary bg-sidebar-active/10' : 'text-text-muted hover:bg-sidebar-hover hover:text-text-primary'
                      )}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {item.featureKey ? getName(item.featureKey) : item.label}
                    </Link>
                  )
                })}
              </div>
            )}
          </>
        )}

        {visibleProduction.length > 0 && (
          <>
            <button
              onClick={() => setProductionOpen(!productionOpen)}
              className={cn(
                'flex items-center justify-between w-full px-3 py-2 rounded-lg text-xs font-medium transition-colors',
                inProduction ? 'text-primary bg-sidebar-active/10' : 'text-text-muted hover:bg-sidebar-hover hover:text-text-primary'
              )}
            >
              <div className="flex items-center gap-2.5">
                <Wrench className="w-4 h-4" />
                {getName('section_production')}
              </div>
              {productionOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
            </button>

            {productionOpen && (
              <div className="ml-1 space-y-0.5">
                {visibleProduction.map((item) => {
                  const Icon = item.icon
                  const active = pathname === item.href || pathname.startsWith(item.href + '/')
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={cn(
                        'flex items-center gap-2.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors pl-8',
                        active ? 'text-primary bg-sidebar-active/10' : 'text-text-muted hover:bg-sidebar-hover hover:text-text-primary'
                      )}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {item.featureKey ? getName(item.featureKey) : item.label}
                    </Link>
                  )
                })}
              </div>
            )}
          </>
        )}

        {visibleMaintenance.length > 0 && (
          <>
            <button
              onClick={() => setMaintenanceOpen(!maintenanceOpen)}
              className={cn(
                'flex items-center justify-between w-full px-3 py-2 rounded-lg text-xs font-medium transition-colors',
                inMaintenance ? 'text-primary bg-sidebar-active/10' : 'text-text-muted hover:bg-sidebar-hover hover:text-text-primary'
              )}
            >
              <div className="flex items-center gap-2.5">
                <Settings className="w-4 h-4" />
                {getName('section_maintenance')}
              </div>
              {maintenanceOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
            </button>

            {maintenanceOpen && (
              <div className="ml-1 space-y-0.5">
                {visibleMaintenance.map((item) => {
                  const Icon = item.icon
                  const active = pathname === item.href || pathname.startsWith(item.href + '/')
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={cn(
                        'flex items-center gap-2.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors pl-8',
                        active ? 'text-primary bg-sidebar-active/10' : 'text-text-muted hover:bg-sidebar-hover hover:text-text-primary'
                      )}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {item.featureKey ? getName(item.featureKey) : item.label}
                    </Link>
                  )
                })}
              </div>
            )}
          </>
        )}

        {visibleQuality.length > 0 && (
          <>
            <button
              onClick={() => setQualityOpen(!qualityOpen)}
              className={cn(
                'flex items-center justify-between w-full px-3 py-2 rounded-lg text-xs font-medium transition-colors',
                inQuality ? 'text-primary bg-sidebar-active/10' : 'text-text-muted hover:bg-sidebar-hover hover:text-text-primary'
              )}
            >
              <div className="flex items-center gap-2.5">
                <ClipboardList className="w-4 h-4" />
                {getName('section_quality')}
              </div>
              {qualityOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
            </button>

            {qualityOpen && (
              <div className="ml-1 space-y-0.5">
                {visibleQuality.map((item) => {
                  const Icon = item.icon
                  const active = pathname === item.href || pathname.startsWith(item.href + '/')
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={cn(
                        'flex items-center gap-2.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors pl-8',
                        active ? 'text-primary bg-sidebar-active/10' : 'text-text-muted hover:bg-sidebar-hover hover:text-text-primary'
                      )}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {item.featureKey ? getName(item.featureKey) : item.label}
                    </Link>
                  )
                })}
              </div>
            )}
          </>
        )}

        {visibleTraining.length > 0 && (
          <>
            <button
              onClick={() => setTrainingOpen(!trainingOpen)}
              className={cn(
                'flex items-center justify-between w-full px-3 py-2 rounded-lg text-xs font-medium transition-colors',
                inTraining ? 'text-primary bg-sidebar-active/10' : 'text-text-muted hover:bg-sidebar-hover hover:text-text-primary'
              )}
            >
              <div className="flex items-center gap-2.5">
                <GraduationCap className="w-4 h-4" />
                {getName('section_training')}
              </div>
              {trainingOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
            </button>

            {trainingOpen && (
              <div className="ml-1 space-y-0.5">
                {visibleTraining.map((item) => {
                  const Icon = item.icon
                  const active = pathname === item.href || pathname.startsWith(item.href + '/')
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={cn(
                        'flex items-center gap-2.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors pl-8',
                        active ? 'text-primary bg-sidebar-active/10' : 'text-text-muted hover:bg-sidebar-hover hover:text-text-primary'
                      )}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {item.featureKey ? getName(item.featureKey) : item.label}
                    </Link>
                  )
                })}
              </div>
            )}
          </>
        )}

        {visibleAdmin.length > 0 && (
          <>
            <button
              onClick={() => setAdminOpen(!adminOpen)}
              className="flex items-center justify-between w-full px-3 py-2 rounded-lg text-xs font-medium text-text-muted hover:bg-sidebar-hover hover:text-text-primary transition-colors"
            >
              <div className="flex items-center gap-2.5">
                <Settings className="w-4 h-4" />
                {getName('section_admin')}
              </div>
              {adminOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
            </button>

            {adminOpen && (
              <div className="ml-1 space-y-0.5">
                {visibleAdmin.map((item) => {
                  const Icon = item.icon
                  const active = pathname === item.href || pathname.startsWith(item.href + '/')
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={cn(
                        'flex items-center gap-2.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors pl-8',
                        active ? 'text-primary bg-sidebar-active/10' : 'text-text-muted hover:bg-sidebar-hover hover:text-text-primary'
                      )}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {item.featureKey ? getName(item.featureKey) : item.label}
                    </Link>
                  )
                })}
              </div>
            )}
          </>
        )}

        {sa && (
          <>
            <button
              onClick={() => setSysConfigOpen(!sysConfigOpen)}
              className="flex items-center justify-between w-full px-3 py-2 rounded-lg text-xs font-medium text-text-muted hover:bg-sidebar-hover hover:text-text-primary transition-colors"
            >
              <div className="flex items-center gap-2.5">
                <Settings className="w-4 h-4" />
                System Configuration
              </div>
              {sysConfigOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
            </button>

            {sysConfigOpen && (
              <div className="ml-1 space-y-0.5">
                {sysConfigItems.map((item) => {
                  const Icon = item.icon
                  const active = pathname === item.href || pathname.startsWith(item.href + '/')
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={cn(
                        'flex items-center gap-2.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors pl-8',
                        active ? 'text-primary bg-sidebar-active/10' : 'text-text-muted hover:bg-sidebar-hover hover:text-text-primary'
                      )}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {item.featureKey ? getName(item.featureKey) : item.label}
                    </Link>
                  )
                })}
              </div>
            )}
          </>
        )}

        {visibleSettings.length > 0 && (
          <>
            <button
              onClick={() => setSettingsOpen(!settingsOpen)}
              className={cn(
                'flex items-center justify-between w-full px-3 py-2 rounded-lg text-xs font-medium transition-colors',
                inSettings ? 'text-primary bg-sidebar-active/10' : 'text-text-muted hover:bg-sidebar-hover hover:text-text-primary'
              )}
            >
              <div className="flex items-center gap-2.5">
                <Settings className="w-4 h-4" />
                {getName('section_settings')}
              </div>
              {settingsOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
            </button>

            {settingsOpen && (
              <div className="ml-1 space-y-0.5">
                {visibleSettings.map((item) => {
                  const Icon = item.icon
                  const active = pathname === item.href || pathname.startsWith(item.href + '/')
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={cn(
                        'flex items-center gap-2.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors pl-8',
                        active ? 'text-primary bg-sidebar-active/10' : 'text-text-muted hover:bg-sidebar-hover hover:text-text-primary'
                      )}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {item.featureKey ? getName(item.featureKey) : item.label}
                    </Link>
                  )
                })}
              </div>
            )}
          </>
        )}
      </nav>

      <div className="px-3 py-3 border-t border-border">
        <button
          onClick={() => setShowLogoutConfirm(true)}
          className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-text-muted hover:bg-sidebar-hover hover:text-error w-full transition-colors"
        >
          <LogOut className="w-4 h-4" />
          Sign Out
        </button>
      </div>

      <Modal open={showLogoutConfirm} onClose={() => setShowLogoutConfirm(false)} title="Sign Out">
        <p className="text-xs text-text-muted mb-4">Are you sure you want to sign out?</p>
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={() => setShowLogoutConfirm(false)}>Cancel</Button>
          <Button variant="danger" onClick={async () => { setShowLogoutConfirm(false); await logout(); window.location.href = '/login' }}>Sign Out</Button>
        </div>
      </Modal>
    </aside>
  )
}
