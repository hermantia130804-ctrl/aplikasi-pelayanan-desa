"use client";

import { ZoomableImage } from "@/components/zoomable-image";
import { FileText, Download } from "lucide-react";

interface DocumentPreviewProps {
  blobUrl?: string | null;
  viewUrl: string;
  label: string;
  downloadName?: string;
  imgClassName?: string;
}

/**
 * Penyaji dokumen upload di halaman detail (admin/petugas).
 * - Gambar (jpg/png/webp) -> ZoomableImage (klik zoom + download).
 * - PDF -> link "Lihat dokumen PDF" (buka tab baru, browser render PDF) +
 *   tombol Unduh. (<img> tidak bisa render PDF.)
 * - Tidak ada file -> "Tidak ada dokumen".
 */
export function DocumentPreview({ blobUrl, viewUrl, label, downloadName, imgClassName = "mt-1 h-40 w-full rounded-lg border object-cover" }: DocumentPreviewProps) {
  if (!blobUrl) return <span className="text-muted-foreground text-sm">Tidak ada dokumen</span>;
  const isPdf = /\.pdf(\?|$)/i.test(blobUrl);
  if (isPdf) {
    const dlUrl = viewUrl + (viewUrl.includes("?") ? "&" : "?") + "download=1";
    return (
      <div className="flex flex-col gap-1 mt-1">
        <a href={viewUrl} target="_blank" rel="noopener noreferrer"
           className="flex items-center gap-1 text-sm text-blue-600 hover:underline">
          <FileText className="h-4 w-4 text-red-500 shrink-0" />
          Lihat dokumen PDF
        </a>
        <a href={dlUrl} className="flex items-center gap-1 text-xs text-emerald-600 hover:underline">
          <Download className="h-3 w-3" /> Unduh
        </a>
      </div>
    );
  }
  return (
    <ZoomableImage src={viewUrl} alt={label} className={imgClassName} downloadable downloadName={downloadName || `${label}.jpg`} />
  );
}
