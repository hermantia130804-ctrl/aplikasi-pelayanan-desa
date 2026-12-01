#!/usr/bin/env node
/**
 * fix-permohonan-bulk-v3b.js — PENGGANTI v3 (yg FAIL di mesin Windows Anda).
 *
 * Kenapa v3 FAIL: v3 mengganti import ZoomableImage -> DocumentPreview (OK),
 * TAPI string pengganti body (ZoomableImage usage) TIDAK DITEMUKAN karena
 * detail component ktp/skl/sktm/sku/skd di repo Anda TIDAK pakai ZoomableImage
 * — mereka pakai LINK ("Lihat Dokumen" via <a href> / <Link>). v1 (wiring
 * ZoomableImage) tidak pernah diterapkan ke repo Anda. Akibatnya sekarang:
 * import DocumentPreview tapi tidak dipakai -> build OK tapi tampilan lama.
 *
 * v3b: ganti LINK "Lihat Dokumen" -> DocumentPreview (gambar: ZoomableImage
 * zoom+download persis KK; PDF: link buka tab baru + tombol Unduh).
 *
 * Match kode ASLI di repo Anda (<a href> untuk ktp/skl, <Link>+<Button> untuk
 * sktm/sku/skd). Jalankan SETELAH v3 (atau langsung — v3b idempoten).
 */
const fs = require("fs");
const path = require("path");
const ROOT = process.cwd();
let ok = 0, skip = 0, fail = 0;
function log(s) { console.log(s); }
// CRLF-safe: normalisasi \r\n -> \n sebelum match, pulihkan \r\n saat tulis.
// (Tanpa ini, string multi-line LF tidak match di file Windows CRLF — itulah
// kenapa v3 FAIL di mesin Anda.)
function edit(file, oldStr, newStr, label) {
  const p = path.join(ROOT, file);
  if (!fs.existsSync(p)) { log("x MISSING " + file + " — " + label); fail++; return false; }
  let c = fs.readFileSync(p, "utf8");
  const hadCRLF = c.includes("\r\n");
  c = c.replace(/\r\n/g, "\n");
  if (!c.includes(oldStr)) {
    if (newStr && c.includes(newStr)) { log("- " + file + ": sudah — " + label); skip++; return true; }
    log("x NOT FOUND " + file + " — " + label); fail++; return false;
  }
  c = c.replace(oldStr, newStr);
  if (hadCRLF) c = c.replace(/\n/g, "\r\n");
  fs.writeFileSync(p, c, "utf8");
  log("v " + file + " — " + label); ok++; return true;
}

console.log("=== fix-permohonan-bulk-v3b.js (pengganti v3) ===\n");

// ── (A) Pastikan komponen DocumentPreview ada ──
{
  const f = "src/components/document-preview.tsx";
  const p = path.join(ROOT, f);
  if (fs.existsSync(p)) { log("- " + f + ": sudah ada"); skip++; }
  else {
    fs.writeFileSync(p, [
      '"use client";',
      '',
      'import { ZoomableImage } from "@/components/zoomable-image";',
      'import { FileText, Download } from "lucide-react";',
      '',
      'interface DocumentPreviewProps {',
      '  blobUrl?: string | null;',
      '  viewUrl: string;',
      '  label: string;',
      '  downloadName?: string;',
      '  imgClassName?: string;',
      '}',
      '',
      'export function DocumentPreview({ blobUrl, viewUrl, label, downloadName, imgClassName = "mt-1 h-40 w-full rounded-lg border object-cover" }: DocumentPreviewProps) {',
      '  if (!blobUrl) return <span className="text-muted-foreground text-sm">Tidak ada dokumen</span>;',
      '  const isPdf = /\\.pdf(\\?|$)/i.test(blobUrl);',
      '  if (isPdf) {',
      '    const dlUrl = viewUrl + (viewUrl.includes("?") ? "&" : "?") + "download=1";',
      '    return (',
      '      <div className="flex flex-col gap-1 mt-1">',
      '        <a href={viewUrl} target="_blank" rel="noopener noreferrer"',
      '           className="flex items-center gap-1 text-sm text-blue-600 hover:underline">',
      '          <FileText className="h-4 w-4 text-red-500 shrink-0" />',
      '          Lihat dokumen PDF',
      '        </a>',
      '        <a href={dlUrl} className="flex items-center gap-1 text-xs text-emerald-600 hover:underline">',
      '          <Download className="h-3 w-3" /> Unduh',
      '        </a>',
      '      </div>',
      '    );',
      '  }',
      '  return (',
      '    <ZoomableImage src={viewUrl} alt={label} className={imgClassName} downloadable downloadName={downloadName || `${label}.jpg`} />',
      '  );',
      '}',
      ''
    ].join("\n"), "utf8");
    log("v " + f + " — dibuat"); ok++;
  }
}

