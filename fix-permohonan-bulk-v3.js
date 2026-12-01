#!/usr/bin/env node
/**
 * fix-permohonan-bulk-v3.js — gambar dokumen di kelola ktp/skl/sktm/sku/skd.
 *
 * Issue: di akun admin/petugas, gambar dokumen di kelola permohonan
 * ktp/skl/sktm/sku/skd TIDAK tampil (padahal kk tampil). Seharusnya gambar
 * terlihat, klik -> zoom besar, bisa download.
 *
 * Root cause (dua lapis):
 *  (1) detail component ktp/skl/sktm/sku/skd adalah CLIENT component yg memakai
 *      format(...,{locale:id}) -> crash preprocessor -> ZoomableImage tidak
 *      render. Sudah ditangani v2 (guard idLocale ke 45 file).
 *  (2) ZoomableImage memakai <img>. <img> TIDAK bisa merender PDF. Form upload
 *      accept=".pdf" + FileUploadField menerima PDF+gambar. Jadi kalau warga
 *      upload PDF, <img src="/api/berkas?..."> gagal render -> broken image.
 *      KK tampil karena dokumen KK berupa gambar (jpg).
 *
 * Fix v3: komponen DocumentPreview — gambar -> ZoomableImage (zoom+download),
 * PDF -> link "Lihat dokumen PDF" (buka tab baru, browser render PDF) + tombol
 * Unduh. Dipakai di 5 detail component. Match pola FileUploadField (line 225:
 * isPdf ? link : <img>).
 *
 * Jalankan SETELAH v1 + v2. Idempoten.
 */
const fs = require("fs");
const path = require("path");
const ROOT = process.cwd();
let ok = 0, skip = 0, fail = 0;
function log(s) { console.log(s); }
function edit(file, oldStr, newStr, label) {
  const p = path.join(ROOT, file);
  if (!fs.existsSync(p)) { log("x MISSING " + file + " — " + label); fail++; return false; }
  let c = fs.readFileSync(p, "utf8");
  if (!c.includes(oldStr)) {
    if (newStr && c.includes(newStr)) { log("- " + file + ": sudah — " + label); skip++; return true; }
    log("x NOT FOUND " + file + " — " + label); fail++; return false;
  }
  c = c.replace(oldStr, newStr);
  fs.writeFileSync(p, c, "utf8");
  log("v " + file + " — " + label); ok++; return true;
}

console.log("=== fix-permohonan-bulk-v3.js ===\n");

// ── (A) Buat komponen DocumentPreview ──
{
  const f = "src/components/document-preview.tsx";
  const p = path.join(ROOT, f);
  const content = `"use client";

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
  const isPdf = /\\.pdf(\\?|$)/i.test(blobUrl);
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
    <ZoomableImage src={viewUrl} alt={label} className={imgClassName} downloadable downloadName={downloadName || \`\${label}.jpg\`} />
  );
}
`;
  if (fs.existsSync(p)) { log("- " + f + ": sudah ada"); skip++; }
  else { fs.writeFileSync(p, content, "utf8"); log("v " + f + " — dibuat"); ok++; }
}

const IMP_OLD = 'import { ZoomableImage } from "@/components/zoomable-image";';
const IMP_NEW = 'import { DocumentPreview } from "@/components/document-preview";';

// ── (B) ktp-detail ──
edit("src/components/permohonan-ktp-detail.tsx", IMP_OLD, IMP_NEW, "import DocumentPreview");
edit("src/components/permohonan-ktp-detail.tsx",
  '              <DetailFile label="Dokumen KK" url={`/api/berkas?jenis=ktp&id=${permohonanKtpId}&field=dokumenKK`} />\n              <DetailFile label="Dokumen Pengantar" url={`/api/berkas?jenis=ktp&id=${permohonanKtpId}&field=dokumenPengantar`} />',
  '              <DetailFile label="Dokumen KK" blobUrl={dokumenKK} viewUrl={`/api/berkas?jenis=ktp&id=${permohonanKtpId}&field=dokumenKK`} downloadName="Dokumen-KK.jpg" />\n              <DetailFile label="Dokumen Pengantar" blobUrl={dokumenPengantar} viewUrl={`/api/berkas?jenis=ktp&id=${permohonanKtpId}&field=dokumenPengantar`} downloadName="Dokumen-Pengantar.jpg" />',
  "DetailFile usage -> blobUrl+viewUrl");
