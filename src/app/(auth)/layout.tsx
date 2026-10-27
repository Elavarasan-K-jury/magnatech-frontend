import type { CSSProperties } from 'react'
import { HeroScene } from '@/components/auth/HeroScene'
import { SplashIntro } from '@/components/auth/SplashIntro'
import { CompanyLogo, Copyright } from '@/components/Branding'

const authVars = {
  colorScheme: 'dark',
  '--color-background': '#0B0F14',
  '--color-surface': '#141A21',
  '--color-surface-muted': '#16202B',
  '--color-text-primary': '#E8E8E8',
  '--color-text-muted': '#8A94A0',
  '--color-border': '#1E2833',
  '--color-primary': '#D4AF37',
  '--color-primary-hover': '#C9A32E',
  '--color-success': '#3FB950',
  '--color-warning': '#E3B341',
  '--color-error': '#F0555C',
  '--background': '#0B0F14',
  '--foreground': '#E8E8E8',
  '--muted': '#8A94A0',
  '--border': '#1E2833',
  '--surface': '#141A21',
  '--primary': '#D4AF37',
  '--primary-hover': '#C9A32E',
} as CSSProperties

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex items-center justify-center relative" style={authVars}>
      <SplashIntro />
      <div className="absolute inset-0 overflow-hidden" aria-hidden>
        <div
          className="absolute inset-0 bg-cover bg-center bg-no-repeat"
          style={{ backgroundImage: "url('/login-bg.jpg')" }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(100deg, rgba(11,15,20,0.95) 0%, rgba(11,15,20,0.90) 42%, rgba(11,15,20,0.78) 70%, rgba(11,15,20,0.88) 100%)',
          }}
        />
        <div
          className="absolute inset-0 auth-anim"
          style={{
            background:
              'radial-gradient(800px 480px at 8% -5%, rgba(212,175,55,0.18), transparent 55%), radial-gradient(750px 520px at 100% 105%, rgba(74,144,217,0.16), transparent 55%)',
            animation: 'authOrb 18s ease-in-out infinite',
          }}
        />
        <div className="absolute inset-0 pointer-events-none" style={{ boxShadow: 'inset 0 0 260px 90px rgba(0,0,0,0.55)' }} />
        <div className="absolute top-0 left-0 right-0 h-px" style={{ background: 'linear-gradient(90deg, transparent, rgba(212,175,55,0.55), transparent)' }} />
      </div>

      <div className="relative z-10 flex w-full max-w-6xl mx-4">
        <div className="hidden lg:flex lg:w-1/2 flex-col justify-between p-12">
          <div>
            <div className="mb-8 auth-entrance" style={{ animationDelay: '1.6s' }}>
              <CompanyLogo fallback="/logo-dark-theme.png" className="h-24 w-auto max-w-full object-contain" />
            </div>
            <p className="text-lg text-text-primary font-medium leading-snug max-w-md auth-entrance" style={{ animationDelay: '1.72s' }}>
              Run your entire operation from one place — production, quality, inventory and delivery.
            </p>

            <HeroScene />
          </div>

          <Copyright className="text-xs text-text-muted mt-8 pt-5 border-t border-border/70" fallback="Drishtam" />
        </div>
        <div className="w-full lg:w-1/2 flex items-center justify-center py-12">
          <div className="w-full max-w-md">{children}</div>
        </div>
      </div>
    </div>
  )
}
