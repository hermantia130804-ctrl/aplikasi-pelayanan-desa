# DEPLOY — KK Warga Fix (cara manual, tanpa placeholder)

## Penyebab error Anda

Anda menjalankan:
```
bash deploy.sh /path/to/your/nextjs-repo        <-- /path/... itu CONTOH, bukan path asli
cp ... /path/to/your/repo/src/components/        <-- sama, CONTOH
```
`/path/to/your/nextjs-repo` adalah **placeholder** (contoh) yang harus diganti path repo Anda yang asli. Repo Anda = `~/Desktop/aplikasi-pelayanan-desa`, dan Anda **sudah berada di dalamnya** (prompt `~/Desktop/aplikasi-pelayanan-desa (main)`). Jadi path repo Anda = `.` (titik = folder saat ini).

## File yang di-deploy: hanya 2 file

| # | File di paket | Path di repo Anda | Fungsi |
|---|---|---|---|
| 1 | `src/components/data-warga-dokumen.tsx` | `src/components/data-warga-dokumen.tsx` | UI + cetakKK (Legal + OCR A Extended) |
| 2 | `src/lib/server/actions/kk-warga-rt.ts` | `src/lib/server/actions/kk-warga-rt.ts` | server action |

File lain (`test/`, `README.md`, `DEPLOY.md`, `deploy.sh`) **jangan di-commit** — hanya test/dokumen.

---

## CARA 1 — Manual (paling gampang, tanpa script)

Asumsi: zip `kk-warga-fix.zip` sudah ada di Desktop. Jalankan di Git Bash:

```bash
# 1. Masuk ke repo Anda
cd ~/Desktop/aplikasi-pelayanan-desa

# 2. Extract zip ke folder sementara
unzip ~/Desktop/kk-warga-fix.zip -d ~/kk-fix

# 3. Copy 2 file ke repo (dest = . = folder repo saat ini)
cp ~/kk-fix/src/components/data-warga-dokumen.tsx  src/components/
cp ~/kk-fix/src/lib/server/actions/kk-warga-rt.ts  src/lib/server/actions/

# 4. Verifikasi patch masuk (harus cetak angka > 0)
grep -c "OCR A Extended" src/components/data-warga-dokumen.tsx
grep -c "legal landscape" src/components/data-warga-dokumen.tsx

# 5. Commit + push HANYA 2 file ini
git add src/components/data-warga-dokumen.tsx src/lib/server/actions/kk-warga-rt.ts
git commit -m "fix: KK Warga Legal landscape + OCR A Extended + nama sejajar"
git push
```

Kalau `unzip` belum ada: install `sudo apt install unzip` (Linux) / di Windows cukup extract zip pakai klik-kanan, lalu ganti `~/kk-fix` di langkah 3 dengan folder hasil extract Anda.

---

## CARA 2 — Pakai deploy.sh (auto, tanpa ngetik path)

deploy.sh sekarang **tolok-otomatis**: dijalankan dari dalam repo, cari zip/folder sendiri, copy, verifikasi, cetak git command. **Tanpa placeholder.**

```bash
# 1. Masuk ke repo Anda
cd ~/Desktop/aplikasi-pelayanan-desa

# 2. Taruh kk-warga-fix.zip di Desktop atau Downloads (atau copy deploy.sh ke repo)

# 3. Jalankan (tanpa arg = auto-cari zip di Desktop/Downloads/folder ini)
bash deploy.sh
```

Atau kasih path zip/folder langsung:
```bash
bash deploy.sh ~/Desktop/kk-warga-fix.zip     # zip
bash deploy.sh ~/Desktop/kk-warga-fix         # folder hasil extract
```

deploy.sh akan:
1. Cek apakah patch **sudah** ada di repo → kalau sudah, skip copy, langsung kasih git command.
2. Kalau belum: cari zip/folder → extract → copy 2 file → verifikasi (OCR A Extended + legal landscape + sig-space + validasi noKk).
3. Cetak perintah `git add` + `git commit` + `git push` siap pakai.

---

## CARA 3 — File Explorer (Windows, tanpa command)

1. Klik-kanan `kk-warga-fix.zip` → **Extract All** → pilih folder (mis. `C:\Users\herman\Desktop\kk-warga-fix`).
2. Buka 2 jendela File Explorer:
   - `...\Desktop\kk-warga-fix\src\components\` → copy `data-warga-dokumen.tsx`
   - paste ke `...\Desktop\aplikasi-pelayanan-desa\src\components\` (overwrite)
3. Ulangi untuk `...\kk-warga-fix\src\lib\server\actions\kk-warga-rt.ts` → paste ke `...\aplikasi-pelayanan-desa\src\lib\server\actions\` (overwrite).
4. Buka Git Bash di repo:
   ```bash
   cd ~/Desktop/aplikasi-pelayanan-desa
   git add src/components/data-warga-dokumen.tsx src/lib/server/actions/kk-warga-rt.ts
   git commit -m "fix: KK Warga Legal landscape + OCR A Extended + nama sejajar"
   git push
   ```

---

## Setelah push — cara cek

1. Vercel/Netlify auto-build dari push (tunggu ~1-2 menit).
2. Login RT/Petugas → **Kelola Data Warga** → tab **Dokumen** → **KK Warga**.
3. Cari KK → klik hasil → tabel KK tampil (No.KK font OCR A Extended, REPUBLIK satu baris, nama Kepala Keluarga sejajar Kepala UPT).
4. Klik **Cetak KK** → tab baru → dialog print otomatis (paper=Legal, Landscape).

## Rollback

```bash
cd ~/Desktop/aplikasi-pelayanan-desa
git checkout HEAD~1 -- src/components/data-warga-dokumen.tsx src/lib/server/actions/kk-warga-rt.ts
git commit -m "revert: KK Warga fix"
git push
```
