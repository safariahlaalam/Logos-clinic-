// src/components/PwaRegistrar.tsx
"use client";

import { useEffect } from "react";

// Licensing is enforced server-side by /api/license (see LicenseGate);
// this component only registers the offline service worker.
export default function PwaRegistrar() {
  useEffect(() => {
    if (typeof window === "undefined") return;

    if ("serviceWorker" in window.navigator) {
      window.navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .catch(() => {
          // تجاهل في حال عدم دعم Service Worker في وضع التصفح الخاص
        });
    }
  }, []);

  return null;
}
