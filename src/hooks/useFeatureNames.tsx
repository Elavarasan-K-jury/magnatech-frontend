'use client'

import { useState, useEffect, useCallback, createContext, useContext } from 'react'
import { getNameConfigurations } from '@/lib/api'
import { useAuthStore } from '@/store/authStore'

const DEFAULT_NAMES: Record<string, string> = {
  quality_plan: 'Quality Plan',
  traceability: 'Traceability',
  incoming_inspection: 'Incoming Inspection',
  inprocess_inspection: 'In-process Inspection',
  final_inspection: 'Final Inspection',
  non_conformance: 'Non-Conformance',
  customer_complaint: 'Customer Complaint',
  fai_report: 'FAI Report',
  dimension_report: 'Dimension Report',
  instrument: 'Instrument',
  calibration_plan: 'Calibration Plan',
  customer_detail: 'Customer Detail',
  quotation: 'Quotation',
  customer_order: 'Customer Order',
  work_order: 'Work Order / Sale Order',
  sale_invoice: 'Sale Invoice',
  supplier_detail: 'Supplier Detail',
  purchase_order: 'Purchase Order',
  material_inward: 'Material Inward',
  stock_register: 'Stock Register',
  material_issue: 'Material Issue',
  material_returned: 'Material Returned',
  rejection_return: 'Rejection Return',
  outsourcing: 'Outsourcing',
  outsourcing_inward: 'Outsourcing Inward',
  outsourcing_rm_picklist: 'RM Picklist Outsourcing',
  vendor_stock: 'Vendor Stock',
  batches: 'Batches',
  route_card: 'Route Card',
  material_requisition: 'Material Requisition',
  material_returned_note: 'Material Returned Note',
  machine_schedule: 'Machine Schedule',
  log_entry: 'Log Entry',
  fixture_detail: 'Fixture Detail',
  tools: 'Tools',
  machine_detail: 'Machine Detail',
  planned_maintenance: 'Planned Maintenance',
  maintenance_detail: 'Maintenance Detail',
  spares_management: 'Spares Management',
  projects: 'Projects',
  product_detail: 'Product Detail',
  sub_assy: 'Sub Assy',
  raw_material: 'Raw Material Details',
  bom: 'BOM',
  ecn: 'Engineering Change Note',
  ecn_review: 'Engineering Change Note Review',
  process_detail: 'Process Detail',
  process_machine_mapping: 'Process & Machine Mapping',
  performance_monitoring: 'Performance Monitoring',
  security_settings: 'Security Settings',
  training_items: 'Training Items',
  training_plans: 'Training Plans',
  training_assignments: 'Assign Training',
  my_trainings: 'My Trainings',
  section_sales: 'Sales / Marketing',
  section_design: 'Design & Development',
  design_input_report: 'Design Input Report',
  design_plan_review: 'Design Development Plan Review',
  design_output_document: 'Design Development Output Document List',
  section_material: 'Material Management',
  section_production: 'Production',
  section_maintenance: 'Maintenance',
  section_quality: 'Quality',
  section_training: 'Training & Competency',
  section_engineering: 'Engineering / Planning',
  section_admin: 'Administration',
  section_settings: 'Settings',
  wip: 'Work In Progress',
  '8d_report': '8D Report',
  fg_credit: 'FG Credit',
  storage_configuration: 'Storage Configuration',
  training_categories: 'Categories',
  training_external: 'External Training',
  skill_matrix: 'Skill Matrix',
  competency: 'Competency',
  skill_matrix_fields: 'Matrix Skills',
}

interface FeatureNamesContextValue {
  names: Record<string, string>
  getName: (key: string) => string
  loaded: boolean
}

const FeatureNamesContext = createContext<FeatureNamesContextValue>({
  names: DEFAULT_NAMES,
  getName: (key: string) => DEFAULT_NAMES[key] || key,
  loaded: false,
})

export function FeatureNamesProvider({ children }: { children: React.ReactNode }) {
  const [names, setNames] = useState<Record<string, string>>(DEFAULT_NAMES)
  const [loadedToken, setLoadedToken] = useState<string | null>(null)
  // The endpoint is authed — fetching pre-login (e.g. on /login) only produced
  // a 401 in the console. Gating on the token means the fetch fires as soon as
  // setAuth() lands (login) and after a reload with an existing session.
  const accessToken = useAuthStore((s) => s.accessToken)

  useEffect(() => {
    if (!accessToken) return
    getNameConfigurations()
      .then((res) => {
        const items = res.data || []
        const map: Record<string, string> = { ...DEFAULT_NAMES }
        for (const item of items) {
          map[item.key] = item.displayName
        }
        setNames(map)
        setLoadedToken(accessToken)
      })
      .catch(() => setLoadedToken(accessToken))
  }, [accessToken])

  const loaded = !accessToken || loadedToken === accessToken
  const activeNames = loaded ? names : DEFAULT_NAMES
  const getName = useCallback((key: string) => activeNames[key] || key, [activeNames])

  return (
    <FeatureNamesContext.Provider value={{ names: activeNames, getName, loaded }}>
      {children}
    </FeatureNamesContext.Provider>
  )
}

export function useFeatureNames() {
  return useContext(FeatureNamesContext)
}
