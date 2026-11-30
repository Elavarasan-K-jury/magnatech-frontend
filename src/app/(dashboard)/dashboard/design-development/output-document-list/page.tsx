'use client'

import { DesignModulePage, DesignStatusBadge, type DesignField } from '@/components/design/DesignModulePage'
import {
  getDesignOutputDocuments, createDesignOutputDocument, updateDesignOutputDocument, deleteDesignOutputDocument,
} from '@/lib/api'
import type { DesignOutputDocument } from '@/types'

const fields: DesignField[] = [
  { key: 'documentNo', label: 'Document No', required: true, placeholder: 'DOD-2026-001' },
  { key: 'documentTitle', label: 'Document Title', required: true },
  { key: 'documentType', label: 'Document Type' },
  { key: 'projectName', label: 'Project' },
  { key: 'productNo', label: 'Product No' },
  { key: 'productName', label: 'Product Name' },
  { key: 'revision', label: 'Revision' },
  { key: 'issueDate', label: 'Issue Date', type: 'date' },
  { key: 'status', label: 'Status', type: 'select', options: [
    { value: 'Draft', label: 'Draft' },
    { value: 'Released', label: 'Released' },
    { value: 'Obsolete', label: 'Obsolete' },
  ] },
  { key: 'preparedBy', label: 'Prepared By' },
  { key: 'checkedBy', label: 'Checked By' },
  { key: 'approvedBy', label: 'Approved By' },
  { key: 'fileName', label: 'File Name' },
  { key: 'fileUrl', label: 'File URL' },
  { key: 'description', label: 'Description', type: 'textarea', span: 2 },
  { key: 'remarks', label: 'Remarks', type: 'textarea', span: 2 },
]

const columns = [
  { key: 'documentNo', header: 'Document No' },
  { key: 'documentTitle', header: 'Title' },
  { key: 'documentType', header: 'Type', render: (item: DesignOutputDocument) => item.documentType || '—' },
  { key: 'projectName', header: 'Project', render: (item: DesignOutputDocument) => item.projectName || '—' },
  { key: 'productNo', header: 'Product No', render: (item: DesignOutputDocument) => item.productNo || '—' },
  { key: 'revision', header: 'Rev', render: (item: DesignOutputDocument) => item.revision || '—' },
  { key: 'issueDate', header: 'Issue Date', render: (item: DesignOutputDocument) => item.issueDate || '—' },
  { key: 'status', header: 'Status', render: (item: DesignOutputDocument) => <DesignStatusBadge status={item.status} /> },
]

export default function DesignOutputDocumentListPage() {
  return (
    <DesignModulePage<DesignOutputDocument>
      title="Design Development Output Document List"
      featureKey="design_output_document"
      breadcrumb={['Dashboard', 'Design & Development', 'Design Development Output Document List']}
      fields={fields}
      columns={columns}
      searchPlaceholder="Search output documents..."
      permissionPrefix="DESIGN_OUTPUT_DOCUMENT"
      deleteRecordType="Design Output Document"
      nameKey={(item) => item.documentNo}
      defaults={{ status: 'Draft' }}
      load={() => getDesignOutputDocuments({ limit: '500' })}
      create={(payload) => createDesignOutputDocument(payload as never)}
      update={(id, payload) => updateDesignOutputDocument(id, payload as never)}
      remove={deleteDesignOutputDocument}
    />
  )
}
