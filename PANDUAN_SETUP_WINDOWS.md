# PANDUAN SETUP LENGKAP — Aplikasi Pelayanan Desa

Repositori: https://github.com/hermantia130804-ctrl/aplikasi-pelayanan-desa
Deploy Vercel: https://aplikasi-pelayanan-desa-main.vercel.app/
Database: Neon PostgreSQL (project `wild-rice-18985594`)

Panduan ini menjelaskan langkah demi langkah cara menyalin (clone) seluruh
aplikasi **lengkap dengan SQL-nya** ke desktop Windows Anda, lalu menjalankannya
secara lokal. Ada 2 jalur: A (instalasi awal dari nol) dan B (gunakan ZIP
yang sudah disiapkan di folder ini).

---

## 0. APA SAJA YANG ADA DI FOLDER INI

| File | Isi |
|---|---|
| `aplikasi-pelayanan-desa.zip` | Source code lengkap hasil git clone (termasuk `prisma/schema.prisma`) |
| `01_schema_complete.sql` | DDL lengkap semua tabel + enum (692 baris) di-generate dari Prisma |
| `02_migrasi_tambahan.sql` | 4 file migrasi tambahan yang ada di repo, digabung jadi satu |
| `.env.example` | Template environment variables |
| `PANDUAN_SETUP_WINDOWS.md` | File ini |

> Catatan: data baris tabel (user, warga, permohonan, dll.) TIDAK disertakan
> karena connection string Neon bersifat pribadi. Untuk export data Anda sendiri,
> lihat bagian 7 di bawah.

---

## A. INSTALASI AWAL DARI NOL (CLONE LANGSUNG LEWAT GIT)

### A1. Install Git untuk Windows ("wingit" yang Anda maksud)

Git untuk Windows = installer resmi berisi `git` + `git-bash`.

1. Buka https://git-scm.com/download/win di browser desktop Anda.
2. Download file `Git-<versi>-64-bit.exe`.
3. Jalankan installer. Pilihan default sudah cukup; klik Next sampai Install.
4. Selesai. Cek dengan buka Command Prompt / PowerShell dan ketik:
   ```cmd
   git --version
   ```
   Harus muncul `git version 2.x.x.windows.x`.

Alternatif cepat via **winget** (Windows Package Manager, sudah ada di Win 10/11):
```powershell
winget install --id Git.Git -e
```

### A2. Install Node.js 20+ (wajib untuk Next.js)

1. Buka https://nodejs.org/en/download.
2. Pilih "Windows Installer (.msi)" 64-bit, LTS version.
3. Jalankan installer, Next sampai Install.
4. Cek:
   ```cmd
   node --version
   npm --version
   ```
   Harus muncul `v20.x.x` atau lebih baru.

Alternatif via winget:
```powershell
winget install --id OpenJS.NodeJS.LTS -e
```

### A3. Clone repository ke desktop

Buka Command Prompt / PowerShell, lalu:

```cmd
cd %USERPROFILE%\Desktop
git clone https://github.com/hermantia130804-ctrl/aplikasi-pelayanan-desa.git
cd aplikasi-pelayanan-desa
```

Setelah selesai, folder `C:\Users\<Anda>\Desktop\aplikasi-pelayanan-desa` berisi
semua file source code. Cek dengan:
```cmd
dir prisma\schema.prisma
```
Harus ada file `schema.prisma` (688 baris).

### A4. Dapatkan connection string database Neon

1. Login ke https://console.neon.tech/app/projects/wild-rice-18985594.
2. Buka project `wild-rice-18985594` (branch `br-noisy-glade-b3d1g0ls`).
3. Tab **Dashboard** -> cari kotak **Connection string**.
4. Pilih **Pooled connection** (pakai port 5432, format `-pooler` di hostname).
5. Klik tombol copy. Bentuknya kira-kira:
   ```
   postgresql://neondb_owner:nfp_xxxxxxxxxxxxxx@ep-xxx-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require
   ```
   Simpan sementara di Notepad.

