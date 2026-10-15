'use client'

import { useEffect, useState } from 'react'
import { Card, CardContent } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { getStorageConfigs, createStorageConfig, toggleStorageConfig, deleteStorageConfig, testStorageConfig } from '@/lib/api'
import { HardDrive, CheckCircle, XCircle, Loader2, Trash2, Power, PowerOff } from 'lucide-react'
import { toast } from '@/components/ui/Toast'
import { useAuthStore } from '@/store/authStore'

const PROVIDERS = [
  {
    value: 'local',
    label: 'Local Disk',
    fields: [
      { key: 'basePath', label: 'Storage Path', placeholder: 'uploads', type: 'text' },
      { key: 'baseUrl', label: 'Public URL Prefix', placeholder: '/uploads', type: 'text' },
    ],
  },
  {
    value: 's3',
    label: 'Amazon S3',
    fields: [
      { key: 'region', label: 'Region', placeholder: 'us-east-1', type: 'text' },
      { key: 'bucket', label: 'Bucket Name', placeholder: 'my-bucket', type: 'text' },
      { key: 'accessKeyId', label: 'Access Key ID', placeholder: 'AKIA...', type: 'text' },
      { key: 'secretAccessKey', label: 'Secret Access Key', placeholder: 'Enter secret key', type: 'password' },
    ],
  },
  {
    value: 'gcs',
    label: 'Google Cloud Storage',
    fields: [
      { key: 'projectId', label: 'Project ID', placeholder: 'my-project', type: 'text' },
      { key: 'bucket', label: 'Bucket Name', placeholder: 'my-bucket', type: 'text' },
      { key: 'clientEmail', label: 'Client Email', placeholder: 'service-account@project.iam.gserviceaccount.com', type: 'text' },
      { key: 'privateKey', label: 'Private Key', placeholder: '-----BEGIN PRIVATE KEY-----\n...', type: 'textarea' },
    ],
  },
  {
    value: 'r2',
    label: 'Cloudflare R2',
    fields: [
      { key: 'accountId', label: 'Account ID', placeholder: 'abc123...', type: 'text' },
      { key: 'bucket', label: 'Bucket Name', placeholder: 'my-bucket', type: 'text' },
      { key: 'accessKeyId', label: 'Access Key ID', placeholder: 'R2 access key', type: 'text' },
      { key: 'secretAccessKey', label: 'Secret Access Key', placeholder: 'Enter secret key', type: 'password' },
    ],
  },
]

const LABELS: Record<string, string> = { local: 'Local', s3: 'S3', gcs: 'GCS', r2: 'R2' }
const FULL_LABELS: Record<string, string> = { local: 'Local Disk', s3: 'Amazon S3', gcs: 'Google Cloud Storage', r2: 'Cloudflare R2' }

