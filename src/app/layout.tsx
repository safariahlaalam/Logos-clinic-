import type { Metadata } from 'next';
import Script from 'next/script';
import './globals.css';

export const metadata: Metadata = {
  title: 'Logos Clinic | نظام إدارة العيادات التخصصية بالذكاء الاصطناعي',
  description:
    'نظام متكامل لإدارة العيادات التخصصية في العراق مع التقرير الصوتي الذكي، التشريح ثلاثي الأبعاد، والتحليلات المالية.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ar" dir="rtl">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased selection:bg-teal-600 selection:text-white">
        {children}
        {/* تحميل محرك بايثون Pyodide في الخلفية للتحليلات المالية */}
        <Script
          src="https://cdn.jsdelivr.net/pyodide/v0.26.4/full/pyodide.js"
          strategy="lazyOnload"
        />
      </body>
    </html>
  );
}
