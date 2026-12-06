import type { Metadata, Viewport } from 'next';
import { IBM_Plex_Sans_Arabic, Inter } from 'next/font/google';
import './globals.css';
import { LicenseGate } from '@/components/LicenseGate';
import ClinicShell from '@/components/ClinicShell';
import PwaRegistrar from '@/components/PwaRegistrar';
import {
  LogosSplashScreen,
  MedicalThemeSync,
} from '@/components/LogosSplashAndTheme';

const ibmArabic = IBM_Plex_Sans_Arabic({
  subsets: ['arabic', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-ibm-arabic',
  display: 'swap',
});

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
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
      <body className="antialiased selection:bg-teal-600 selection:text-white">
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
