import type { Metadata, Viewport } from 'next';
import { IBM_Plex_Sans_Arabic, Inter } from 'next/font/google';
import './globals.css';
import '@/styles/glass-tokens.css';
import '@/styles/glass-ui.css';
import { motionCssText } from '@/lib/ui/motion';
import { PressFeedback } from '@/components/ui/glass/PressFeedback';
import { LicenseGate } from '@/components/LicenseGate';
import ClinicShell from '@/components/ClinicShell';
import PwaRegistrar from '@/components/PwaRegistrar';
import {
  LogosSplashScreen,
  MedicalThemeSync,
} from '@/components/LogosSplashAndTheme';

const ibmArabic = IBM_Plex_Sans_Arabic({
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
  title: 'LOGOS Clinic | From logos software services',
  description:
    'منصة LOGOS Clinic السريرية المتكاملة لإدارة العيادات والمراكز الطبية — From logos software services',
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
  themeColor: '#0d9488',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ar"
      dir="rtl"
      className={`${ibmArabic.variable} ${inter.variable}`}
      suppressHydrationWarning
    >
      <head>
        {/* Motion tokens from src/lib/ui/motion.ts (single source of timings and springs). */}
        <style id="logos-motion" dangerouslySetInnerHTML={{ __html: motionCssText() }} />
      </head>
      <body className="antialiased selection:bg-[var(--clinic-accent)] selection:text-white">
        <PressFeedback />
        <PwaRegistrar />
        <MedicalThemeSync />
        <LogosSplashScreen language="ar" />
        <LicenseGate>
          <ClinicShell>{children}</ClinicShell>
        </LicenseGate>
      </body>
    </html>
  );
}