export default function StorageSettingsPage() {
  const can = useAuthStore((s) => s.can)
  const isSuperAdmin = useAuthStore((s) => s.isSuperAdmin)
  const [configs, setConfigs] = useState<{ id: string; provider: string; config: Record<string, string>; isActive: boolean; createdAt: string }[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null)
  const [saved, setSaved] = useState(false)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [toggleConfirm, setToggleConfirm] = useState<{ id: string; provider: string; willDeactivate: string } | null>(null)

  const [provider, setProvider] = useState('s3')
  const [config, setConfig] = useState<Record<string, string>>({})
  const [activate, setActivate] = useState(false)

  async function load() {
    try {
      const data = await getStorageConfigs()
      setConfigs(data || [])
    } catch { } finally { setLoading(false) }
  }

  useEffect(() => { load() }, [])

  const selectedProvider = PROVIDERS.find((p) => p.value === provider) || PROVIDERS[0]
  const activeConfig = configs.find((c) => c.isActive)

  function setField(key: string, value: string) {
    setConfig((prev) => ({ ...prev, [key]: value }))
  }

  async function handleTest() {
    setTesting(true)
    setTestResult(null)
    try {
      const res = await testStorageConfig({ provider, config })
      setTestResult({ ok: true, message: res.message || 'Connection successful' })
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Connection failed'
      setTestResult({ ok: false, message: msg })
    } finally { setTesting(false) }
  }

  async function handleSave() {
    if (activate && activeConfig) {
      setToggleConfirm({ id: '', provider, willDeactivate: LABELS[activeConfig.provider] || activeConfig.provider })
      return
    }
    await doSave()
  }

  async function doSave() {
    setSaving(true)
    setTestResult(null)
    setSaved(false)
    try {
      await createStorageConfig({ provider, config, isActive: activate })
      setSaved(true)
      setConfig({})
      setActivate(false)
      load()
      setTimeout(() => setSaved(false), 3000)
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Failed to save'
      toast.error(msg)
    } finally { setSaving(false) }
  }

  async function handleToggle(id: string) {
    const target = configs.find((c) => c.id === id)
    if (!target) return
    if (!target.isActive && activeConfig) {
      setToggleConfirm({ id, provider: target.provider, willDeactivate: LABELS[activeConfig.provider] || activeConfig.provider })
      return
    }
    try {
      await toggleStorageConfig(id)
      load()
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to toggle status')
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-5 h-5 animate-spin text-text-muted" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-base font-bold text-text-primary flex items-center gap-2">
          <HardDrive className="w-4 h-4" />
          File Storage Settings
        </h2>
        <p className="text-sm text-text-muted mt-1">
          {activeConfig
            ? `Active: ${LABELS[activeConfig.provider] || activeConfig.provider}`
            : 'No active storage configuration'}
        </p>
      </div>

      <Card>
        <CardContent className="py-4 space-y-5">
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-text-muted">Storage Provider</label>
            <div className="grid grid-cols-3 gap-2">
              {PROVIDERS.map((p) => (
                <button
                  key={p.value}
                  onClick={() => { setProvider(p.value); setTestResult(null) }}
                  className={`py-2.5 px-3 rounded-lg text-xs font-medium border transition-colors ${
                    provider === p.value
                      ? 'border-primary text-primary bg-primary/5'
                      : 'border-border text-text-muted hover:border-primary hover:text-primary bg-background'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            {selectedProvider.fields.map((field) => (
              <div key={field.key} className="space-y-1">
                <label className="block text-xs font-medium text-text-muted">{field.label}</label>
                {field.type === 'textarea' ? (
                  <textarea
                    rows={3}
                    className="block w-full px-3 py-2 bg-background border border-border rounded-lg text-xs text-text-primary placeholder:text-text-muted focus:border-primary focus:ring-1 focus:ring-primary transition-colors font-mono"
                    placeholder={field.placeholder}
                    value={config[field.key] || ''}
                    onChange={(e) => setField(field.key, e.target.value)}
                  />
                ) : (
                  <input
                    type={field.type}
                    className="block w-full px-3 py-2 bg-background border border-border rounded-lg text-xs text-text-primary placeholder:text-text-muted focus:border-primary focus:ring-1 focus:ring-primary transition-colors"
                    placeholder={field.placeholder}
                    value={config[field.key] || ''}
                    onChange={(e) => setField(field.key, e.target.value)}
                  />
                )}
              </div>
            ))}
          </div>

          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={activate}
              onChange={(e) => setActivate(e.target.checked)}
              className="w-4 h-4 rounded border-border text-primary focus:ring-primary"
            />
            <span className="text-xs text-text-muted">Activate this configuration</span>
          </label>

          {testResult && (
            <div className={`flex items-center gap-2 py-2 px-3 rounded-lg text-xs ${
              testResult.ok ? 'bg-success/10 text-success' : 'bg-error/10 text-error'
            }`}>
              {testResult.ok ? <CheckCircle className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
              {testResult.message}
            </div>
          )}

          {saved && (
            <div className="flex items-center gap-2 py-2 px-3 rounded-lg text-xs bg-success/10 text-success">
              <CheckCircle className="w-4 h-4" />
              Configuration saved successfully
            </div>
          )}

          <div className="flex gap-3">
            <Button variant="secondary" loading={testing} onClick={handleTest}>
              Test Connection
            </Button>
            {(isSuperAdmin() || can('SYSTEM_ADMIN')) && (
            <Button loading={saving} onClick={handleSave}>
              Save Configuration
            </Button>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="py-3">
          <h3 className="text-xs font-semibold text-text-primary mb-3">Saved Configurations</h3>
          {configs.length === 0 ? (
            <p className="text-xs text-text-muted">No configurations saved yet.</p>
          ) : (
            <div className="space-y-2">
              {configs.map((item) => (
                <div key={item.id} className="flex items-center justify-between py-2 px-3 rounded-lg bg-background border border-border">
                  <div className="flex items-center gap-3">
                    <div className={`w-2 h-2 rounded-full ${item.isActive ? 'bg-success' : 'bg-text-muted/40'}`} />
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-medium text-text-primary">{FULL_LABELS[item.provider] || item.provider}</span>
                        {item.isActive && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-success/10 text-success font-medium">Active</span>
                        )}
                      </div>
                      <p className="text-[11px] text-text-muted mt-0.5">{item.config.bucket || item.config.projectId || item.config.accountId || item.config.basePath || '-'}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    {(isSuperAdmin() || can('SYSTEM_ADMIN')) && (
                    <button
                      onClick={() => handleToggle(item.id)}
                      className={`p-1.5 rounded-lg transition-colors ${
                        item.isActive
                          ? 'text-success hover:bg-success/10'
                          : 'text-text-muted hover:bg-sidebar-hover hover:text-text-primary'
                      }`}
                      title={item.isActive ? 'Deactivate' : 'Activate'}
                    >
                      {item.isActive ? <PowerOff className="w-4 h-4" /> : <Power className="w-4 h-4" />}
                    </button>
                    )}
                    {(isSuperAdmin() || can('SYSTEM_ADMIN')) && (
                    <button
                      onClick={() => setDeleteId(item.id)}
                      className="p-1.5 text-text-muted hover:text-error rounded-lg hover:bg-error/10 transition-colors"
                      title="Delete"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Modal open={!!toggleConfirm} onClose={() => setToggleConfirm(null)} title="Activate Configuration">
        <p className="text-xs text-text-muted mb-4">
          {toggleConfirm?.id
            ? `This will deactivate the currently active ${toggleConfirm.willDeactivate} configuration. Continue?`
            : `This will deactivate the currently active ${toggleConfirm?.willDeactivate} configuration. Continue?`
          }
        </p>
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={() => setToggleConfirm(null)}>Cancel</Button>
          <Button onClick={async () => {
            const data = toggleConfirm
            setToggleConfirm(null)
            if (data?.id) {
              await toggleStorageConfig(data.id)
            } else {
              await doSave()
            }
            load()
          }}>Confirm</Button>
        </div>
      </Modal>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Configuration">
        <p className="text-xs text-text-muted mb-4">Are you sure you want to delete this storage configuration?</p>
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button>
          <Button variant="danger" onClick={async () => {
            if (deleteId) {
              try {
                await deleteStorageConfig(deleteId)
                setDeleteId(null)
                load()
              } catch (err: any) {
                toast.error(err?.response?.data?.message || err?.message || 'Failed to delete')
              }
            }
          }}>Delete</Button>
        </div>
      </Modal>
    </div>
  )
}
