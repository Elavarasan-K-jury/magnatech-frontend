import type { DesignInputReportRow, DesignInputReportSection } from '@/types'

export interface DesignInputSectionColumn {
  key: string
  label: string
  options?: string[]
  defaultValue?: string
  placeholder?: string
  width?: string
}

export interface DesignInputSectionConfig {
  key: DesignInputReportSection
  title: string
  slPrefix: string
  columns: DesignInputSectionColumn[]
}

export const DESIGN_INPUT_SECTIONS: DesignInputSectionConfig[] = [
  {
    key: 'raw_material',
    title: '1. Raw Material Specifications',
    slPrefix: 'RM',
    columns: [
      { key: 'item', label: 'Raw Material / Item', placeholder: 'Bobbin' },
      { key: 'specification', label: 'Specification / Detail', placeholder: 'ETD29H' },
      { key: 'reference', label: 'Reference', placeholder: 'Bobbin drawing' },
      { key: 'adequacy', label: 'Adequacy', options: ['Adequate', 'Pending'], defaultValue: 'Adequate' },
    ],
  },
  {
    key: 'construction',
    title: '2. Construction Details',
    slPrefix: 'W',
    columns: [
      { key: 'parameter', label: 'Construction Parameter', placeholder: 'Primary' },
      { key: 'specification', label: 'Specification / Detail', placeholder: 'Pin 6 - 4, 32T, (30SWG x 2)' },
      { key: 'reference', label: 'Reference', placeholder: 'PL9302007' },
      { key: 'adequacy', label: 'Adequacy', options: ['Adequate', 'Pending'], defaultValue: 'Adequate' },
    ],
  },
  {
    key: 'mechanical',
    title: '3. Mechanical Dimensions (IS:2102 tolerances)',
    slPrefix: 'D',
    columns: [
      { key: 'dimension', label: 'Dimension', placeholder: 'ETD29H core length (L)' },
      { key: 'specification', label: 'Specification', placeholder: '35.0' },
      { key: 'tolerance', label: 'Tolerance (IS:2102)', placeholder: '+-0.5' },
      { key: 'unit', label: 'Unit', placeholder: 'mm' },
      { key: 'remarks', label: 'Remarks', placeholder: 'Per customer drawing PL9302007' },
    ],
  },
  {
    key: 'electrical',
    title: '4. Electrical Parameters - Full Test Matrix',
    slPrefix: '',
    columns: [
      { key: 'parameter', label: 'Parameter', placeholder: 'Primary Inductance (L)' },
      { key: 'pins', label: 'Pins', placeholder: '6-4' },
      { key: 'spec', label: 'Spec', placeholder: '660.54' },
      { key: 'tol', label: 'Tol.', placeholder: '±2%' },
      { key: 'freq', label: 'Freq', placeholder: '10 kHz' },
      { key: 'unit', label: 'Unit', placeholder: 'µH' },
      { key: 'testCondition', label: 'Test Condition', placeholder: 'All others open' },
      { key: 'resultStatus', label: 'Result / Status', placeholder: '660.54 µH PASS' },
    ],
  },
  {
    key: 'adequacy',
    title: '5. Design Input Adequacy Summary (AS9100 Cl.8.3.3)',
    slPrefix: 'A',
    columns: [
      { key: 'item', label: 'Adequacy Item (AS9100 Cl.8.3.3)', placeholder: 'Functional & performance requirements complete' },
      { key: 'finding', label: 'Finding', placeholder: 'All inductances, DCR, turns ratio, efficiency' },
      { key: 'action', label: 'Action', placeholder: 'None' },
      { key: 'status', label: 'Status', options: ['Pending', 'Completed'], defaultValue: 'Pending' },
    ],
  },
]

export type DesignInputRowData = Record<string, string>

export type DesignInputSectionRows = Record<DesignInputReportSection, DesignInputRowData[]>

export function sectionSlNo(config: DesignInputSectionConfig, index: number): string {
  return config.slPrefix ? `${config.slPrefix}-${index + 1}` : String(index + 1)
}

export function emptySectionRow(config: DesignInputSectionConfig): DesignInputRowData {
  const row: DesignInputRowData = {}
  for (const column of config.columns) {
    row[column.key] = column.defaultValue || ''
  }
  return row
}

export function emptySectionRows(): DesignInputSectionRows {
  return DESIGN_INPUT_SECTIONS.reduce((acc, config) => {
    acc[config.key] = [emptySectionRow(config)]
    return acc
  }, {} as DesignInputSectionRows)
}

export function rowsToSections(rows: DesignInputReportRow[] | null | undefined): DesignInputSectionRows {
  const result = emptySectionRows()
  for (const config of DESIGN_INPUT_SECTIONS) {
    const sectionRows = (rows || [])
      .filter((row) => row.section === config.key)
      .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
      .map((row) => {
        const next = emptySectionRow(config)
        for (const column of config.columns) {
          next[column.key] = String(row.data?.[column.key] ?? '')
        }
        return next
      })
    if (sectionRows.length > 0) result[config.key] = sectionRows
  }
  return result
}

function trimmedRow(row: DesignInputRowData): DesignInputRowData {
  return Object.fromEntries(
    Object.entries(row).map(([key, value]) => [key, String(value ?? '').trim()]),
  )
}

export function sectionsToRows(sections: DesignInputSectionRows): DesignInputReportRow[] {
  const rows: DesignInputReportRow[] = []
  for (const config of DESIGN_INPUT_SECTIONS) {
    let order = 0
    for (const rawRow of sections[config.key] || []) {
      const data = trimmedRow(rawRow)
      if (!Object.values(data).some(Boolean)) continue
      rows.push({
        section: config.key,
        slNo: sectionSlNo(config, order),
        sortOrder: order,
        data,
      })
      order += 1
    }
  }
  return rows
}
