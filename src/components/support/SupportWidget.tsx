'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Textarea } from '@/components/ui/Textarea'
import { toast } from '@/components/ui/Toast'
import { useAuthStore } from '@/store/authStore'
import {
  getCompany,
  uploadFile,
  getSupportStatus,
  getSupportTickets,
  getSupportTicket,
  createSupportTicket,
  replySupportTicket,
  markSupportTicketSeen,
  closeSupportTicket,
} from '@/lib/api'
import { resolveFileUrl } from '@/lib/utils'
import { X, AlertTriangle, FileText, Clock, Upload, Loader2, CheckCircle2, ArrowLeft, Send, MessageSquare, ChevronRight, HelpCircle, MessageCircle } from 'lucide-react'
import type { Company, SupportAttachment, SupportStatus, SupportTicket } from '@/types'

const MODULE_OPTIONS = [
  'Sales', 'Engineering', 'Material Management', 'Production',
  'Maintenance', 'Quality', 'Training', 'Settings', 'Administration',
]

type View = 'menu' | 'urgent' | 'ticket' | 'callback' | 'done' | 'tickets' | 'thread'

const STATUS_PILL: Record<string, string> = {
  open: 'bg-sky-100 text-sky-700',
  in_progress: 'bg-indigo-100 text-indigo-700',
  waiting: 'bg-amber-100 text-amber-700',
  resolved: 'bg-emerald-100 text-emerald-700',
  closed: 'bg-slate-200 text-slate-600',
}

