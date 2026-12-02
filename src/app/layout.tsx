// src/app/layout.tsx
import type { Metadata, Viewport } from 'next';
import Script from 'next/script';
import { IBM_Plex_Sans_Arabic, Inter } from 'next/font/google';
import './globals.css';

const ibmPlexArabic = IBM_Plex_Sans_Arabic({
  subsets: ['arabic', 'latin'],
  weight: ['300', '400', '500', '600', '700'],
  variable: '--font-ibm-arabic',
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
    'Modern specialty clinic management and clinical documentation platform with LOGOS Clinical Assistant, medication safety engine, anatomical visualization, pediatric visual education, and clinical printing.',
  manifest: '/manifest.json',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F7F9F8' },
    { media: '(prefers-color-scheme: dark)', color: '#0B1220' },
  ],
};

// NOTE: string built without template literals to avoid backtick issues
const themeAndLocaleInitScript =
  "(function() {" +
  "try {" +
  "var savedTheme = localStorage.getItem('logos_theme_mode');" +
  "var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;" +
  "if (savedTheme === 'dark' || (savedTheme === 'system' && prefersDark)) {" +
  "document.documentElement.classList.add('dark');" +
  "} else {" +
  "document.documentElement.classList.remove('dark');" +
  "}" +
  "var savedLang = localStorage.getItem('logos_ui_lang');" +
  "if (savedLang === 'en') {" +
  "document.documentElement.lang = 'en';" +
  "document.documentElement.dir = 'ltr';" +
  "} else {" +
  "document.documentElement.lang = 'ar';" +
  "document.documentElement.dir = 'rtl';" +
  "}" +
  "} catch (e) {}" +
  "})();";

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ar"
      dir="rtl"
      suppressHydrationWarning
      className={`${ibmPlexArabic.variable} ${inter.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeAndLocaleInitScript }} />
      </head>
      <body className="min-h-screen bg-clinic-canvas text-clinic-ink antialiased selection:bg-teal-600/15 selection:text-clinic-ink">
        {children}
        {/* Lazy-loaded Pyodide runtime for local financial analytics */}
        <Script
          src="https://cdn.jsdelivr.net/pyodide/v0.26.4/full/pyodide.js"
          strategy="lazyOnload"
        />
      </body>
    </html>
  );
}
