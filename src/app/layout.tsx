import type { Metadata } from 'next'
import { Providers } from '@/components/Providers'
import { AutofillGuard } from '@/components/AutofillGuard'
import { NumberInputWheelGuard } from '@/components/NumberInputWheelGuard'
import { BrandingHead } from '@/components/Branding'
import './globals.css'

export const metadata: Metadata = {
  title: 'ERP',
  description: 'ERP Operations Management',
  other: {
    'autocomplete': 'off',
  },
}

const themeScript = `
(function() {
  var modeKey = 'theme-mode';
  var colorKey = 'theme-color';
  var mode = 'light';
  var color = 'gold';
  try {
    mode = localStorage.getItem(modeKey) || 'light';
    color = localStorage.getItem(colorKey) || 'gold';
  } catch(e) {}
  if (mode === 'system') mode = 'light';
  document.documentElement.setAttribute('data-theme', mode);
  document.documentElement.setAttribute('data-color', color);
})()
`

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full" suppressHydrationWarning>
      <body className="h-full bg-background text-text-primary">
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <AutofillGuard />
        <NumberInputWheelGuard />
        <BrandingHead />
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
