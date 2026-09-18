'use client'

import { X } from 'lucide-react'
import type { QualityPlanLine } from '@/types'

export interface MatrixReading {
  serialNumber: string
  qualityPlanLineId: string
  actualValue: string
  remarks: string
}

export function isOutOfTolerance(line: Pick<QualityPlanLine, 'basicDimn' | 'tolLower' | 'tolUpper'>, actual: string): boolean {
  const basic = parseFloat(line.basicDimn ?? '')
  const lo = Math.abs(parseFloat(line.tolLower ?? ''))
  const up = Math.abs(parseFloat(line.tolUpper ?? ''))
  const v = parseFloat(actual)
  if ([basic, lo, up, v].some((n) => Number.isNaN(n))) return false
  return v < basic - lo || v > basic + up
}

interface InspectionMatrixProps {
  lines: QualityPlanLine[]
  serials: string[]
  readings: MatrixReading[]
  editable: boolean
  lockOthers?: boolean
  serialWarnings?: Record<string, string>
  onReadingChange?: (r: MatrixReading) => void
  onRemoveSerial?: (serial: string) => void
}

export default function InspectionMatrix({ lines, serials, readings, editable, lockOthers = false, serialWarnings = {}, onReadingChange, onRemoveSerial }: InspectionMatrixProps) {
  const getReading = (serial: string, lineId: string) => readings.find((r) => r.serialNumber === serial && r.qualityPlanLineId === lineId)
  const pending = readings.some((r) => {
    const line = lines.find((l) => l.id === r.qualityPlanLineId)
    return !!line && isOutOfTolerance(line, r.actualValue) && !r.remarks.trim()
  })

  if (!lines.length) return <p className="text-xs text-text-muted py-6 text-center">Selected quality plan has no inspection lines.</p>

  return (
    <div className="overflow-x-auto border border-border rounded-lg">
      <table className="w-full text-xs">
        <thead>
          <tr className="bg-surface-muted border-b border-border">
            <th className="px-2 py-2 text-left font-medium text-text-muted">#</th>
            <th className="px-2 py-2 text-left font-medium text-text-muted">Balloon No</th>
            <th className="px-2 py-2 text-left font-medium text-text-muted">Zone</th>
            <th className="px-2 py-2 text-left font-medium text-text-muted">Dimn Desc</th>
            <th className="px-2 py-2 text-left font-medium text-text-muted">Characteristic</th>
            <th className="px-2 py-2 text-left font-medium text-text-muted">Basic Dimn</th>
            <th className="px-2 py-2 text-left font-medium text-text-muted">Unit</th>
            <th className="px-2 py-2 text-left font-medium text-text-muted">Tol Lower</th>
            <th className="px-2 py-2 text-left font-medium text-text-muted">Tol Upper</th>
            <th className="px-2 py-2 text-left font-medium text-text-muted">Instrument</th>
            {serials.map((s) => (
              <th key={s} className="px-2 py-2 text-left font-medium text-text-muted w-[170px] align-top">
                <div className="flex flex-col gap-1">
                  <div className="flex items-center gap-1">
                    <span className="font-semibold text-text-primary whitespace-nowrap">{s}</span>
                    {editable && onRemoveSerial && (
                      <button type="button" disabled={lockOthers && pending} onClick={() => onRemoveSerial(s)} className={`p-0.5 rounded ${lockOthers && pending ? 'text-text-muted/40 cursor-not-allowed' : 'text-text-muted hover:text-error'}`} title={lockOthers && pending ? 'Enter remarks for out-of-tolerance readings first' : 'Remove serial'}><X className="w-3 h-3" /></button>
                    )}
                  </div>
                  {serialWarnings[s] && <span className="text-error text-[10px] font-normal">{serialWarnings[s]}</span>}
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {lines.map((line, idx) => (
            <tr key={line.id} className="hover:bg-sidebar-hover transition-colors">
              <td className="px-2 py-2 text-text-muted">{idx + 1}</td>
              <td className="px-2 py-2 text-text-primary">{line.balloonNo || '-'}</td>
              <td className="px-2 py-2 text-text-primary">{line.zone || '-'}</td>
              <td className="px-2 py-2 text-text-primary max-w-[160px] truncate" title={line.dimnDesc || ''}>{line.dimnDesc || '-'}</td>
              <td className="px-2 py-2 text-text-primary font-medium">{line.characteristic}</td>
              <td className="px-2 py-2 text-text-primary">{line.basicDimn || '-'}</td>
              <td className="px-2 py-2 text-text-muted">{line.unit || '-'}</td>
              <td className="px-2 py-2 text-text-muted whitespace-nowrap">{line.tolLower ?? '-'}</td>
              <td className="px-2 py-2 text-text-muted whitespace-nowrap">{line.tolUpper ?? '-'}</td>
              <td className="px-2 py-2 text-text-muted">{line.instrumentRequired || '-'}</td>
              {serials.map((s) => {
                const r = getReading(s, line.id)
                const oot = r ? isOutOfTolerance(line, r.actualValue) : false
                const locked = lockOthers && pending && !(oot && r && !r.remarks.trim())
                if (!editable) {
                  return (
                    <td key={s} className="px-2 py-2">
                      {r ? (
                        <div className="flex flex-col gap-0.5 w-[146px]">
                          <span className={oot ? 'text-error font-semibold' : 'text-text-primary'}>
                            {r.actualValue}
                            {r.actualValue && <span className={`ml-1.5 inline-flex items-center px-1.5 py-px rounded text-[10px] font-medium ${oot ? 'bg-error/10 text-error' : 'bg-success/10 text-success'}`}>{oot ? 'FAIL' : 'PASS'}</span>}
                          </span>
                          {r.remarks ? <span className="text-text-muted text-[10px] block w-full break-words leading-snug">{r.remarks}</span> : null}
                        </div>
                      ) : <span className="text-text-muted">-</span>}
                    </td>
                  )
                }
                return (
                  <td key={s} className="px-2 py-2">
                    <div className="flex flex-col gap-1 w-[150px]">
                      <input
                        disabled={locked}
                        autoComplete="off"
                        className={`h-8 w-full rounded-md border px-2 text-xs outline-none ${locked ? 'bg-surface-muted/50 text-text-muted cursor-not-allowed border-border' : 'text-text-primary'} ${oot && !locked ? 'border-error/60 bg-error/5 text-error placeholder:text-error/50 focus:border-error focus:ring-1 focus:ring-error/30' : !locked ? 'border-border bg-background focus:border-primary focus:ring-1 focus:ring-primary/40' : ''}`}
                        value={r?.actualValue || ''}
                        placeholder={oot ? 'OOT value' : 'Actual'}
                        onChange={(e) => onReadingChange?.({ serialNumber: s, qualityPlanLineId: line.id, actualValue: e.target.value, remarks: r?.remarks || '' })}
                      />
                      {(oot || r?.remarks) && (
                        <input
                          disabled={locked}
                          autoComplete="off"
                          className={`h-8 w-full rounded-md border px-2 text-xs ${locked ? 'bg-surface-muted/50 text-text-muted cursor-not-allowed border-border' : 'border-warning/50 bg-warning/5 text-text-primary outline-none focus:border-warning focus:ring-1 focus:ring-warning/30'}`}
                          value={r?.remarks || ''}
                          placeholder={oot ? 'Remarks required (out of tolerance)' : 'Remarks'}
                          onChange={(e) => onReadingChange?.({ serialNumber: s, qualityPlanLineId: line.id, actualValue: r?.actualValue || '', remarks: e.target.value })}
                        />
                      )}
                    </div>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
