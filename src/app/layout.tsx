// src/app/layout.tsx
import type { Metadata, Viewport } from "next";
import { Cairo } from "next/font/google";
import "./globals.css";

const cairo = Cairo({
  subsets: ["arabic", "latin"],
  weight: ["400", "600", "700", "800"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Logos Clinic — Medical AI Assistant",
  description: "نظام إدارة العيادات الذكي بالذكاء الاصطناعي من الجيل الجديد",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Logos Clinic",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: "#236B58",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ar" dir="rtl">
      <body className={`${cairo.className} antialiased bg-[#F4F7F5] text-[#1E2925]`}>
        {children}
      </body>
    </html>
  );
}
