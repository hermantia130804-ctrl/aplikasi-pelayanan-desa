-- CreateEnum
CREATE TYPE "Role" AS ENUM ('ADMIN', 'PETUGAS', 'USER', 'RT');

-- CreateEnum
CREATE TYPE "Status" AS ENUM ('ACTIVE', 'INACTIVE');

-- CreateEnum
CREATE TYPE "StatusPermohonan" AS ENUM ('DIAJUKAN', 'DISETUJUI', 'DITOLAK');

-- CreateEnum
CREATE TYPE "JenisPermohonanKTP" AS ENUM ('BARU', 'PERUBAHAN', 'PENGGANTIAN');

-- CreateEnum
CREATE TYPE "JenisKelamin" AS ENUM ('LAKI_LAKI', 'PEREMPUAN');

-- CreateEnum
CREATE TYPE "GolonganDarah" AS ENUM ('A', 'B', 'AB', 'O', 'A_PLUS', 'A_MIN', 'B_PLUS', 'B_MIN', 'AB_PLUS', 'AB_MIN', 'O_PLUS', 'O_MIN', 'TIDAK_TAHU');

-- CreateEnum
CREATE TYPE "StatusPerkawinan" AS ENUM ('BELUM_KAWIN', 'KAWIN', 'CERAI_HIDUP', 'CERAI_MATI');

-- CreateEnum
CREATE TYPE "StatusHubunganKeluarga" AS ENUM ('KEPALA_KELUARGA', 'SUAMI', 'ISTRI', 'ANAK', 'MENANTU', 'CUCU', 'ORANG_TUA', 'MERTUA', 'FAMILI_LAIN', 'PEMBANTU', 'LAINNYA');

-- CreateEnum
CREATE TYPE "Agama" AS ENUM ('ISLAM', 'PROTESTAN', 'KATOLIK', 'HINDU', 'BUDDHA', 'KONGHUCU');

-- CreateEnum
CREATE TYPE "WargaNegara" AS ENUM ('WNI', 'WNA');

-- CreateEnum
CREATE TYPE "JenisPermohonanPindah" AS ENUM ('SKP', 'SKPLN', 'SKTT');

-- CreateEnum
CREATE TYPE "StatusPermohonanKK" AS ENUM ('DIAJUKAN', 'DISETUJUI', 'DITOLAK');

-- CreateEnum
CREATE TYPE "KategoriMedia" AS ENUM ('GAMBAR', 'YOUTUBE');

-- CreateTable
CREATE TABLE "users" (
    "user_id" TEXT NOT NULL,
    "nik" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'USER',
    "address" TEXT,
    "phone" TEXT,
    "foto" TEXT,
    "jabatan" TEXT,
    "tugas_petugas" TEXT,
    "no_rt" TEXT,
    "no_rw" TEXT,
    "nama_ketua" TEXT,
    "alamat_rt" TEXT,
    "detail_bansos" TEXT,
    "is_livechat_agent" BOOLEAN NOT NULL DEFAULT false,
    "status" "Status" NOT NULL DEFAULT 'INACTIVE',
    "verified_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "session_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "secret_hash" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("session_id")
);

-- CreateTable
CREATE TABLE "email_verifications" (
    "email_verification_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "secret_hash" TEXT NOT NULL,
    "consumed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "email_verifications_pkey" PRIMARY KEY ("email_verification_id")
);

-- CreateTable
CREATE TABLE "forgot_passwords" (
    "forgot_password_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "secret_hash" TEXT NOT NULL,
    "consumed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "forgot_passwords_pkey" PRIMARY KEY ("forgot_password_id")
);