// ── (B) Pastikan import DocumentPreview ada di tiap detail component ──
function ensureImport(file) {
  const p = path.join(ROOT, file);
  let c = fs.readFileSync(p, "utf8");
  const hadCRLF = c.includes("\r\n");
  c = c.replace(/\r\n/g, "\n");
  if (c.includes('import { DocumentPreview } from "@/components/document-preview";')) return;
  if (c.includes('import { ZoomableImage } from "@/components/zoomable-image";')) {
    c = c.replace('import { ZoomableImage } from "@/components/zoomable-image";', 'import { DocumentPreview } from "@/components/document-preview";');
  } else {
    c = c.replace('"use client";', '"use client";\n\nimport { DocumentPreview } from "@/components/document-preview";');
  }
  if (hadCRLF) c = c.replace(/\n/g, "\r\n");
  fs.writeFileSync(p, c, "utf8");
  log("v " + file + " — import DocumentPreview ditambahkan"); ok++;
}
["src/components/permohonan-ktp-detail.tsx",
 "src/components/permohonan-skl-detail.tsx",
 "src/components/permohonan-sktm-detail.tsx",
 "src/components/permohonan-sku-detail.tsx",
 "src/components/permohonan-skd-detail.tsx"].forEach(ensureImport);

// Helper: bangun string multi-line dari array baris (hindari konflik backtick)
const L = function(arr) { return arr.join("\n"); };

// ── (C) ktp-detail: DetailFile helper (<a href>) + usage ──
edit("src/components/permohonan-ktp-detail.tsx",
  '              <DetailFile label="Dokumen KK" url={`/api/berkas?jenis=ktp&id=${permohonanKtpId}&field=dokumenKK`} />\n              <DetailFile label="Dokumen Pengantar" url={`/api/berkas?jenis=ktp&id=${permohonanKtpId}&field=dokumenPengantar`} />',
  '              <DetailFile label="Dokumen KK" blobUrl={dokumenKK} viewUrl={`/api/berkas?jenis=ktp&id=${permohonanKtpId}&field=dokumenKK`} downloadName="Dokumen-KK.jpg" />\n              <DetailFile label="Dokumen Pengantar" blobUrl={dokumenPengantar} viewUrl={`/api/berkas?jenis=ktp&id=${permohonanKtpId}&field=dokumenPengantar`} downloadName="Dokumen-Pengantar.jpg" />',
  "DetailFile usage -> blobUrl+viewUrl");
edit("src/components/permohonan-ktp-detail.tsx",
  L([
    "function DetailFile({ label, url }: { label: string; url?: string }) {",
    "  return (",
    '    <div className="flex flex-col gap-0.5">',
    '      <span className="text-xs text-gray-500">{label}</span>',
    "      {url ? (",
    "        <a",
    "          href={url}",
    '          target="_blank"',
    '          rel="noopener noreferrer"',
    '          className="flex items-center gap-1 text-blue-600 hover:underline text-sm font-medium"',
    "        >",
    '          <FileCheck2 className="w-4 h-4" />',
    "          Lihat Dokumen",
    "        </a>",
    "      ) : (",
    '        <span className="text-gray-400 text-sm">-</span>',
    "      )}",
    "    </div>",
    "  );",
    "}"
  ]),
  L([
    "function DetailFile({ label, blobUrl, viewUrl, downloadName }: { label: string; blobUrl?: string | null; viewUrl: string; downloadName?: string }) {",
    "  return (",
    '    <div className="flex flex-col gap-0.5">',
    '      <span className="text-xs text-gray-500">{label}</span>',
    "      <DocumentPreview blobUrl={blobUrl} viewUrl={viewUrl} label={label} downloadName={downloadName} />",
    "    </div>",
    "  );",
    "}"
  ]),
  "DetailFile helper <a href> -> DocumentPreview");

// ── (D) skl-detail: DetailFile helper (<a href>) + usage ──
edit("src/components/permohonan-skl-detail.tsx",
  '              <DetailFile label="Dokumen KK" url={`/api/berkas?jenis=skl&id=${permohonanSKLId}&field=dokumenKK`} />\n              <DetailFile label="Dokumen Pengantar" url={`/api/berkas?jenis=skl&id=${permohonanSKLId}&field=dokumenPengantar`} />\n              <DetailFile label="Dokumen Surat Lahir" url={`/api/berkas?jenis=skl&id=${permohonanSKLId}&field=dokumenSuratLahir`} />',
  '              <DetailFile label="Dokumen KK" blobUrl={dokumenKK} viewUrl={`/api/berkas?jenis=skl&id=${permohonanSKLId}&field=dokumenKK`} downloadName="Dokumen-KK.jpg" />\n              <DetailFile label="Dokumen Pengantar" blobUrl={dokumenPengantar} viewUrl={`/api/berkas?jenis=skl&id=${permohonanSKLId}&field=dokumenPengantar`} downloadName="Dokumen-Pengantar.jpg" />\n              <DetailFile label="Dokumen Surat Lahir" blobUrl={dokumenSuratLahir} viewUrl={`/api/berkas?jenis=skl&id=${permohonanSKLId}&field=dokumenSuratLahir`} downloadName="Dokumen-Surat-Lahir.jpg" />',
  "DetailFile usage -> blobUrl+viewUrl");
