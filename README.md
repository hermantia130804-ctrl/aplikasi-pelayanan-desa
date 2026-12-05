# Fix Error Bansos — `CekBansos` model hilang

## Akar masalah (sudah diverifikasi)

Kode sudah memanggil `prisma.cekBansos.*` di **8 tempat** (action + service email-status),
tapi model `CekBansos` **tidak pernah dibuat** di `prisma/schema.prisma`. Akibatnya
`prisma.cekBansos` = `undefined` → error:

```
TypeError: Cannot read properties of undefined (reading 'findMany')
  → /kelola-cek-bansos
TypeError: Cannot read properties of undefined (reading 'findFirst')
  → /cek-bansos/tambah
```

Ini **bug pre-existing** (ada sebelum commit perf+security). Bukan akibat perubahan landing cache.

## Yang dilakukan script

`fix_bansos_schema.py` menambahkan **2 hal** ke `prisma/schema.prisma` (perubahan minimal,
tidak reformat file — sudah diuji: +32 baris, 0 baris dihapus):

1. Back-relation `cekBansos CekBansos[]` di model `User`.
2. `model CekBansos { ... }` + `enum StatusCekBansos { DIAJUKAN, DITOLAK, SELESAI }`
   di akhir file.

Field model disesuaikan dengan yang dipakai kode (`cek-bansos.ts` action):
`cekBansosId, userId, nomorPermohonan, namaKepalaKeluarga, noKk, nik, fotoKkUrl,
statusPermohonan, alasanDitolak, keteranganSelesai, fotoHasilUrl, petugasId, createdAt`
+ relation `user`.

Sudah divalidasi: `npx prisma format` → exit 0 (sintaks + relasi valid). Idempoten:
kalau dijalankan 2x, yang kedua SKIP.

## Cara pakai (3 langkah)

```bash
# 0. Taruh fix_bansos_schema.py di root repo Anda, lalu:
cd ~/Desktop/aplikasi-pelayanan-desa

# 1. Patch schema (otomatis, backup schema.prisma.bak dibuat)
python fix_bansos_schema.py
#   (di Windows Git Bash: coba 'python', kalau tidak ada pakai 'python3')

# 2. Buat tabel cek_bansos + enum di DB Neon (INTERAKTIF — ketik y saat diminta)
npx prisma db push
#   Akan muncul: "+ Tabel cek_bansos" "+ Enum StatusCekBansos"
#   Ketik: y   (aman: cuma MENAMBAH tabel+enum baru, tidak ubah/hapus data existing)

# 3. Commit & deploy
git add prisma/schema.prisma && git commit -m "fix: tambah model CekBansos + enum (fix error /cek-bansos & /kelola-cek-bansos)" && git push origin main
```

Setelah Vercel selesai deploy (~2-3 menit), `prisma generate` di build akan menyertakan
model `CekBansos` → `prisma.cekBansos` terdefinisi → halaman bansos jalan.

## Atau 1 baris (chain)

```bash
cd ~/Desktop/aplikasi-pelayanan-desa && python fix_bansos_schema.py && npx prisma db push && git add prisma/schema.prisma && git commit -m "fix: tambah model CekBansos (fix error bansos)" && git push origin main
```
(ketik `y` saat prompt `db push`, lalu Enter — chain lanjut otomatis)

## Verifikasi setelah deploy

- Buka `/cek-bansos/tambah` (login sbg masyarakat/RT) → form tampil, tidak error.
- Buka `/kelola-cek-bansos` (login sbg petugas/admin) → daftar tampil.
- Coba ajukan 1 cek bansos → masuk DB → tampil di daftar.

## Rollback kalau perlu

Script membuat `prisma/schema.prisma.bak`. Kembalikan dengan:
```bash
mv prisma/schema.prisma.bak prisma/schema.prisma
npx prisma db push   # hapus tabel cek_bansos (konfirmasi y)
```
Tapi setelah deploy, lebih aman `git revert HEAD --no-edit && git push origin main`.

## Catatan

- **putar ulang password Neon Anda** — kredensial DB pernah tercatat di chat. Lakukan
  di dashboard Neon → Roles → reset password, lalu update `DATABASE_URL` di Vercel +
  file `.env` lokal. Setelah password baru, `db push` & app tetap jalan normal.
- Error `/permohonan-saya` (digest 1896186336) **berbeda kasus** — semua 8 model
  permohonan terbukti jalan di runtime (landing memakainya). Kemungkinan stale/cached.
  Setelah deploy ini, hard-refresh (Ctrl+Shift+R) `/permohonan-saya` & retest. Kalau
  masih error, kirim log Vercel baru.
