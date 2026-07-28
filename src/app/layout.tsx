import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Aerospace ERP',
  description: 'Aerospace ERP Management System',
}

const themeScript = `
(function() {
  var key = 'theme-mode';
  var mode = localStorage.getItem(key) || 'dark';
  var effective = mode === 'system'
    ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
    : mode;
  document.documentElement.setAttribute('data-theme', effective);
})()
`

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="h-full bg-background text-text-primary">{children}</body>
    </html>
  )
}
