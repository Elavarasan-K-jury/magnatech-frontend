'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { changePassword } from '@/lib/api'
import { CompanyLogo, Copyright } from '@/components/Branding'
import { KeyRound, Lock, Shield } from 'lucide-react'

export default function ChangePasswordPage() {
  const router = useRouter()
  const [token, setToken] = useState('')
  const [email, setEmail] = useState('')
  const [form, setForm] = useState({ password: '', confirm: '' })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const stored = sessionStorage.getItem('passwordChangeToken') || ''
    const storedEmail = sessionStorage.getItem('passwordChangeEmail') || ''
    queueMicrotask(() => {
      setToken(stored)
      setEmail(storedEmail)
      if (!stored) setError('This password-change session has expired. Please sign in again.')
    })
  }, [])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (form.password.length < 8) {
      setError('Password must be at least 8 characters.')
      return
    }
    if (form.password !== form.confirm) {
      setError('Passwords do not match.')
      return
    }
    setLoading(true)
    try {
      await changePassword(token, form.password)
      sessionStorage.removeItem('passwordChangeToken')
      sessionStorage.removeItem('passwordChangeEmail')
      router.replace('/login')
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } } }
      setError(e?.response?.data?.message || 'Failed to change password')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="w-full">
      <div className="text-center mb-6 lg:hidden auth-entrance" style={{ animationDelay: '1.55s' }}>
        <CompanyLogo fallback="/logo-dark-theme.png" className="mx-auto h-20 w-auto max-w-full object-contain" />
      </div>

      <div
        className="relative bg-surface/85 backdrop-blur-xl rounded-3xl border border-border p-8 sm:p-10 overflow-hidden auth-entrance"
        style={{ boxShadow: '0 30px 70px -28px rgba(0,0,0,0.7), 0 0 0 1px rgba(212,175,55,0.07)', animationDelay: '1.95s' }}
      >
        <div className="absolute top-0 left-0 right-0 h-px" style={{ background: 'linear-gradient(90deg, transparent, rgba(212,175,55,0.7), transparent)' }} />
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-text-primary">Set a new password</h1>
          <p className="text-sm text-text-muted mt-1.5">
            {email ? `For ${email}. ` : ''}Your temporary password must be replaced before you can continue.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {error && (
            <div className="p-3 text-sm text-error bg-error/10 rounded-lg border border-error/30 flex items-center gap-2">
              <Shield className="w-4 h-4 shrink-0" /> {error}
            </div>
          )}

          <Input
            label="New Password"
            type="password"
            required
            autoComplete="new-password"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
          />
          <Input
            label="Confirm New Password"
            type="password"
            required
            autoComplete="new-password"
            value={form.confirm}
            onChange={(e) => setForm({ ...form, confirm: e.target.value })}
          />

          <Button type="submit" className="w-full py-3 rounded-xl text-sm font-semibold" loading={loading} disabled={!token}>
            <KeyRound className="w-4 h-4 mr-2" /> Change Password
          </Button>

          <button
            type="button"
            onClick={() => router.replace('/login')}
            className="w-full text-xs text-text-muted hover:text-text-primary transition-colors flex items-center justify-center gap-1.5"
          >
            <Lock className="w-3 h-3" /> Back to sign in
          </button>
        </form>
      </div>

      <Copyright
        className="text-center text-xs text-text-muted mt-6 lg:hidden auth-entrance"
        style={{ animationDelay: '2.1s' }}
        fallback="Drishtam"
      />
    </div>
  )
}
