"use client";
import { useEffect } from "react";

/** Trigger window.print() otomatis saat halaman dibuka (sedikit delay supaya render selesai). */
export function PrintOnLoad() {
  useEffect(() => {
    const t = setTimeout(() => { try { window.print(); } catch {} }, 400);
    return () => clearTimeout(t);
  }, []);
  return null;
}