edit("src/components/permohonan-ktp-detail.tsx",
  `function DetailFile({ label, url }: { label: string; url?: string }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs text-gray-500">{label}</span>
      {url ? (
        <ZoomableImage src={url} alt={label} className="h-40 w-full rounded-lg border object-cover" downloadable downloadName={\`\${label}.jpg\`} />
      ) : (
        <span className="text-gray-400 text-sm">-</span>
      )}
    </div>
  );
}`,
  `function DetailFile({ label, blobUrl, viewUrl, downloadName }: { label: string; blobUrl?: string | null; viewUrl: string; downloadName?: string }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs text-gray-500">{label}</span>
      <DocumentPreview blobUrl={blobUrl} viewUrl={viewUrl} label={label} downloadName={downloadName} />
    </div>
  );
}`,
  "DetailFile helper -> DocumentPreview");

// ── (C) skl-detail ──
edit("src/components/permohonan-skl-detail.tsx", IMP_OLD, IMP_NEW, "import DocumentPreview");
edit("src/components/permohonan-skl-detail.tsx",
  '              <DetailFile label="Dokumen KK" url={`/api/berkas?jenis=skl&id=${permohonanSKLId}&field=dokumenKK`} />\n              <DetailFile label="Dokumen Pengantar" url={`/api/berkas?jenis=skl&id=${permohonanSKLId}&field=dokumenPengantar`} />\n              <DetailFile label="Dokumen Surat Lahir" url={`/api/berkas?jenis=skl&id=${permohonanSKLId}&field=dokumenSuratLahir`} />',
  '              <DetailFile label="Dokumen KK" blobUrl={dokumenKK} viewUrl={`/api/berkas?jenis=skl&id=${permohonanSKLId}&field=dokumenKK`} downloadName="Dokumen-KK.jpg" />\n              <DetailFile label="Dokumen Pengantar" blobUrl={dokumenPengantar} viewUrl={`/api/berkas?jenis=skl&id=${permohonanSKLId}&field=dokumenPengantar`} downloadName="Dokumen-Pengantar.jpg" />\n              <DetailFile label="Dokumen Surat Lahir" blobUrl={dokumenSuratLahir} viewUrl={`/api/berkas?jenis=skl&id=${permohonanSKLId}&field=dokumenSuratLahir`} downloadName="Dokumen-Surat-Lahir.jpg" />',
  "DetailFile usage -> blobUrl+viewUrl");
edit("src/components/permohonan-skl-detail.tsx",
  `function DetailFile({ label, url }: { label: string; url?: string }) {
  return (
    <div className="flex flex-col space-y-2">
      <dt className="text-sm font-medium text-muted-foreground">{label}</dt>
      <dd>
        {url ? (
          <ZoomableImage src={url} alt={label} className="h-40 w-full rounded-lg border object-cover" downloadable downloadName={\`\${label}.jpg\`} />
        ) : (
          <span className="text-muted-foreground text-sm">Tidak ada dokumen</span>
        )}
      </dd>
    </div>
  );
}`,
  `function DetailFile({ label, blobUrl, viewUrl, downloadName }: { label: string; blobUrl?: string | null; viewUrl: string; downloadName?: string }) {
  return (
    <div className="flex flex-col space-y-2">
      <dt className="text-sm font-medium text-muted-foreground">{label}</dt>
      <dd>
        <DocumentPreview blobUrl={blobUrl} viewUrl={viewUrl} label={label} downloadName={downloadName} />
      </dd>
    </div>
  );
}`,
  "DetailFile helper -> DocumentPreview");

