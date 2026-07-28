'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Textarea } from '@/components/ui/Textarea'
import { Card, CardHeader, CardContent } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { AvatarCropModal } from '@/components/ui/AvatarCropModal'
import { useAuthStore } from '@/store/authStore'
import { getMe, updateMe, uploadAvatar } from '@/lib/api'
import type { User } from '@/types'
import { Camera, Save } from 'lucide-react'

export default function ProfilePage() {
  const router = useRouter()
  const userFromStore = useAuthStore((s) => s.user)
  const accessToken = useAuthStore((s) => s.accessToken)

  const [profile, setProfile] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [avatarUploading, setAvatarUploading] = useState(false)
  const [cropModal, setCropModal] = useState<{ open: boolean; imageUrl: string }>({ open: false, imageUrl: '' })
  const pendingFileRef = useRef<File | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    employeeCode: '',
    dateOfBirth: '',
    aboutMe: '',
  })

  useEffect(() => {
    if (!accessToken) {
      router.push('/login')
      return
    }
    getMe()
      .then((u) => {
        setProfile(u)
        setForm({
          firstName: u.firstName,
          lastName: u.lastName,
          employeeCode: u.employeeCode || '',
          dateOfBirth: u.dateOfBirth || '',
          aboutMe: u.aboutMe || '',
        })
        setLoading(false)
      })
      .catch(() => router.push('/login'))
  }, [accessToken, router])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setSuccess('')
    setSaving(true)
    try {
      const payload: Record<string, string | undefined> = {}
      if (form.firstName !== profile?.firstName) payload.firstName = form.firstName
      if (form.lastName !== profile?.lastName) payload.lastName = form.lastName
      if ((form.employeeCode || null) !== (profile?.employeeCode || null)) payload.employeeCode = form.employeeCode || undefined
      if ((form.dateOfBirth || null) !== (profile?.dateOfBirth || null)) payload.dateOfBirth = form.dateOfBirth || undefined
      if ((form.aboutMe || null) !== (profile?.aboutMe || null)) payload.aboutMe = form.aboutMe || undefined

      if (Object.keys(payload).length === 0) {
        setSuccess('No changes to save')
        setSaving(false)
        return
      }

      const updated = await updateMe(payload)
      setProfile(updated)
      useAuthStore.getState().setAuth({
        accessToken: accessToken!,
        refreshToken: useAuthStore.getState().refreshToken!,
        user: updated,
      })
      setSuccess('Profile updated successfully')
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Failed to update profile'
      setError(msg)
    } finally {
      setSaving(false)
    }
  }

  async function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    pendingFileRef.current = file
    setCropModal({ open: true, imageUrl: URL.createObjectURL(file) })
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  async function handleCropConfirm(blob: Blob) {
    setAvatarUploading(true)
    setError('')
    try {
      const ext = pendingFileRef.current?.name.split('.').pop() || 'jpg'
      const result = await uploadAvatar(blob, `avatar.${ext}`)
      const avatarUrl = `http://localhost:4000/api/v1/files/${result.key}`
      const updated = await updateMe({ avatarUrl })
      setProfile(updated)
      useAuthStore.getState().setAuth({
        accessToken: accessToken!,
        refreshToken: useAuthStore.getState().refreshToken!,
        user: updated,
      })
      setCropModal({ open: false, imageUrl: '' })
    } catch {
      setError('Failed to upload avatar')
    } finally {
      setAvatarUploading(false)
    }
  }

  if (loading) return <div className="text-text-muted">Loading...</div>
  if (!profile) return <div className="text-error">Profile not found</div>

  const initials = `${profile.firstName.charAt(0)}${profile.lastName.charAt(0)}`.toUpperCase()

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <h2 className="text-base font-bold text-text-primary">My Profile</h2>

      {error && (
        <div className="p-3 text-xs text-error bg-error/10 rounded-lg border border-error/30">{error}</div>
      )}
      {success && (
        <div className="p-3 text-xs text-success bg-success/15 rounded-lg border border-success/30">{success}</div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="md:col-span-1">
          <CardContent className="flex flex-col items-center py-6">
            <div className="relative group mb-4">
              {profile.avatarUrl ? (
                <img
                  src={profile.avatarUrl}
                  alt="Profile"
                  className="w-24 h-24 rounded-full object-cover border-2 border-border"
                />
              ) : (
                <div className="w-24 h-24 rounded-full bg-secondary/20 flex items-center justify-center text-2xl font-bold text-secondary border-2 border-border">
                  {initials}
                </div>
              )}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={avatarUploading}
                className="absolute bottom-0 right-0 w-8 h-8 bg-primary text-background rounded-full flex items-center justify-center shadow-md hover:bg-primary-hover transition-colors disabled:opacity-50"
              >
                <Camera className="w-4 h-4" />
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleFileSelected}
              />
            </div>
            <h3 className="text-sm font-semibold text-text-primary">{profile.firstName} {profile.lastName}</h3>
            <p className="text-xs text-text-muted">{profile.role?.name || profile.roleSlug}</p>
            <p className="text-xs text-text-muted">{profile.department?.name || '-'}</p>
            <Badge variant={profile.isActive ? 'success' : 'danger'} className="mt-2">
              {profile.isActive ? 'Active' : 'Inactive'}
            </Badge>
          </CardContent>
        </Card>

        <Card className="md:col-span-2">
          <CardHeader><h3 className="font-medium text-text-primary">Details</h3></CardHeader>
          <CardContent>
            <table className="w-full text-xs">
              <tbody>
                {[
                  ['Email', profile.email],
                  ['Employee Code', profile.employeeCode || '-'],
                  ['Department', profile.department?.name || '-'],
                  ['Role', profile.role?.name || '-'],
                  ['Verified', profile.isVerified ? 'Yes' : 'No'],
                  ['Last Login', profile.lastLoginAt ? new Date(profile.lastLoginAt).toLocaleString() : 'Never'],
                  ['Member Since', profile.createdAt ? new Date(profile.createdAt).toLocaleDateString() : '-'],
                ].map(([label, value]) => (
                  <tr key={label as string} className="border-b border-border last:border-b-0">
                    <td className="py-2 pr-4 text-text-muted whitespace-nowrap w-32 align-top">{label as string}</td>
                    <td className="py-2 text-text-primary break-all">{value as string}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><h3 className="font-medium text-text-primary">Edit Profile</h3></CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Input label="First Name" value={form.firstName}
                onChange={e => setForm({ ...form, firstName: e.target.value })} />
              <Input label="Last Name" value={form.lastName}
                onChange={e => setForm({ ...form, lastName: e.target.value })} />
            </div>
            <Input label="Employee Code" value={form.employeeCode}
              onChange={e => setForm({ ...form, employeeCode: e.target.value })} />
            <Input label="Date of Birth" type="date" value={form.dateOfBirth}
              onChange={e => setForm({ ...form, dateOfBirth: e.target.value })} />
            <Textarea label="About Me" rows={4} maxLength={1000} value={form.aboutMe}
              onChange={e => setForm({ ...form, aboutMe: e.target.value })} placeholder="Tell us about yourself..." />
            <Button type="submit" loading={saving}><Save className="w-4 h-4 mr-2" /> Save Changes</Button>
          </form>
        </CardContent>
      </Card>

      <AvatarCropModal
        open={cropModal.open}
        imageUrl={cropModal.imageUrl}
        onCancel={() => { setCropModal({ open: false, imageUrl: '' }); setAvatarUploading(false) }}
        onConfirm={handleCropConfirm}
      />
    </div>
  )
}