edit("src/components/permohonan-skl-detail.tsx",
  L([
    "function DetailFile({ label, url }: { label: string; url?: string }) {",
    "  return (",
    '    <div className="flex flex-col space-y-2">',
    '      <dt className="text-sm font-medium text-muted-foreground">{label}</dt>',
    '      <dd className="text-sm">',
    "        {url ? (",
    "          <a",
    "            href={url}",
    '            target="_blank"',
    '            rel="noopener noreferrer"',
    '            className="inline-flex items-center gap-2 text-blue-600 hover:text-blue-800 hover:underline"',
    "          >",
    '            <FileCheck2 className="h-4 w-4" />',
    "            Lihat Dokumen",
    "          </a>",
    "        ) : (",
    '          <span className="text-muted-foreground">Tidak ada dokumen</span>',
    "        )}",
    "      </dd>",
    "    </div>",
    "  );",
    "}"
  ]),
  L([
    "function DetailFile({ label, blobUrl, viewUrl, downloadName }: { label: string; blobUrl?: string | null; viewUrl: string; downloadName?: string }) {",
    "  return (",
    '    <div className="flex flex-col space-y-2">',
    '      <dt className="text-sm font-medium text-muted-foreground">{label}</dt>',
    '      <dd className="text-sm">',
    "      <DocumentPreview blobUrl={blobUrl} viewUrl={viewUrl} label={label} downloadName={downloadName} />",
    "      </dd>",
    "    </div>",
    "  );",
    "}"
  ]),
  "DetailFile helper <a href> -> DocumentPreview");

// ── (E) sktm-detail: 3 blok <Link>+<Button> -> DocumentPreview ──
// Sktm URL pakai ${permohonanSKTM.permohonanSKTMId}
var SKTM_KK = L([
  "              {dokumenKK ? (",
  '                <div className="mt-2">',
  '                  <Button variant="outline" size="sm" asChild>',
  '                    <Link href={`/api/berkas?jenis=sktm&id=${permohonanSKTM.permohonanSKTMId}&field=dokumenKK`} target="_blank">',
  '                      <ExternalLinkIcon className="h-4 w-4 mr-2" />',
  "                      Lihat Dokumen",
  "                    </Link>",
  "                  </Button>",
  "                </div>",
  "              ) : (",
  '                <p className="text-sm text-muted-foreground mt-2">Tidak ada dokumen</p>',
  "              )}"
]);
var SKTM_KTP = SKTM_KK.replace("dokumenKK", "dokumenKTP").replace('field=dokumenKTP', 'field=dokumenKTP').replace("dokumenKK", "dokumenKTP");
// build ulang tiap blok supaya field tepat
function sktmBlock(field, label, dl) {
  return L([
    "              {" + field + " ? (",
    '                <div className="mt-2">',
    '                  <Button variant="outline" size="sm" asChild>',
    '                    <Link href={`/api/berkas?jenis=sktm&id=${permohonanSKTM.permohonanSKTMId}&field=' + field + '`} target="_blank">',
    '                      <ExternalLinkIcon className="h-4 w-4 mr-2" />',
    "                      Lihat Dokumen",
    "                    </Link>",
    "                  </Button>",
    "                </div>",
    "              ) : (",
    '                <p className="text-sm text-muted-foreground mt-2">Tidak ada dokumen</p>',
    "              )}"
  ]);
}
function sktmNew(field, label, dl) {
  return '              <DocumentPreview blobUrl={' + field + '} viewUrl={`/api/berkas?jenis=sktm&id=${permohonanSKTM.permohonanSKTMId}&field=' + field + '`} label="' + label + '" downloadName="' + dl + '" imgClassName="mt-2 h-40 w-full rounded-lg border object-cover" />';
}
edit("src/components/permohonan-sktm-detail.tsx", sktmBlock("dokumenKK"), sktmNew("dokumenKK", "Dokumen KK", "Dokumen-KK.jpg"), "blok dokumenKK -> DocumentPreview");
edit("src/components/permohonan-sktm-detail.tsx", sktmBlock("dokumenKTP"), sktmNew("dokumenKTP", "Dokumen KTP", "Dokumen-KTP.jpg"), "blok dokumenKTP -> DocumentPreview");
edit("src/components/permohonan-sktm-detail.tsx", sktmBlock("dokumenPengantar"), sktmNew("dokumenPengantar", "Dokumen Pengantar", "Dokumen-Pengantar.jpg"), "blok dokumenPengantar -> DocumentPreview");

