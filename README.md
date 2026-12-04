# Fix KK Warga — tabel KK (on-screen + print) meniru `kk benar.pdf` secara visual

## Apa yang salah di `kk salah.pdf`

`kk salah.pdf` = A4 **portrait** dengan konten **diputar 90°** (OCR baru terbaca saat gambar diputar CW) → kode lama memakai *hack* `transform: rotate(-90deg)` untuk memasukkan tabel lebar ke kertas portrait. Hasilnya miring/tidak terbaca.

`kk benar.pdf` = A4 **landscape 842×595**, konten tegak, struktur resmi KK (Garuda + KARTU KELUARGA + info block + Tabel A kol 1-9 + Tabel B kol 10-17 + tanda tangan + QR + BSrE).

## Yang saya kerjakan (saya uji + bandingkan pakai vision-model)

Saya analisis `kk benar.pdf` pakai vision model (zoom header + area tanda tangan), lalu bandingkan render saya vs `kk benar` berulang sampai **OVERALL = CLOSE**. Perbaikan konkret:

**Print (`cetakKK`) + on-screen (`renderKKTable`) — keduanya saya samakan:**

1. **Logo Garuda**: pakai `garuda.png` asli yang Anda lampirkan (sebelumnya placeholder/missing), ukuran diperbesar, posisi kiri-atas dengan "REPUBLIK INDONESIA" di bawahnya.
2. **Judul "KARTU KELUARGA"**: diperbesar (26pt), bold, letter-spacing lebar — sesuai `kk benar` (sebelumnya 16pt kecil).
3. **No. KK**: diperbesar (20pt), font monospace bold (catatan: `kk benar` memakai font dot-matrix khas — itu font khusus yang tidak tersedia di HTML, jadi didekati dengan mono bold).
4. **Info block** (Nama KK/Alamat/RT-RW/Kode Pos/Desa/Kecamatan/Kab/Prov): layout 2-kolom, **label reguler** (tidak bold), **value bold**, colon sejajar (label fixed-width 150px). Sebelumnya label+value semua bold.
5. **Tabel A** (kol 1-9): header bold + berbayang abu-abu, baris angka (1)-(9) berbayang, baris data padat.
6. **Tabel B** (kol 10-17): **ditambah super-header gabungan** "Dokumen Imigrasi" (mencakup No. Paspor + No. KITAP) + "Nama Orang Tua" (mencakup Ayah + Ibu) — sebelumnya header terpisah. Sub-label jadi "Ayah"/"Ibu" sesuai `kk benar`. Kolom "Status Hubungan" dilebarkan supaya tidak wrap.
7. **Footer**: 3 zona — "Dikeluarkan Tanggal: [tanggal kotak]" (inline), "KEPALA KELUARGA" (uppercase bold + nama garis bawah), "KEPALA UPT..." (uppercase bold + **QR code** `barkot.jpg` yang Anda lampirkan + nama garis bawah + NIP). Sebelumnya tidak ada QR.
8. **Strip BSrE** di bawah.
9. **Orientasi + ukuran**: `@page { size: legal landscape; margin: 10mm }` — **Legal landscape** (1008×612 pt), BUKAN A4. Landscape asli, TANPA rotate hack. Saya render pakai Playwright → **1 halaman, 1008×612 = Legal landscape**.
10. **Gambar**: `garuda.png` + `barkot.jpg` (QR) Anda saya kecilkan ke 150×150 / 200×200 + embed sebagai base64 PNG di dalam file (tidak perlu file gambar terpisah saat deploy).
11. **Font No.KK = OCR A Extended**: font OCR A Extended (woff2, dari github.com/MoisesFer13/Font-OCR-A-Extended-) di-embed sebagai base64 `@font-face` di cetakKK + renderKKTable → No.KK tampil dot-matrix/OCR persis `kk benar` (sebelumnya Courier biasa).
12. **"REPUBLIK INDONESIA" di bawah logo Garuda = SATU BARIS** (sebelumnya bersusun 2 baris).
13. **Footer: nama Kepala Keluarga sejajar dengan nama Kepala UPT** — struktur sig-heading (tinggi tetap) + sig-space (tinggi tetap 100px, QR di kanan) → kedua nama pada baseline yang sama.

## Sisa perbedaan (minor)

- **Tanggal**: pakai tanggal hari ini (dinamis), bukan 18-11-2022 di `kk benar` (itu tanggal terbit form contoh).
- **Isi data** (NIK, nama, dst): ikut database `DataWarga` — contoh render pakai data ZENAL FALAH dari `kk benar`.
- **Ukuran kertas**: `kk benar.pdf` = A4 landscape; versi ini = **Legal landscape** (sesuai permintaan Anda). Layout/struktur sama, hanya kertas lebih lebar (1008×612 vs 842×595).

## File di paket ini

```
src/lib/server/actions/kk-warga-rt.ts        — server action (search KK + loadKK), tidak diubah
src/components/data-warga-dokumen.tsx        — UI: renderKKTable (on-screen) + cetakKK (print landscape) — keduanya sudah disamakan ke kk benar
test/kk-preview-final.pdf                     — BUKTI hasil render cetakKK = Legal landscape 1008×612, 1 halaman, struktur = kk benar (logo Garuda, judul, No.KK font OCR A Extended, info-block, Tabel A, Tabel B super-header, footer QR + nama sejajar)
test/kk-preview-final.png                     — screenshot
test/kk-preview-final.html                    — HTML cetakKK (sample data ZENAL FALAH)
```

**Buka `test/kk-preview-final.pdf` + `upload/kk benar.pdf` berdampingan** untuk cek visual final.

## Deploy (tidak perlu build/run lokal)

1. Copy 2 file ke repo Anda (path sama):
   - `src/lib/server/actions/kk-warga-rt.ts`
   - `src/components/data-warga-dokumen.tsx`
2. Deploy via `git push` (Vercel/Netlify auto-build di server) atau `vercel --prod`.
3. Setelah deploy: login RT → Kelola Data Warga → tab Dokumen → **KK Warga** → klik KK → muncul tabel KK di layar (sudah menyerupai `kk benar`). Klik **Cetak KK** → tab baru → dialog print (orientasi Landscape otomatis via `@page`) → Print/Save as PDF.

## Catatan

- `@page { size: legal landscape }` dihormati Chrome/Firefox/Edge desktop (ukuran Legal + orientasi landscape otomatis). Jika browser Anda tetap default A4/portrait, pilih paper size "Legal" + Landscape manual di dialog print.
- **Font OCR A Extended** untuk No.KK di-embed sebagai base64 woff2 di `.tsx` (sumber: github.com/MoisesFer13/Font-OCR-A-Extended-). Tidak perlu file font terpisah saat deploy.
- Field "Tanggal Perkawinan", "No. Paspor", "No. KITAP" di Tabel B diisi `-` (tidak ada di tabel `DataWarga`). Bisa diisi jika schema ditambah.
- Tanda tangan Kepala UPT + NIP + QR di-hardcode (IR. TATENG SUHENDI, MM / NIP. 196507082007011006) sesuai `kk benar.pdf`. Ganti jika RT/Kelurahan berbeda.
- `garuda.png` + `barkot.jpg` sudah di-embed di `.tsx` (tidak perlu upload gambar terpisah).
