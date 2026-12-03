import type { Metadata, Viewport } from 'next';
import Script from 'next/script';
import {
  IBM_Plex_Sans_Arabic,
  Cairo,
  Tajawal,
  Inter,
} from 'next/font/google';
import './globals.css';
import ClinicShell from '@/components/ClinicShell';

const ibmPlexArabic = IBM_Plex_Sans_Arabic({
  subsets: ['arabic', 'latin'],
  weight: ['300', '400', '500', '600', '700'],
  variable: '--font-ibm-arabic',
  display: 'swap',
});

const cairo = Cairo({
  subsets: ['arabic', 'latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-cairo',
  display: 'swap',
});

const tajawal = Tajawal({
  subsets: ['arabic', 'latin'],
  weight: ['400', '500', '700'],
  variable: '--font-tajawal',
  display: 'swap',
});

const inter = Inter({
  subsets: ['latin'],
  weight: ['300', '400', '500', '600', '700'],
  variable: '--font-inter',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'LOGOS Clinic | Precision Clinical Workspace & EMR',
  description:
    'Modern specialty clinic management and clinical documentation platform with interactive LOGOS AI Copilot, medication safety engine, high-resolution 3D anatomical studio, pediatric suite, and clinical print studio.',
  manifest: '/manifest.json',
  icons: {
    icon: [{ url: '/icon.svg', type: 'image/svg+xml' }],
    shortcut: '/icon.svg',
    apple: '/icon.svg',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F7F9F8' },
    { media: '(prefers-color-scheme: dark)', color: '#0B1220' },
  ],
};

const themeLocaleAndSwInitScript = `
(function() {
  try {
    var savedTheme = localStorage.getItem('logos_theme_mode');
    var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    if (savedTheme === 'dark' || (savedTheme === 'system' && prefersDark)) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    var savedLang = localStorage.getItem('logos_ui_lang');
    if (savedLang === 'en') {
      document.documentElement.lang = 'en';
      document.documentElement.dir = 'ltr';
    } else {
      document.documentElement.lang = 'ar';
      document.documentElement.dir = 'rtl';
    }
    if ('serviceWorker' in navigator && window.location.protocol === 'https:' || window.location.hostname === 'localhost') {
      window.addEventListener('load', function() {
        navigator.serviceWorker.register('/sw.js').catch(function() {});
      });
    }
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const fontClasses = [
    ibmPlexArabic.variable,
    cairo.variable,
    tajawal.variable,
    inter.variable,
  ].join(' ');

  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning className={fontClasses}>
      <head>
        <script
          dangerouslySetInnerHTML={{ __html: themeLocaleAndSwInitScript }}
        />
      </head>
      <body className="min-h-screen bg-clinic-canvas font-sans text-clinic-ink antialiased selection:bg-teal-600/15 selection:text-clinic-ink">
        <ClinicShell>{children}</ClinicShell>
        <Script
          src="https://cdn.jsdelivr.net/pyodide/v0.26.4/full/pyodide.js"
          strategy="lazyOnload"
        />
      </body>
    </html>
  );
}
