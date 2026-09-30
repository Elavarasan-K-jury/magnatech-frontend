'use client'

import { resolveFileUrl } from '@/lib/utils'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Textarea } from '@/components/ui/Textarea'
import { Save, Building2, Upload, X } from 'lucide-react'
import { getCompany, updateCompany, uploadFile } from '@/lib/api'
import { toast } from '@/components/ui/Toast'
import type { Company } from '@/types'

export default function CompanyPage() {
  const [company, setCompany] = useState<Company | null>(null)
  const [form, setForm] = useState({
    name: '', address: '', pincode: '', state: '', country: '', gstNumber: '', email: '', phone: '', logoUrl: '',
  })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    (async () => {
      try {
        const data = await getCompany()
        setCompany(data)
        setForm({
          name: data.name || '', address: data.address || '', pincode: data.pincode || '',
          state: data.state || '', country: data.country || '', gstNumber: data.gstNumber || '',
          email: data.email || '', phone: data.phone || '', logoUrl: data.logoUrl || '',
        })
      } catch {
        toast.error('Failed to load company details')
      } finally {
        setLoading(false)
      }
    })()
  }, [])

  async function handleSave() {
    setSaving(true)
    try {
      const updated = await updateCompany(form)
      setCompany(updated)
      toast.success('Company details saved')
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return <div className="flex items-center justify-center h-64"><p className="text-text-muted text-sm">Loading...</p></div>
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ backgroundColor: 'rgba(191, 155, 81, 0.1)' }}>
              <Building2 className="w-5 h-5" style={{ color: '#bf9b51' }} />
            </div>
            <div>
              <h1 className="text-lg font-bold text-text-primary">Company Details</h1>
              <p className="text-sm text-text-muted mt-0.5">Manage your company information</p>
            </div>
          </div>
          <Button size="sm" onClick={handleSave} disabled={saving}>
            <Save className="w-4 h-4 mr-1" />{saving ? 'Saving...' : 'Save'}
          </Button>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              label="Company Name"
              placeholder="e.g. Aerospace Corp"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
            <Input
              label="Email"
              type="email"
              placeholder="e.g. info@company.com"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
            <Input
              label="Phone"
              placeholder="e.g. +91 9876543210"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
            <Input
              label="GST Number"
              placeholder="e.g. 27AABCU9603R1ZM"
              value={form.gstNumber}
              onChange={(e) => setForm({ ...form, gstNumber: e.target.value })}
            />
            <Input
              label="Pincode"
              placeholder="e.g. 400001"
              value={form.pincode}
              onChange={(e) => setForm({ ...form, pincode: e.target.value })}
            />
            <Input
              label="State"
              placeholder="e.g. Maharashtra"
              value={form.state}
              onChange={(e) => setForm({ ...form, state: e.target.value })}
            />
            <Input
              label="Country"
              placeholder="e.g. India"
              value={form.country}
              onChange={(e) => setForm({ ...form, country: e.target.value })}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-text-primary mb-1">Address</label>
            <Textarea
              placeholder="Full company address"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              rows={3}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-text-primary mb-2">Company Logo</label>
            <div className="flex items-center gap-4">
              {form.logoUrl ? (
                <div className="relative">
                  <img src={resolveFileUrl(form.logoUrl)} alt="Company Logo" className="w-20 h-20 rounded-xl object-cover border border-border" />
                  <button
                    onClick={() => setForm((prev) => ({ ...prev, logoUrl: '' }))}
                    className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-error flex items-center justify-center"
                  >
                    <X className="w-3 h-3 text-white" />
                  </button>
                </div>
              ) : (
                <label className="w-20 h-20 rounded-xl border-2 border-dashed border-border flex flex-col items-center justify-center cursor-pointer hover:border-primary/50 transition-colors">
                  <Upload className="w-5 h-5 text-text-muted mb-1" />
                  <span className="text-[10px] text-text-muted">Upload</span>
                  <input
                    type="file"
                    className="hidden"
                    accept=".png,.jpg,.jpeg,.svg,.webp"
                    onChange={async (e) => {
                      const file = e.target.files?.[0]
                      if (!file) return
                      try {
                        const up = await uploadFile(file)
                        setForm((prev) => ({ ...prev, logoUrl: up.url }))
                        toast.success('Logo uploaded')
                      } catch {
                        toast.error('Failed to upload logo')
                      }
                      e.target.value = ''
                    }}
                  />
                </label>
              )}
              {form.logoUrl && (
                <p className="text-xs text-text-muted">Click the X to remove the logo</p>
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
