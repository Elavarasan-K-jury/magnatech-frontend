'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/Button'
import { useAuthStore } from '@/store/authStore'
import { isLicenseCode } from '@/store/licenseStore'
import { login, otpLogin, otpSend } from '@/lib/api'
import { CompanyLogo, Copyright } from '@/components/Branding'
import { LogIn, KeyRound, Mail, Lock, Shield, Send, Eye, EyeOff } from 'lucide-react'

export default function LoginPage() {
  const router = useRouter()
  const setAuth = useAuthStore((s) => s.setAuth)
  const [mode, setMode] = useState<'password' | 'otp'>('password')
  const [loading, setLoading] = useState(false)
  const [sendingOtp, setSendingOtp] = useState(false)
  const [otpSent, setOtpSent] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState({ email: '', password: '', otp: '' })

  function switchMode(next: 'password' | 'otp') {
    setMode(next)
    setError('')
    setOtpSent(false)
  }

  async function handleSendOtp() {
    if (!form.email) return
    setError('')
    setSendingOtp(true)
    try {
      await otpSend(form.email)
      setOtpSent(true)
    } catch (err: unknown) {
      const e = err as { response?: { data?: { code?: string; message?: string } } }
      // Licence blocks are not a form error — they own the whole screen.
      if (isLicenseCode(e?.response?.data?.code)) {
        router.push('/license')
        return
      }
      setError(e?.response?.data?.message || 'Failed to send OTP')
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
      if ('changeToken' in result) {
        sessionStorage.setItem('passwordChangeToken', result.changeToken)
        sessionStorage.setItem('passwordChangeEmail', result.user.email || form.email)
        router.push('/change-password')
        return
      }
      setAuth(result)
      router.push('/dashboard')
    } catch (err: unknown) {
      const e = err as { response?: { data?: { code?: string; message?: string } } }
      // Expired/revoked/suspended/unavailable/seat/feature → status page,
      // never "Login failed" (licence.md #19).
      if (isLicenseCode(e?.response?.data?.code)) {
        router.push('/license')
        return
      }
      setError(e?.response?.data?.message || 'Login failed')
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
        <div className="absolute top-0 inset-x-0 h-px overflow-hidden">
          <div
            className="absolute inset-y-0 w-40 auth-anim"
            style={{
              background: 'linear-gradient(90deg, transparent, rgba(255,225,130,0.95), transparent)',
              animation: 'authSheen 4.5s linear infinite',
            }}
          />
        </div>
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-text-primary">Welcome back</h1>
          <p className="text-sm text-text-muted mt-1.5">Sign in to your account to continue</p>
        </div>

        <div className="flex p-1 mb-7 rounded-xl bg-surface-muted border border-border">
          {(['password', 'otp'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => switchMode(m)}
              className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-colors flex items-center justify-center gap-1.5 ${
                mode === m ? 'bg-primary text-background shadow-sm' : 'text-text-muted hover:text-text-primary'
              }`}
            >
              {m === 'password' ? <Lock className="w-3.5 h-3.5" /> : <KeyRound className="w-3.5 h-3.5" />}
              {m === 'password' ? 'Password' : 'OTP'}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {error && (
            <div className="p-3 text-sm text-error bg-error/10 rounded-lg border border-error/30 flex items-center gap-2">
              <Shield className="w-4 h-4 shrink-0" /> {error}
            </div>
          )}

          {otpSent && (
            <div className="p-3 text-sm text-success bg-success/10 rounded-lg border border-success/30 flex items-center gap-2">
              <Shield className="w-4 h-4 shrink-0" /> OTP sent to {form.email}
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="email" className="block text-xs font-semibold uppercase tracking-wide text-text-muted">Email</label>
            <div className="relative">
              <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
              <input
                id="email" type="email" required autoComplete="off"
                className="block w-full pl-11 pr-3 py-3 bg-background border border-border rounded-xl text-sm text-text-primary placeholder:text-text-muted focus:border-primary focus:ring-2 focus:ring-primary/25 transition-all"
                placeholder="you@company.com"
                value={form.email}
                onChange={(e) => { setForm({ ...form, email: e.target.value }); setOtpSent(false) }}
              />
            </div>
          </div>

          {mode === 'password' ? (
            <div className="space-y-1.5">
              <label htmlFor="password" className="block text-xs font-semibold uppercase tracking-wide text-text-muted">Password</label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
                <input
                  id="password" type={showPassword ? 'text' : 'password'} required autoComplete="off"
                  className="block w-full pl-11 pr-11 py-3 bg-background border border-border rounded-xl text-sm text-text-primary placeholder:text-text-muted focus:border-primary focus:ring-2 focus:ring-primary/25 transition-all"
                  placeholder="Enter your password"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary transition-colors"
                  tabIndex={-1}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              <label htmlFor="otp" className="block text-xs font-semibold uppercase tracking-wide text-text-muted">OTP Code</label>
              <div className="relative">
                <Shield className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
                <input
                  id="otp" type="text" required maxLength={6} autoComplete="off"
                  className="block w-full pl-11 pr-3 py-3 bg-background border border-border rounded-xl text-sm text-text-primary placeholder:text-text-muted tracking-[0.4em] text-center text-lg font-semibold focus:border-primary focus:ring-2 focus:ring-primary/25 transition-all"
                  placeholder="000000"
                  value={form.otp}
                  onChange={(e) => setForm({ ...form, otp: e.target.value })}
                />
              </div>
            </div>
          )}

          {mode === 'otp' && (
            <Button type="button" variant="secondary" className="w-full py-3 rounded-xl" loading={sendingOtp} onClick={handleSendOtp}>
              <Send className="w-4 h-4 mr-2" />
              {otpSent ? 'Resend OTP' : 'Send OTP'}
            </Button>
          )}

          <Button type="submit" className="w-full py-3 rounded-xl text-sm font-semibold" loading={loading}>
            {mode === 'password' ? <LogIn className="w-4 h-4 mr-2" /> : <KeyRound className="w-4 h-4 mr-2" />}
            {mode === 'password' ? 'Sign In' : 'Verify OTP'}
          </Button>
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
