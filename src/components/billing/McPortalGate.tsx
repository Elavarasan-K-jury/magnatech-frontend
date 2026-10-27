'use client'

import { useState, type FormEvent } from 'react'
import { CreditCard, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Card, CardContent } from '@/components/ui/Card'
import { useMcPortalStore } from '@/store/mcPortalStore'

/**
 * Sign-in for the MC billing portal (Milestone N). A separate account from
 * the ERP login — issued by the vendor; gates subscriptions, renewals and
 * invoices on the Billing page.
 */
export function McPortalGate() {
  const login = useMcPortalStore((state) => state.login)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await login(email, password)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="mx-auto mt-6 max-w-md">
      <CardContent className="p-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary">
            <CreditCard className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-semibold text-text-primary">Billing portal</h1>
            <p className="text-xs text-text-muted">Master Controller account</p>
          </div>
        </div>

        <p className="mt-4 flex items-start gap-2 rounded-lg bg-surface-muted px-3 py-2 text-xs leading-relaxed text-text-muted">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" />
          Sign in with the billing account issued by your vendor — separate from
          your ERP password — to manage subscriptions, renewals and invoices.
        </p>

        <form onSubmit={submit} className="mt-4 space-y-3">
          <Input
            label="Email"
            type="email"
            required
            autoComplete="username"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <Input
            label="Password"
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          {error && <p className="text-sm text-error">{error}</p>}
          <Button type="submit" loading={busy} className="w-full">
            Sign in
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
