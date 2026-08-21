'use client'

import { useState, useEffect, useRef } from 'react'
import { X, CalendarCheck, ChevronDown, Pencil, Paperclip, XCircle, Eye } from 'lucide-react'
import { Input } from '@/components/ui/Input'
import { Textarea } from '@/components/ui/Textarea'
import { Button } from '@/components/ui/Button'
import { DocumentViewer } from '@/components/ui/DocumentViewer'
import { useQualityStore } from '@/store/qualityStore'
import { calibrationStatusOf, statusBadgeClass } from '@/lib/calibration'
import { uploadFile } from '@/lib/api'
import type { Instrument, CalibrationPlan } from '@/types'

interface Props {
  instrument: Instrument
  plan?: CalibrationPlan
  onClose: () => void
  onEdit?: () => void
}

export function InstrumentDetailOverlay({ instrument, plan, onClose, onEdit }: Props) {
  const { calibrationHistory, fetchCalibrationHistory, addCalibrationRecord } = useQualityStore()
  const [calDate, setCalDate] = useState('')
  const [certNo, setCertNo] = useState('')
  const [remarks, setRemarks] = useState('')
  const [certFile, setCertFile] = useState<File | null>(null)
  const [uploadingCert, setUploadingCert] = useState(false)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [showAdd, setShowAdd] = useState(false)
  const [preview, setPreview] = useState<{ url: string | null; title: string } | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    fetchCalibrationHistory(instrument.id)
  }, [instrument.id, fetchCalibrationHistory])

  const freq = plan?.frequency || instrument.calibrationFrequency || ''
  const cal = calibrationStatusOf(
    plan?.nextDueDate || '',
    plan?.lastCalibrationDate || '',
    freq,
    instrument.dateOfPurchase ? String(instrument.dateOfPurchase).slice(0, 10) : ''
  )

  async function handleAddCalibration() {
    if (!calDate) { setError('Calibration date is required'); return }
    setSaving(true)
    setError('')
    try {
      let certificateUrl: string | null = null
      let certificateFileName: string | null = null
      if (certFile) {
        setUploadingCert(true)
        const uploaded = await uploadFile(certFile)
        certificateUrl = uploaded.url
        certificateFileName = uploaded.originalName
      }
      await addCalibrationRecord(instrument.id, {
        calibrationDate: calDate,
        certNo: certNo || null,
        remarks: remarks || null,
        certificateUrl,
        certificateFileName,
      })
      await fetchCalibrationHistory(instrument.id)
      setCalDate(''); setCertNo(''); setRemarks(''); setCertFile(null); setShowAdd(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Failed to record calibration')
    } finally {
      setSaving(false)
      setUploadingCert(false)
    }
  }

  const details: [string, string][] = [
    ['Serial Number', instrument.instrumentId],
    ['Description / Name', instrument.instrumentName],
    ['Make', instrument.makeModel || '-'],
    ['Range', instrument.range || '-'],
    ['Least Count', instrument.leastCount || '-'],
    ['Calibration Frequency', freq || '-'],
    ['Acceptable Error', instrument.acceptableError || '-'],
    ['Date of Purchase', instrument.dateOfPurchase ? String(instrument.dateOfPurchase).slice(0, 10) : '-'],
    ['Location', instrument.location || '-'],
    ['Remarks', instrument.remarks || '-'],
  ]

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="flex flex-col w-full max-w-5xl h-[92vh] rounded-xl border border-border bg-surface shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3 border-b border-border bg-surface-muted">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-secondary/10 text-secondary flex items-center justify-center"><CalendarCheck className="w-4 h-4" /></div>
            <div>
              <h2 className="text-sm font-bold text-text-primary">{instrument.instrumentName}</h2>
              <p className="text-xs text-text-muted">{instrument.instrumentId} · {instrument.makeModel || 'No make'}</p>
            </div>
            <span className={`ml-2 inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${statusBadgeClass(cal.status)}`}>{cal.status}</span>
          </div>
          <div className="flex items-center gap-1">
            {onEdit && (
              <button onClick={onEdit} className="p-2 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover" title="Edit instrument"><Pencil className="w-4 h-4" /></button>
            )}
            <button onClick={onClose} className="p-2 text-text-muted hover:text-text-primary rounded-lg hover:bg-sidebar-hover"><X className="w-4 h-4" /></button>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-5">
          <div>
            <h3 className="text-xs font-semibold text-text-muted uppercase tracking-wide mb-2">Instrument Details</h3>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-x-6 gap-y-3 rounded-lg border border-border bg-surface-muted p-4">
              {details.map(([k, v]) => (
                <div key={k}>
                  <p className="text-[11px] text-text-muted">{k}</p>
                  <p className="text-xs text-text-primary font-medium mt-0.5">{v}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-4 gap-3 rounded-lg border border-border bg-surface-muted p-4">
            <div>
              <p className="text-[11px] text-text-muted">Calibration Frequency</p>
              <p className="text-xs text-text-primary font-medium mt-0.5">{freq || '-'}</p>
            </div>
            <div>
              <p className="text-[11px] text-text-muted">Last Calibration</p>
              <p className="text-xs text-text-primary font-medium mt-0.5">{plan?.lastCalibrationDate || '-'}</p>
            </div>
            <div>
              <p className="text-[11px] text-text-muted">Next Calibration Due</p>
              <p className="text-xs text-text-primary font-medium mt-0.5">
                {cal.date}{cal.auto && <span className="ml-1 text-[10px] font-normal text-text-muted">(auto)</span>}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-text-muted">Last Calibrated By</p>
              <p className="text-xs text-text-primary font-medium mt-0.5">{plan?.lastCalibratedBy || '-'}</p>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-semibold text-text-muted uppercase tracking-wide">Calibration History</h3>
              <button
                onClick={() => setShowAdd((prev) => !prev)}
                className="inline-flex items-center gap-1 text-xs font-medium text-secondary hover:bg-secondary/10 rounded-lg px-2.5 py-1.5 transition-colors"
              >
                <CalendarCheck className="w-3.5 h-3.5" />Add New Calibration
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showAdd ? 'rotate-180' : ''}`} />
              </button>
            </div>

            {showAdd && (
              <div className="rounded-lg border border-border bg-surface-muted p-4 mb-3">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-x-4 gap-y-4">
                  <Input id="calDate" label="Calibration Date *" type="date" value={calDate} onChange={(e) => setCalDate(e.target.value)} />
                  <Input id="calCert" label="Certificate Number" placeholder="e.g. CERT-101" value={certNo} onChange={(e) => setCertNo(e.target.value)} />
                  <div>
                    <label className="block text-xs font-medium text-text-primary mb-1.5">Calibration Report / Certificate File</label>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                      onChange={(e) => setCertFile(e.target.files?.[0] || null)}
                      className="block w-full text-xs text-text-muted file:mr-3 file:rounded-lg file:border-0 file:bg-secondary/10 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-secondary hover:file:bg-secondary/20 cursor-pointer"
                    />
                    {certFile && (
                      <p className="flex items-center gap-1.5 text-[11px] text-secondary mt-1.5">
                        <Paperclip className="w-3 h-3" />
                        <span className="truncate">{certFile.name}</span>
                        <button type="button" onClick={() => { setCertFile(null); if (fileInputRef.current) fileInputRef.current.value = '' }} className="text-text-muted hover:text-error">
                          <XCircle className="w-3 h-3" />
                        </button>
                      </p>
                    )}
                  </div>
                  <Textarea id="calRemarks" label="Calibration Remarks" placeholder="Calibration notes..." value={remarks} onChange={(e) => setRemarks(e.target.value)} />
                </div>
                {error && <p className="text-xs text-error mt-2">{error}</p>}
                {plan?.lastCalibratedBy && (
                  <p className="text-[11px] text-text-muted mt-2">
                    Last calibration entry: <span className="text-text-primary font-medium">{plan.lastCalibrationDate}</span> by <span className="text-text-primary font-medium">{plan.lastCalibratedBy}</span>
                  </p>
                )}
                <p className="text-[11px] text-text-muted mt-2">On save, the next calibration due will be recalculated from this date + {freq || 'frequency'}.</p>
                <div className="flex justify-end gap-3 mt-3">
                  <Button variant="secondary" size="sm" onClick={() => { setShowAdd(false); setError('') }}>Cancel</Button>
                  <Button size="sm" className="bg-secondary hover:bg-secondary/90 text-white border-secondary" onClick={handleAddCalibration} disabled={saving || uploadingCert}>{saving || uploadingCert ? 'Saving...' : 'Save Calibration'}</Button>
                </div>
              </div>
            )}

            {calibrationHistory.length === 0 ? (
              <p className="text-xs text-text-muted py-4 text-center rounded-lg border border-dashed border-border">No calibrations recorded yet.</p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full text-xs">
                  <thead><tr className="border-b border-border bg-surface-muted">
                    <th className="px-3 py-2 text-left font-medium text-text-muted">#</th>
                    <th className="px-3 py-2 text-left font-medium text-text-muted">Calibration Date</th>
                    <th className="px-3 py-2 text-left font-medium text-text-muted">Certificate No</th>
                    <th className="px-3 py-2 text-left font-medium text-text-muted">Certificate File</th>
                    <th className="px-3 py-2 text-left font-medium text-text-muted">Next Due Date</th>
                    <th className="px-3 py-2 text-left font-medium text-text-muted">Entered By</th>
                    <th className="px-3 py-2 text-left font-medium text-text-muted">Remarks</th>
                  </tr></thead>
                  <tbody className="divide-y divide-border">
                    {calibrationHistory.map((h, i) => (
                      <tr key={h.id} className="hover:bg-sidebar-hover transition-colors">
                        <td className="px-3 py-2 text-text-muted">{i + 1}</td>
                        <td className="px-3 py-2 text-text-primary font-medium">{h.calibrationDate}</td>
                        <td className="px-3 py-2 text-text-muted">{h.certNo || '-'}</td>
                        <td className="px-3 py-2">
                          {h.certificateUrl ? (
                            <button onClick={() => setPreview({ url: h.certificateUrl, title: `Calibration Certificate - ${instrument.instrumentId}` })} className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline" title={h.certificateFileName || 'View certificate'}>
                              <Eye className="w-3.5 h-3.5" />
                              <span className="max-w-[140px] truncate">{h.certificateFileName || 'Certificate'}</span>
                            </button>
                          ) : '-'}
                        </td>
                        <td className="px-3 py-2 text-text-primary">{h.nextDueDate || '-'}</td>
                        <td className="px-3 py-2 text-text-muted">{h.enteredBy || '-'}</td>
                        <td className="px-3 py-2 text-text-muted max-w-[240px] truncate" title={h.remarks || ''}>{h.remarks || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
      <DocumentViewer
        open={!!preview}
        url={preview?.url}
        title={preview?.title}
        onClose={() => setPreview(null)}
      />
    </div>
  )
}