function StatusPill({ status }: { status: string }) {
  return (
    <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${STATUS_PILL[status] || STATUS_PILL.open}`}>
      {(status || 'open').replace('_', ' ')}
    </span>
  )
}

function errMsg(err: unknown): string {
  return (
    (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
    'Something went wrong — please retry'
  )
}

const inputCls = 'text-xs py-1.5'
const textareaCls = 'text-xs min-h-[72px]'

/** The MC serialises timestamps as `created_at`/`updated_at`, the ERP types as
 *  `createdAt`/`updatedAt` — accept either so nothing renders as "Invalid Date". */
const createdAtOf = (row?: { createdAt?: string; created_at?: string } | null) =>
  row?.createdAt || row?.created_at || ''
const updatedAtOf = (row?: { updatedAt?: string; updated_at?: string } | null) =>
  row?.updatedAt || row?.updated_at || ''

/** Latest activity first — the widget and the full-page list share the order. */
const byActivityDesc = (a: SupportTicket, b: SupportTicket) =>
  Date.parse(b.lastActivityAt || updatedAtOf(b) || createdAtOf(b) || '') -
  Date.parse(a.lastActivityAt || updatedAtOf(a) || createdAtOf(a) || '')

export function SupportWidget() {
  const router = useRouter()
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
  const [shotAttachment, setShotAttachment] = useState<SupportAttachment | null>(null)
  const [uploading, setUploading] = useState(false)
  const [callback, setCallback] = useState({ description: '', urgentIssue: '' })
  const [errors, setErrors] = useState<Record<string, string>>({})

  // Support tickets (hosted in our Master Controller — see My tickets)
  const [tickets, setTickets] = useState<SupportTicket[]>([])
  const [ticketsLoading, setTicketsLoading] = useState(false)
  const [activeTicket, setActiveTicket] = useState<SupportTicket | null>(null)
  const [threadLoading, setThreadLoading] = useState(false)
  const [replyText, setReplyText] = useState('')
  const [replying, setReplying] = useState(false)
  /** My tickets split: active vs finished. */
  const [ticketTab, setTicketTab] = useState<'open' | 'closed'>('open')
  const [closing, setClosing] = useState(false)
  /** Closing is one-way (support can reopen, the widget cannot) — two-step. */
  const [closeConfirm, setCloseConfirm] = useState(false)
  const [lastCreated, setLastCreated] = useState<SupportTicket | null>(null)
  /** When this thread was last marked read — drives the unread badge. */
  const seenAtRef = useRef(0)
  /** One in-flight mark-seen call at a time — the open + first poll both fire
   *  immediately, and the second must wait for the server timestamp. */
  const markingRef = useRef(false)

  // Channel status — `available:false` = no Master Controller behind this ERP,
  // so every MC-backed form is swapped for the WhatsApp fallback line.
  const [channel, setChannel] = useState<SupportStatus | null>(null)

  /* ─── Ticket data loading (the polls below — list 10s, thread 5s — keep views fresh) ─── */

  async function loadTickets() {
    // No MC behind this ERP — the call would only 503 (open-then-status race).
    if (channel?.available === false) {
      setTicketsLoading(false)
      return
    }
    // Only ever settles state *after* the await — effects may call this
    // directly (the loading flag is flipped by the view's own handler).
    try {
      const { items } = await getSupportTickets({ page: 1, pageSize: 100 })
      setTickets(items)
    } catch (err) {
      if (!tickets.length) toast.error(errMsg(err))
    } finally {
      setTicketsLoading(false)
    }
  }

  /** Clears the unread badge — called whenever the customer opens a thread. */
  async function markSeen(id: number) {
    if (markingRef.current) return
    markingRef.current = true
    try {
      const updated = await markSupportTicketSeen(id)
      const parsed = updated?.requesterSeenAt ? Date.parse(updated.requesterSeenAt) : NaN
      if (!Number.isNaN(parsed)) seenAtRef.current = parsed
      setTickets((prev) => prev.map((t) => (t.id === id ? { ...t, unreadCount: 0 } : t)))
    } catch {
      /* non-fatal — the badge just stays until the next successful mark */
    } finally {
      markingRef.current = false
    }
  }

  /** Scrolls the thread to the newest message — runs after React commits so
   *  the just-rendered messages are included in scrollHeight. */
  function scrollThreadToEnd() {
    const run = () => {
      const el = scrollRef.current
      if (el) el.scrollTop = el.scrollHeight
    }
    run()
    requestAnimationFrame(run)
  }

  async function refreshThread(id: number) {
    try {
      const full = await getSupportTicket(id)
      // Follow the bottom only if the reader is already there — never yank
      // someone who scrolled up to re-read the thread.
      const el = scrollRef.current
      const nearEnd = !el || el.scrollHeight - el.scrollTop - el.clientHeight < 80
      setActiveTicket(full)
      if (nearEnd) scrollThreadToEnd()
      // A support reply landed while the thread was open → read it right away.
      const hasUnreadAgent = (full.messages || []).some(
        (m) => m.authorType === 'agent' && Date.parse(createdAtOf(m)) > seenAtRef.current
      )
      if (hasUnreadAgent) markSeen(id)
    } catch {
      /* keep the last known thread on a transient poll failure */
    }
  }

  async function openThread(id: number) {
    setThreadLoading(true)
    setReplyText('')
    setActiveTicket(null) // never flash the previously opened thread
    setView('thread')
    try {
      setActiveTicket(await getSupportTicket(id))
      markSeen(id)
      scrollThreadToEnd()
    } catch (err) {
      toast.error(errMsg(err))
      setActiveTicket(null)
      setView('tickets')
    } finally {
      setThreadLoading(false)
    }
  }

  useEffect(() => {
    if (open && !company) getCompany().then(setCompany).catch(() => setCompany(null))
  }, [open, company])

  useEffect(() => {
    if (!open || view !== 'tickets') return
    // First fetch lands on the next tick (the loading flag is set by `goto`);
    // the interval keeps the list fresh from then on.
    const first = window.setTimeout(loadTickets, 0)
    const timer = window.setInterval(loadTickets, 10000)
    return () => {
      window.clearTimeout(first)
      window.clearInterval(timer)
    }
  }, [open, view])

  useEffect(() => {
    if (!open || view !== 'thread' || !activeTicket) return
    const first = window.setTimeout(() => refreshThread(activeTicket.id), 0)
    const timer = window.setInterval(() => refreshThread(activeTicket!.id), 5000)
    return () => {
      window.clearTimeout(first)
      window.clearInterval(timer)
    }
  }, [open, view, activeTicket?.id])

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight
  }, [view, open])

  useEffect(() => {
    setCloseConfirm(false)
  }, [activeTicket?.id, activeTicket?.status])

  // One lightweight status call per mount: decides between the ticket forms
  // and the WhatsApp fallback (no MC configured → tickets would 503 anyway).
  useEffect(() => {
    if (!visible) return
    let cancelled = false
    getSupportStatus()
      .then((s) => { if (!cancelled) setChannel(s) })
      .catch(() => { /* status unknown — keep the normal ticket menu */ })
    return () => { cancelled = true }
  }, [visible])

  if (!visible) return null

  function resetForms() {
    setUrgentDesc('')
    setTicket({ headline: '', module: '', description: '', screenshotUrl: '' })
    setScreenshotName('')
    setShotAttachment(null)
    setCallback({ description: '', urgentIssue: '' })
    setErrors({})
  }

  function goto(next: View) {
    setErrors({})
    // Entering the list: show the spinner until the (async) fetch settles.
    if (next === 'tickets') setTicketsLoading(true)
    setView(next)
  }

  async function sendReply() {
    if (!replyText.trim() || !activeTicket) return
    setReplying(true)
    try {
      await replySupportTicket(activeTicket.id, { body: replyText.trim() })
      setReplyText('')
      await refreshThread(activeTicket.id)
      toast.success('Reply sent to support')
    } catch (err) {
      toast.error(errMsg(err))
    } finally {
      setReplying(false)
    }
  }

  /** Close my own ticket — it was not an issue after all. Two-step confirm. */
  async function closeTicket() {
    if (!activeTicket || activeTicket.status === 'closed' || closing) return
    if (!closeConfirm) {
      setCloseConfirm(true)
      return
    }
    setClosing(true)
    try {
      const updated = await closeSupportTicket(activeTicket.id)
      setActiveTicket(updated)
      setTickets((prev) => prev.map((t) => (t.id === updated.id ? { ...t, ...updated } : t)))
      toast.success(`Ticket ${updated.ticketNo} closed`)
    } catch (err) {
      toast.error(errMsg(err))
    } finally {
      setCloseConfirm(false)
      setClosing(false)
    }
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

  async function submitUrgent() {
    if (urgentDesc.trim().length < 10) {
      setErrors({ urgentDesc: 'Please describe the urgent issue (min 10 characters)' })
      return
    }
    setBusy(true)
    try {
      const body = [
        urgentDesc.trim(),
        '',
        companyBlock(),
        '',
        requesterBlock(),
        '',
        '_Response promised within 60 minutes._',
      ]
        .filter((l, i, a) => !(l === '' && a[i - 1] === ''))
        .join('\n')
      const created = await createSupportTicket({
        subject: `Urgent: ${urgentDesc.trim().slice(0, 90)}`,
        priority: 'urgent',
        body,
      })
      setLastCreated(created)
      resetForms()
      setView('done')
    } catch (err) {
      toast.error(errMsg(err))
    } finally {
      setBusy(false)
    }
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
      const body = [
        ticket.description.trim(),
        '',
        companyBlock(),
        '',
        requesterBlock(),
        '',
        '_Sent from the ERP support widget._',
      ]
        .filter((l, i, a) => !(l === '' && a[i - 1] === ''))
        .join('\n')
      const created = await createSupportTicket({
        subject: ticket.headline.trim(),
        module: ticket.module,
        priority: 'normal',
        body,
        attachments: shotAttachment ? [shotAttachment] : [],
      })
      setLastCreated(created)
      resetForms()
      setView('done')
    } catch (err) {
      toast.error(errMsg(err))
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
    try {
      const parts = [
        callback.description.trim(),
        '',
        companyBlock(),
        '',
        requesterBlock(),
        '',
        '_Please call back within 60 minutes._',
      ]
      if (callback.urgentIssue.trim()) {
        parts.splice(4, 0, '', '*Urgent issue*', callback.urgentIssue.trim())
      }
      const created = await createSupportTicket({
        subject: 'Call back request',
        priority: 'high',
        body: parts.filter((l, i, a) => !(l === '' && a[i - 1] === '')).join('\n'),
      })
      setLastCreated(created)
      resetForms()
      setView('done')
    } catch (err) {
      toast.error(errMsg(err))
    } finally {
      setBusy(false)
    }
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
      if (file.size <= 500 * 1024) {
        // Small enough to travel inline — our support team must see it even
        // without access to this customer's file storage.
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader()
          reader.onload = () => resolve(String(reader.result))
          reader.onerror = () => reject(new Error('Could not read the file'))
          reader.readAsDataURL(file)
        })
        setShotAttachment({ name: file.name, dataUrl, size: file.size })
        setTicket((t) => ({ ...t, screenshotUrl: dataUrl }))
      } else {
        const res = await uploadFile(file)
        setShotAttachment({ name: file.name, url: resolveFileUrl(res.url) || res.url, size: file.size })
        setTicket((t) => ({ ...t, screenshotUrl: resolveFileUrl(res.url) || res.url }))
      }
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
    { key: 'tickets', label: 'My tickets', hint: 'Track open requests & our replies', icon: MessageSquare },
  ]

  const unreadTotal = tickets.reduce((sum, t) => sum + (t.unreadCount || 0), 0)
  const visibleTickets = tickets.filter((t) =>
    ticketTab === 'closed' ? t.status === 'closed' : t.status !== 'closed'
  )
  /** Latest 10 in the active tab — the full list lives behind View all. */
  const shownTickets = [...visibleTickets].sort(byActivityDesc).slice(0, 10)

  // No MC behind this ERP → offer the configured WhatsApp line instead.
  const mcUnavailable = channel?.available === false
  const whatsappNumber = mcUnavailable ? channel?.whatsappNumber : null
  const waHref = whatsappNumber ? `https://wa.me/${whatsappNumber.replace(/[^\d]/g, '')}` : ''

  return (
    <div className="relative flex items-center">
      {open && (
        <div
          className="fixed top-[52px] right-4 z-[70] w-[24rem] max-w-[calc(100vw-2rem)] h-[36rem] max-h-[calc(100vh-4.5rem)] flex flex-col rounded-2xl border border-border overflow-hidden"
          style={{
            boxShadow: '0 24px 60px rgba(0,0,0,0.45)',
            animation: 'authPanelPop 0.28s cubic-bezier(0.22, 1, 0.36, 1) both',
          }}
          role="dialog"
          aria-label="Support"
        >
          {/* header — brand color */}
          <div className="bg-primary text-background px-4 py-3 flex items-center gap-3 shrink-0">
            {view !== 'menu' && view !== 'done' ? (
              <button
                onClick={() => goto(view === 'thread' ? 'tickets' : 'menu')}
                aria-label="Back"
                className="p-1 -ml-1 rounded hover:bg-black/10"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            ) : (
              <span
                className="w-8 h-8 rounded-full flex items-center justify-center shrink-0"
                style={{ backgroundColor: 'rgba(255,255,255,0.18)' }}
              >
                <HelpCircle className="w-5 h-5 text-background" />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold leading-tight truncate">ERP Support</p>
              <p className="text-[11px] opacity-80 leading-tight">
                {mcUnavailable ? 'WhatsApp · replies within 60 minutes' : 'Online · replies within 60 minutes'}
              </p>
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
                  Hello{user ? `, ${user.firstName}` : ''}! Welcome to ERP Support. How can we help you today?
                </div>
                {mcUnavailable && (
                  <div className="max-w-[85%] rounded-xl rounded-tl-sm bg-surface border border-border px-3 py-2 text-xs text-text-primary">
                    Live tickets are not enabled for this installation — message us on WhatsApp and we will take it from there.
                  </div>
                )}
                {mcUnavailable && !whatsappNumber && (
                  <div className="rounded-xl border border-dashed border-border px-3 py-6 text-center">
                    <AlertTriangle className="w-6 h-6 mx-auto text-text-muted mb-1.5" />
                    <p className="text-xs text-text-muted">
                      Support is not configured for this installation — please contact your administrator.
                    </p>
                  </div>
                )}
                {mcUnavailable && whatsappNumber && (
                  <div className="space-y-1.5 pt-1">
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center justify-center gap-2 w-full rounded-xl bg-[#25D366] px-3 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#1ebe5b]"
                    >
                      <MessageCircle className="w-4 h-4" /> Chat on WhatsApp
                    </a>
                    <p className="text-center text-[11px] text-text-muted">{whatsappNumber}</p>
                  </div>
                )}
                {!mcUnavailable && (
                  <div className="flex flex-col gap-2 pt-1">
                    {options.map((opt) => (
                      <button
                        key={opt.key}
                        onClick={() => goto(opt.key)}
                        className={`flex items-center gap-3 w-full text-left rounded-xl border px-3 py-2.5 transition-colors group ${
                          opt.key === 'tickets' && unreadTotal > 0
                            ? 'border-primary bg-primary/5 hover:border-primary hover:bg-primary/10'
                            : 'border-border bg-surface hover:border-primary hover:bg-primary/5'
                        }`}
                      >
                        <span className="w-8 h-8 shrink-0 rounded-lg bg-primary/10 text-primary flex items-center justify-center group-hover:bg-primary/20">
                          <opt.icon className="w-4 h-4" />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-xs font-semibold text-text-primary">{opt.label}</span>
                          <span className="block text-[11px] text-text-muted truncate">{opt.hint}</span>
                        </span>
                        {opt.key === 'tickets' && unreadTotal > 0 && (
                          <span className="ml-auto shrink-0 rounded-full bg-primary px-2 py-0.5 text-[10px] font-black text-background">
                            {unreadTotal}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                )}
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
                    <Send className="w-3.5 h-3.5 mr-2" /> Send request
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

            {view === 'tickets' && (
              <>
                <div className="max-w-[85%] rounded-xl rounded-tl-sm bg-surface border border-border px-3 py-2 text-xs text-text-primary">
                  Your tickets — tap one to read our replies. This list refreshes automatically.
                </div>
                <div className="flex gap-1.5">
                  {(['open', 'closed'] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setTicketTab(tab)}
                      className={`flex-1 rounded-lg border px-2 py-1.5 text-[11px] font-bold capitalize transition-colors ${
                        ticketTab === tab
                          ? 'border-primary bg-primary text-background'
                          : 'border-border bg-surface text-text-muted hover:border-primary hover:text-primary'
                      }`}
                    >
                      {tab} ({tickets.filter((t) => (tab === 'closed' ? t.status === 'closed' : t.status !== 'closed')).length})
                    </button>
                  ))}
                </div>
                {ticketsLoading && !tickets.length && (
                  <div className="flex justify-center py-6">
                    <Loader2 className="w-5 h-5 animate-spin text-primary" />
                  </div>
                )}
                {!ticketsLoading && visibleTickets.length === 0 && (
                  <div className="rounded-xl border border-dashed border-border px-3 py-6 text-center">
                    <FileText className="w-6 h-6 mx-auto text-text-muted mb-1.5" />
                    <p className="text-xs text-text-muted">
                      {tickets.length === 0
                        ? 'No tickets yet — raise one from the menu.'
                        : ticketTab === 'open'
                          ? 'No open tickets — everything sits in Closed.'
                          : 'No closed tickets yet.'}
                    </p>
                    {tickets.length === 0 && ticketTab === 'open' && (
                      <Button size="sm" variant="secondary" className="mt-2" onClick={() => goto('ticket')}>
                        Create ticket
                      </Button>
                    )}
                  </div>
                )}
                <div className="flex flex-col gap-2">
                  {shownTickets.map((t) => {
                    const unread = t.unreadCount || 0
                    return (
                    <button
                      key={t.id}
                      onClick={() => openThread(t.id)}
                      className={`flex items-start gap-2.5 w-full text-left rounded-xl border px-3 py-2.5 transition-colors ${
                        unread > 0
                          ? 'border-primary/50 bg-primary/5 hover:border-primary hover:bg-primary/10'
                          : 'border-border bg-surface hover:border-primary hover:bg-primary/5'
                      }`}
                    >
                      <FileText className="w-4 h-4 shrink-0 text-primary mt-0.5" />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="text-xs font-bold text-text-primary">{t.ticketNo}</span>
                          <StatusPill status={t.status} />
                          {unread > 0 && (
                            <span className="rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-black text-background">
                              {unread} new
                            </span>
                          )}
                        </span>
                        <span className="block text-xs text-text-primary truncate mt-0.5">{t.subject}</span>
                        <span className="block text-[11px] text-text-muted mt-0.5">
                          Updated {new Date(t.lastActivityAt || updatedAtOf(t)).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
                        </span>
                      </span>
                      <ChevronRight className="w-4 h-4 text-text-muted shrink-0 mt-1" />
                    </button>
                    )
                  })}
                </div>
                {shownTickets.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false)
                      router.push(`/dashboard/support?tab=${ticketTab}`)
                    }}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-border px-3 py-2 text-xs font-bold text-text-muted transition-colors hover:border-primary hover:text-primary"
                  >
                    View all {visibleTickets.length} {visibleTickets.length === 1 ? 'ticket' : 'tickets'}
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </>
            )}

            {view === 'thread' && (
              <>
                {threadLoading && !activeTicket && (
                  <div className="flex justify-center py-8">
                    <Loader2 className="w-5 h-5 animate-spin text-primary" />
                  </div>
                )}
                {activeTicket && (
                  <>
                    <div className="rounded-xl border border-border bg-surface px-3 py-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-text-primary">{activeTicket.ticketNo}</span>
                        <StatusPill status={activeTicket.status} />
                        {activeTicket.status !== 'closed' && (
                          <button
                            type="button"
                            onClick={closeTicket}
                            disabled={closing || replying}
                            className={`ml-auto shrink-0 rounded-lg border px-2 py-0.5 text-[10px] font-bold transition-colors disabled:opacity-50 ${
                              closeConfirm
                                ? 'border-rose-300 bg-rose-50 text-rose-600'
                                : 'border-border text-text-muted hover:border-primary hover:text-primary'
                            }`}
                          >
                            {closing ? 'Closing…' : closeConfirm ? 'Confirm close?' : 'Close ticket'}
                          </button>
                        )}
                      </div>
                      <p className="text-xs text-text-primary mt-1">{activeTicket.subject}</p>
                      <p className="text-[11px] text-text-muted mt-0.5">
                        {createdAtOf(activeTicket) && (
                          <span>Raised {new Date(createdAtOf(activeTicket)).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</span>
                        )}
                      </p>
                    </div>

                    {(activeTicket.messages || []).map((message) => {
                      const isAgent = message.authorType === 'agent'
                      return (
                        <div key={message.id} className={`flex ${isAgent ? 'justify-start' : 'justify-end'}`}>
                          <div
                            className={`max-w-[72%] rounded-xl px-3 py-2 ${
                              isAgent
                                ? 'rounded-tl-sm bg-primary text-background'
                                : 'rounded-tr-sm bg-surface border border-border text-text-primary'
                            }`}
                          >
                            <p className={`text-[10px] font-semibold uppercase tracking-wide mb-1 ${isAgent ? 'opacity-80' : 'text-text-muted'}`}>
                              {isAgent ? `${message.authorName || 'Support'} · support` : 'You'}
                              {' · '}
                              {new Date(createdAtOf(message)).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' })}
                            </p>
                            <p className="whitespace-pre-wrap text-xs leading-relaxed">{message.body}</p>
                            {Array.isArray(message.attachments) && message.attachments.length > 0 && (
                              <div className="mt-2 space-y-1.5">
                                {message.attachments.map((att, index) =>
                                  typeof att.dataUrl === 'string' && att.dataUrl.startsWith('data:image') ? (
                                    <a key={index} href={att.dataUrl} target="_blank" rel="noreferrer" className="block">
                                      <img src={att.dataUrl} alt={att.name} className="max-h-36 rounded-lg border border-border" />
                                    </a>
                                  ) : att.url ? (
                                    <a
                                      key={index}
                                      href={att.url}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="block rounded-lg border border-border bg-surface px-2.5 py-1.5 text-[11px] font-medium text-primary"
                                    >
                                      {att.name}
                                    </a>
                                  ) : (
                                    <span key={index} className="block text-[11px] opacity-70">{att.name}</span>
                                  )
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      )
                    })}
                    {(activeTicket.messages || []).length === 0 && (
                      <p className="py-4 text-center text-xs text-text-muted">No messages yet.</p>
                    )}

                    {activeTicket.status !== 'closed' ? (
                      <div className="space-y-2 pt-1">
                        <Textarea
                          label="Add a reply"
                          placeholder="Type your message to the support team…"
                          className={textareaCls}
                          value={replyText}
                          onChange={(e) => setReplyText(e.target.value)}
                        />
                        <Button className="w-full" onClick={sendReply} loading={replying} disabled={replying || !replyText.trim()}>
                          <Send className="w-3.5 h-3.5 mr-2" /> Send reply
                        </Button>
                      </div>
                    ) : (
                      <p className="text-center text-[11px] text-text-muted">This ticket is closed.</p>
                    )}
                  </>
                )}
              </>
            )}

            {view === 'done' && (
              <div className="flex flex-col items-center justify-center h-full text-center px-4 gap-2">
                <CheckCircle2 className="w-10 h-10 text-success" />
                <p className="text-sm font-semibold text-text-primary">Ticket {lastCreated?.ticketNo || 'created'} opened</p>
                <p className="text-xs text-text-muted">
                  Your request is with our support team. Replies appear inside this widget under{' '}
                  <span className="font-medium text-text-primary">My tickets</span> — we keep the thread in one place.
                </p>
                <div className="flex flex-col gap-2 pt-2 w-full">
                  {lastCreated && (
                    <Button size="sm" onClick={() => openThread(lastCreated.id)}>
                      View ticket
                    </Button>
                  )}
                  <div className="flex gap-2 justify-center">
                    <Button size="sm" variant="secondary" onClick={() => goto('menu')}>
                      New request
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* footer */}
          <div className="shrink-0 px-3 py-2 border-t border-border bg-surface-muted text-center">
            <p className="text-[10px] text-text-muted">
              {mcUnavailable
                ? whatsappNumber
                  ? 'Prefer chat? WhatsApp us — same team, same 60-minute reply'
                  : 'Contact your administrator to enable ticket support'
                : 'Replies arrive in My tickets · your details are attached automatically'}
            </p>
          </div>
        </div>
      )}

      {/* inline header trigger */}
      <button
        onClick={() => {
          const next = !open
          setOpen(next)
          // Opening the panel refreshes My tickets so the unread badge is live
          // on the menu (the view itself keeps polling once it is on screen).
          // Skipped without an MC behind the ERP — that call would only 503.
          if (next && !mcUnavailable) loadTickets()
        }}
        aria-label="Support"
        title="Support · online"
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
            className="relative auth-anim text-primary"
            style={{ animation: 'supportBounce 2.8s ease-in-out 1.6s 3 both' }}
          >
            <HelpCircle className="w-3.5 h-3.5" />
            {unreadTotal > 0 && (
              <span className="absolute -right-2 -top-2 min-w-[15px] rounded-full bg-primary px-1 text-center text-[9px] font-black leading-[15px] text-background ring-2 ring-background">
                {unreadTotal > 99 ? '99+' : unreadTotal}
              </span>
            )}
          </span>
        )}
      </button>
    </div>
  )
}
