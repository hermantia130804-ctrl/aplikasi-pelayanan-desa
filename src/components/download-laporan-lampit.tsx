"use client";
import { useState } from "react";

/** Tombol "Unduh PDF" — DOWNLOAD FILE PDF langsung (bukan print).
 *  Fetch dari /api/laporan-pdf yang generate PDF pakai @react-pdf/renderer. */
export function DownloadLaporanLampit() {
  const [loading, setLoading] = useState(false);
  const onClick = () => {
    setLoading(true);
    // Trigger direct file download dari API route
    const link = document.createElement("a");
    link.href = "/api/laporan-pdf";
    link.download = "laporan-lampit.pdf";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => setLoading(false), 2000);
  };
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={loading}
      className="inline-flex items-center gap-2 rounded-md bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
      title="Unduh laporan LAMPIT (PDF file, kertas legal)"
    >
      <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
        <polyline points="7 10 12 15 17 10" />
        <line x1="12" y1="15" x2="12" y2="3" />
      </svg>
      {loading ? "Mengunduh..." : "Unduh PDF"}
    </button>
  );
}
