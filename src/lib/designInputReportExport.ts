import type { DesignInputReport } from '@/types'
import { resolveFileUrl } from '@/lib/utils'
import { DESIGN_INPUT_SECTIONS, sectionSlNo } from '@/lib/designInputReportSections'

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
  @page { size: A4 portrait; margin: 10mm 10mm 12mm; }
  .no-print { text-align: right; margin-bottom: 14px; }
  .no-print button { background: #1B2A4A; color: #fff; border: none; padding: 8px 18px; border-radius: 6px; cursor: pointer; font-size: 12px; font-weight: 700; margin-left: 8px; }
  .no-print button.gold { background: #D4AF37; color: #1B2A4A; }
  .report { max-width: 1080px; margin: 0 auto; }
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
  .section { margin-top: 13px; break-inside: auto; }
  .section h2 { margin: 0; background: #1B2A4A; color: #fff; padding: 5px 8px; font-size: 11px; font-weight: 700; }
  table.grid { width: 100%; border-collapse: collapse; }
  table.grid th, table.grid td { border: 1px solid #9ca3af; padding: 4px 6px; font-size: 8.7px; text-align: left; vertical-align: top; word-break: break-word; }
  table.grid th { background: #e5e7eb; color: #111827; font-size: 8.2px; text-transform: uppercase; letter-spacing: .2px; font-weight: 700; }
  table.grid td { color: #111827; }
  table.grid tr { break-inside: avoid; page-break-inside: avoid; }
  .summary { border: 1px solid #9ca3af; border-top: 0; padding: 8px; font-size: 9.3px; line-height: 1.45; color: #111827; min-height: 72px; }
  .sign { display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; margin-top: 18px; break-inside: avoid; }
  .sign .box { border: 1px solid #9ca3af; min-height: 86px; padding: 6px; display: flex; flex-direction: column; }
  .sign .heading { font-size: 8.5px; font-weight: 700; color: #1B2A4A; border-bottom: 1px solid #d1d5db; padding-bottom: 3px; margin-bottom: 5px; }
  .sign .name { font-size: 10px; font-weight: 700; color: #111827; min-height: 25px; }
  .sign .role { font-size: 8.7px; color: #4b5563; margin-top: 2px; }
  .sign .date { font-size: 8.7px; color: #374151; margin-top: auto; }
  .footer { margin-top: 12px; padding-top: 5px; border-top: 1px solid #9ca3af; display: flex; justify-content: space-between; font-size: 8.5px; color: #4b5563; }
  @media print { body { padding: 0; } .no-print { display: none !important; } }
`

function sectionTable(report: DesignInputReport, sectionKey: string): string {
  const config = DESIGN_INPUT_SECTIONS.find((item) => item.key === sectionKey)
  if (!config) return ''
  const rows = (report.rows || [])
    .filter((row) => row.section === config.key)
    .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
  const body = rows.length
    ? rows.map((row, index) => `
        <tr>
          <td>${esc(sectionSlNo(config, index))}</td>
          ${config.columns.map((column) => `<td>${multiline(row.data?.[column.key])}</td>`).join('')}
        </tr>`).join('')
    : `<tr><td colspan="${config.columns.length + 1}" style="text-align:center;color:#6b7280">No entries</td></tr>`

  return `
    <div class="section">
      <h2>${esc(config.title)}</h2>
      <table class="grid">
        <thead>
          <tr>
            <th style="width:7%">Sl.</th>
            ${config.columns.map((column) => `<th>${esc(column.label)}</th>`).join('')}
          </tr>
        </thead>
        <tbody>${body}</tbody>
      </table>
    </div>`
}

export function buildDesignInputReportHtml(report: DesignInputReport): string {
  const logo = report.logoUrl
    ? `<img src="${esc(resolveFileUrl(report.logoUrl))}" alt="Logo" />`
    : '<div class="brand-text">MAGNATECH</div>'
  const revision = report.revision || 'Rev 00'
  const revisionNote = revision === 'Rev 00' ? 'Initial Issue' : 'Revision Update'
  const reportBody = `
    <div id="report" class="report">
      <div class="top">
        <div class="brand">${logo}</div>
        <div class="title">
          <h1>DESIGN INPUT REPORT</h1>
          <div class="clause">AS9100 Rev D - Clause 8.3.3</div>
        </div>
      </div>
      <div class="meta">
        <div>Doc No: <b>${esc(report.reportNo)}</b></div>
        <div>Revision: <b>${esc(revision)}</b></div>
        <div>Standard: <b>${esc(report.standard || 'AS9100 Rev D')}</b></div>
      </div>
      <table class="info">
        <tr>
          <td class="label">Project:</td><td class="value">${esc(report.projectName)}</td>
          <td class="label">Customer P/N:</td><td class="value">${esc(report.customerPn || report.productNo)}</td>
        </tr>
        <tr>
          <td class="label">MT P/N:</td><td class="value">${esc(report.mtPn) || '-'}</td>
          <td class="label">Customer:</td><td class="value">${esc(report.customerName)}</td>
        </tr>
        <tr>
          <td class="label">Customer ID:</td><td class="value">${esc(report.customerId) || '-'}</td>
          <td class="label">Drawn by:</td><td class="value">${esc(report.preparedBy)}</td>
        </tr>
        <tr>
          <td class="label">Report Date:</td><td class="value">${fmtDate(report.reportDate)}</td>
          <td class="label">Product:</td><td class="value">${esc(report.productName || report.productNo) || '-'}</td>
        </tr>
      </table>
      ${DESIGN_INPUT_SECTIONS.map((config) => sectionTable(report, config.key)).join('')}
      <div class="section">
        <h2>6. Summary of Clarifications &amp; Design Input Adequacy Comments</h2>
        <div class="summary">${multiline(report.summary || report.remarks) || '&nbsp;'}</div>
      </div>
      <div class="sign">
        <div class="box">
          <div class="heading">PREPARED BY</div>
          <div class="name">${esc(report.preparedBy) || '-'}</div>
          <div class="role">${esc(report.preparedByDesignation) || '-'}</div>
          <div class="date">Date: ${fmtDate(report.reportDate)}</div>
        </div>
        <div class="box">
          <div class="heading">REVIEWED BY</div>
          <div class="name">${esc(report.reviewedBy) || 'Pending'}</div>
          <div class="role">${esc(report.reviewedByDesignation || report.reviewedByRole) || '-'}</div>
          <div class="date">Date: ${fmtDate(report.reviewDate)}</div>
        </div>
        <div class="box">
          <div class="heading">APPROVED BY</div>
          <div class="name">${esc(report.approvedBy) || 'Pending'}</div>
          <div class="role">${esc(report.approvedByDesignation || report.approvedByRole) || '-'}</div>
          <div class="date">Date: ${fmtDate(report.approvedDate)}</div>
        </div>
        <div class="box">
          <div class="heading">REVISION</div>
          <div class="name">${esc(revision)} - ${esc(revisionNote)}</div>
          <div class="role">Standard: ${esc(report.standard || 'AS9100 Rev D')}</div>
          <div class="date">Date: ${fmtDate(report.revisionDate)}</div>
        </div>
      </div>
      <div class="footer">
        <span>Design Input Report - ${esc(report.projectName) || 'Project'}</span>
        <span>${esc(report.reportNo)}</span>
      </div>
    </div>`
  const wordDocument = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(report.reportNo)}</title><style>${STYLES}</style></head><body>${reportBody}</body></html>`
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(report.reportNo)}</title><style>${STYLES}</style></head><body>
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
        a.download = ${JSON.stringify(`Design-Input-Report-${report.reportNo || 'export'}.doc`)};
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
      }
    </script>
  </body></html>`
}
