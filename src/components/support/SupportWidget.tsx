'use client'

import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Textarea } from '@/components/ui/Textarea'
import { toast } from '@/components/ui/Toast'
import { useAuthStore } from '@/store/authStore'
import { getCompany, uploadFile } from '@/lib/api'
import { resolveFileUrl } from '@/lib/utils'
import { X, AlertTriangle, FileText, Clock, Upload, Loader2, CheckCircle2, ArrowLeft, Send } from 'lucide-react'
import type { Company } from '@/types'

const SUPPORT_NUMBER = '918477888877'

const MODULE_OPTIONS = [
  'Sales', 'Engineering', 'Material Management', 'Production',
  'Maintenance', 'Quality', 'Training', 'Settings', 'Administration',
]

type View = 'menu' | 'urgent' | 'ticket' | 'callback' | 'done'

function SupportMascot() {
  return (
    <svg viewBox="0 0 44 44" className="w-9 h-9 shrink-0" aria-hidden="true">
      <circle cx="22" cy="23" r="16" fill="#25D366" />
      <circle cx="22" cy="23" r="16" fill="none" stroke="rgba(0,0,0,0.15)" strokeWidth="1" />
      <path d="M8.5 23 a13.5 13.5 0 0 1 27 0" stroke="#0B0F14" strokeWidth="3" fill="none" strokeLinecap="round" />
      <rect x="5" y="21" width="6" height="9" rx="3" fill="#0B0F14" />
      <rect x="33" y="21" width="6" height="9" rx="3" fill="#0B0F14" />
      <path d="M36 28 q0 6.5 -7 7.5" stroke="#0B0F14" strokeWidth="2" fill="none" strokeLinecap="round" />
      <circle cx="28.4" cy="35.6" r="2" fill="#0B0F14" />
      <g
        className="auth-anim"
        style={{ transformBox: 'fill-box', transformOrigin: 'center', animation: 'nudgeBlink 3.4s ease-in-out 0.8s infinite' }}
      >
        <circle cx="16.5" cy="21.5" r="2.4" fill="#0B0F14" />
        <circle cx="27.5" cy="21.5" r="2.4" fill="#0B0F14" />
        <circle cx="17.3" cy="20.7" r="0.8" fill="#fff" />
        <circle cx="28.3" cy="20.7" r="0.8" fill="#fff" />
      </g>
      <path d="M17 28.5 q5 4.5 10 0" stroke="#0B0F14" strokeWidth="2" fill="none" strokeLinecap="round" />
      <circle cx="12.5" cy="27" r="2.2" fill="rgba(255,255,255,0.35)" />
      <circle cx="31.5" cy="27" r="2.2" fill="rgba(255,255,255,0.35)" />
    </svg>
  )
}

const inputCls = 'text-xs py-1.5'
const textareaCls = 'text-xs min-h-[72px]'

function WhatsAppGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347M12.05 21.785h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413" />
    </svg>
  )
}

