"use client";
import { useState } from "react";
import { Download } from "lucide-react";

/** Tombol "Download PDF" — buka print page di tab baru, print page auto window.print().
 *  User pilih "Save as PDF" di dialog print (kertas legal, tidak terpotong). */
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
      <Download className="h-4 w-4" />
      {loading ? "Membuka..." : "Download PDF"}
    </button>
  );
}
