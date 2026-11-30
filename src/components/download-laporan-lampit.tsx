"use client";
import { useState } from "react";

/** Tombol "Download PDF" — buka print page di tab baru.
 *  Print page auto window.print(). User pilih "Save as PDF" (kertas legal). */
export function DownloadLaporanLampit() {
  const [loading, setLoading] = useState(false);
  const onClick = () => {
    setLoading(true);
    window.open("/laporan-lampit-print", "_blank");
    setTimeout(() => setLoading(false), 1200);
  };
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={loading}
      className="inline-flex items-center gap-2 rounded-md bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
      title="Download laporan LAMPIT (PDF, kertas legal)"
    >
      <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
        <polyline points="7 10 12 15 17 10" />
        <line x1="12" y1="15" x2="12" y2="3" />
      </svg>
      {loading ? "Membuka..." : "Download PDF"}
    </button>
  );
}