-- CreateTable
CREATE TABLE "permohonan_ktp" (
    "permohonan_ktp_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "nomor_permohonan" TEXT,
    "jenis_permohonan_ktp_id" "JenisPermohonanKTP" NOT NULL DEFAULT 'BARU',
    "statusPermohonan" "StatusPermohonan" NOT NULL DEFAULT 'DIAJUKAN',
    "nama" TEXT NOT NULL,
    "nik" TEXT NOT NULL,
    "jenis_kelamin" "JenisKelamin" NOT NULL DEFAULT 'LAKI_LAKI',
    "golongan_darah" "GolonganDarah" NOT NULL DEFAULT 'TIDAK_TAHU',
    "status_perkawinan" "StatusPerkawinan" NOT NULL DEFAULT 'BELUM_KAWIN',
    "agama" "Agama" NOT NULL DEFAULT 'ISLAM',
    "tempat_lahir" TEXT NOT NULL,
    "tanggal_lahir" TIMESTAMP(3) NOT NULL,
    "alamat" TEXT NOT NULL,
    "provinsi" TEXT NOT NULL,
    "kabupaten" TEXT NOT NULL,
    "kecamatan" TEXT NOT NULL,
    "desa" TEXT NOT NULL,
    "rt" VARCHAR(3) NOT NULL,
    "rw" VARCHAR(3) NOT NULL,
    "kode_pos" VARCHAR(5) NOT NULL,
    "catatan" TEXT,
    "dokumen_pengantar" TEXT,
    "dokumen_kk" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "permohonan_ktp_pkey" PRIMARY KEY ("permohonan_ktp_id")
);

-- CreateTable
CREATE TABLE "permohonan_sktm" (
    "permohonan_sktm_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "nomor_permohonan" TEXT,
    "status_permohonan" "StatusPermohonan" NOT NULL DEFAULT 'DIAJUKAN',
    "nik" TEXT NOT NULL,
    "nama" TEXT NOT NULL,
    "agama" "Agama" NOT NULL,
    "tempat_lahir" TEXT NOT NULL,
    "tanggal_lahir" TIMESTAMP(3) NOT NULL,
    "jenis_kelamin" "JenisKelamin" NOT NULL,
    "alamat" TEXT NOT NULL,
    "keterangan" TEXT NOT NULL,
    "catatan" TEXT,
    "dokumen_kk" TEXT,
    "dokumen_ktp" TEXT,
    "dokumen_pengantar" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "permohonan_sktm_pkey" PRIMARY KEY ("permohonan_sktm_id")
);

-- CreateTable
CREATE TABLE "permohonan_skl" (
    "permohonan_keterangan_kelahiran_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "nomor_permohonan" TEXT,
    "status_permohonan" "StatusPermohonan" NOT NULL DEFAULT 'DIAJUKAN',
    "nama" TEXT NOT NULL,
    "tempat_lahir" TEXT NOT NULL,
    "tanggal_lahir" TIMESTAMP(3) NOT NULL,
    "jenis_kelamin" "JenisKelamin" NOT NULL,
    "alamat" TEXT NOT NULL,
    "nama_ayah" TEXT NOT NULL,
    "nik_ayah" TEXT NOT NULL,
    "pekerjaan_ayah" TEXT NOT NULL,
    "tempat_lahir_ayah" TEXT NOT NULL,
    "tanggal_lahir_ayah" TIMESTAMP(3) NOT NULL,
    "agama_ayah" "Agama" NOT NULL,
    "nama_ibu" TEXT NOT NULL,
    "nik_ibu" TEXT NOT NULL,
    "pekerjaan_ibu" TEXT NOT NULL,
    "tempat_lahir_ibu" TEXT NOT NULL,
    "tanggal_lahir_ibu" TIMESTAMP(3) NOT NULL,
    "agama_ibu" "Agama" NOT NULL,
    "catatan" TEXT,
    "dokumen_kk" TEXT,
    "dokumen_pengantar" TEXT,
    "dokumen_surat_lahir" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "permohonan_skl_pkey" PRIMARY KEY ("permohonan_keterangan_kelahiran_id")
);

-- CreateTable
CREATE TABLE "permohonan_skk" (
    "permohonan_skk_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "nomor_permohonan" TEXT,
    "status_permohonan" "StatusPermohonan" NOT NULL DEFAULT 'DIAJUKAN',
    "nik" TEXT NOT NULL,
    "nama" TEXT NOT NULL,
    "agama" "Agama" NOT NULL,
    "umur" INTEGER NOT NULL,
    "alamat" TEXT NOT NULL,
    "tanggal_meninggal" TIMESTAMP(3),
    "tempat_meninggal" TEXT,
    "catatan" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "permohonan_skk_pkey" PRIMARY KEY ("permohonan_skk_id")
);

