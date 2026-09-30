'use client'

import { useState, useEffect, useMemo } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { useAuthStore } from '@/store/authStore'
import {
  getNotificationSmtpConfig, saveNotificationSmtpConfig, testNotificationSmtp,
  getNotificationPreferences, updateNotificationPreference, getNotificationLogs,
  sendTestNotificationEmail, getInAppNotificationSettings, updateInAppNotificationSettings
} from '@/lib/api'
import {
  Mail, Bell, BellOff, CheckCircle2, XCircle, RefreshCw, Send,
  Search, ChevronDown, ChevronRight, Settings, AlertTriangle,
} from 'lucide-react'

interface SmtpConfig {
  id: string
  smtpHost: string
  smtpPort: number
  smtpUser: string
  fromName: string
  fromEmail: string
  useTls: boolean
  isActive: boolean
}

interface NotificationPref {
  id: string
  eventKey: string
  label: string
  category: string
  isEnabled: boolean
  recipients: string[]
  ccRecipients: string[]
  subjectTemplate: string | null
  description: string | null
}

interface LogEntry {
  id: string
  eventKey: string
  subject: string
  recipients: string[]
  status: 'pending' | 'sent' | 'failed'
  error: string | null
  sentAt: string | null
  createdAt: string
}

export default function NotificationSettingsPage() {
  const can = useAuthStore((s) => s.can)
  const [activeTab, setActiveTab] = useState<'preferences' | 'smtp' | 'logs'>('preferences')
  const [smtp, setSmtp] = useState<SmtpConfig | null>(null)
  const [smtpForm, setSmtpForm] = useState({ smtpHost: '', smtpPort: '587', smtpUser: '', smtpPass: '', fromName: 'Aerospace ERP', fromEmail: '', useTls: true })
  const [prefs, setPrefs] = useState<NotificationPref[]>([])
  const [logs, setLogs] = useState<LogEntry[]>([])
  const [inAppEnabled, setInAppEnabled] = useState<boolean | null>(null)
  const [savingInApp, setSavingInApp] = useState(false)
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const [testEmail, setTestEmail] = useState('')
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null)
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(new Set())
  const [search, setSearch] = useState('')
  const [editingRecipients, setEditingRecipients] = useState<string | null>(null)
  const [recipientValue, setRecipientValue] = useState('')
  const [logFilter, setLogFilter] = useState('')

  useEffect(() => { loadData() }, [])

  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => setToast(null), 3000)
      return () => clearTimeout(t)
    }
  }, [toast])

  useEffect(() => {
    if (prefs.length && expandedCategories.size === 0) {
      const cats = [...new Set(prefs.map(p => p.category))]
      setExpandedCategories(new Set(cats))
    }
  }, [prefs])

  async function loadData() {
    try {
      const [smtpData, prefsData, logsData, inAppData] = await Promise.all([
        getNotificationSmtpConfig(),
        getNotificationPreferences(),
        getNotificationLogs({ limit: '100' }),
        getInAppNotificationSettings().catch(() => null),
      ])
      if (inAppData) setInAppEnabled(inAppData.inAppEnabled)
      if (smtpData) {
        setSmtp(smtpData)
        setSmtpForm({
          smtpHost: smtpData.smtpHost,
          smtpPort: String(smtpData.smtpPort),
          smtpUser: smtpData.smtpUser,
          smtpPass: '',
          fromName: smtpData.fromName,
          fromEmail: smtpData.fromEmail,
          useTls: smtpData.useTls,
        })
      }
      setPrefs(prefsData)
      setLogs(logsData.data || [])
    } catch {
      setToast({ type: 'error', message: 'Failed to load notification settings' })
    }
  }

  async function handleToggleInApp(next: boolean) {
    if (!can('SETTINGS_NOTIFICATION_MANAGE')) {
      setToast({ type: 'error', message: 'You do not have permission to change this setting' })
      return
    }
    setSavingInApp(true)
    try {
      const updated = await updateInAppNotificationSettings({ inAppEnabled: next })
      setInAppEnabled(updated.inAppEnabled)
      setToast({ type: 'success', message: `In-app notifications ${next ? 'enabled' : 'disabled'}` })
    } catch (err) {
      const apiMsg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message
      setToast({ type: 'error', message: apiMsg || (err instanceof Error ? err.message : 'Failed to update setting') })
    } finally {
      setSavingInApp(false)
    }
  }

  async function handleSaveSmtp() {
    setSaving(true)
    try {
      await saveNotificationSmtpConfig({ ...smtpForm, smtpPort: parseInt(smtpForm.smtpPort) })
      setToast({ type: 'success', message: 'SMTP configuration saved' })
      await loadData()
    } catch {
      setToast({ type: 'error', message: 'Failed to save SMTP config' })
    } finally {
      setSaving(false)
    }
  }

  async function handleTestSmtp() {
    setTesting(true)
    try {
      await testNotificationSmtp({
        smtpHost: smtpForm.smtpHost,
        smtpPort: parseInt(smtpForm.smtpPort),
        smtpUser: smtpForm.smtpUser,
        smtpPass: smtpForm.smtpPass,
        useTls: smtpForm.useTls,
      })
      setToast({ type: 'success', message: 'SMTP connection successful' })
    } catch {
      setToast({ type: 'error', message: 'SMTP connection failed' })
    } finally {
      setTesting(false)
    }
  }

  async function handleTogglePref(eventKey: string, enabled: boolean) {
    try {
      const pref = prefs.find(p => p.eventKey === eventKey)
      if (!pref) return
      await updateNotificationPreference(eventKey, {
        isEnabled: enabled,
        recipients: pref.recipients,
        ccRecipients: pref.ccRecipients,
      })
      setPrefs(prev => prev.map(p => p.eventKey === eventKey ? { ...p, isEnabled: enabled } : p))
      setToast({ type: 'success', message: `${pref.label} ${enabled ? 'enabled' : 'disabled'}` })
    } catch {
      setToast({ type: 'error', message: 'Failed to update preference' })
    }
  }

  async function handleSaveRecipients(eventKey: string) {
    try {
      const pref = prefs.find(p => p.eventKey === eventKey)
      if (!pref) return
      const recipients = recipientValue.split(',').map(s => s.trim()).filter(Boolean)
      await updateNotificationPreference(eventKey, {
        isEnabled: pref.isEnabled,
        recipients,
        ccRecipients: pref.ccRecipients,
      })
      setPrefs(prev => prev.map(p => p.eventKey === eventKey ? { ...p, recipients } : p))
      setEditingRecipients(null)
      setToast({ type: 'success', message: 'Recipients updated' })
    } catch {
      setToast({ type: 'error', message: 'Failed to update recipients' })
    }
  }

  async function handleToggleAll(category: string, enabled: boolean) {
    const catPrefs = prefs.filter(p => p.category === category)
    for (const pref of catPrefs) {
      try {
        await updateNotificationPreference(pref.eventKey, {
          isEnabled: enabled,
          recipients: pref.recipients,
          ccRecipients: pref.ccRecipients,
        })
      } catch {}
    }
    setPrefs(prev => prev.map(p => p.category === category ? { ...p, isEnabled: enabled } : p))
    setToast({ type: 'success', message: `${category}: All ${enabled ? 'enabled' : 'disabled'}` })
  }

  async function handleSendTestEmail() {
    if (!testEmail) return
    setTesting(true)
    try {
      await sendTestNotificationEmail({ to: testEmail, subject: 'Test Email from Aerospace ERP', body: 'This is a test email to verify your notification configuration is working correctly.' })
      setToast({ type: 'success', message: 'Test email sent successfully' })
      setTestEmail('')
    } catch {
      setToast({ type: 'error', message: 'Failed to send test email' })
    } finally {
      setTesting(false)
    }
  }

  function toggleCategory(cat: string) {
    setExpandedCategories(prev => {
      const next = new Set(prev)
      if (next.has(cat)) next.delete(cat)
      else next.add(cat)
      return next
    })
  }

  const categories = [...new Set(prefs.map(p => p.category))]

  const filteredPrefs = useMemo(() => {
    if (!search) return prefs
    const q = search.toLowerCase()
    return prefs.filter(p =>
      p.label.toLowerCase().includes(q) ||
      p.description?.toLowerCase().includes(q) ||
      p.eventKey.toLowerCase().includes(q) ||
      p.category.toLowerCase().includes(q)
    )
  }, [prefs, search])

  const filteredCategories = useMemo(() => {
    return [...new Set(filteredPrefs.map(p => p.category))]
  }, [filteredPrefs])

  const filteredLogs = useMemo(() => {
    if (!logFilter) return logs
    const q = logFilter.toLowerCase()
    return logs.filter(l =>
      l.eventKey.toLowerCase().includes(q) ||
      l.subject.toLowerCase().includes(q) ||
      l.status.toLowerCase().includes(q)
    )
  }, [logs, logFilter])

  const enabledCount = prefs.filter(p => p.isEnabled).length

  return (
    <div className="flex flex-col h-full p-4 gap-4">
      {toast && (
        <div className={`fixed top-4 right-4 z-50 px-4 py-2 rounded-lg text-xs font-medium shadow-lg transition-all ${
          toast.type === 'success' ? 'bg-success text-white' : 'bg-error text-white'
        }`}>
          {toast.message}
        </div>
      )}

      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-text-primary">Notification Settings</h1>
            <p className="text-sm text-text-muted mt-0.5">
              {enabledCount} of {prefs.length} events enabled
            </p>
          </div>
          <div className="flex gap-1 p-1 bg-surface-muted rounded-lg">
            {[
              { key: 'preferences', label: 'Events', icon: Bell },
              { key: 'smtp', label: 'SMTP', icon: Mail },
              { key: 'logs', label: 'Logs', icon: Settings },
            ].map(tab => (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key as typeof activeTab)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  activeTab === tab.key ? 'bg-surface text-text-primary shadow-sm' : 'text-text-muted hover:text-text-primary'
                }`}
              >
                <tab.icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            ))}
          </div>
        </CardHeader>
      </Card>

      {activeTab === 'preferences' && (
        <>
          <Card>
            <CardContent className="py-3 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Bell className="w-4 h-4 text-primary flex-shrink-0" />
                  <p className="text-sm font-medium text-text-primary">In-App Notifications (Master Switch)</p>
                </div>
                <p className="text-xs text-text-muted mt-1">
                  {inAppEnabled
                    ? 'Enabled — in-app notifications, toasts and the bell feed trigger for all users.'
                    : 'Disabled — no in-app notifications will be created or shown to anyone.'}
                </p>
              </div>
              <button
                onClick={() => handleToggleInApp(!(inAppEnabled ?? true))}
                disabled={inAppEnabled === null || savingInApp || !can('SETTINGS_NOTIFICATION_MANAGE')}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors flex-shrink-0 disabled:opacity-50 ${
                  inAppEnabled ? 'bg-primary' : 'bg-sidebar-hover/60'
                }`}
                title={can('SETTINGS_NOTIFICATION_MANAGE') ? 'Enable/disable in-app notifications system-wide' : 'Requires SETTINGS_NOTIFICATION_MANAGE permission'}
              >
                <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform shadow-sm ${
                  inAppEnabled ? 'translate-x-[26px]' : 'translate-x-[3px]'
                }`} />
              </button>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="py-3">
              <div className="relative max-w-sm">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
                <input
                  type="text"
                  placeholder="Search events..."
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-border bg-surface text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
            </CardContent>
          </Card>

          <div className="space-y-2">
            {filteredCategories.map(cat => {
              const catPrefs = filteredPrefs.filter(p => p.category === cat)
              const allEnabled = catPrefs.every(p => p.isEnabled)
              const someEnabled = catPrefs.some(p => p.isEnabled)
              const isExpanded = expandedCategories.has(cat)

              return (
                <div key={cat} className="border border-border rounded-lg overflow-hidden">
                  <div
                    className={`flex items-center justify-between px-4 py-3 cursor-pointer hover:bg-sidebar-hover/50 transition-colors ${
                      someEnabled && !allEnabled ? 'bg-primary/5' : ''
                    }`}
                    onClick={() => toggleCategory(cat)}
                  >
                    <div className="flex items-center gap-2">
                      {isExpanded ? <ChevronDown className="w-4 h-4 text-text-muted" /> : <ChevronRight className="w-4 h-4 text-text-muted" />}
                      <span className="text-sm font-semibold text-text-primary">{cat}</span>
                      <span className="text-[11px] text-text-muted bg-bg-secondary px-2 py-0.5 rounded-full">
                        {catPrefs.filter(p => p.isEnabled).length}/{catPrefs.length}
                      </span>
                    </div>
                    <button
                      onClick={e => { e.stopPropagation(); handleToggleAll(cat, !allEnabled) }}
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                        allEnabled ? 'bg-primary' : someEnabled ? 'bg-primary/50' : 'bg-sidebar-hover/60'
                      }`}
                    >
                      <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform shadow-sm ${
                        allEnabled ? 'translate-x-6' : someEnabled ? 'translate-x-4' : 'translate-x-1'
                      }`} />
                    </button>
                  </div>

                  {isExpanded && (
                    <div className="px-4 pb-4 pt-1 border-t border-border/50">
                      <div className="space-y-1.5">
                        {catPrefs.map(pref => (
                          <div
                            key={pref.eventKey}
                            className={`flex items-center justify-between p-3 rounded-lg transition-colors ${
                              pref.isEnabled ? 'bg-surface-muted hover:bg-sidebar-hover/30' : 'bg-surface-muted/50'
                            }`}
                          >
                            <div className="flex items-center gap-3 flex-1 min-w-0">
                              <button
                                onClick={() => handleTogglePref(pref.eventKey, !pref.isEnabled)}
                                className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors flex-shrink-0 ${
                                  pref.isEnabled ? 'bg-primary' : 'bg-sidebar-hover/60'
                                }`}
                              >
                                <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform shadow-sm ${
                                  pref.isEnabled ? 'translate-x-[18px]' : 'translate-x-[2px]'
                                }`} />
                              </button>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2">
                                  <p className="text-sm font-medium text-text-primary">{pref.label}</p>
                                  {pref.isEnabled ? (
                                    <Bell className="w-3 h-3 text-primary flex-shrink-0" />
                                  ) : (
                                    <BellOff className="w-3 h-3 text-text-muted/50 flex-shrink-0" />
                                  )}
                                </div>
                                <p className="text-xs text-text-muted truncate">{pref.description}</p>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 flex-shrink-0 ml-4">
                              {editingRecipients === pref.eventKey ? (
                                <div className="flex items-center gap-1">
                                  <input
                                    type="text"
                                    value={recipientValue}
                                    onChange={e => setRecipientValue(e.target.value)}
                                    placeholder="email@co.com"
                                    autoFocus
                                    className="w-56 px-2 py-1 bg-surface border border-primary rounded text-xs text-text-primary placeholder:text-text-muted/50 focus:outline-none focus:ring-1 focus:ring-primary"
                                  />
                                  <button onClick={() => handleSaveRecipients(pref.eventKey)} className="p-1 text-success hover:text-success/80">
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                  </button>
                                  <button onClick={() => setEditingRecipients(null)} className="p-1 text-text-muted hover:text-text-primary">
                                    <XCircle className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <button
                                  onClick={() => {
                                    setEditingRecipients(pref.eventKey)
                                    setRecipientValue((pref.recipients || []).join(', '))
                                  }}
                                  className="text-xs text-text-muted hover:text-text-primary bg-surface border border-border rounded px-2 py-1 max-w-[200px] truncate transition-colors hover:bg-sidebar-hover/50"
                                  title={(pref.recipients || []).join(', ') || 'Click to add recipients'}
                                >
                                  {(pref.recipients || []).length > 0
                                    ? `${(pref.recipients || []).length} recipient${(pref.recipients || []).length > 1 ? 's' : ''}`
                                    : '+ Add recipients'
                                  }
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
            {filteredCategories.length === 0 && (
              <p className="text-xs text-text-muted text-center py-8">No events found matching &quot;{search}&quot;</p>
            )}
          </div>
        </>
      )}

      {activeTab === 'smtp' && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-text-primary">SMTP Server Configuration</h2>
                  <p className="text-xs text-text-muted mt-0.5">Configure your email server settings</p>
                </div>
                {smtp && (
                  <span className="flex items-center gap-1.5 text-xs text-success bg-success/15 px-2.5 py-1 rounded-full border border-success/30">
                    <CheckCircle2 className="w-3 h-3" />
                    Active ({smtp.smtpHost}:{smtp.smtpPort})
                  </span>
                )}
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1">
                  <label className="text-[11px] text-text-muted uppercase tracking-wide font-medium">SMTP Host</label>
                  <input
                    type="text"
                    value={smtpForm.smtpHost}
                    onChange={e => setSmtpForm(prev => ({ ...prev, smtpHost: e.target.value }))}
                    placeholder="smtp.gmail.com"
                    className="px-3 py-2 text-xs rounded-lg border border-border bg-surface text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[11px] text-text-muted uppercase tracking-wide font-medium">SMTP Port</label>
                  <input
                    type="number"
                    value={smtpForm.smtpPort}
                    onChange={e => setSmtpForm(prev => ({ ...prev, smtpPort: e.target.value }))}
                    placeholder="587"
                    className="px-3 py-2 text-xs rounded-lg border border-border bg-surface text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[11px] text-text-muted uppercase tracking-wide font-medium">Username</label>
                  <input
                    type="text"
                    value={smtpForm.smtpUser}
                    onChange={e => setSmtpForm(prev => ({ ...prev, smtpUser: e.target.value }))}
                    placeholder="your-email@gmail.com"
                    className="px-3 py-2 text-xs rounded-lg border border-border bg-surface text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[11px] text-text-muted uppercase tracking-wide font-medium">Password</label>
                  <input
                    type="password"
                    value={smtpForm.smtpPass}
                    onChange={e => setSmtpForm(prev => ({ ...prev, smtpPass: e.target.value }))}
                    placeholder="••••••••"
                    className="px-3 py-2 text-xs rounded-lg border border-border bg-surface text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[11px] text-text-muted uppercase tracking-wide font-medium">From Name</label>
                  <input
                    type="text"
                    value={smtpForm.fromName}
                    onChange={e => setSmtpForm(prev => ({ ...prev, fromName: e.target.value }))}
                    placeholder="Aerospace ERP"
                    className="px-3 py-2 text-xs rounded-lg border border-border bg-surface text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[11px] text-text-muted uppercase tracking-wide font-medium">From Email</label>
                  <input
                    type="email"
                    value={smtpForm.fromEmail}
                    onChange={e => setSmtpForm(prev => ({ ...prev, fromEmail: e.target.value }))}
                    placeholder="noreply@yourcompany.com"
                    className="px-3 py-2 text-xs rounded-lg border border-border bg-surface text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
                <div className="flex items-center gap-2 mt-4">
                  <input
                    type="checkbox"
                    id="useTls"
                    checked={smtpForm.useTls}
                    onChange={e => setSmtpForm(prev => ({ ...prev, useTls: e.target.checked }))}
                    className="w-4 h-4 rounded border-border text-gold focus:ring-gold"
                  />
                  <label htmlFor="useTls" className="text-xs text-text-muted">Use TLS/SSL</label>
                </div>
              </div>

              <div className="flex gap-2 mt-6">
                <Button size="sm" onClick={handleSaveSmtp} disabled={saving}>
                  {saving ? <RefreshCw className="w-3.5 h-3.5 mr-1 animate-spin" /> : <Settings className="w-3.5 h-3.5 mr-1" />}
                  {saving ? 'Saving...' : 'Save'}
                </Button>
                <Button variant="secondary" size="sm" onClick={handleTestSmtp} disabled={testing || !smtpForm.smtpHost}>
                  {testing ? <RefreshCw className="w-3.5 h-3.5 mr-1 animate-spin" /> : <Send className="w-3.5 h-3.5 mr-1" />}
                  {testing ? 'Testing...' : 'Test Connection'}
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <h2 className="text-sm font-bold text-text-primary">Send Test Email</h2>
            </CardHeader>
            <CardContent>
              <div className="flex gap-2">
                <input
                  type="email"
                  value={testEmail}
                  onChange={e => setTestEmail(e.target.value)}
                  placeholder="recipient@company.com"
                  className="flex-1 px-3 py-2 text-xs rounded-lg border border-border bg-surface text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary"
                />
                <Button variant="secondary" size="sm" onClick={handleSendTestEmail} disabled={testing || !testEmail}>
                  <Send className="w-3.5 h-3.5 mr-1" />
                  Send
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {activeTab === 'logs' && (
        <Card>
          <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <h2 className="text-sm font-bold text-text-primary">Email Notification Logs</h2>
            <div className="relative max-w-xs">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-text-muted" />
              <input
                type="text"
                placeholder="Search logs..."
                value={logFilter}
                onChange={e => setLogFilter(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-border bg-surface text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>
          </CardHeader>
          <CardContent>
            {filteredLogs.length === 0 ? (
              <p className="text-xs text-text-muted text-center py-8">
                {logs.length === 0 ? 'No email logs yet' : `No logs matching "${logFilter}"`}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-text-muted border-b border-border">
                      <th className="pb-2 pr-3 font-medium">Event</th>
                      <th className="pb-2 pr-3 font-medium">Subject</th>
                      <th className="pb-2 pr-3 font-medium">Recipients</th>
                      <th className="pb-2 pr-3 font-medium">Status</th>
                      <th className="pb-2 pr-3 font-medium">Sent At</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredLogs.map(log => (
                      <tr key={log.id} className="border-b border-border/50 hover:bg-sidebar-hover/50">
                        <td className="py-2 pr-3 text-text-primary font-medium">{log.eventKey}</td>
                        <td className="py-2 pr-3 text-text-primary max-w-[200px] truncate">{log.subject}</td>
                        <td className="py-2 pr-3 text-text-muted max-w-[150px] truncate">{(log.recipients || []).join(', ')}</td>
                        <td className="py-2 pr-3">
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium ${
                            log.status === 'sent' ? 'bg-success/15 text-success' :
                            log.status === 'failed' ? 'bg-error/15 text-error' :
                            'bg-warning/15 text-warning'
                          }`}>
                            {log.status === 'sent' ? <CheckCircle2 className="w-2.5 h-2.5 mr-0.5" /> :
                             log.status === 'failed' ? <XCircle className="w-2.5 h-2.5 mr-0.5" /> :
                             <AlertTriangle className="w-2.5 h-2.5 mr-0.5" />}
                            {log.status}
                          </span>
                        </td>
                        <td className="py-2 pr-3 text-text-muted">{log.sentAt ? new Date(log.sentAt).toLocaleString() : '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