> **PENTING:** Jangan pernah commit connection string ini ke GitHub. File
> `.gitignore` di repo sudah memblokir `.env*` jadi aman selama Anda menyimpan
> kredensial di file `.env` lokal.

### A5. Buat file .env

Di dalam folder repo (hasil clone), buat file baru bernama `.env` (titik-depan,
tanpa extension). Isi:

```env
DATABASE_URL="postgresql://neondb_owner:PASSWORD_ANDA@HOST-pooler.neon.tech/neondb?sslmode=require"
RESEND_API_KEY=""
SOCIOMILE_USER=""
SOCIOMILE_PASS=""
BLOB_READ_WRITE_TOKEN=""
GEMINI_API_KEY=""
```

Lihat `.env.example` di folder ini sebagai template. Yang **wajib diisi** untuk
aplikasi jalan minimal: `DATABASE_URL`. Yang lain kosong dulu tidak masalah.

### A6. Import SQL ke database Neon

Ada 2 opsi. Pilih salah satu.

#### Opsi 1 — Lewat Neon SQL Editor (paling gampang)

1. Buka https://console.neon.tech/app/projects/wild-rice-18985594/branches/br-noisy-glade-b3d1g0ls/sql-editor?database=neondb
2. Klik tombol **+ New query** (atau gunakan SQL Editor yang sudah terbuka).
3. Buka file `01_schema_complete.sql` di folder ini dengan Notepad/VS Code.
4. Copy **seluruh isi** (Ctrl+A, Ctrl+C), paste ke editor Neon (Ctrl+V).
5. Klik **Run**. Tunggu sampai "Query succeeded".
6. Buat query baru, lakukan hal sama untuk `02_migrasi_tambahan.sql`.
7. Refresh daftar tabel di sidebar Neon. Seharusnya muncul ~20 tabel:
   `users`, `sessions`, `email_verifications`, `forgot_passwords`,
   `permohonan_ktp`, `permohonan_sktm`, `permohonan_skl`, `permohonan_skk`,
   `permohonan_sku`, `permohonan_skd`, `permohonan_pindah`,
   `permohonan_pindah_anggota`, `permohonan_kk`, `berita_kegiatan`,
   `struktur_organisasi`, `perbaikan_desil`, `data_warga`,
   `penduduk_sementara`, `kejadian`, `PenerimaSembako`, `SembakoSnapshot`,
   `LaporanBulanan`, `SuratPengantar`, `laporan_lampid_bulanan`,
   `laporan_lampid_usia`.

#### Opsi 2 — Lewat Prisma CLI (otomatis dari desktop)

```cmd
cd %USERPROFILE%\Desktop\aplikasi-pelayanan-desa
npm install
npx prisma db push
```

`npx prisma db push` akan membaca `prisma/schema.prisma` dan membuat/mengubah
tabel di Neon supaya sama persis. Setelah ini tidak perlu lagi jalankan file
SQL manual. Verifikasi dengan:
```cmd
npx prisma studio
```
Browser akan terbuka di http://localhost:5555 menampilkan semua tabel.

### A7. Generate Prisma Client & jalankan aplikasi

```cmd
cd %USERPROFILE%\Desktop\aplikasi-pelayanan-desa
npm install
npm run build
npm run dev
```

Output terakhir akan menampilkan:
```
- Local:   http://localhost:3000
```

Buka browser ke http://localhost:3000. Aplikasi pelayanan desa sudah jalan
lokal di desktop Anda.

---

## B. ALTERNATIF: PAKAI ZIP YANG SUDAH DISIAPKAN

Kalau Anda tidak ingin clone lewat git, langsung pakai ZIP:

1. Ekstrak `aplikasi-pelayanan-desa.zip` ke Desktop. Hasilnya folder
   `aplikasi-pelayanan-desa\` dengan seluruh source code.
2. Lanjutkan dari langkah **A4** (dapatkan connection string Neon) sampai **A7**.

ZIP ini dibuat dari commit `ec21402` terbaru repo GitHub.

---

## 7. (OPSIONAL) EXPORT DATA DARI NEON

Bila Anda juga ingin menyalin **data** (bukan cuma struktur tabel), jalankan
perintah ini di Command Prompt desktop — pastikan `pg_dump` sudah terinstall
(bawaan PostgreSQL installer, atau `winget install PostgreSQL.PostgreSQL`):

```cmd
set PGPASSWORD=<password-dari-connection-string>
pg_dump --host=<host-dari-connection-string> --username=<user> --dbname=neondb --schema=public --data-only --column-inserts > data_dump.sql
```

Contoh konkret (ganti nilai sesuai string Anda):
```cmd
set PGPASSWORD=nfp_xxxxxxxxxxxxxx
pg_dump --host=ep-cool-name-pooler.us-east-2.aws.neon.tech --username=neondb_owner --dbname=neondb --schema=public --data-only --column-inserts > data_dump.sql
```

`data_dump.sql` berisi semua `INSERT INTO ...` untuk semua tabel. Untuk import
ke database lain, jalankan isi file itu di SQL Editor tujuan.

> Cara lebih mudah: lewat dashboard Neon, klik tab **Tables** -> tiap tabel
> punya ikon download CSV. Atau gunakan tools seperti DBeaver / pgAdmin untuk
> koneksi ke Neon lalu Export Database.

---

## 8. TROUBLESHOOTING UMUM

| Gejala | Penyebab | Solusi |
|---|---|---|
| `npm install` error `ENOTFOUND` | Tidak ada internet / proxy | Cek koneksi, matikan VPN, coba `npm config set registry https://registry.npmjs.org/` |
| `prisma db push` error `P1003` | Database belum dibuat | Pastikan `DATABASE_URL` benar dan database `neondb` sudah ada di Neon |
| `prisma db push` error `P1010` | Permission denied | User Neon harus punya role owner; cek di tab Members project Neon |
| Aplikasi jalan tapi login error | Tabel `users` kosong | Buat user pertama via `npx prisma studio` -> tabel `users` -> Add record (role `ADMIN`, status `ACTIVE`, isi password hash pakai argon2) |
| Halaman upload dokumen error | `BLOB_READ_WRITE_TOKEN` kosong | Isi token Vercel Blob di `.env` |
| Livechat AI tidak merespon | `GEMINI_API_KEY` kosong | Isi Google Gemini API key di `.env` |

---

## 9. STRUKTUR DATABASE (RINGKAS)

Total 24 tabel + 13 enum, semua di schema `public`:

**Autentikasi**: `users`, `sessions`, `email_verifications`, `forgot_passwords`
**Layanan Surat**: `permohonan_ktp`, `permohonan_sktm`, `permohonan_skl`,
`permohonan_skk`, `permohonan_sku`, `permohonan_skd`, `permohonan_pindah`,
`permohonan_pindah_anggota`, `permohonan_kk`
**Kependudukan**: `data_warga`, `penduduk_sementara`, `kejadian`
**Bansos & Sembako**: `perbaikan_desil`, `PenerimaSembako`, `SembakoSnapshot`
**Publikasi**: `berita_kegiatan`, `struktur_organisasi`
**Laporan**: `LaporanBulanan`, `SuratPengantar`, `laporan_lampid_bulanan`,
`laporan_lampid_usia`

Skema lengkap lihat file `prisma/schema.prisma` di dalam repo, atau SQL DDL
di `01_schema_complete.sql`.

---

## 10. CARA UPDATE (PULL PERUBAHAN TERBARU)

Setelah clone sekali, untuk mengambil update terbaru dari GitHub:
```cmd
cd %USERPROFILE%\Desktop\aplikasi-pelayanan-desa
git pull origin main
npm install           # kalau ada dependency baru
npx prisma db push    # kalau ada perubahan skema
npm run dev
```

---

Selesai. Bila ada pertanyaan, lampirkan screenshot error terminal ke
developer.