-- CreateTable
CREATE TABLE "permohonan_sku" (
    "permohonan_sku_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "nomor_permohonan" TEXT,
    "status_permohonan" "StatusPermohonan" NOT NULL DEFAULT 'DIAJUKAN',
    "nik" TEXT NOT NULL,
    "nama" TEXT NOT NULL,
    "tempat_lahir" TEXT NOT NULL,
    "tanggal_lahir" TIMESTAMP(3) NOT NULL,
    "jenis_kelamin" "JenisKelamin" NOT NULL,
    "alamat" TEXT NOT NULL,
    "jenis_usaha" TEXT NOT NULL,
    "tahun_berdiri_usaha" INTEGER NOT NULL,
    "lokasi_usaha" TEXT NOT NULL,
    "catatan" TEXT,
    "dokumen_kk" TEXT,
    "dokumen_ktp" TEXT,
    "dokumen_sp" TEXT,
    "dokumen_usaha" TEXT,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "permohonan_sku_pkey" PRIMARY KEY ("permohonan_sku_id")
);

-- CreateTable
CREATE TABLE "permohonan_skd" (
    "permohonan_skd_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "nomor_permohonan" TEXT,
    "status_permohonan" "StatusPermohonan" NOT NULL DEFAULT 'DIAJUKAN',
    "nik" TEXT NOT NULL,
    "nama" TEXT NOT NULL,
    "alamat_ktp" TEXT NOT NULL,
    "alamat_domisili" TEXT NOT NULL,
    "agama" "Agama" NOT NULL,
    "tempat_lahir" TEXT NOT NULL,
    "tanggal_lahir" TIMESTAMP(3) NOT NULL,
    "jenis_kelamin" "JenisKelamin" NOT NULL,
    "warga_negara" "WargaNegara" NOT NULL,
    "catatan" TEXT,
    "dokumen_kk" TEXT,
    "dokumen_ktp" TEXT,
    "dokumen_sp" TEXT,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "permohonan_skd_pkey" PRIMARY KEY ("permohonan_skd_id")
);

-- CreateTable
CREATE TABLE "permohonan_pindah" (
    "permohonan_pindah_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "nomor_permohonan" TEXT,
    "status_permohonan" "StatusPermohonan" NOT NULL DEFAULT 'DIAJUKAN',
    "jenis_permohonan_pindah" "JenisPermohonanPindah" NOT NULL DEFAULT 'SKP',
    "nik" TEXT NOT NULL,
    "nama" TEXT NOT NULL,
    "alamat_asal" TEXT NOT NULL,
    "rt_asal" TEXT NOT NULL,
    "rw_asal" TEXT NOT NULL,
    "desa_asal" TEXT NOT NULL,
    "kecamatan_asal" TEXT NOT NULL,
    "kabupaten_asal" TEXT NOT NULL,
    "provinsi_asal" TEXT NOT NULL,
    "klarifikasi_kepindahan" TEXT NOT NULL,
    "jenis_kepindahan" TEXT NOT NULL,
    "alasan_pindah" TEXT NOT NULL,
    "anggota_keluarga_yang_pindah" TEXT NOT NULL,
    "alamat_tujuan" TEXT,
    "rt_tujuan" TEXT,
    "rw_tujuan" TEXT,
    "desa_tujuan" TEXT,
    "kecamatan_tujuan" TEXT,
    "kabupaten_tujuan" TEXT,
    "provinsi_tujuan" TEXT,
    "nama_sponsor" TEXT,
    "tipe_sponsor" TEXT,
    "no_kitas" TEXT,
    "tanggal_kitas" TIMESTAMP(3),
    "alamat_sponsor" TEXT,
    "negara_tujuan" TEXT,
    "alamat_negara_tujuan" TEXT,
    "penanggung_jawab" TEXT,
    "tanggal_rencana_pindah" TIMESTAMP(3),
    "catatan" TEXT,
    "dokumen_kk" TEXT,
    "dokumen_ktp" TEXT,
    "dokumen_sp" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "permohonan_pindah_pkey" PRIMARY KEY ("permohonan_pindah_id")
);

-- CreateTable
CREATE TABLE "permohonan_pindah_anggota" (
    "permohonan_pindah_anggota_id" TEXT NOT NULL,
    "permohonan_pindah_id" TEXT NOT NULL,
    "nik" TEXT NOT NULL,
    "nama" TEXT NOT NULL,
    "shdk" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "permohonan_pindah_anggota_pkey" PRIMARY KEY ("permohonan_pindah_anggota_id")
);

