// src/components/PwaRegistrar.tsx
"use client";

import { useEffect } from "react";
import { isDeviceRemotelyWiped } from "@/lib/license-guard";

export default function PwaRegistrar() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (isDeviceRemotelyWiped()) return;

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
