import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Aerospace ERP',
  description: 'Aerospace ERP Management System',
}

const themeScript = `
(function() {
  var key = 'theme-mode';
  var mode = 'light';
  try {
    mode = localStorage.getItem(key) || 'light';
  } catch(e) {}
  if (mode === 'system') {
    mode = 'light';
  }
  document.documentElement.setAttribute('data-theme', mode);
})()
`

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full" suppressHydrationWarning>
      <body className="h-full bg-background text-text-primary">
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        {children}
      </body>
    </html>
  )
}