-- CreateTable
CREATE TABLE "permohonan_kk" (
    "permohonan_kk_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "nomor_permohonan" TEXT,
    "status_permohonan" "StatusPermohonanKK" NOT NULL DEFAULT 'DIAJUKAN',
    "nama" TEXT NOT NULL,
    "nik" TEXT NOT NULL,
    "no_kk_lama" TEXT,
    "alasan_permohonan" TEXT NOT NULL,
    "alamat" TEXT NOT NULL,
    "rt" VARCHAR(3) NOT NULL,
    "rw" VARCHAR(3) NOT NULL,
    "desa" TEXT NOT NULL,
    "kecamatan" TEXT NOT NULL,
    "kabupaten" TEXT NOT NULL,
    "provinsi" TEXT NOT NULL,
    "kode_pos" VARCHAR(5) NOT NULL,
    "dokumen_akta" TEXT,
    "dokumen_ktp" TEXT,
    "dokumen_pengantar" TEXT,
    "catatan" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "permohonan_kk_pkey" PRIMARY KEY ("permohonan_kk_id")
);

-- CreateTable
CREATE TABLE "berita_kegiatan" (
    "berita_id" TEXT NOT NULL,
    "judul" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "isi" TEXT NOT NULL,
    "kategori_media" "KategoriMedia" NOT NULL DEFAULT 'GAMBAR',
    "gambar_url" TEXT,
    "youtube_id" TEXT,
    "tanggal_kegiatan" TIMESTAMP(3) NOT NULL,
    "penulis_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "berita_kegiatan_pkey" PRIMARY KEY ("berita_id")
);

-- CreateTable
CREATE TABLE "struktur_organisasi" (
    "struktur_id" TEXT NOT NULL,
    "nama" TEXT NOT NULL,
    "jabatan" TEXT NOT NULL,
    "foto_url" TEXT,
    "urutan" INTEGER NOT NULL DEFAULT 1,
    "tingkat" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "struktur_organisasi_pkey" PRIMARY KEY ("struktur_id")
);

-- CreateTable
CREATE TABLE "perbaikan_desil" (
    "perbaikan_desil_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "nomor_permohonan" TEXT NOT NULL,
    "nama_kk" TEXT NOT NULL,
    "nik_kk" TEXT NOT NULL,
    "no_kk" TEXT NOT NULL,
    "jumlah_anggota" INTEGER NOT NULL,
    "alamat" TEXT NOT NULL,
    "nama_jalan" TEXT NOT NULL,
    "no_rumah" TEXT NOT NULL,
    "jawaban" JSONB NOT NULL DEFAULT '{}',
    "foto_urls" JSONB NOT NULL DEFAULT '[]',
    "status_permohonan" TEXT NOT NULL DEFAULT 'DIAJUKAN',
    "catatan" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "perbaikan_desil_pkey" PRIMARY KEY ("perbaikan_desil_id")
);

-- CreateTable
CREATE TABLE "data_warga" (
    "data_warga_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "no_kk" TEXT NOT NULL,
    "nik" TEXT NOT NULL,
    "nama_lengkap" TEXT NOT NULL,
    "jenis_kelamin" TEXT NOT NULL,
    "status_keluarga" TEXT NOT NULL,
    "tempat_lahir" TEXT NOT NULL,
    "tanggal_lahir" TIMESTAMP(3) NOT NULL,
    "agama" TEXT NOT NULL,
    "pendidikan" TEXT NOT NULL,
    "pekerjaan" TEXT NOT NULL,
    "status_perkawinan" TEXT NOT NULL,
    "kewarganegaraan" TEXT NOT NULL DEFAULT 'WNI',
    "nama_ayah" TEXT NOT NULL,
    "nama_ibu" TEXT NOT NULL,
    "nama_panggilan" TEXT,
    "no_hp" TEXT,
    "punya_ktp" TEXT NOT NULL DEFAULT 'BELUM',
    "bantuan" JSONB NOT NULL DEFAULT '[]',
    "bpjs" TEXT,
    "desil" TEXT,
    "alamat" TEXT NOT NULL DEFAULT 'KP. CEMPLANG',
    "no_rt" TEXT NOT NULL DEFAULT '001',
    "no_rw" TEXT NOT NULL DEFAULT '002',
    "foto_kk" TEXT,
    "keterangan" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "data_warga_pkey" PRIMARY KEY ("data_warga_id")
);

