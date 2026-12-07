import type { DesignOutputDocument } from '@/types'
import { resolveFileUrl } from '@/lib/utils'
import { docNoFooterHtml } from '@/lib/documentSeries'

function esc(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[char] as string))
}

function fmtDate(value: string | null | undefined): string {
  if (!value) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return esc(value)
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

function multiline(value: string | null | undefined): string {
  return esc(value || '').replace(/\r?\n/g, '<br/>')
}

const STYLES = `
  * { box-sizing: border-box; }
  body { margin: 0; padding: 18px 22px; background: #fff; color: #1f2937; font-family: Arial, Helvetica, sans-serif; font-size: 10px; }
  @page { size: A4 landscape; margin: 10mm; }
  .no-print { text-align: right; margin-bottom: 14px; }
  .no-print button { background: #1B2A4A; color: #fff; border: none; padding: 8px 18px; border-radius: 6px; cursor: pointer; font-size: 12px; font-weight: 700; margin-left: 8px; }
  .no-print button.gold { background: #D4AF37; color: #1B2A4A; }
  .report { max-width: 1180px; margin: 0 auto; }
  .top { display: flex; align-items: flex-start; justify-content: space-between; gap: 24px; border-bottom: 2px solid #1B2A4A; padding-bottom: 8px; }
  .brand { min-width: 190px; }
  .brand img { max-height: 58px; max-width: 210px; object-fit: contain; }
  .brand-text { font-size: 22px; font-weight: 900; letter-spacing: 1.5px; color: #1B2A4A; }
  .title { text-align: right; }
  .title h1 { margin: 0; font-size: 19px; letter-spacing: .7px; color: #1B2A4A; }
  .title .clause { margin-top: 3px; font-size: 10px; color: #4b5563; }
  .meta { display: flex; justify-content: flex-end; gap: 18px; margin: 7px 0 11px; font-size: 9.5px; color: #111827; }
  .meta b { color: #1B2A4A; }
  .info { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
  .info td { border: 1px solid #9ca3af; padding: 4px 7px; vertical-align: top; }
  .info .label { width: 13%; background: #f3f4f6; font-weight: 700; color: #374151; white-space: nowrap; }
  .info .value { width: 37%; }
  table.grid { width: 100%; border-collapse: collapse; }
  table.grid th, table.grid td { border: 1px solid #9ca3af; padding: 5px 7px; font-size: 9.5px; text-align: left; vertical-align: top; word-break: break-word; }
  table.grid th { background: #e5e7eb; color: #111827; font-size: 8.7px; text-transform: uppercase; letter-spacing: .2px; font-weight: 700; }
  table.grid td { color: #111827; }
  table.grid tr { break-inside: avoid; page-break-inside: avoid; }
  .sign { display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; margin-top: 18px; break-inside: avoid; }
  .sign .box { border: 1px solid #9ca3af; min-height: 86px; padding: 6px; display: flex; flex-direction: column; }
  .sign .heading { font-size: 8.5px; font-weight: 700; color: #1B2A4A; border-bottom: 1px solid #d1d5db; padding-bottom: 3px; margin-bottom: 5px; }
  .sign .name { font-size: 10px; font-weight: 700; color: #111827; min-height: 25px; }
  .sign .role { font-size: 8.7px; color: #4b5563; margin-top: 2px; }
  .sign .date { font-size: 8.7px; color: #374151; margin-top: auto; }
  .footer { margin-top: 12px; padding-top: 5px; border-top: 1px solid #9ca3af; display: flex; justify-content: space-between; font-size: 8.5px; color: #4b5563; }
  @media print { body { padding: 0; } .no-print { display: none !important; } }
`

export function buildDesignOutputDocumentHtml(documentRecord: DesignOutputDocument): string {
  const logo = documentRecord.logoUrl
    ? `<img src="${esc(resolveFileUrl(documentRecord.logoUrl))}" alt="Logo" />`
    : '<div class="brand-text">MAGNATECH</div>'
  const revision = documentRecord.revision || 'Rev 00'
  const revisionNote = revision === 'Rev 00' ? 'Initial Issue' : 'Revision Update'
  const rows = [...(documentRecord.rows || [])].sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
  const rowHtml = rows.length
    ? rows.map((row, index) => `
        <tr>
          <td>${esc(row.slNo || index + 1)}</td>
          <td>${esc(row.documentTitle)}</td>
          <td>${esc(row.documentNo || '-')}</td>
          <td>${esc(row.revision || '-')}</td>
          <td>${fmtDate(row.documentDate)}</td>
          <td>${multiline(row.remarks) || '-'}</td>
        </tr>`).join('')
    : '<tr><td colspan="6" style="text-align:center;color:#6b7280">No output documents listed</td></tr>'

  const reportBody = `
    <div id="report" class="report">
      <div class="top">
        <div class="brand">${logo}</div>
        <div class="title">
          <h1>DESIGN &amp; DEVELOPMENT OUTPUT DOCUMENT LIST</h1>
          <div class="clause">AS9100 Rev D - Clause 8.3.5</div>
        </div>
      </div>
      <div class="meta">
        <div>Doc No: <b>${esc(documentRecord.documentNo)}</b></div>
        <div>Revision: <b>${esc(revision)}</b></div>
        <div>Standard: <b>${esc(documentRecord.standard || 'AS9100 Rev D')}</b></div>
      </div>
      <table class="info">
        <tr>
          <td class="label">Project:</td><td class="value">${esc(documentRecord.projectName) || '-'}</td>
          <td class="label">Customer P/N:</td><td class="value">${esc(documentRecord.customerPn || documentRecord.productNo) || '-'}</td>
        </tr>
        <tr>
          <td class="label">MT P/N:</td><td class="value">${esc(documentRecord.mtPn) || '-'}</td>
          <td class="label">Customer:</td><td class="value">${esc(documentRecord.customerName) || '-'}</td>
        </tr>
        <tr>
          <td class="label">Drawn by:</td><td class="value">${esc(documentRecord.preparedBy) || '-'}</td>
          <td class="label">Page:</td><td class="value">1 of 1</td>
        </tr>
      </table>
      <table class="grid">
        <thead>
          <tr>
            <th style="width:5%">Sl.</th>
            <th style="width:26%">Document Title</th>
            <th style="width:16%">Document No.</th>
            <th style="width:8%">Rev</th>
            <th style="width:12%">Date</th>
            <th>AS9100 Clause / Remarks</th>
          </tr>
        </thead>
        <tbody>${rowHtml}</tbody>
      </table>
      <div class="sign">
        <div class="box">
          <div class="heading">PREPARED BY</div>
          <div class="name">${esc(documentRecord.preparedBy) || '-'}</div>
          <div class="role">${esc(documentRecord.preparedByDesignation) || '-'}</div>
          <div class="date">Date: ${fmtDate(documentRecord.issueDate)}</div>
        </div>
        <div class="box">
          <div class="heading">REVIEWED BY</div>
          <div class="name">${esc(documentRecord.reviewedBy) || 'Pending'}</div>
          <div class="role">${esc(documentRecord.reviewedByDesignation || documentRecord.reviewedByRole) || '-'}</div>
          <div class="date">Date: ${fmtDate(documentRecord.reviewDate)}</div>
        </div>
        <div class="box">
          <div class="heading">APPROVED BY</div>
          <div class="name">${esc(documentRecord.approvedBy) || 'Pending'}</div>
          <div class="role">${esc(documentRecord.approvedByDesignation || documentRecord.approvedByRole) || '-'}</div>
          <div class="date">Date: ${fmtDate(documentRecord.approvedDate)}</div>
        </div>
        <div class="box">
          <div class="heading">REVISION</div>
          <div class="name">${esc(revision)} - ${esc(revisionNote)}</div>
          <div class="role">Standard: ${esc(documentRecord.standard || 'AS9100 Rev D')}</div>
          <div class="date">Date: ${fmtDate(documentRecord.issueDate)}</div>
        </div>
      </div>
      ${docNoFooterHtml('design.design_output_document')}
      <div class="footer">
        <span>Design &amp; Development Output Document List - ${esc(documentRecord.projectName) || 'Project'}</span>
        <span>${esc(documentRecord.documentNo)}</span>
      </div>
    </div>`

  const wordDocument = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(documentRecord.documentNo)}</title><style>${STYLES}</style></head><body>${reportBody}</body></html>`
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(documentRecord.documentNo)}</title><style>${STYLES}</style></head><body>
    <div class="no-print">
      <button class="gold" onclick="window.print()">Print / Save PDF</button>
      <button onclick="downloadWord()">Download Word (.doc)</button>
      <button onclick="window.close()">Close</button>
    </div>
    ${reportBody}
    <script>
      function downloadWord() {
        var html = ${JSON.stringify(wordDocument)};
        var blob = new Blob(['\\ufeff', html], { type: 'application/msword' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = ${JSON.stringify(`Design-Output-Document-List-${documentRecord.documentNo || 'export'}.doc`)};
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
      }
    </script>
  </body></html>`
}
