import type { Metadata } from 'next'
import { Providers } from '@/components/Providers'
import './globals.css'

export const metadata: Metadata = {
  title: 'Aerospace ERP',
  description: 'Aerospace ERP Management System',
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

const disableAutofill = `
(function() {
  function disable(el) {
    if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
      el.setAttribute('autocomplete', 'off');
      el.setAttribute('data-lpignore', 'true');
      el.setAttribute('data-form-type', 'other');
    }
    if (el.tagName === 'FORM') {
      el.setAttribute('autocomplete', 'off');
    }
  }
  document.addEventListener('DOMContentLoaded', function() {
    document.querySelectorAll('input, textarea, form').forEach(disable);
  });
  new MutationObserver(function(mutations) {
    mutations.forEach(function(m) {
      m.addedNodes.forEach(function(n) {
        if (n.nodeType === 1) {
          disable(n);
          if (n.querySelectorAll) {
            n.querySelectorAll('input, textarea, form').forEach(disable);
          }
        }
      });
    });
  }).observe(document.body, { childList: true, subtree: true });
})()
`

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full" suppressHydrationWarning>
      <body className="h-full bg-background text-text-primary">
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <script dangerouslySetInnerHTML={{ __html: disableAutofill }} />
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