export function SupportWidget() {
  const user = useAuthStore((s) => s.user)
  const isSuperAdmin = useAuthStore((s) => s.isSuperAdmin)
  const perms = user?.permissions ?? []
  const isAdmin = isSuperAdmin() || perms.includes('ALL_ACCESS') || perms.includes('SYSTEM_ADMIN')
  const visible = isAdmin || user?.whatsappSupportVisible === true

  const [open, setOpen] = useState(false)
  const [view, setView] = useState<View>('menu')
  const [company, setCompany] = useState<Company | null>(null)
  const [busy, setBusy] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)

  const [urgentDesc, setUrgentDesc] = useState('')
  const [ticket, setTicket] = useState({ headline: '', module: '', description: '', screenshotUrl: '' })
  const [screenshotName, setScreenshotName] = useState('')
  const [uploading, setUploading] = useState(false)
  const [callback, setCallback] = useState({ description: '', urgentIssue: '' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [nudge, setNudge] = useState<'hidden' | 'in' | 'out'>('hidden')
  const openedOnce = useRef(false)

  useEffect(() => {
    if (!visible || open || openedOnce.current) return
    const timers: number[] = []
    const cycle = () => {
      const ae = document.activeElement as HTMLElement | null
      const typing =
        !!ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT' || ae.isContentEditable)
      const overlay = document.querySelector('.fixed.inset-0.z-50')
      if (openedOnce.current || typing || overlay || document.hidden) return
      setNudge('in')
      timers.push(window.setTimeout(() => setNudge((p) => (p === 'in' ? 'out' : p)), 6000))
      timers.push(window.setTimeout(() => setNudge('hidden'), 6550))
    }
    timers.push(window.setTimeout(cycle, 2600))
    const interval = window.setInterval(cycle, 48000)
    return () => {
      timers.forEach((t) => clearTimeout(t))
      clearInterval(interval)
    }
  }, [visible, open])

  useEffect(() => {
    if (open && !company) getCompany().then(setCompany).catch(() => setCompany(null))
  }, [open, company])

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight
  }, [view, open])

  if (!visible) return null

  function resetForms() {
    setUrgentDesc('')
    setTicket({ headline: '', module: '', description: '', screenshotUrl: '' })
    setScreenshotName('')
    setCallback({ description: '', urgentIssue: '' })
    setErrors({})
  }

  function goto(next: View) {
    setErrors({})
    setView(next)
  }

  function requesterBlock() {
    const lines = [
      '*Requested by*',
      `Name: ${user ? `${user.firstName} ${user.lastName}` : '-'}`,
      `Email: ${user?.email || '-'}`,
      `Employee Code: ${user?.employeeCode || '-'}`,
      `Department: ${user?.department?.name || '-'}`,
      `Role: ${user?.role?.name || '-'}`,
      `Level: ${user?.level || '-'}`,
    ]
    return lines.join('\n')
  }

  function companyBlock() {
    if (!company) return ''
    const lines = ['*Company*']
    if (company.name) lines.push(`Name: ${company.name}`)
    const addr = [company.address, company.pincode, company.state, company.country].filter(Boolean).join(', ')
    if (addr) lines.push(`Address: ${addr}`)
    if (company.gstNumber) lines.push(`GST: ${company.gstNumber}`)
    if (company.phone) lines.push(`Phone: ${company.phone}`)
    if (company.email) lines.push(`Email: ${company.email}`)
    return lines.join('\n')
  }

  function dispatchWhatsApp(message: string) {
    const url = `https://wa.me/${SUPPORT_NUMBER}?text=${encodeURIComponent(message)}`
    window.open(url, '_blank', 'noopener,noreferrer')
    resetForms()
    setView('done')
  }

  async function submitUrgent() {
    if (urgentDesc.trim().length < 10) {
      setErrors({ urgentDesc: 'Please describe the urgent issue (min 10 characters)' })
      return
    }
    setBusy(true)
    const parts = [
      '*URGENT SUPPORT REQUEST*',
      '',
      companyBlock(),
      '',
      requesterBlock(),
      '',
      '*Urgent issue*',
      urgentDesc.trim(),
      '',
      '_Response promised within 60 minutes._',
    ]
    dispatchWhatsApp(parts.filter((l, i, a) => !(l === '' && a[i - 1] === '')).join('\n'))
    setBusy(false)
  }

  async function submitTicket() {
    const errs: Record<string, string> = {}
    if (ticket.headline.trim().length < 5) errs.headline = 'Headline is required (min 5 characters)'
    if (!ticket.module) errs.module = 'Select a module'
    if (ticket.description.trim().length < 10) errs.description = 'Description is required (min 10 characters)'
    if (Object.keys(errs).length) {
      setErrors(errs)
      return
    }
    setBusy(true)
    try {
      const parts = [
        '*NEW SUPPORT TICKET*',
        '',
        companyBlock(),
        '',
        requesterBlock(),
        '',
        '*Issue details*',
        `Headline: ${ticket.headline.trim()}`,
        `Module: ${ticket.module}`,
        `Description: ${ticket.description.trim()}`,
      ]
      if (ticket.screenshotUrl) parts.push(`Screenshot: ${ticket.screenshotUrl}`)
      parts.push('')
      parts.push('_Sent from the Aerospace ERP support widget._')
      dispatchWhatsApp(parts.filter((l, i, a) => !(l === '' && a[i - 1] === '')).join('\n'))
    } finally {
      setBusy(false)
    }
  }

  async function submitCallback() {
    const errs: Record<string, string> = {}
    if (callback.description.trim().length < 10) errs.description = 'Please tell us what to discuss (min 10 characters)'
    if (Object.keys(errs).length) {
      setErrors(errs)
      return
    }
    setBusy(true)
    const parts = [
      '*CALL BACK REQUEST*',
      '',
      companyBlock(),
      '',
      requesterBlock(),
      '',
      '*Description*',
      callback.description.trim(),
    ]
    if (callback.urgentIssue.trim()) {
      parts.push('', '*Urgent issue*', callback.urgentIssue.trim())
    }
    parts.push('', '_Please call back within 60 minutes._')
    dispatchWhatsApp(parts.filter((l, i, a) => !(l === '' && a[i - 1] === '')).join('\n'))
    setBusy(false)
  }

  async function handleScreenshot(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > 25 * 1024 * 1024) {
      toast.error('Screenshot must be under 25 MB')
      e.target.value = ''
      return
    }
    setUploading(true)
    try {
      const res = await uploadFile(file)
      setTicket((t) => ({ ...t, screenshotUrl: resolveFileUrl(res.url) || res.url }))
      setScreenshotName(file.name)
      toast.success('Screenshot attached')
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Upload failed'
      toast.error(msg)
    } finally {
      setUploading(false)
      e.target.value = ''
    }
  }

  const options: { key: View; label: string; hint: string; icon: typeof AlertTriangle }[] = [
    { key: 'urgent', label: 'Urgent support', hint: 'We respond within 60 minutes', icon: AlertTriangle },
    { key: 'ticket', label: 'Create ticket', hint: 'Headline, module, description & screenshot', icon: FileText },
    { key: 'callback', label: 'Request a call back', hint: 'We call you within 60 minutes', icon: Clock },
  ]

  return (
    <div className="relative flex items-center">
      {open && (
        <div
          className="fixed top-[52px] right-4 z-[70] w-[22rem] max-w-[calc(100vw-2rem)] h-[32rem] max-h-[calc(100vh-4.5rem)] flex flex-col rounded-2xl border border-border overflow-hidden"
          style={{
            boxShadow: '0 24px 60px rgba(0,0,0,0.45)',
            animation: 'authPanelPop 0.28s cubic-bezier(0.22, 1, 0.36, 1) both',
          }}
          role="dialog"
          aria-label="WhatsApp support"
        >
          {/* header — brand color */}
          <div className="bg-primary text-background px-4 py-3 flex items-center gap-3 shrink-0">
            {view !== 'menu' && view !== 'done' ? (
              <button onClick={() => goto('menu')} aria-label="Back" className="p-1 -ml-1 rounded hover:bg-black/10">
                <ArrowLeft className="w-4 h-4" />
              </button>
            ) : (
              <span className="w-8 h-8 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: '#25D366' }}>
                <WhatsAppGlyph className="w-5 h-5 text-white" />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold leading-tight truncate">Aerospace Support</p>
              <p className="text-[11px] opacity-80 leading-tight">Online · replies within 60 minutes</p>
            </div>
            <button onClick={() => setOpen(false)} aria-label="Close support" className="p-1 rounded hover:bg-black/10">
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* chat body */}
          <div ref={scrollRef} className="flex-1 overflow-y-auto px-3 py-3 space-y-3 bg-background">
            {view === 'menu' && (
              <>
                <div className="max-w-[85%] rounded-xl rounded-tl-sm bg-surface border border-border px-3 py-2 text-xs text-text-primary">
                  Hello{user ? `, ${user.firstName}` : ''}! Welcome to Aerospace Support. How can we help you today?
                </div>
                <div className="flex flex-col gap-2 pt-1">
                  {options.map((opt) => (
                    <button
                      key={opt.key}
                      onClick={() => goto(opt.key)}
                      className="flex items-center gap-3 w-full text-left rounded-xl border border-border bg-surface px-3 py-2.5 hover:border-primary hover:bg-primary/5 transition-colors group"
                    >
                      <span className="w-8 h-8 shrink-0 rounded-lg bg-primary/10 text-primary flex items-center justify-center group-hover:bg-primary/20">
                        <opt.icon className="w-4 h-4" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-xs font-semibold text-text-primary">{opt.label}</span>
                        <span className="block text-[11px] text-text-muted truncate">{opt.hint}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </>
            )}

            {view === 'urgent' && (
              <>
                <div className="max-w-[85%] rounded-xl rounded-tl-sm bg-surface border border-border px-3 py-2 text-xs text-text-primary">
                  Describe the urgent issue — our team will get back to you within 60 minutes.
                </div>
                <div className="rounded-xl border border-border bg-surface px-3 py-3 space-y-2.5">
                  <Textarea
                    label="Urgent issue description"
                    placeholder="What is going wrong? Include module, record ID and impact…"
                    className={textareaCls}
                    value={urgentDesc}
                    onChange={(e) => setUrgentDesc(e.target.value)}
                    error={errors.urgentDesc}
                  />
                  <Button className="w-full" onClick={submitUrgent} loading={busy} disabled={busy}>
                    <Send className="w-3.5 h-3.5 mr-2" /> Send via WhatsApp
                  </Button>
                </div>
              </>
            )}

            {view === 'ticket' && (
              <>
                <div className="max-w-[85%] rounded-xl rounded-tl-sm bg-surface border border-border px-3 py-2 text-xs text-text-primary">
                  Fill the ticket details — a screenshot really helps us debug faster.
                </div>
                <div className="rounded-xl border border-border bg-surface px-3 py-3 space-y-2.5">
                  <Input
                    label="Headline"
                    placeholder="e.g. PO print shows blank vendor GST"
                    className={inputCls}
                    value={ticket.headline}
                    onChange={(e) => setTicket({ ...ticket, headline: e.target.value })}
                    error={errors.headline}
                  />
                  <div className="space-y-1 group">
                    <label className="block text-sm font-medium text-text-primary text-xs">Module</label>
                    <select
                      value={ticket.module}
                      onChange={(e) => setTicket({ ...ticket, module: e.target.value })}
                      className="w-full h-9 rounded-lg border border-border bg-surface px-3 text-xs text-text-primary focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary"
                    >
                      <option value="">Select module…</option>
                      {MODULE_OPTIONS.map((m) => <option key={m} value={m}>{m}</option>)}
                    </select>
                    {errors.module && <p className="text-xs text-error">{errors.module}</p>}
                  </div>
                  <Textarea
                    label="Description"
                    placeholder="Steps to reproduce, expected vs actual…"
                    className={textareaCls}
                    value={ticket.description}
                    onChange={(e) => setTicket({ ...ticket, description: e.target.value })}
                    error={errors.description}
                  />
                  <div>
                    <label className="block text-xs font-medium text-text-primary mb-1">Screenshot (optional)</label>
                    <label className="flex items-center gap-2 cursor-pointer rounded-lg border border-dashed border-border px-3 py-2 hover:border-primary transition-colors">
                      <Upload className="w-3.5 h-3.5 text-text-muted" />
                      <span className="text-[11px] text-text-muted truncate">
                        {uploading ? 'Uploading…' : screenshotName || 'Attach screenshot (max 25 MB)'}
                      </span>
                      <input type="file" accept="image/*" className="sr-only" onChange={handleScreenshot} disabled={uploading} />
                      {uploading && <Loader2 className="w-3.5 h-3.5 animate-spin text-primary ml-auto" />}
                    </label>
                    {ticket.screenshotUrl && !uploading && (
                      <div className="flex items-center gap-2 mt-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-success" />
                        <span className="text-[11px] text-success truncate">Attached</span>
                        <button
                          type="button"
                          onClick={() => { setTicket({ ...ticket, screenshotUrl: '' }); setScreenshotName('') }}
                          className="text-[11px] text-text-muted hover:text-error ml-auto"
                        >
                          Remove
                        </button>
                      </div>
                    )}
                  </div>
                  <Button className="w-full" onClick={submitTicket} loading={busy} disabled={busy || uploading}>
                    <Send className="w-3.5 h-3.5 mr-2" /> Submit ticket
                  </Button>
                </div>
              </>
            )}

            {view === 'callback' && (
              <>
                <div className="max-w-[85%] rounded-xl rounded-tl-sm bg-surface border border-border px-3 py-2 text-xs text-text-primary">
                  Tell us what to discuss — we will call you back within 60 minutes.
                </div>
                <div className="rounded-xl border border-border bg-surface px-3 py-3 space-y-2.5">
                  <Textarea
                    label="Description"
                    placeholder="What do you need help with?"
                    className={textareaCls}
                    value={callback.description}
                    onChange={(e) => setCallback({ ...callback, description: e.target.value })}
                    error={errors.description}
                  />
                  <Textarea
                    label="Urgent issue (if any)"
                    placeholder="Anything blocking production right now?"
                    className={textareaCls}
                    value={callback.urgentIssue}
                    onChange={(e) => setCallback({ ...callback, urgentIssue: e.target.value })}
                  />
                  <Button className="w-full" onClick={submitCallback} loading={busy} disabled={busy}>
                    <Send className="w-3.5 h-3.5 mr-2" /> Request call back
                  </Button>
                </div>
              </>
            )}

            {view === 'done' && (
              <div className="flex flex-col items-center justify-center h-full text-center px-4 gap-2">
                <CheckCircle2 className="w-10 h-10 text-success" />
                <p className="text-sm font-semibold text-text-primary">WhatsApp opened</p>
                <p className="text-xs text-text-muted">
                  Your message is ready with all details — press <span className="text-success font-medium">Send</span> in WhatsApp to deliver it to our support team.
                </p>
                <div className="flex gap-2 pt-2">
                  <Button size="sm" variant="secondary" onClick={() => goto('menu')}>New request</Button>
                </div>
              </div>
            )}
          </div>

          {/* footer */}
          <div className="shrink-0 px-3 py-2 border-t border-border bg-surface-muted text-center">
            <p className="text-[10px] text-text-muted">
              Messages go to WhatsApp +91 84778 88877 · your name &amp; company details are attached automatically
            </p>
          </div>
        </div>
      )}

      {nudge !== 'hidden' && !open && (
        <div
          className="absolute top-full right-0 mt-2.5 z-50 auth-anim"
          style={{
            animation: nudge === 'in'
              ? 'nudgePop 0.5s cubic-bezier(0.34, 1.56, 0.64, 1) both'
              : 'nudgeOut 0.45s ease-in forwards',
          }}
        >
          <span className="absolute -top-1.5 right-5 w-3 h-3 bg-surface rotate-45 border-l border-t border-border" />
          <button
            onClick={() => {
              openedOnce.current = true
              setNudge('hidden')
              setOpen(true)
            }}
            className="relative flex items-center gap-2.5 pl-1.5 pr-3.5 py-2 rounded-2xl border border-border bg-surface text-left"
            style={{ boxShadow: '0 18px 40px -14px rgba(0,0,0,0.55)' }}
            aria-label="Open WhatsApp support"
          >
            <span className="auth-anim" style={{ animation: 'nudgeWiggle 1.6s ease-in-out infinite' }}>
              <SupportMascot />
            </span>
            <span className="pr-1">
              <span className="block text-xs font-bold text-text-primary leading-tight">Need help?</span>
              <span className="block text-[11px] text-text-muted leading-tight mt-0.5">Chat with support — I&apos;m here</span>
            </span>
          </button>
        </div>
      )}

      {/* inline header trigger */}
      <button
        onClick={() => {
          openedOnce.current = true
          setOpen((o) => !o)
        }}
        aria-label="WhatsApp support"
        title="WhatsApp support · online"
        className="relative w-7 h-7 flex items-center justify-center rounded-lg hover:bg-sidebar-hover transition-all hover:scale-110 active:scale-95"
      >
        {!open && (
          <span
            className="absolute inset-0 rounded-lg pointer-events-none auth-anim"
            style={{ animation: 'supportPing 2.4s ease-out infinite' }}
          />
        )}
        {open ? (
          <X className="w-3.5 h-3.5 text-text-muted" />
        ) : (
          <span
            className="relative auth-anim"
            style={{ color: '#25D366', animation: 'supportBounce 2.8s ease-in-out 1.6s 3 both' }}
          >
            <WhatsAppGlyph className="w-3.5 h-3.5" />
          </span>
        )}
      </button>
    </div>
  )
}
