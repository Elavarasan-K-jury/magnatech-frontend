'use client'

import { DesignModulePage, DesignStatusBadge, type DesignField } from '@/components/design/DesignModulePage'
import {
  getDesignPlanReviews, createDesignPlanReview, updateDesignPlanReview, deleteDesignPlanReview,
} from '@/lib/api'
import type { DesignPlanReview } from '@/types'

const fields: DesignField[] = [
  { key: 'reviewNo', label: 'Review No', required: true, placeholder: 'DPR-2026-001' },
  { key: 'reviewDate', label: 'Review Date', type: 'date' },
  { key: 'planReference', label: 'Plan Reference' },
  { key: 'projectName', label: 'Project' },
  { key: 'productNo', label: 'Product No' },
  { key: 'productName', label: 'Product Name' },
  { key: 'designStage', label: 'Design Stage' },
  { key: 'status', label: 'Status', type: 'select', options: [
    { value: 'Planned', label: 'Planned' },
    { value: 'In Review', label: 'In Review' },
    { value: 'Approved', label: 'Approved' },
    { value: 'Rejected', label: 'Rejected' },
    { value: 'Closed', label: 'Closed' },
  ] },
  { key: 'plannedActivities', label: 'Planned Activities', type: 'textarea', span: 2 },
  { key: 'reviewAgenda', label: 'Review Agenda', type: 'textarea', span: 2 },
  { key: 'participants', label: 'Participants', type: 'textarea', span: 2 },
  { key: 'reviewFindings', label: 'Review Findings', type: 'textarea', span: 2 },
  { key: 'decisions', label: 'Decisions', type: 'textarea', span: 2 },
  { key: 'actionItems', label: 'Action Items', type: 'textarea', span: 2 },
  { key: 'nextReviewDate', label: 'Next Review Date', type: 'date' },
  { key: 'preparedBy', label: 'Prepared By' },
  { key: 'reviewedBy', label: 'Reviewed By' },
  { key: 'approvedBy', label: 'Approved By' },
  { key: 'remarks', label: 'Remarks', type: 'textarea', span: 2 },
]

const columns = [
  { key: 'reviewNo', header: 'Review No' },
  { key: 'reviewDate', header: 'Date', render: (item: DesignPlanReview) => item.reviewDate || '—' },
  { key: 'planReference', header: 'Plan Ref', render: (item: DesignPlanReview) => item.planReference || '—' },
  { key: 'projectName', header: 'Project', render: (item: DesignPlanReview) => item.projectName || '—' },
  { key: 'productNo', header: 'Product No', render: (item: DesignPlanReview) => item.productNo || '—' },
  { key: 'designStage', header: 'Design Stage', render: (item: DesignPlanReview) => item.designStage || '—' },
  { key: 'status', header: 'Status', render: (item: DesignPlanReview) => <DesignStatusBadge status={item.status} /> },
]

export default function DesignPlanReviewPage() {
  return (
    <DesignModulePage<DesignPlanReview>
      title="Design Development Plan Review"
      featureKey="design_plan_review"
      breadcrumb={['Dashboard', 'Design & Development', 'Design Development Plan Review']}
      fields={fields}
      columns={columns}
      searchPlaceholder="Search plan reviews..."
      permissionPrefix="DESIGN_PLAN_REVIEW"
      deleteRecordType="Design Plan Review"
      nameKey={(item) => item.reviewNo}
      defaults={{ status: 'Planned' }}
      load={() => getDesignPlanReviews({ limit: '500' })}
      create={(payload) => createDesignPlanReview(payload as never)}
      update={(id, payload) => updateDesignPlanReview(id, payload as never)}
      remove={deleteDesignPlanReview}
    />
  )
}
