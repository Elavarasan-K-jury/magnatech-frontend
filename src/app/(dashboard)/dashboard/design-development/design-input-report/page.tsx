'use client'

import { DesignModulePage, DesignStatusBadge, type DesignField } from '@/components/design/DesignModulePage'
import {
  getDesignInputReports, createDesignInputReport, updateDesignInputReport, deleteDesignInputReport,
} from '@/lib/api'
import type { DesignInputReport } from '@/types'

const fields: DesignField[] = [
  { key: 'reportNo', label: 'Report No', required: true, placeholder: 'DIR-2026-001' },
  { key: 'reportDate', label: 'Report Date', type: 'date' },
  { key: 'projectName', label: 'Project' },
  { key: 'productNo', label: 'Product No' },
  { key: 'productName', label: 'Product Name' },
  { key: 'customerName', label: 'Customer' },
  { key: 'designStage', label: 'Design Stage' },
  { key: 'inputSource', label: 'Input Source' },
  { key: 'requirementTitle', label: 'Requirement Title' },
  { key: 'status', label: 'Status', type: 'select', options: [
    { value: 'Draft', label: 'Draft' },
    { value: 'Under Review', label: 'Under Review' },
    { value: 'Approved', label: 'Approved' },
    { value: 'Rejected', label: 'Rejected' },
  ] },
  { key: 'requirementDetails', label: 'Requirement Details', type: 'textarea', span: 2 },
  { key: 'acceptanceCriteria', label: 'Acceptance Criteria', type: 'textarea', span: 2 },
  { key: 'preparedBy', label: 'Prepared By' },
  { key: 'reviewedBy', label: 'Reviewed By' },
  { key: 'approvedBy', label: 'Approved By' },
  { key: 'reviewDate', label: 'Review Date', type: 'date' },
  { key: 'remarks', label: 'Remarks', type: 'textarea', span: 2 },
]

const columns = [
  { key: 'reportNo', header: 'Report No' },
  { key: 'reportDate', header: 'Date', render: (item: DesignInputReport) => item.reportDate || '—' },
  { key: 'projectName', header: 'Project', render: (item: DesignInputReport) => item.projectName || '—' },
  { key: 'productNo', header: 'Product No', render: (item: DesignInputReport) => item.productNo || '—' },
  { key: 'requirementTitle', header: 'Requirement', render: (item: DesignInputReport) => item.requirementTitle || '—' },
  { key: 'designStage', header: 'Design Stage', render: (item: DesignInputReport) => item.designStage || '—' },
  { key: 'status', header: 'Status', render: (item: DesignInputReport) => <DesignStatusBadge status={item.status} /> },
]

export default function DesignInputReportPage() {
  return (
    <DesignModulePage<DesignInputReport>
      title="Design Input Report"
      featureKey="design_input_report"
      breadcrumb={['Dashboard', 'Design & Development', 'Design Input Report']}
      fields={fields}
      columns={columns}
      searchPlaceholder="Search design input reports..."
      permissionPrefix="DESIGN_INPUT_REPORT"
      deleteRecordType="Design Input Report"
      nameKey={(item) => item.reportNo}
      defaults={{ status: 'Draft' }}
      load={() => getDesignInputReports({ limit: '500' })}
      create={(payload) => createDesignInputReport(payload as never)}
      update={(id, payload) => updateDesignInputReport(id, payload as never)}
      remove={deleteDesignInputReport}
    />
  )
}
