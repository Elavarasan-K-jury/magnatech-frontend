'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/Button'
import { useAuthStore } from '@/store/authStore'
import { login, otpLogin, otpSend } from '@/lib/api'
import { LogIn, KeyRound, Mail, Lock, Shield, Send } from 'lucide-react'

const SUPER_ADMIN_EMAIL = 'sanjay.m@jurysoft.com'

export default function LoginPage() {
  const router = useRouter()
  const setAuth = useAuthStore((s) => s.setAuth)
  const [mode, setMode] = useState<'password' | 'otp'>('password')
  const [loading, setLoading] = useState(false)
  const [sendingOtp, setSendingOtp] = useState(false)
  const [otpSent, setOtpSent] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState({ email: SUPER_ADMIN_EMAIL, password: '', otp: '' })

  async function handleSendOtp() {
    if (!form.email) return
    setError('')
    setSendingOtp(true)
    try {
      await otpSend(form.email)
      setOtpSent(true)
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Failed to send OTP'
      setError(msg)
    } finally {
      setSendingOtp(false)
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const result = mode === 'password'
        ? await login(form.email, form.password)
        : await otpLogin(form.email, form.otp)
      setAuth(result)
      router.push('/dashboard')
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Login failed'
      setError(msg)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="w-full">
      <div className="text-center mb-8 lg:hidden">
        <h1 className="text-xl font-bold text-text-primary">Aerospace ERP</h1>
        <p className="text-sm text-text-muted mt-1">Sign in to your account</p>
      </div>

      <div className="bg-surface rounded-2xl shadow-sm border border-border p-8">
        <div className="hidden lg:block mb-8">
          <h1 className="text-2xl font-bold text-text-primary">Welcome back</h1>
          <p className="text-sm text-text-muted mt-1">Sign in to your account to continue</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {error && (
            <div className="p-3 text-sm text-error bg-error/10 rounded-lg border border-error/30 flex items-center gap-2">
              <span>⚠</span> {error}
            </div>
          )}

          {otpSent && (
            <div className="p-3 text-sm text-success bg-success/10 rounded-lg border border-success/30 flex items-center gap-2">
              <span>✓</span> OTP sent to {form.email}
            </div>
          )}

          <div className="space-y-1">
            <label htmlFor="email" className="block text-sm font-medium text-text-muted">Email</label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
              <input
                id="email" type="email" required
                className="block w-full pl-10 pr-3 py-2.5 bg-background border border-border rounded-lg text-sm text-text-primary placeholder:text-text-muted focus:border-primary focus:ring-1 focus:ring-primary transition-colors"
                placeholder="you@company.com"
                value={form.email}
                onChange={(e) => { setForm({ ...form, email: e.target.value }); setOtpSent(false) }}
              />
            </div>
          </div>

          {mode === 'password' ? (
            <div className="space-y-1">
              <label htmlFor="password" className="block text-sm font-medium text-text-muted">Password</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
                <input
                  id="password" type="password" required
                  className="block w-full pl-10 pr-3 py-2.5 bg-background border border-border rounded-lg text-sm text-text-primary placeholder:text-text-muted focus:border-primary focus:ring-1 focus:ring-primary transition-colors"
                  placeholder="Enter your password"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                />
              </div>
            </div>
          ) : (
            <div className="space-y-1">
              <label htmlFor="otp" className="block text-sm font-medium text-text-muted">OTP Code</label>
              <div className="relative">
                <Shield className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
                <input
                  id="otp" type="text" required maxLength={6}
                  className="block w-full pl-10 pr-3 py-2.5 bg-background border border-border rounded-lg text-sm text-text-primary placeholder:text-text-muted tracking-widest text-center text-lg font-semibold focus:border-primary focus:ring-1 focus:ring-primary transition-colors"
                  placeholder="282828"
                  value={form.otp}
                  onChange={(e) => setForm({ ...form, otp: e.target.value })}
                />
              </div>
            </div>
          )}

          {mode === 'otp' && (
            <Button type="button" variant="secondary" className="w-full py-2.5" loading={sendingOtp} onClick={handleSendOtp}>
              <Send className="w-4 h-4 mr-2" />
              {otpSent ? 'Resend OTP' : 'Send OTP'}
            </Button>
          )}

          <Button type="submit" className="w-full py-2.5" loading={loading}>
            {mode === 'password' ? <LogIn className="w-4 h-4 mr-2" /> : <KeyRound className="w-4 h-4 mr-2" />}
            {mode === 'password' ? 'Sign In' : 'Verify OTP'}
          </Button>

          <button
            type="button"
            onClick={() => { setMode(mode === 'password' ? 'otp' : 'password'); setError(''); setOtpSent(false) }}
            className="w-full text-sm text-primary hover:text-primary-hover text-center flex items-center justify-center gap-1 transition-colors"
          >
            {mode === 'password' ? (
              <>Use OTP instead <KeyRound className="w-3.5 h-3.5" /></>
            ) : (
              <>Use password instead <Lock className="w-3.5 h-3.5" /></>
            )}
          </button>
        </form>
      </div>
    </div>
  )
}
