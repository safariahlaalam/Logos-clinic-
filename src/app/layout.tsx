import type { Metadata, Viewport } from 'next';
import { Alexandria, Changa, Manrope, Readex_Pro, Reem_Kufi } from 'next/font/google';
import './globals.css';
import '@/styles/glass-tokens.css';
import '@/styles/glass-ui.css';
import '@/styles/calendar.css';
import '@/styles/interface-styles.css';
import { HoverTips } from '@/components/ui/HoverTips';
import { motionCssText } from '@/lib/ui/motion';
import { PressFeedback } from '@/components/ui/glass/PressFeedback';
import { LicenseGate } from '@/components/LicenseGate';
import ClinicShell from '@/components/ClinicShell';
import PwaRegistrar from '@/components/PwaRegistrar';
import {
  LogosSplashScreen,
  MedicalThemeSync,
} from '@/components/LogosSplashAndTheme';

// Geometric pair: Manrope for Latin text and figures, Readex Pro for Arabic.
const display = Manrope({
  subsets: ['latin'],
  variable: '--font-display',
  display: 'swap',
});

const arabic = Readex_Pro({
  subsets: ['arabic', 'latin'],
  variable: '--font-arabic',
  display: 'swap',
});

// Typefaces of the interface styles (Settings → Appearance); bundled with the app, so they work offline.
const styleAlexandria = Alexandria({ subsets: ['arabic', 'latin'], variable: '--font-alexandria', display: 'swap' });
const styleChanga = Changa({ subsets: ['arabic', 'latin'], variable: '--font-changa', display: 'swap' });
const styleReemKufi = Reem_Kufi({ subsets: ['arabic', 'latin'], variable: '--font-reem', display: 'swap' });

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
      className={`${display.variable} ${arabic.variable} ${styleAlexandria.variable} ${styleChanga.variable} ${styleReemKufi.variable}`}
      suppressHydrationWarning
    >
      <head>
        {/* Motion tokens from src/lib/ui/motion.ts (single source of timings and springs). */}
        <style id="logos-motion" dangerouslySetInnerHTML={{ __html: motionCssText() }} />
      </head>
      <body className="antialiased selection:bg-[var(--clinic-accent)] selection:text-white">
        <PressFeedback />
        <HoverTips />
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