// ── (D) sktm-detail (3 ZoomableImage langsung, conditional ada) ──
edit("src/components/permohonan-sktm-detail.tsx", IMP_OLD, IMP_NEW, "import DocumentPreview");
edit("src/components/permohonan-sktm-detail.tsx",
  '                <ZoomableImage src={`/api/berkas?jenis=sktm&id=${permohonanSKTM.permohonanSKTMId}&field=dokumenKK`} alt="Dokumen KK" className="mt-2 h-40 w-full rounded-lg border object-cover" downloadable downloadName="Dokumen-KK.jpg" />',
  '                <DocumentPreview blobUrl={dokumenKK} viewUrl={`/api/berkas?jenis=sktm&id=${permohonanSKTM.permohonanSKTMId}&field=dokumenKK`} label="Dokumen KK" downloadName="Dokumen-KK.jpg" imgClassName="mt-2 h-40 w-full rounded-lg border object-cover" />',
  "ZoomableImage dokumenKK -> DocumentPreview");
edit("src/components/permohonan-sktm-detail.tsx",
  '                <ZoomableImage src={`/api/berkas?jenis=sktm&id=${permohonanSKTM.permohonanSKTMId}&field=dokumenKTP`} alt="Dokumen KTP" className="mt-2 h-40 w-full rounded-lg border object-cover" downloadable downloadName="Dokumen-KTP.jpg" />',
  '                <DocumentPreview blobUrl={dokumenKTP} viewUrl={`/api/berkas?jenis=sktm&id=${permohonanSKTM.permohonanSKTMId}&field=dokumenKTP`} label="Dokumen KTP" downloadName="Dokumen-KTP.jpg" imgClassName="mt-2 h-40 w-full rounded-lg border object-cover" />',
  "ZoomableImage dokumenKTP -> DocumentPreview");
edit("src/components/permohonan-sktm-detail.tsx",
  '                <ZoomableImage src={`/api/berkas?jenis=sktm&id=${permohonanSKTM.permohonanSKTMId}&field=dokumenPengantar`} alt="Dokumen Pengantar" className="mt-2 h-40 w-full rounded-lg border object-cover" downloadable downloadName="Dokumen-Pengantar.jpg" />',
  '                <DocumentPreview blobUrl={dokumenPengantar} viewUrl={`/api/berkas?jenis=sktm&id=${permohonanSKTM.permohonanSKTMId}&field=dokumenPengantar`} label="Dokumen Pengantar" downloadName="Dokumen-Pengantar.jpg" imgClassName="mt-2 h-40 w-full rounded-lg border object-cover" />',
  "ZoomableImage dokumenPengantar -> DocumentPreview");

// ── (E) sku-detail (4 ZoomableImage, conditional ada) ──
edit("src/components/permohonan-sku-detail.tsx", IMP_OLD, IMP_NEW, "import DocumentPreview");
edit("src/components/permohonan-sku-detail.tsx",
  '                  <ZoomableImage src={`/api/berkas?jenis=sku&id=${permohonan.permohonanSKUId}&field=dokumenKK`} alt="Dokumen KK" className="mt-1 h-40 w-full rounded-lg border object-cover" downloadable downloadName="Dokumen-KK.jpg" />',
  '                  <DocumentPreview blobUrl={permohonan.dokumenKK} viewUrl={`/api/berkas?jenis=sku&id=${permohonan.permohonanSKUId}&field=dokumenKK`} label="Dokumen KK" downloadName="Dokumen-KK.jpg" />',
  "ZoomableImage dokumenKK -> DocumentPreview");
edit("src/components/permohonan-sku-detail.tsx",
  '                  <ZoomableImage src={`/api/berkas?jenis=sku&id=${permohonan.permohonanSKUId}&field=dokumenKTP`} alt="Dokumen KTP" className="mt-1 h-40 w-full rounded-lg border object-cover" downloadable downloadName="Dokumen-KTP.jpg" />',
  '                  <DocumentPreview blobUrl={permohonan.dokumenKTP} viewUrl={`/api/berkas?jenis=sku&id=${permohonan.permohonanSKUId}&field=dokumenKTP`} label="Dokumen KTP" downloadName="Dokumen-KTP.jpg" />',
  "ZoomableImage dokumenKTP -> DocumentPreview");