// ── (F) sku-detail: 4 blok <Link>+<Button> -> DocumentPreview ──
function skuBlock(field) {
  return L([
    "              {permohonan." + field + " ? (",
    '                <div className="mt-1">',
    '                  <Button variant="outline" size="sm" asChild>',
    '                    <Link href={`/api/berkas?jenis=sku&id=${permohonan.permohonanSKUId}&field=' + field + '`} target="_blank">',
    '                      <ExternalLink className="mr-2 h-4 w-4" />',
    "                      Lihat Dokumen",
    "                    </Link>",
    "                  </Button>",
    "                </div>",
    "              ) : (",
    '                <p className="text-muted-foreground">Tidak ada dokumen</p>',
    "              )}"
  ]);
}
function skuNew(field, label, dl) {
  return '              <DocumentPreview blobUrl={permohonan.' + field + '} viewUrl={`/api/berkas?jenis=sku&id=${permohonan.permohonanSKUId}&field=' + field + '`} label="' + label + '" downloadName="' + dl + '" />';
}
edit("src/components/permohonan-sku-detail.tsx", skuBlock("dokumenKK"), skuNew("dokumenKK", "Dokumen Kartu Keluarga", "Dokumen-KK.jpg"), "blok dokumenKK -> DocumentPreview");
edit("src/components/permohonan-sku-detail.tsx", skuBlock("dokumenKTP"), skuNew("dokumenKTP", "Dokumen KTP", "Dokumen-KTP.jpg"), "blok dokumenKTP -> DocumentPreview");
edit("src/components/permohonan-sku-detail.tsx", skuBlock("dokumenSP"), skuNew("dokumenSP", "Dokumen Surat Pengantar", "Dokumen-Surat-Pengantar.jpg"), "blok dokumenSP -> DocumentPreview");
edit("src/components/permohonan-sku-detail.tsx", skuBlock("dokumenUsaha"), skuNew("dokumenUsaha", "Dokumen Usaha", "Dokumen-Usaha.jpg"), "blok dokumenUsaha -> DocumentPreview");

// ── (G) skd-detail: 3 blok <Link>+<Button> -> DocumentPreview ──
function skdBlock(field, linkText) {
  return L([
    "            {permohonan." + field + " && (",
    "              <div>",
    '                <label className="text-sm font-medium text-muted-foreground">' + (field === "dokumenKK" ? "Dokumen KK" : field === "dokumenKTP" ? "Dokumen KTP" : "Dokumen Surat Pengantar") + "</label>",
    '                <div className="mt-1">',
    '                  <Button variant="outline" size="sm" asChild>',
    '                    <Link href={`/api/berkas?jenis=skd&id=${permohonan.permohonanSKDId}&field=' + field + '`} target="_blank" rel="noopener noreferrer">',
    '                      <ExternalLink className="mr-2 h-4 w-4" />',
    "                      " + linkText,
    "                    </Link>",
    "                  </Button>",
    "                </div>",
    "              </div>",
    "            )}"
  ]);
}
function skdNew(field, label, dl) {
  return '            <div>\n              <label className="text-sm font-medium text-muted-foreground">' + label + '</label>\n              <DocumentPreview blobUrl={permohonan.' + field + '} viewUrl={`/api/berkas?jenis=skd&id=${permohonan.permohonanSKDId}&field=' + field + '`} label="' + label + '" downloadName="' + dl + '" />\n            </div>';
}
edit("src/components/permohonan-skd-detail.tsx", skdBlock("dokumenKK", "Lihat Dokumen KK"), skdNew("dokumenKK", "Dokumen KK", "Dokumen-KK.jpg"), "blok dokumenKK -> DocumentPreview");
edit("src/components/permohonan-skd-detail.tsx", skdBlock("dokumenKTP", "Lihat Dokumen KTP"), skdNew("dokumenKTP", "Dokumen KTP", "Dokumen-KTP.jpg"), "blok dokumenKTP -> DocumentPreview");
edit("src/components/permohonan-skd-detail.tsx", skdBlock("dokumenSP", "Lihat Surat Pengantar"), skdNew("dokumenSP", "Dokumen Surat Pengantar", "Dokumen-Surat-Pengantar.jpg"), "blok dokumenSP -> DocumentPreview");

console.log("\n" + "=".repeat(70));
console.log("SELESAI v3b. OK=" + ok + " SKIP=" + skip + " FAIL=" + fail);
if (fail > 0) console.log("\nAda FAIL — buka file tsb, cek string manual, atau kirim saya potongan kode.");
else console.log("\nLanjut: git add -A && git commit -m 'fix: DocumentPreview ganti link Lihat Dokumen' && git push origin main");