-- CreateTable
CREATE TABLE "penduduk_sementara" (
    "penduduk_sementara_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "no_kk" TEXT NOT NULL,
    "nik" TEXT NOT NULL,
    "nama_lengkap" TEXT NOT NULL,
    "jenis_kelamin" TEXT NOT NULL,
    "status_keluarga" TEXT NOT NULL,
    "tempat_lahir" TEXT NOT NULL,
    "tanggal_lahir" TIMESTAMP(3) NOT NULL,
    "agama" TEXT NOT NULL,
    "pendidikan" TEXT NOT NULL,
    "pekerjaan" TEXT NOT NULL,
    "status_perkawinan" TEXT NOT NULL,
    "status_keterangan" TEXT NOT NULL DEFAULT 'KONTRAK',
    "alamat_asal" TEXT NOT NULL DEFAULT '',
    "no_hp" TEXT,
    "nama_panggilan" TEXT,
    "nama_ayah" TEXT NOT NULL DEFAULT '-',
    "nama_ibu" TEXT NOT NULL DEFAULT '-',
    "alamat" TEXT NOT NULL DEFAULT 'KP. CEMPLANG',
    "no_rt" TEXT NOT NULL DEFAULT '001',
    "no_rw" TEXT NOT NULL DEFAULT '002',
    "foto_kk" TEXT,
    "bantuan" JSONB NOT NULL DEFAULT '[]',
    "bpjs" TEXT,
    "tanggal_masuk" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "tanggal_keluar" TIMESTAMP(3),
    "keterangan" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "penduduk_sementara_pkey" PRIMARY KEY ("penduduk_sementara_id")
);

-- CreateTable
CREATE TABLE "kejadian" (
    "kejadian_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "jenis_kejadian" TEXT NOT NULL,
    "no_kk" TEXT NOT NULL DEFAULT '',
    "nama_lengkap" TEXT NOT NULL,
    "nik" TEXT,
    "jenis_kelamin" TEXT NOT NULL DEFAULT '',
    "tanggal" TIMESTAMP(3) NOT NULL,
    "keterangan" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "kejadian_pkey" PRIMARY KEY ("kejadian_id")
);

