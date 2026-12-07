'use client'

import { useEffect, useState } from 'react'
import { getDocumentSeries } from '@/lib/api'
import type { DocumentSeries } from '@/types'

const DEFAULT_SERIES: Record<string, string> = {
  'material.material_issue_direct': 'MI-001',
  'material.rm_picklist': 'RM-PL-OS-001',
  'material.purchase_order': 'PO-001',
  'material.material_inward': 'MIN-001',
  'material.material_returned': 'MRN-001',
  'material.rejection_return': 'RR-001',
  'material.outsourcing_order': 'OS-001',
  'material.outsourcing_inward': 'OS-IN-001',
  'production.route_card': 'RC-001',
  'production.material_requisition': 'MRQ-001',
  'production.material_returned_note': 'PRN-001',
  'quality.fai_report': 'FAI-001',
  'quality.eight_d_report': '8D-001',
  'quality.dimension_report': 'DR-001',
  'quality.traceability': 'TRC-001',
  'engineering.part_detail': 'PD-001',
  'engineering.product_detail': 'PRD-001',
  'engineering.bom': 'BOM-001',
  'sales.sale_invoice': 'INV-001',
  'design.design_input_report': 'DIR-001',
  'design.design_plan_review': 'DPR-001',
  'design.design_output_document': 'MT/DD/QF-04',
  'design.design_verification_report': 'MT/DD/QF-05',
  'design.engineering_change_proposal': 'MT/DD/QF-07',
  'design.configuration_management_sheet': 'MT/DD/QF-08',
  'design.process_fmea': 'MT/DD/QF-09',
  'design.process_control_plan': 'MT/DD/QF-12',
  'design.design_fmea': 'MT/DD/QF-14',
  'design.process_flow_diagram': 'MT/DD/QF-15',
  'design.transformer_drawing': 'PL9302007-001',
  'design.temperature_rise_test_data': 'TRT-001',
  'design.work_instruction': 'MT/DD/QF-18',
}

const cache = new Map<string, string>(Object.entries(DEFAULT_SERIES))
let loadPromise: Promise<void> | null = null
let loadedAt = 0
const TTL_MS = 60 * 1000

function prime(rows: DocumentSeries[]) {
  rows.forEach((row) => {
    if (row.moduleKey && row.series) cache.set(row.moduleKey, row.series)
  })
  loadedAt = Date.now()
}

export async function loadDocumentSeries(force = false): Promise<void> {
  if (!force && loadPromise && Date.now() - loadedAt < TTL_MS) return loadPromise
  loadPromise = getDocumentSeries()
    .then((response) => prime((response.data || []) as DocumentSeries[]))
    .catch(() => undefined)
  return loadPromise
}

export function getCachedDocumentSeries(moduleKey: string): string {
  return cache.get(moduleKey) || DEFAULT_SERIES[moduleKey] || ''
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char] as string))
}

export function docNoText(moduleKey: string): string {
  const series = getCachedDocumentSeries(moduleKey)
  return series ? `Doc No: ${series}` : ''
}

export function docNoFooterHtml(moduleKey: string, color = '#1B2A4A'): string {
  const text = docNoText(moduleKey)
  if (!text) return ''
  return `<div class="doc-series-footer" style="margin-top:18px;padding-top:8px;border-top:1px solid #d7dce5;font-size:10px;font-weight:700;color:${color};text-align:right;letter-spacing:.02em">${escapeHtml(text)}</div>`
}

export function useDocumentSeries(moduleKey: string): string {
  const [series, setSeries] = useState(() => getCachedDocumentSeries(moduleKey))
  useEffect(() => {
    let active = true
    loadDocumentSeries().then(() => {
      if (active) setSeries(getCachedDocumentSeries(moduleKey))
    })
    return () => { active = false }
  }, [moduleKey])
  return series
}

export function DocumentSeriesFooter({ moduleKey, className = '' }: { moduleKey: string; className?: string }) {
  const series = useDocumentSeries(moduleKey)
  if (!series) return null
  return (
    <div className={`mt-4 border-t border-border pt-2 text-right text-[10px] font-semibold text-text-primary ${className}`}>
      Doc No: {series}
    </div>
  )
}
