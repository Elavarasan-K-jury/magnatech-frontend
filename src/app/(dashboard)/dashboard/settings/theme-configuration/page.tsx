'use client'

import { useState } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { useThemeStore, type ThemeColor } from '@/store/themeStore'
import { Check, Sun, Moon, Save, X } from 'lucide-react'

const themes: { id: ThemeColor; name: string; color: string }[] = [
  { id: 'gold', name: 'Gold', color: '#D4AF37' },
  { id: 'blue', name: 'Blue', color: '#3B82F6' },
  { id: 'green', name: 'Green', color: '#10B981' },
  { id: 'purple', name: 'Purple', color: '#8B5CF6' },
  { id: 'rose', name: 'Rose', color: '#F43F5E' },
  { id: 'ocean', name: 'Ocean', color: '#06B6D4' },
]

export default function ThemeConfigurationPage() {
  const { mode, color, savedMode, savedColor, previewMode, previewColor, save, discard } = useThemeStore()
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  const hasChanges = mode !== savedMode || color !== savedColor

  async function handleSave() {
    setSaving(true)
    try {
      await save()
      setToast('Theme saved successfully')
      setTimeout(() => setToast(null), 3000)
    } catch {
      setToast('Failed to save')
      setTimeout(() => setToast(null), 3000)
    } finally {
      setSaving(false)
    }
  }

  function handleDiscard() {
    discard()
  }

  return (
    <div className="space-y-4">
      {toast && (
        <div className="fixed top-4 right-4 z-50 px-4 py-2 rounded-lg text-xs font-medium shadow-lg bg-green-600 text-white">
          {toast}
        </div>
      )}

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <h1 className="text-lg font-bold text-text-primary">Theme Configuration</h1>
            <p className="text-sm text-text-muted mt-0.5">Customize the look and feel of the application</p>
          </div>
          <div className="flex items-center gap-2">
            {hasChanges && (
              <>
                <Button variant="secondary" size="sm" onClick={handleDiscard}>
                  <X className="w-4 h-4 mr-1" />Discard
                </Button>
                <Button size="sm" onClick={handleSave} disabled={saving}>
                  <Save className="w-4 h-4 mr-1" />{saving ? 'Saving...' : 'Save'}
                </Button>
              </>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          {hasChanges && (
            <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 text-xs">
              <span>You have unsaved theme changes.</span>
              <Button size="sm" onClick={handleSave} disabled={saving} className="bg-amber-600 hover:bg-amber-700 text-white">
                <Save className="w-3.5 h-3.5 mr-1" />Save Now
              </Button>
            </div>
          )}

          <div>
            <h3 className="text-sm font-semibold text-text-primary mb-3">Appearance</h3>
            <div className="flex gap-3">
              <button
                onClick={() => previewMode('light')}
                className={`flex items-center gap-3 px-5 py-4 rounded-xl border-2 transition-all flex-1 ${
                  mode === 'light'
                    ? 'border-primary bg-primary/5 shadow-sm'
                    : 'border-border hover:border-primary/30 bg-surface'
                }`}
              >
                <Sun className={`w-5 h-5 ${mode === 'light' ? 'text-primary' : 'text-text-muted'}`} />
                <div className="text-left">
                  <p className={`text-sm font-medium ${mode === 'light' ? 'text-primary' : 'text-text-primary'}`}>Light</p>
                  <p className="text-xs text-text-muted">Bright and clean</p>
                </div>
                {mode === 'light' && <Check className="w-4 h-4 text-primary ml-auto" />}
              </button>
              <button
                onClick={() => previewMode('dark')}
                className={`flex items-center gap-3 px-5 py-4 rounded-xl border-2 transition-all flex-1 ${
                  mode === 'dark'
                    ? 'border-primary bg-primary/5 shadow-sm'
                    : 'border-border hover:border-primary/30 bg-surface'
                }`}
              >
                <Moon className={`w-5 h-5 ${mode === 'dark' ? 'text-primary' : 'text-text-muted'}`} />
                <div className="text-left">
                  <p className={`text-sm font-medium ${mode === 'dark' ? 'text-primary' : 'text-text-primary'}`}>Dark</p>
                  <p className="text-xs text-text-muted">Easy on the eyes</p>
                </div>
                {mode === 'dark' && <Check className="w-4 h-4 text-primary ml-auto" />}
              </button>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-text-primary mb-3">Accent Color</h3>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
              {themes.map((t) => (
                <button
                  key={t.id}
                  onClick={() => previewColor(t.id)}
                  className={`flex flex-col items-center gap-2 p-4 rounded-xl border-2 transition-all ${
                    color === t.id
                      ? 'border-primary bg-primary/5 shadow-sm'
                      : 'border-border hover:border-primary/30 bg-surface'
                  }`}
                >
                  <div
                    className="w-10 h-10 rounded-full flex items-center justify-center"
                    style={{ backgroundColor: `${t.color}20` }}
                  >
                    <div className="w-6 h-6 rounded-full" style={{ backgroundColor: t.color }} />
                  </div>
                  <div className="text-center">
                    <p className={`text-xs font-medium ${color === t.id ? 'text-primary' : 'text-text-primary'}`}>{t.name}</p>
                    {color === t.id && <Check className="w-3 h-3 text-primary mx-auto mt-0.5" />}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-surface border border-border">
            <h3 className="text-sm font-semibold text-text-primary mb-2">Preview</h3>
            <div className="flex items-center gap-3">
              <button className="px-4 py-2 rounded-lg bg-primary text-white text-xs font-medium">Primary Button</button>
              <button className="px-4 py-2 rounded-lg border border-primary text-primary text-xs font-medium">Outline Button</button>
              <span className="text-xs text-text-muted">Sample text</span>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
