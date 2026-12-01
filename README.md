# fix-laporan-print-v4 — Cetak Laporan via HTML Print (tanpa LibreOffice)

## Ringkasan

Mengganti mekanisme **Cetak** laporan bulanan RT. Sebelumnya (v3) pakai
LibreOffice di server (build Excel → convert PDF) yang **tidak jalan di Vercel**
karena LibreOffice tidak terinstall di serverless + timeout pendek.

v4 pakai **HTML print** (`window.print()` di tab baru) dengan layout LAMPIT
yang dioptimasi untuk print (`@page legal portrait`). Jalan di semua browser,
tidak butuh binary server, cocok untuk Vercel/Netlify/Docker.

**Yang dipertahankan** (tidak diubah dari v3): generate, listSaved, save,
saveKeterangan, deleteSaved, export Excel, riwayat tersimpan, keterangan,
preview on-screen, tombol Simpan/Unduh Excel. **Hanya print yang diganti.**

## File di paket ini

```
src/lib/server/actions/laporan-rt.ts      — server action (print operation + LibreOffice dihapus)
src/components/data-warga-laporan.tsx     — UI (cetakLaporan rewrite pakai HTML print)
```

## Cara deploy

1. Backup file v3 dulu (kalau belum):
   ```bash
   cp src/lib/server/actions/laporan-rt.ts src/lib/server/actions/laporan-rt.ts.v3
   cp src/components/data-warga-laporan.tsx src/components/data-warga-laporan.tsx.v3
   ```
2. Ekstrak zip ini di root project:
   ```bash
   unzip -o fix-laporan-print-v4.zip -d .
   ```
3. Build + deploy seperti biasa (`npm run build` / `vercel deploy`).
4. Login akun RT → tab **Laporan Bulanan** → Buat Laporan → klik **Cetak**.
   - Tab baru terbuka berisi layout LAMPIT → dialog print browser muncul otomatis.
   - Kalau popup diblokir: izinkan popup untuk situs itu, lalu klik Cetak lagi.

## Cara revert (kembalikan ke versi sebelumnya)

**Kembali ke v3** (LibreOffice/PDF):
```bash
cp src/lib/server/actions/laporan-rt.ts.v3 src/lib/server/actions/laporan-rt.ts
cp src/components/data-warga-laporan.tsx.v3 src/components/data-warga-laporan.tsx
```
Atau re-ekstrak `fix-laporan-print-v3.zip`.

**Kembali ke original** (sebelum v3, pakai `.bak` yang Anda buat):
```bash
cp src/lib/server/actions/laporan-rt.ts.bak src/lib/server/actions/laporan-rt.ts
cp src/components/data-warga-laporan.tsx.bak src/components/data-warga-laporan.tsx
```

## Apa yang diubah (detail teknis)

### `laporan-rt.ts`
- **Dihapus**: import `fs`, `exec`, `promisify`, `path`, `os` (hanya dipakai print).
- **Dihapus**: fungsi `findLibreOffice()` (cari soffice cross-platform).
- **Dihapus**: operasi `print` (build Excel → convert PDF via soffice → fallback Excel).
- **Dipertahankan**: operasi `generate`, `listSaved`, `save`, `saveKeterangan`,
  `deleteSaved`, `export` + `buildLaporanExcelBase64` + `generateReportData`.

### `data-warga-laporan.tsx`
- **Dihapus**: branch `/api/laporan/print` di adapter `apiFetch`.
- **Ditambah**: fungsi `buildPrintHtml(data, keterangan)` — bangun HTML print
  (judul + 3 tabel umur/summary + keterangan + tanda tangan) dengan CSS
  `@page { size: legal portrait }`.
- **Rewrite**: `cetakLaporan()` — pakai `laporanData` yang sudah ada di state,
  bangun HTML via `buildPrintHtml`, buka tab baru `window.open`, tulis HTML,
  auto-`window.print()` setelah load. Tidak ada server call untuk print.

## Hasil verifikasi (sebelum deploy)

Layout diuji dengan Playwright headless chromium pada HTML sample data LAMPIT:
- ✓ 3 tabel (umur kiri 41 baris, umur kanan 39 baris, 8 section ringkasan) side-by-side
- ✓ Tidak ada horizontal overflow (scrollWidth = viewport 816px)
- ✓ PDF = 1 halaman legal portrait (tidak terpotong)
- ✓ Semua elemen hadir: judul, desa, RT/RW/bulan/tahun, 8 section, keterangan, tanda tangan
- ✓ Syntax check kedua file PASS (esbuild transpile, 0 error)

File test: `test/print-preview.html` + `test/print-preview.png` + `test/print-preview.pdf`.

## Catatan

- Tombol Cetak butuh `laporanData` sudah di-load (user klik "Buat Laporan" dulu).
  Kalau belum, tombol tidak muncul (sama seperti v3).
- Print layout pakai font `Times New Roman` 8pt + border tipis — cocok kertas Legal.
- Auto-print (`window.print()`) dipanggil 300ms setelah load. Sebagian browser
  modern mungkin tetap perlu user konfirmasi dialog print — itu normal.
