#!/usr/bin/env python3
"""
fix_bansos_schema.py — Tambah model CekBansos + enum StatusCekBansos ke schema.prisma.

Menyembuhkan error:
  TypeError: Cannot read properties of undefined (reading 'findMany'/'findFirst')
  di halaman /cek-bansos, /cek-bansos/tambah, /kelola-cek-bansos.

Akar masalah: kode sudah memanggil prisma.cekBansos.* (8 tempat) tapi model
CekBansos tidak pernah dibuat di schema.prisma → prisma.cekBansos = undefined.

Perubahan MINIMAL (tidak reformat file):
  1. Tambah back-relation `cekBansos CekBansos[]` di model User.
  2. Append `model CekBansos { ... }` + `enum StatusCekBansos { ... }` di akhir file.

Pakai:
  python fix_bansos_schema.py /path/ke/schema.prisma
  (default: prisma/schema.prisma di direktori sekarang)

Idempoten: bila sudah ada model CekBansos, tidak menambah lagi.
"""
import sys
import re
import shutil
from pathlib import Path

CEKBANSOS_MODEL = '''
// Cek Status Bansos — pengajuan warga/RT untuk pengecekan kelayakan bansos.
// Sebelumnya model ini TIDAK ada di schema padahal kode (actions/pages) sudah
// memanggil prisma.cekBansos.* -> TypeError "Cannot read properties of undefined".
// Tabel + enum dibuat via `npx prisma db push`.
model CekBansos {
  cekBansosId        String          @id @default(cuid()) @map("cek_bansos_id")
  userId             String          @map("user_id")
  nomorPermohonan    String?         @unique @map("nomor_permohonan")
  namaKepalaKeluarga String          @map("nama_kepala_keluarga")
  noKk               String          @map("no_kk") @db.VarChar(16)
  nik                String          @db.VarChar(16)
  fotoKkUrl          String?         @map("foto_kk_url")
  statusPermohonan   StatusCekBansos @default(DIAJUKAN)
  alasanDitolak      String?         @map("alasan_ditolak")
  keteranganSelesai  String?         @map("keterangan_selesai")
  fotoHasilUrl       String?         @map("foto_hasil_url")
  petugasId          String?         @map("petugas_id")
  createdAt          DateTime        @default(now()) @map("created_at")
  updatedAt          DateTime        @updatedAt @map("updated_at")

  user User @relation(fields: [userId], references: [userId], onDelete: Cascade)

  @@map("cek_bansos")
}

enum StatusCekBansos {
  DIAJUKAN
  DITOLAK
  SELESAI
}
'''

USER_RELATION_LINE = "  cekBansos          CekBansos[]\n"


def main():
    schema_path = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("prisma/schema.prisma")
    if not schema_path.exists():
        print(f"ERROR: schema tidak ditemukan: {schema_path}")
        sys.exit(1)

    text = schema_path.read_text(encoding="utf-8")

    # Idempotensi: sudah ada model CekBansos?
    if re.search(r"^model\s+CekBansos\s*\{", text, re.MULTILINE):
        print(f"SKIP: model CekBansos sudah ada di {schema_path}. Tidak ada perubahan.")
        return

    # Backup
    backup = schema_path.with_suffix(schema_path.suffix + ".bak")
    shutil.copy2(schema_path, backup)
    print(f"Backup: {backup}")

    # 1. Tambah back-relation di User (setelah baris beritaKegiatan BeritaKegiatan[])
    pattern = re.compile(r"(  beritaKegiatan\s+BeritaKegiatan\[\]\n)")
    if not pattern.search(text):
        print("ERROR: tidak nemu baris 'beritaKegiatan BeritaKegiatan[]' di model User.")
        print("       Periksa schema.prisma secara manual. Backup tetap ada.")
        sys.exit(2)
    text = pattern.sub(r"\1" + USER_RELATION_LINE, text, count=1)
    print("1. Back-relation cekBansos ditambah di model User.")

    # 2. Append model + enum di akhir file
    if not text.endswith("\n"):
        text += "\n"
    text += CEKBANSOS_MODEL
    print("2. model CekBansos + enum StatusCekBansos di-append di akhir file.")

    schema_path.write_text(text, encoding="utf-8")
    print(f"\nSelesai. Validasi sekarang dengan:")
    print(f"  npx prisma format   # cek sintaks")
    print(f"  npx prisma db push  # buat tabel cek_bansos + enum di DB Neon")


if __name__ == "__main__":
    main()
