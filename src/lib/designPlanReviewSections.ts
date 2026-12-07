import type { DesignPlanReviewRow, DesignPlanReviewSection } from '@/types'

export type DesignPlanColumnType = 'text' | 'date' | 'select' | 'department' | 'textarea'

export type DesignPlanRowData = Record<string, string | string[]>

export interface DesignPlanSectionColumn {
  key: string
  label: string
  type?: DesignPlanColumnType
  options?: string[]
  defaultValue?: string
  placeholder?: string
  width?: string
}

export interface DesignPlanSectionConfig {
  key: DesignPlanReviewSection
  title: string
  showSl?: boolean
  slPrefix?: string
  columns: DesignPlanSectionColumn[]
}

export const DESIGN_PLAN_SECTIONS: DesignPlanSectionConfig[] = [
  {
    key: 'activity_plan',
    title: 'Design Activity Plan',
    showSl: true,
    slPrefix: '',
    columns: [
      { key: 'activity', label: 'Activity', placeholder: 'Review customer specification and drawings' },
      { key: 'responsibility', label: 'Responsibility', type: 'department', placeholder: 'Select department(s)' },
      { key: 'plannedDate', label: 'Planned Date', type: 'date' },
      { key: 'completionDate', label: 'Completion Date', type: 'date' },
      { key: 'status', label: 'Status', type: 'select', options: ['Pending', 'Completed'], defaultValue: 'Pending' },
      { key: 'remarks', label: 'Remarks', placeholder: 'Remarks' },
    ],
  },
  {
    key: 'review_minutes',
    title: 'Design Review Minutes',
    showSl: false,
    columns: [
      { key: 'review', label: 'Review', placeholder: 'Design development plan review' },
      { key: 'date', label: 'Date', type: 'date' },
      { key: 'attendees', label: 'Attendees', type: 'department', placeholder: 'Select department(s)' },
      { key: 'minutes', label: 'Minutes / Outcome', type: 'textarea', placeholder: 'Review minutes and outcome' },
    ],
  },
]

export type DesignPlanSectionRows = Record<DesignPlanReviewSection, DesignPlanRowData[]>

export function sectionSlNo(config: DesignPlanSectionConfig, index: number): string {
  if (!config.showSl) return ''
  return config.slPrefix ? `${config.slPrefix}-${index + 1}` : String(index + 1)
}

export function emptySectionRow(config: DesignPlanSectionConfig): DesignPlanRowData {
  const row: DesignPlanRowData = {}
  for (const column of config.columns) {
    row[column.key] = column.type === 'department' ? [] : (column.defaultValue || '')
  }
  return row
}

export function emptySectionRows(): DesignPlanSectionRows {
  return DESIGN_PLAN_SECTIONS.reduce((acc, config) => {
    acc[config.key] = [emptySectionRow(config)]
    return acc
  }, {} as DesignPlanSectionRows)
}

export function rowsToSections(rows: DesignPlanReviewRow[] | null | undefined): DesignPlanSectionRows {
  const result = emptySectionRows()
  for (const config of DESIGN_PLAN_SECTIONS) {
    const sectionRows = (rows || [])
      .filter((row) => row.section === config.key)
      .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
      .map((row) => {
        const next = emptySectionRow(config)
        for (const column of config.columns) {
          const value = row.data?.[column.key]
          if (column.type === 'department') {
            next[column.key] = Array.isArray(value) ? value.map(String) : (value ? String(value).split(',').map((item) => item.trim()).filter(Boolean) : [])
          } else {
            next[column.key] = String(value ?? '')
          }
        }
        return next
      })
    if (sectionRows.length > 0) result[config.key] = sectionRows
  }
  return result
}

function trimmedRow(row: DesignPlanRowData): DesignPlanRowData {
  return Object.fromEntries(
    Object.entries(row).map(([key, value]) => [
      key,
      Array.isArray(value)
        ? value.map((item) => String(item).trim()).filter(Boolean)
        : String(value ?? '').trim(),
    ]),
  )
}

function hasValue(value: string | string[]): boolean {
  return Array.isArray(value) ? value.length > 0 : Boolean(value)
}

export function sectionsToRows(sections: DesignPlanSectionRows): DesignPlanReviewRow[] {
  const rows: DesignPlanReviewRow[] = []
  for (const config of DESIGN_PLAN_SECTIONS) {
    let order = 0
    for (const rawRow of sections[config.key] || []) {
      const data = trimmedRow(rawRow)
      if (!Object.values(data).some(hasValue)) continue
      rows.push({
        section: config.key,
        slNo: sectionSlNo(config, order) || null,
        sortOrder: order,
        data,
      })
      order += 1
    }
  }
  return rows
}
