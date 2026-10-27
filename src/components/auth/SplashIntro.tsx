import { Fragment } from 'react'
import { CompanyLogo } from '@/components/Branding'

const WORDS = ['PRODUCTION', 'QUALITY', 'INVENTORY', 'DELIVERY']

export function SplashIntro() {
  return (
    <div className="splash-intro" aria-hidden="true">
      <div className="splash-content">
        <div className="splash-logo-wrap">
          <span className="splash-halo" />
          <CompanyLogo
            fallback="/logo-dark-theme.png"
            alt=""
            draggable={false}
            className="relative h-24 sm:h-28 w-auto max-w-[80vw] object-contain select-none"
          />
          <span className="splash-shine" />
        </div>
        <span className="splash-divider" />
        <div className="splash-words">
          {WORDS.map((w, i) => (
            <Fragment key={w}>
              {i > 0 && (
                <i style={{ animationDelay: `${0.9 + i * 0.1}s` }}>&middot;</i>
              )}
              <span style={{ animationDelay: `${0.95 + i * 0.1}s` }}>{w}</span>
            </Fragment>
          ))}
        </div>
      </div>
      <span className="splash-flash" />
    </div>
  )
}