-- CreateTable
CREATE TABLE "PenerimaSembako" (
    "id" SERIAL NOT NULL,
    "userId" TEXT NOT NULL,
    "noKK" TEXT NOT NULL,
    "nik" TEXT NOT NULL,
    "namaLengkap" TEXT NOT NULL,
    "jenisKelamin" TEXT NOT NULL,
    "statusKeluarga" TEXT NOT NULL,
    "tanggalLahir" TEXT NOT NULL DEFAULT '',
    "alamat" TEXT NOT NULL DEFAULT 'KP. CEMPLANG',
    "noRt" TEXT NOT NULL DEFAULT '001',
    "noRw" TEXT NOT NULL DEFAULT '002',
    "keterangan" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PenerimaSembako_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SembakoSnapshot" (
    "id" SERIAL NOT NULL,
    "rtId" INTEGER NOT NULL DEFAULT 1,
    "userId" TEXT,
    "nama" TEXT NOT NULL,
    "jumlahPenerima" INTEGER NOT NULL,
    "data" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SembakoSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LaporanBulanan" (
    "id" SERIAL NOT NULL,
    "rtId" INTEGER NOT NULL DEFAULT 1,
    "bulan" INTEGER NOT NULL,
    "tahun" INTEGER NOT NULL,
    "data" TEXT NOT NULL,
    "keterangan" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LaporanBulanan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SuratPengantar" (
    "id" SERIAL NOT NULL,
    "rtId" INTEGER NOT NULL DEFAULT 1,
    "nomorSurat" TEXT NOT NULL,
    "namaPemohon" TEXT NOT NULL,
    "nik" TEXT NOT NULL,
    "tujuan" TEXT NOT NULL,
    "keterangan" TEXT,
    "ketuaRW" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SuratPengantar_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "laporan_lampid_bulanan" (
    "id" SERIAL NOT NULL,
    "bulan" INTEGER NOT NULL,
    "tahun" INTEGER NOT NULL,
    "data" TEXT NOT NULL,
    "keterangan" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "laporan_lampid_bulanan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "laporan_lampid_usia" (
    "id" SERIAL NOT NULL,
    "bulan" INTEGER NOT NULL,
    "tahun" INTEGER NOT NULL,
    "data" TEXT NOT NULL,
    "keterangan" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "laporan_lampid_usia_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_nik_key" ON "users"("nik");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "permohonan_ktp_nomor_permohonan_key" ON "permohonan_ktp"("nomor_permohonan");

-- CreateIndex
CREATE UNIQUE INDEX "permohonan_sktm_nomor_permohonan_key" ON "permohonan_sktm"("nomor_permohonan");

-- CreateIndex
CREATE UNIQUE INDEX "permohonan_skl_nomor_permohonan_key" ON "permohonan_skl"("nomor_permohonan");

-- CreateIndex
CREATE UNIQUE INDEX "permohonan_skk_nomor_permohonan_key" ON "permohonan_skk"("nomor_permohonan");

-- CreateIndex
CREATE UNIQUE INDEX "permohonan_sku_nomor_permohonan_key" ON "permohonan_sku"("nomor_permohonan");

-- CreateIndex
CREATE UNIQUE INDEX "permohonan_skd_nomor_permohonan_key" ON "permohonan_skd"("nomor_permohonan");

-- CreateIndex
CREATE UNIQUE INDEX "permohonan_pindah_nomor_permohonan_key" ON "permohonan_pindah"("nomor_permohonan");

-- CreateIndex
CREATE UNIQUE INDEX "permohonan_kk_nomor_permohonan_key" ON "permohonan_kk"("nomor_permohonan");

-- CreateIndex
CREATE UNIQUE INDEX "berita_kegiatan_slug_key" ON "berita_kegiatan"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "perbaikan_desil_nomor_permohonan_key" ON "perbaikan_desil"("nomor_permohonan");

-- CreateIndex
CREATE UNIQUE INDEX "data_warga_nik_key" ON "data_warga"("nik");

-- CreateIndex
CREATE INDEX "data_warga_no_rt_no_rw_idx" ON "data_warga"("no_rt", "no_rw");

-- CreateIndex
CREATE UNIQUE INDEX "penduduk_sementara_nik_key" ON "penduduk_sementara"("nik");

-- CreateIndex
CREATE UNIQUE INDEX "LaporanBulanan_rtId_bulan_tahun_key" ON "LaporanBulanan"("rtId", "bulan", "tahun");

-- CreateIndex
CREATE UNIQUE INDEX "laporan_lampid_bulanan_bulan_tahun_key" ON "laporan_lampid_bulanan"("bulan", "tahun");

-- CreateIndex
CREATE UNIQUE INDEX "laporan_lampid_usia_bulan_tahun_key" ON "laporan_lampid_usia"("bulan", "tahun");

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_verifications" ADD CONSTRAINT "email_verifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "forgot_passwords" ADD CONSTRAINT "forgot_passwords_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "permohonan_ktp" ADD CONSTRAINT "permohonan_ktp_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "permohonan_sktm" ADD CONSTRAINT "permohonan_sktm_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "permohonan_skl" ADD CONSTRAINT "permohonan_skl_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "permohonan_skk" ADD CONSTRAINT "permohonan_skk_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "permohonan_sku" ADD CONSTRAINT "permohonan_sku_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "permohonan_skd" ADD CONSTRAINT "permohonan_skd_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "permohonan_pindah" ADD CONSTRAINT "permohonan_pindah_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "permohonan_pindah_anggota" ADD CONSTRAINT "permohonan_pindah_anggota_permohonan_pindah_id_fkey" FOREIGN KEY ("permohonan_pindah_id") REFERENCES "permohonan_pindah"("permohonan_pindah_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "permohonan_kk" ADD CONSTRAINT "permohonan_kk_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "berita_kegiatan" ADD CONSTRAINT "berita_kegiatan_penulis_id_fkey" FOREIGN KEY ("penulis_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "perbaikan_desil" ADD CONSTRAINT "perbaikan_desil_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "data_warga" ADD CONSTRAINT "data_warga_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "penduduk_sementara" ADD CONSTRAINT "penduduk_sementara_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kejadian" ADD CONSTRAINT "kejadian_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PenerimaSembako" ADD CONSTRAINT "PenerimaSembako_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

