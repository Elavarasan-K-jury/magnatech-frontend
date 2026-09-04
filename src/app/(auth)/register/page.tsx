import Link from 'next/link'

export default function RegisterPage() {
  return (
    <div className="w-full">
      <div className="bg-surface rounded-2xl shadow-sm border border-border p-8 text-center">
        <h1 className="text-xl font-bold text-text-primary">Registration unavailable</h1>
        <p className="text-sm text-text-muted mt-2">
          Self-service registration is not enabled. Please contact your administrator to create an account.
        </p>
        <Link
          href="/login"
          className="inline-block mt-6 px-4 py-2 text-sm font-medium rounded-lg bg-primary text-white hover:bg-primary-hover transition-colors"
        >
          Back to sign in
        </Link>
      </div>
    </div>
  )
}