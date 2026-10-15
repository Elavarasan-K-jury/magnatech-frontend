'use client'

import { useState, useEffect, useMemo } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { useSettingsStore } from '@/store/settingsStore'
import { useAuthStore } from '@/store/authStore'
import { RotateCcw, Save, Search, Pencil, X, Check, ChevronDown, ChevronRight } from 'lucide-react'

export default function NameConfigurationPage() {
  const can = useAuthStore((s) => s.can)
  const { nameConfigurations, fetchNameConfigurations, updateNameConfigurations, resetNameConfigurations } = useSettingsStore()
  const [edits, setEdits] = useState<Record<string, string>>({})
  const [search, setSearch] = useState('')
  const [saving, setSaving] = useState(false)
  const [resetting, setResetting] = useState(false)
  const [editingSection, setEditingSection] = useState<string | null>(null)
  const [expandedSections, setExpandedSections] = useState<Set<string>>(new Set())
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null)

  useEffect(() => { fetchNameConfigurations() }, [])

  useEffect(() => {
    const map: Record<string, string> = {}
    for (const item of nameConfigurations) map[item.key] = item.displayName
    setEdits(map)
  }, [nameConfigurations])

  useEffect(() => {
    if (nameConfigurations.length && expandedSections.size === 0) {
      const sections = [...new Set(nameConfigurations.map((i) => i.section))]
      setExpandedSections(new Set(sections))
    }
  }, [nameConfigurations])

  const sections = useMemo(() => {
    const grouped: Record<string, typeof nameConfigurations> = {}
    for (const item of nameConfigurations) {
      if (!grouped[item.section]) grouped[item.section] = []
      grouped[item.section].push(item)
    }
    return grouped
  }, [nameConfigurations])

  const filteredSections = useMemo(() => {
    if (!search) return sections
    const q = search.toLowerCase()
    const filtered: Record<string, typeof nameConfigurations> = {}
    for (const [section, items] of Object.entries(sections)) {
      const matched = items.filter((i) => i.defaultName.toLowerCase().includes(q) || i.key.toLowerCase().includes(q))
      if (matched.length) filtered[section] = matched
    }
    return filtered
  }, [sections, search])

  const sectionChanged = (section: string) => {
    const items = sections[section] || []
    return items.some((item) => edits[item.key] && edits[item.key] !== item.displayName)
  }

  const globalChanged = useMemo(() => {
    return nameConfigurations.some((item) => edits[item.key] && edits[item.key] !== item.displayName)
  }, [edits, nameConfigurations])

  function toggleSection(section: string) {
    setExpandedSections((prev) => {
      const next = new Set(prev)
      if (next.has(section)) next.delete(section)
      else next.add(section)
      return next
    })
  }

  function startEditSection(section: string) {
    setEditingSection(section)
  }

  function cancelEditSection() {
    setEditingSection(null)
  }

  function updateEditValue(key: string, value: string) {
    setEdits((prev) => ({ ...prev, [key]: value }))
  }

  async function handleSave() {
    setSaving(true)
    try {
      const configs = Object.entries(edits).map(([key, displayName]) => ({ key, displayName }))
      await updateNameConfigurations(configs)
      setEditingSection(null)
      setToast({ type: 'success', message: 'Names updated successfully' })
      setTimeout(() => setToast(null), 3000)
    } catch {
      setToast({ type: 'error', message: 'Failed to save changes' })
      setTimeout(() => setToast(null), 3000)
    } finally {
      setSaving(false)
    }
  }

  async function handleReset() {
    setResetting(true)
    try {
      await resetNameConfigurations()
      setEditingSection(null)
      setToast({ type: 'success', message: 'Reset to defaults' })
      setTimeout(() => setToast(null), 3000)
    } catch {
      setToast({ type: 'error', message: 'Failed to reset' })
      setTimeout(() => setToast(null), 3000)
    } finally {
      setResetting(false)
    }
  }

  return (
    <div className="flex flex-col h-full p-4 gap-4">
      {toast && (
        <div className={`fixed top-4 right-4 z-50 px-4 py-2 rounded-lg text-xs font-medium shadow-lg transition-all ${toast.type === 'success' ? 'bg-green-600 text-white' : 'bg-red-600 text-white'}`}>
          {toast.message}
        </div>
      )}

      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-text-primary">Name Configuration</h1>
            <p className="text-sm text-text-muted mt-0.5">Customize how feature names appear across the application</p>
          </div>
          <div className="flex items-center gap-2">
            {can('SETTINGS_NAME_CONFIG_MANAGE') && (
            <Button variant="secondary" size="sm" onClick={handleReset} disabled={resetting}>
              <RotateCcw className="w-4 h-4 mr-1" />{resetting ? 'Resetting...' : 'Reset'}
            </Button>
            )}
            {can('SETTINGS_NAME_CONFIG_MANAGE') && (
            <Button size="sm" onClick={handleSave} disabled={!globalChanged || saving}>
              <Save className="w-4 h-4 mr-1" />{saving ? 'Saving...' : 'Save'}
            </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <div className="mb-4">
            <div className="relative max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
              <input type="text" placeholder="Search features..." value={search} onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-border bg-surface text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary" />
            </div>
          </div>

          {globalChanged && !editingSection && (
            <div className="mb-4 flex items-center justify-between px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 text-xs">
              <span>You have unsaved changes.</span>
              {can('SETTINGS_NAME_CONFIG_MANAGE') && (
              <Button size="sm" onClick={handleSave} disabled={saving} className="bg-amber-600 hover:bg-amber-700 text-white">
                <Save className="w-3.5 h-3.5 mr-1" />Save Now
              </Button>
              )}
            </div>
          )}

          <div className="space-y-2">
            {Object.entries(filteredSections).map(([section, items]) => {
              const isExpanded = expandedSections.has(section)
              const isEditing = editingSection === section
              const changed = sectionChanged(section)

              return (
                <div key={section} className="border border-border rounded-lg overflow-hidden">
                  <div className={`flex items-center justify-between px-4 py-3 cursor-pointer hover:bg-sidebar-hover/50 transition-colors ${changed ? 'bg-amber-50/50' : ''}`}
                    onClick={() => toggleSection(section)}>
                    <div className="flex items-center gap-2">
                      {isExpanded ? <ChevronDown className="w-4 h-4 text-text-muted" /> : <ChevronRight className="w-4 h-4 text-text-muted" />}
                      <span className="text-sm font-semibold text-text-primary">{section}</span>
                      <span className="text-[11px] text-text-muted bg-bg-secondary px-2 py-0.5 rounded-full">{items.length}</span>
                      {changed && <span className="text-[11px] text-amber-600 font-medium">Modified</span>}
                    </div>
                    <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                      {isEditing ? (
                        <>
                          {can('SETTINGS_NAME_CONFIG_MANAGE') && (
                          <Button variant="ghost" size="sm" onClick={handleSave} disabled={saving} className="text-green-600 hover:text-green-700" title="Save section">
                            <Check className="w-4 h-4" />
                          </Button>
                          )}
                          <Button variant="ghost" size="sm" onClick={cancelEditSection} className="text-text-muted hover:text-text-primary" title="Cancel edit">
                            <X className="w-4 h-4" />
                          </Button>
                        </>
                      ) : (
                        can('SETTINGS_NAME_CONFIG_MANAGE') && (
                        <Button variant="ghost" size="sm" onClick={() => startEditSection(section)} className="text-text-muted hover:text-primary" title="Edit section">
                          <Pencil className="w-4 h-4" />
                        </Button>
                        )
                      )}
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="px-4 pb-4 pt-1 border-t border-border/50">
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-3">
                        {items.map((item) => {
                          const currentDisplay = edits[item.key] || item.displayName
                          const isItemChanged = currentDisplay !== item.defaultName
                          return (
                            <div key={item.key} className="flex flex-col gap-1">
                              <label className="text-[10px] text-text-muted uppercase tracking-wide font-medium">{item.defaultName}</label>
                              {isEditing ? (
                                <input type="text" value={currentDisplay} onChange={(e) => updateEditValue(item.key, e.target.value)}
                                  className="px-3 py-1.5 text-xs rounded-lg border border-primary/50 bg-surface text-text-primary focus:outline-none focus:ring-2 focus:ring-primary" />
                              ) : (
                                <span className={`px-3 py-1.5 text-xs rounded-lg border bg-sidebar ${isItemChanged ? 'border-primary/30 text-primary font-medium' : 'border-border text-text-primary'}`}>
                                  {currentDisplay}
                                </span>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
            {Object.keys(filteredSections).length === 0 && (
              <p className="text-xs text-text-muted text-center py-8">No features found matching &quot;{search}&quot;</p>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