edit("src/components/permohonan-sku-detail.tsx",
  '                  <ZoomableImage src={`/api/berkas?jenis=sku&id=${permohonan.permohonanSKUId}&field=dokumenSP`} alt="Dokumen Surat Pengantar" className="mt-1 h-40 w-full rounded-lg border object-cover" downloadable downloadName="Dokumen-Surat-Pengantar.jpg" />',
  '                  <DocumentPreview blobUrl={permohonan.dokumenSP} viewUrl={`/api/berkas?jenis=sku&id=${permohonan.permohonanSKUId}&field=dokumenSP`} label="Dokumen Surat Pengantar" downloadName="Dokumen-Surat-Pengantar.jpg" />',
  "ZoomableImage dokumenSP -> DocumentPreview");
edit("src/components/permohonan-sku-detail.tsx",
  '                  <ZoomableImage src={`/api/berkas?jenis=sku&id=${permohonan.permohonanSKUId}&field=dokumenUsaha`} alt="Dokumen Usaha" className="mt-1 h-40 w-full rounded-lg border object-cover" downloadable downloadName="Dokumen-Usaha.jpg" />',
  '                  <DocumentPreview blobUrl={permohonan.dokumenUsaha} viewUrl={`/api/berkas?jenis=sku&id=${permohonan.permohonanSKUId}&field=dokumenUsaha`} label="Dokumen Usaha" downloadName="Dokumen-Usaha.jpg" />',
  "ZoomableImage dokumenUsaha -> DocumentPreview");

// ── (F) skd-detail (3 ZoomableImage, conditional ada) ──
edit("src/components/permohonan-skd-detail.tsx", IMP_OLD, IMP_NEW, "import DocumentPreview");
edit("src/components/permohonan-skd-detail.tsx",
  '                  <ZoomableImage src={`/api/berkas?jenis=skd&id=${permohonan.permohonanSKDId}&field=dokumenKK`} alt="Dokumen KK" className="mt-1 h-40 w-full rounded-lg border object-cover" downloadable downloadName="Dokumen-KK.jpg" />',
  '                  <DocumentPreview blobUrl={permohonan.dokumenKK} viewUrl={`/api/berkas?jenis=skd&id=${permohonan.permohonanSKDId}&field=dokumenKK`} label="Dokumen KK" downloadName="Dokumen-KK.jpg" />',
  "ZoomableImage dokumenKK -> DocumentPreview");
edit("src/components/permohonan-skd-detail.tsx",
  '                  <ZoomableImage src={`/api/berkas?jenis=skd&id=${permohonan.permohonanSKDId}&field=dokumenKTP`} alt="Dokumen KTP" className="mt-1 h-40 w-full rounded-lg border object-cover" downloadable downloadName="Dokumen-KTP.jpg" />',
  '                  <DocumentPreview blobUrl={permohonan.dokumenKTP} viewUrl={`/api/berkas?jenis=skd&id=${permohonan.permohonanSKDId}&field=dokumenKTP`} label="Dokumen KTP" downloadName="Dokumen-KTP.jpg" />',
  "ZoomableImage dokumenKTP -> DocumentPreview");
edit("src/components/permohonan-skd-detail.tsx",
  '                  <ZoomableImage src={`/api/berkas?jenis=skd&id=${permohonan.permohonanSKDId}&field=dokumenSP`} alt="Dokumen Surat Pengantar" className="mt-1 h-40 w-full rounded-lg border object-cover" downloadable downloadName="Dokumen-Surat-Pengantar.jpg" />',
  '                  <DocumentPreview blobUrl={permohonan.dokumenSP} viewUrl={`/api/berkas?jenis=skd&id=${permohonan.permohonanSKDId}&field=dokumenSP`} label="Dokumen Surat Pengantar" downloadName="Dokumen-Surat-Pengantar.jpg" />',
  "ZoomableImage dokumenSP -> DocumentPreview");

console.log("\n" + "=".repeat(70));
console.log("SELESAI v3. OK=" + ok + " SKIP=" + skip + " FAIL=" + fail);
if (fail > 0) console.log("\nAda FAIL — baca detail di atas.");
else console.log("\nLanjut: npm run build (verifikasi) atau langsung git push -> Vercel build.");
