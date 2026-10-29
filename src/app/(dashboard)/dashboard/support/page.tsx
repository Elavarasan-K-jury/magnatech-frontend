'use client'

import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { toast } from '@/components/ui/Toast'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Textarea } from '@/components/ui/Textarea'
import {
  getSupportTickets,
  getSupportTicket,
  replySupportTicket,
  markSupportTicketSeen,
} from '@/lib/api'
import type { SupportMessage, SupportTicket } from '@/types'
import { ChevronRight, FileText, Loader2, Send } from 'lucide-react'

const PAGE_SIZE = 100

type Tab = 'all' | 'open' | 'closed'

const STATUS_PILL: Record<string, string> = {
  open: 'bg-sky-100 text-sky-700',
  in_progress: 'bg-indigo-100 text-indigo-700',
  waiting: 'bg-amber-100 text-amber-700',
  resolved: 'bg-emerald-100 text-emerald-700',
  closed: 'bg-slate-200 text-slate-600',
}

const PRIORITY_VARIANT: Record<string, 'danger' | 'warning' | 'default'> = {
  urgent: 'danger',
  high: 'warning',
  normal: 'default',
  low: 'default',
}

function StatusPill({ status }: { status: string }) {
  return (
    <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${STATUS_PILL[status] || STATUS_PILL.open}`}>
      {(status || 'open').replace('_', ' ')}
    </span>
  )
}

const errMsg = (err: unknown) =>
  (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
  'Something went wrong — please retry'

const createdAtOf = (row?: { createdAt?: string; created_at?: string } | null) =>
  row?.createdAt || row?.created_at || ''
const updatedAtOf = (row?: { updatedAt?: string; updated_at?: string } | null) =>
  row?.updatedAt || row?.updated_at || ''

const when = (value?: string | null) =>
  value ? new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—'

const byActivityDesc = (a: SupportTicket, b: SupportTicket) =>
  Date.parse(b.lastActivityAt || updatedAtOf(b) || createdAtOf(b) || '') -
  Date.parse(a.lastActivityAt || updatedAtOf(a) || createdAtOf(a) || '')

function MessageAttachments({ message }: { message: SupportMessage }) {
  if (!Array.isArray(message.attachments) || message.attachments.length === 0) return null
  return (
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
          <span key={index} className="block text-[11px] text-text-muted">{att.name}</span>
        )
      )}
    </div>
  )
}

function SupportTicketsPage() {
  const searchParams = useSearchParams()
  const initialTab = searchParams.get('tab')

  const [tab, setTab] = useState<Tab>(
    initialTab === 'closed' || initialTab === 'open' ? initialTab : 'all'
  )
  const [tickets, setTickets] = useState<SupportTicket[]>([])
  const [meta, setMeta] = useState<{ total?: number; totalPages?: number } | null>(null)
  const [loadedPage, setLoadedPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)

  const [expandedId, setExpandedId] = useState<number | null>(null)
  const [details, setDetails] = useState<Record<number, SupportTicket>>({})
  const [detailLoading, setDetailLoading] = useState(false)
  const [replyText, setReplyText] = useState('')
  const [sending, setSending] = useState(false)
  const threadRef = useRef<HTMLDivElement>(null)

  // Keep the open thread at the newest message — on open and after a reply.
  useEffect(() => {
    const el = threadRef.current
    if (!el || !expandedId || !details[expandedId]) return
    el.scrollTop = el.scrollHeight
  }, [expandedId, details])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const result = await getSupportTickets({ page: 1, pageSize: PAGE_SIZE })
      setTickets(result.items)
      setMeta(result.meta)
      setLoadedPage(1)
    } catch (err) {
      toast.error(errMsg(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const loadMore = async () => {
    if (loadingMore) return
    setLoadingMore(true)
    try {
      const nextPage = loadedPage + 1
      const result = await getSupportTickets({ page: nextPage, pageSize: PAGE_SIZE })
      setTickets((prev) => {
        const map = new Map(prev.map((t) => [t.id, t]))
        result.items.forEach((t) => map.set(t.id, t))
        return Array.from(map.values())
      })
      setLoadedPage(nextPage)
    } catch (err) {
      toast.error(errMsg(err))
    } finally {
      setLoadingMore(false)
    }
  }

  const openCount = tickets.filter((t) => t.status !== 'closed').length
  const closedCount = tickets.filter((t) => t.status === 'closed').length
  const shown = tickets
    .filter((t) => (tab === 'closed' ? t.status === 'closed' : tab === 'open' ? t.status !== 'closed' : true))
    .sort(byActivityDesc)
  const hasMore = Boolean(meta && loadedPage < (meta.totalPages || 1))

  const tabs: { key: Tab; label: string; count: number }[] = [
    { key: 'all', label: 'All', count: tickets.length },
    { key: 'open', label: 'Open', count: openCount },
    { key: 'closed', label: 'Closed', count: closedCount },
  ]

  const toggleRow = async (t: SupportTicket) => {
    if (expandedId === t.id) {
      setExpandedId(null)
      setReplyText('')
      return
    }
    setExpandedId(t.id)
    setReplyText('')
    if (details[t.id]) return
    setDetailLoading(true)
    try {
      const full = await getSupportTicket(t.id)
      setDetails((prev) => ({ ...prev, [t.id]: full }))
      if ((full.unreadCount || 0) > 0) {
        setTickets((prev) => prev.map((x) => (x.id === t.id ? { ...x, unreadCount: 0 } : x)))
        try {
          await markSupportTicketSeen(t.id)
        } catch {
          /* badge only — never blocks reading */
        }
      }
    } catch (err) {
      toast.error(errMsg(err))
      setExpandedId(null)
    } finally {
      setDetailLoading(false)
    }
  }

  const sendReply = async () => {
    const id = expandedId
    if (!id || !replyText.trim()) return
    setSending(true)
    try {
      await replySupportTicket(id, { body: replyText.trim() })
      setReplyText('')
      const full = await getSupportTicket(id)
      setDetails((prev) => ({ ...prev, [id]: full }))
      setTickets((prev) =>
        prev.map((t) =>
          t.id === id
            ? {
                ...t,
                status: full.status,
                lastActivityAt: full.lastActivityAt,
                unreadCount: 0,
              }
            : t
        )
      )
      toast.success('Reply sent to support')
    } catch (err) {
      toast.error(errMsg(err))
    } finally {
      setSending(false)
    }
  }

  const detail = expandedId != null ? details[expandedId] : undefined

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <span className="h-6 w-1.5 rounded-full bg-primary" aria-hidden="true" />
            <h1 className="text-lg font-bold text-text-primary">Support tickets</h1>
          </div>
          <p className="mt-0.5 pl-4 text-sm text-text-muted">
            Every ticket you have raised — tap one to read the replies and continue the conversation.
          </p>
        </div>
        <p className="self-end text-xs text-text-muted">
          {loading ? 'Loading…' : `${tickets.length}${meta?.total != null ? ` of ${meta.total}` : ''} loaded`}
        </p>
      </div>

      <div className="flex gap-1.5">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`flex-1 rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors sm:max-w-[12rem] ${
              tab === t.key
                ? 'border-primary bg-primary text-background'
                : 'border-border bg-surface text-text-muted hover:border-primary hover:text-primary'
            }`}
          >
            {t.label} <span className="font-mono">{t.count}</span>
          </button>
        ))}
      </div>

      {loading && (
        <div className="flex justify-center py-16">
          <Loader2 className="w-6 h-6 animate-spin text-primary" />
        </div>
      )}

      {!loading && shown.length === 0 && (
        <div className="rounded-xl border border-dashed border-border px-4 py-16 text-center">
          <FileText className="mx-auto mb-2 h-7 w-7 text-text-muted" />
          <p className="text-sm text-text-muted">
            {tickets.length === 0
              ? 'No tickets yet — raise one from the support bubble in the header.'
              : tab === 'open'
                ? 'No open tickets — everything sits in Closed.'
                : 'No closed tickets yet.'}
          </p>
        </div>
      )}

      <div className="space-y-2">
        {shown.map((t) => {
          const unread = t.unreadCount || 0
          const expanded = expandedId === t.id
          return (
            <div key={t.id} className="rounded-xl border border-border bg-surface">
              <button
                type="button"
                onClick={() => toggleRow(t)}
                className="flex w-full items-center gap-3 px-3.5 py-3 text-left transition-colors hover:bg-primary/5"
              >
                <FileText className="h-4 w-4 shrink-0 text-primary" />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-text-primary">{t.ticketNo}</span>
                    <StatusPill status={t.status} />
                    {t.priority === 'high' || t.priority === 'urgent' ? (
                      <Badge variant={PRIORITY_VARIANT[t.priority] || 'default'}>{t.priority}</Badge>
                    ) : null}
                    {unread > 0 && (
                      <span className="rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-black text-background">
                        {unread} new
                      </span>
                    )}
                  </span>
                  <span className="mt-1 block truncate text-sm text-text-primary">{t.subject}</span>
                  <span className="mt-0.5 block text-[11px] text-text-muted">
                    Updated {when(t.lastActivityAt || updatedAtOf(t))}
                  </span>
                </span>
                <ChevronRight
                  className={`h-4 w-4 shrink-0 text-text-muted transition-transform ${expanded ? 'rotate-90' : ''}`}
                />
              </button>

              {expanded && (
                <div className="space-y-2.5 border-t border-border px-3.5 py-3">
                  {detailLoading && !detail && (
                    <div className="flex justify-center py-6">
                      <Loader2 className="h-5 w-5 animate-spin text-primary" />
                    </div>
                  )}
                  {detail && (
                    <>
                      <div
                        ref={threadRef}
                        className="max-h-[26rem] space-y-2.5 overflow-y-auto overscroll-contain rounded-xl border border-border bg-background px-3 py-3"
                      >
                        {(detail.messages || []).length === 0 && (
                          <p className="py-3 text-center text-xs text-text-muted">No messages yet.</p>
                        )}
                        {(detail.messages || []).map((message) => {
                          const isAgent = message.authorType === 'agent'
                          const isSystem = message.authorType === 'system'
                          const author = isSystem
                            ? 'System'
                            : isAgent
                              ? `${message.authorName || 'Support'} · support`
                              : 'You'
                          if (isSystem) {
                            return (
                              <div key={message.id} className="flex justify-center">
                                <p className="max-w-[85%] break-words rounded-lg border border-border bg-surface px-3 py-1 text-center text-[11px] text-text-muted">
                                  {message.body} · {when(createdAtOf(message))}
                                </p>
                              </div>
                            )
                          }
                          return (
                            <div key={message.id} className={`flex ${isAgent ? 'justify-start' : 'justify-end'}`}>
                              <div
                                className={`max-w-[70%] rounded-xl px-3 py-2 ${
                                  isAgent
                                    ? 'rounded-tl-sm bg-primary text-background'
                                    : 'rounded-tr-sm border border-border bg-surface text-text-primary'
                                }`}
                              >
                                <p
                                  className={`mb-1 text-[10px] font-semibold uppercase tracking-wide ${
                                    isAgent ? 'opacity-80' : 'text-text-muted'
                                  }`}
                                >
                                  {author}
                                  {' · '}
                                  {when(createdAtOf(message))}
                                </p>
                                <p className="whitespace-pre-wrap break-words text-xs leading-relaxed">
                                  {message.body}
                                </p>
                                <MessageAttachments message={message} />
                              </div>
                            </div>
                          )
                        })}
                      </div>
                      {detail.status !== 'closed' ? (
                        <div className="flex items-end gap-2">
                          <div className="min-w-0 flex-1">
                            <Textarea
                              value={replyText}
                              onChange={(e) => setReplyText(e.target.value)}
                              onKeyDown={(e) => {
                                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') sendReply()
                              }}
                              placeholder="Write a reply…  (⌘/Ctrl + Enter to send)"
                              rows={2}
                              className="text-xs"
                            />
                          </div>
                          <Button
                            onClick={sendReply}
                            loading={sending}
                            disabled={sending || !replyText.trim()}
                            className="shrink-0 self-end"
                          >
                            <Send className="mr-1.5 h-4 w-4" /> Send
                          </Button>
                        </div>
                      ) : (
                        <p className="text-center text-xs text-text-muted">
                          This ticket is closed — raise a new one from the support bubble if you need us again.
                        </p>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>

      {hasMore && (
        <div className="flex justify-center pt-1">
          <Button variant="secondary" onClick={loadMore} loading={loadingMore} disabled={loadingMore}>
            Load more tickets
          </Button>
        </div>
      )}
    </div>
  )
}

export default function SupportPage() {
  return (
    <Suspense fallback={<div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>}>
      <SupportTicketsPage />
    </Suspense>
  )
}
