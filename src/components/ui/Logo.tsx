export function Logo({ className = 'w-full' }: { className?: string }) {
  return (
    <span className={`inline-block relative ${className}`}>
      <img
        src="/jury-aero.png"
        alt="Jury Aero"
        className="h-full w-auto hidden logo-theme-dark"
      />
      <img
        src="/logo-white-theme.png"
        alt="Jury Aero"
        className="h-full w-auto hidden logo-theme-light"
      />
    </span>
  )
}
