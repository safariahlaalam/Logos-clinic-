import type { Metadata, Viewport } from 'next';
import './globals.css';
import { LicenseGate } from '@/components/LicenseGate';
import ClinicShell from '@/components/ClinicShell';
import {
  LogosSplashScreen,
  MedicalThemeSync,
} from '@/components/LogosSplashAndTheme';

export const metadata: Metadata = {
  title: 'logos clinic | From logos software services',
  description:
    'منصة logos clinic السريرية المتكاملة لإدارة العيادات والمراكز الطبية — From logos software services',
  icons: {
    icon: '/icon.svg',
    apple: '/icon.svg',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#050505',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <body className="antialiased selection:bg-teal-600 selection:text-white">
        <MedicalThemeSync />
        <LogosSplashScreen language="ar" />
        <LicenseGate>
          <ClinicShell>{children}</ClinicShell>
        </LicenseGate>
      </body>
    </html>
  );
}
